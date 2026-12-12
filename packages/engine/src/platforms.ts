import type { PracticeRow } from "@prereq/shared";
import graph from "./concepts.json";

/** One connected judge account, shown beside the merged learner model. */
export type PlatformSummary = {
  platform: "codeforces" | "leetcode" | "codechef";
  handle: string;
  profile: string;
  rating: number | null;
  solved: number | null;
  /** Solved problems per concept-graph tag, used to find thin coverage. */
  coverage: Record<string, number>;
  note?: string;
  error?: string;
};

const graphTags = new Set(graph.flatMap((c) => c.tags));
// LeetCode/CodeChef tag slugs -> the Codeforces tag vocabulary the concept graph uses.
const aliases: Record<string, string> = {
  array: "implementation",
  simulation: "implementation",
  matrix: "implementation",
  string: "strings",
  "hash-table": "data structures",
  "heap-priority-queue": "data structures",
  stack: "data structures",
  queue: "data structures",
  "monotonic-stack": "data structures",
  "monotonic-queue": "data structures",
  "segment-tree": "data structures",
  "binary-indexed-tree": "data structures",
  "ordered-set": "data structures",
  trie: "data structures",
  "prefix-sum": "data structures",
  "dynamic-programming": "dp",
  memoization: "dp",
  sorting: "sortings",
  "depth-first-search": "dfs and similar",
  "breadth-first-search": "dfs and similar",
  "binary-search": "binary search",
  tree: "trees",
  "binary-tree": "trees",
  "binary-search-tree": "trees",
  "two-pointers": "two pointers",
  "sliding-window": "two pointers",
  "bit-manipulation": "bitmasks",
  bitmask: "bitmasks",
  graph: "graphs",
  "topological-sort": "graphs",
  "union-find": "dsu",
  "shortest-path": "shortest paths",
  "number-theory": "number theory",
  "probability-and-statistics": "probabilities",
  "game-theory": "games",
  backtracking: "brute force",
  enumeration: "brute force",
  "rolling-hash": "hashing",
  "hash-function": "hashing",
  "string-matching": "hashing",
  "suffix-array": "string suffix structures",
  "dynamic-programming-dp": "dp",
};
/** Map any judge's tags onto the concept graph vocabulary; unknown tags are dropped. */
export function graphTagsFor(tags: string[]) {
  const out = new Set<string>();
  for (const t of tags) {
    const lower = t.trim().toLowerCase();
    const mapped = graphTags.has(lower)
      ? lower
      : aliases[lower.replace(/[\s_]+/g, "-")];
    if (mapped) out.add(mapped);
  }
  return [...out].sort();
}
/** Distinct accepted problems per graph tag. */
export function coverageFromRows(rows: PracticeRow[]) {
  const seen = new Set<string>(),
    coverage: Record<string, number> = {};
  for (const r of rows) {
    const id = r.platform + ":" + r.problem_key;
    if (r.verdict !== "AC" || seen.has(id)) continue;
    seen.add(id);
    for (const t of graphTagsFor(r.tags)) coverage[t] = (coverage[t] ?? 0) + 1;
  }
  return coverage;
}

// shortcut: LeetCode publishes no numeric problem rating, so difficulty maps to a fixed band; use zerotrac ratings if precision matters.
const leetcodeRating = { Easy: 1100, Medium: 1500, Hard: 1900 } as const;
type LeetQuestion = {
  difficulty: keyof typeof leetcodeRating;
  topicTags: { slug: string }[];
};
/** Accepted LeetCode submissions (the only per-submission data LeetCode exposes publicly). */
export function leetcodeRows(
  recent: { titleSlug: string; timestamp: string; id?: string }[],
  questions: Record<string, LeetQuestion | null>,
): PracticeRow[] {
  return recent.flatMap((s) => {
    const q = questions[s.titleSlug];
    const at = Number(s.timestamp);
    if (!q || !Number.isFinite(at)) return [];
    return [
      {
        platform: "leetcode",
        problem_key: s.titleSlug.slice(0, 100),
        problem_rating: leetcodeRating[q.difficulty] ?? null,
        tags: graphTagsFor(q.topicTags.map((t) => t.slug)),
        submitted_at: new Date(at * 1000).toISOString(),
        source_verdict: "Accepted",
        verdict: "AC",
        participant_type: "practice",
        ...(s.id ? { submission_id: "lc-" + s.id } : {}),
      },
    ];
  });
}
/** Sum LeetCode's per-tag solved counts into graph tags. */
export function leetcodeCoverage(
  groups: Record<string, { tagSlug: string; problemsSolved: number }[]>,
) {
  const coverage: Record<string, number> = {};
  for (const tag of Object.values(groups).flat())
    for (const t of graphTagsFor([tag.tagSlug]))
      coverage[t] = (coverage[t] ?? 0) + tag.problemsSolved;
  return coverage;
}

const codechefVerdicts: Record<string, PracticeRow["verdict"]> = {
  accepted: "AC",
  "wrong answer": "WA",
  "time limit exceeded": "TLE",
  "runtime error": "RE",
  "compilation error": "CE",
  "memory limit exceeded": "MLE",
};
/** Parse one page of CodeChef's recent-submissions table. Times are IST, DD/MM/YY. */
export function codechefSubmissions(html: string) {
  return [...html.matchAll(/<tr\s*>([\s\S]*?)<\/tr>/g)].flatMap(([, tr]) => {
    const time = tr.match(
      /tooltiptext'>(\d\d):(\d\d) (AM|PM) (\d\d)\/(\d\d)\/(\d\d)</,
    );
    const code = tr.match(/<a href='[^']*\/problems\/([A-Za-z0-9_]+)'/);
    const status = tr.match(/<span title='([a-z ]+)'/);
    const id = tr.match(/viewsolution\/(\d+)/);
    if (!time || !code || !status) return [];
    const [, hh, mm, half, dd, mo, yy] = time;
    const hour = (Number(hh) % 12) + (half === "PM" ? 12 : 0);
    const at = new Date(
      `20${yy}-${mo}-${dd}T${String(hour).padStart(2, "0")}:${mm}:00+05:30`,
    );
    if (Number.isNaN(at.getTime())) return [];
    return [
      {
        code: code[1],
        at: at.toISOString(),
        status: status[1],
        id: id?.[1],
      },
    ];
  });
}
export function codechefRows(
  subs: ReturnType<typeof codechefSubmissions>,
  problems: Record<string, { rating: number | null; tags: string[] }>,
): PracticeRow[] {
  return subs.map((s) => {
    const p = problems[s.code];
    const rating = p?.rating;
    return {
      platform: "codechef",
      problem_key: s.code,
      problem_rating:
        rating && rating > 0 && rating <= 6000 ? Math.round(rating) : null,
      tags: graphTagsFor(p?.tags ?? []),
      submitted_at: s.at,
      source_verdict: s.status,
      verdict: codechefVerdicts[s.status] ?? "OTHER",
      participant_type: "practice",
      ...(s.id ? { submission_id: "cc-" + s.id } : {}),
    };
  });
}
