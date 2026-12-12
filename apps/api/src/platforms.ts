import { BadGatewayException, BadRequestException } from "@nestjs/common";
import {
  codechefRows,
  codechefSubmissions,
  coverageFromRows,
  leetcodeCoverage,
  leetcodeRows,
  type PlatformSummary,
} from "@prereq/engine";
import type { PracticeRow } from "@prereq/shared";
import { z } from "zod";

type Loaded = { rows: PracticeRow[]; summary: PlatformSummary };
const headers = { "User-Agent": "Mozilla/5.0 (AlgoGenome practice report)" };
async function get(url: string, init: RequestInit = {}) {
  let res: Response;
  try {
    res = await fetch(url, {
      ...init,
      headers: { ...headers, ...init.headers },
      signal: AbortSignal.timeout(20000),
      redirect: "manual",
    });
  } catch {
    throw new BadGatewayException("The platform could not be reached.");
  }
  return res;
}

const leetQuery = `query($u:String!){
  matchedUser(username:$u){ username
    submitStatsGlobal{ acSubmissionNum{ difficulty count } }
    tagProblemCounts{ advanced{tagSlug problemsSolved} intermediate{tagSlug problemsSolved} fundamental{tagSlug problemsSolved} } }
  userContestRanking(username:$u){ rating attendedContestsCount }
  recentAcSubmissionList(username:$u, limit:20){ id titleSlug timestamp } }`;
const tagCount = z.array(
  z.object({ tagSlug: z.string(), problemsSolved: z.number() }),
);
const leetProfile = z.object({
  matchedUser: z
    .object({
      username: z.string(),
      submitStatsGlobal: z.object({
        acSubmissionNum: z.array(
          z.object({ difficulty: z.string(), count: z.number() }),
        ),
      }),
      tagProblemCounts: z.record(z.string(), tagCount),
    })
    .nullable(),
  userContestRanking: z
    .object({ rating: z.number(), attendedContestsCount: z.number() })
    .nullable()
    .optional(),
  recentAcSubmissionList: z
    .array(
      z.object({
        id: z.string(),
        titleSlug: z.string(),
        timestamp: z.string(),
      }),
    )
    .nullable()
    .optional(),
});
const leetQuestion = z
  .object({
    difficulty: z.enum(["Easy", "Medium", "Hard"]),
    topicTags: z.array(z.object({ slug: z.string() })),
  })
  .nullable();
async function leetGraph(query: string, variables: object) {
  const res = await get("https://leetcode.com/graphql", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Referer: "https://leetcode.com",
    },
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) throw new BadGatewayException("LeetCode is unavailable.");
  const body = (await res.json()) as { data?: unknown };
  return body.data;
}

export async function loadLeetcode(handle: string): Promise<Loaded> {
  const data = leetProfile.parse(await leetGraph(leetQuery, { u: handle }));
  const user = data.matchedUser;
  if (!user)
    throw new BadRequestException("LeetCode could not find that user.");
  const recent = data.recentAcSubmissionList ?? [];
  const slugs = [...new Set(recent.map((s) => s.titleSlug))];
  // One aliased query fetches tags for every recently solved problem.
  const questions = slugs.length
    ? z
        .record(z.string(), leetQuestion)
        .parse(
          await leetGraph(
            "query{" +
              slugs
                .map(
                  (s, i) =>
                    `q${i}:question(titleSlug:${JSON.stringify(s)}){difficulty topicTags{slug}}`,
                )
                .join(" ") +
              "}",
            {},
          ),
        )
    : {};
  const bySlug = Object.fromEntries(
    slugs.map((s, i) => [s, questions["q" + i] ?? null]),
  );
  const contest = data.userContestRanking;
  return {
    rows: leetcodeRows(recent, bySlug),
    summary: {
      platform: "leetcode",
      handle: user.username,
      profile: "https://leetcode.com/u/" + encodeURIComponent(user.username),
      rating: contest ? Math.round(contest.rating) : null,
      solved:
        user.submitStatsGlobal.acSubmissionNum.find(
          (d) => d.difficulty === "All",
        )?.count ?? null,
      coverage: leetcodeCoverage(user.tagProblemCounts),
      note:
        "LeetCode shares only the 20 most recent accepted submissions per user, so the model uses those. Coverage counts include every solved problem." +
        (contest ? ` ${contest.attendedContestsCount} contests attended.` : ""),
    },
  };
}

// shortcut: reads the 10 newest pages (~120 submissions) and tags the 25 newest distinct problems; raise both if CodeChef stops throttling.
const codechefPages = 10,
  codechefProblems = 25;
const codechefProblem = z.object({
  status: z.string(),
  difficulty_rating: z.union([z.string(), z.number()]).optional(),
  computed_tags: z.array(z.string()).nullable().optional(),
  user_tags: z.array(z.string()).nullable().optional(),
});
export async function loadCodechef(handle: string): Promise<Loaded> {
  const page = await get(
    "https://www.codechef.com/users/" + encodeURIComponent(handle),
  );
  if (page.status !== 200)
    throw new BadRequestException("CodeChef could not find that user.");
  const html = await page.text();
  const rating = html.match(/rating-number">\s*(\d+)/)?.[1];
  const subs: ReturnType<typeof codechefSubmissions> = [];
  for (let n = 0; n < codechefPages; n++) {
    const res = await get(
      `https://www.codechef.com/recent/user?page=${n}&user_handle=${encodeURIComponent(handle)}`,
    );
    if (!res.ok) break;
    const body = z
      .object({ max_page: z.number(), content: z.string() })
      .safeParse(await res.json().catch(() => null));
    if (!body.success) break;
    subs.push(...codechefSubmissions(body.data.content));
    if (n + 1 >= body.data.max_page) break;
  }
  const codes = [...new Set(subs.map((s) => s.code))].slice(
    0,
    codechefProblems,
  );
  const problems: Record<string, { rating: number | null; tags: string[] }> =
    {};
  for (let i = 0; i < codes.length; i += 5)
    await Promise.all(
      codes.slice(i, i + 5).map(async (code) => {
        const res = await get(
          "https://www.codechef.com/api/contests/PRACTICE/problems/" + code,
        ).catch(() => null);
        const p = codechefProblem.safeParse(
          await res?.json().catch(() => null),
        );
        if (!p.success || p.data.status !== "success") return;
        problems[code] = {
          rating: Number(p.data.difficulty_rating) || null,
          tags: [...(p.data.computed_tags ?? []), ...(p.data.user_tags ?? [])],
        };
      }),
    );
  const rows = codechefRows(
    subs.filter((s) => s.code in problems),
    problems,
  );
  return {
    rows,
    summary: {
      platform: "codechef",
      handle,
      profile: "https://www.codechef.com/users/" + encodeURIComponent(handle),
      rating: rating ? Number(rating) : null,
      solved: new Set(
        rows.filter((r) => r.verdict === "AC").map((r) => r.problem_key),
      ).size,
      coverage: coverageFromRows(rows),
      note: `Reads the ${subs.length} most recent submissions. CodeChef tags few problems, so most CodeChef evidence informs difficulty rather than specific concepts.`,
    },
  };
}
