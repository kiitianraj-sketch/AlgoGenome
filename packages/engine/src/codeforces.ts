import { finishedPractice } from "./history";
import { dashboard, type CheckEvidence } from "./dashboard";
import graph from "./concepts.json";
import { z } from "zod";
import type { PracticeRow } from "@prereq/shared";
import { fitHistory, order } from "./history";
import { archiveSnapshot, cards } from "./tracker";
export type PublicCall = <T>(
  method: "user.info" | "user.rating" | "contest.list" | "user.status",
  params: Record<string, string>,
  schema: z.ZodType<T>,
) => Promise<T>;
const phase = z.enum([
  "BEFORE",
  "CODING",
  "PENDING_SYSTEM_TEST",
  "SYSTEM_TEST",
  "FINISHED",
]);
export const contest = z.object({
  id: z.number().int().positive(),
  name: z.string(),
  phase,
  startTimeSeconds: z.number(),
  durationSeconds: z.number(),
});
export const problem = z.object({
  contestId: z.number().int().positive().optional(),
  index: z.string(),
  name: z.string(),
  rating: z.number().optional(),
  tags: z.array(z.string()),
});
export const submission = z.object({
  id: z.number().int(),
  creationTimeSeconds: z.number(),
  relativeTimeSeconds: z.number().optional(),
  problem,
  verdict: z.string().optional(),
  author: z.object({
    participantType: z.string(),
    members: z.array(z.object({ handle: z.string() })),
  }),
});
export const key = (p: z.infer<typeof problem>) =>
  String(p.contestId) + p.index;
const verdicts: Record<string, PracticeRow["verdict"]> = {
  OK: "AC",
  WRONG_ANSWER: "WA",
  TIME_LIMIT_EXCEEDED: "TLE",
  MEMORY_LIMIT_EXCEEDED: "MLE",
  RUNTIME_ERROR: "RE",
  COMPILATION_ERROR: "CE",
};
export async function loadRows(
  handle: string,
  call: PublicCall,
  since = 0,
  attended?: Map<number, z.infer<typeof contest>>,
) {
  const phases = new Map(
    (await call("contest.list", { gym: "false" }, z.array(contest))).map(
      (c) => [c.id, c],
    ),
  );
  const rows: PracticeRow[] = [];
  let phaseTime = Date.now();
  let page = 1;
  for (;;) {
    if (Date.now() - phaseTime >= 900000) {
      phases.clear();
      for (const c of await call(
        "contest.list",
        { gym: "false" },
        z.array(contest),
      ))
        phases.set(c.id, c);
      phaseTime = Date.now();
    }
    const subs = await call(
      "user.status",
      { handle, from: String(page), count: "1000" },
      z.array(submission),
    );
    for (const s of subs) {
      if (
        !s.problem.contestId ||
        s.problem.contestId >= 100000 ||
        !s.author.members.some(
          (m) => m.handle.toLowerCase() === handle.toLowerCase(),
        ) ||
        s.creationTimeSeconds < since
      )
        continue;
      const c = phases.get(s.problem.contestId);
      if (
        c?.phase === "FINISHED" &&
        ["CONTESTANT", "OUT_OF_COMPETITION"].includes(s.author.participantType)
      )
        attended?.set(c.id, c);
      rows.push({
        platform: "codeforces",
        problem_key: key(s.problem),
        problem_rating: s.problem.rating ?? null,
        tags: s.problem.tags,
        submission_id: String(s.id),
        submitted_at: new Date(s.creationTimeSeconds * 1000).toISOString(),
        source_verdict: s.verdict,
        verdict: verdicts[s.verdict ?? ""] ?? "OTHER",
        participant_type: ["CONTESTANT", "OUT_OF_COMPETITION"].includes(
          s.author.participantType,
        )
          ? "contest"
          : s.author.participantType === "VIRTUAL"
            ? "virtual"
            : "practice",
        ...(s.author.members.length > 1 ? { team: true } : {}),
        contest_id: String(s.problem.contestId),
        contest_phase: c?.phase ?? "CODING",
        relative_time_s: s.relativeTimeSeconds,
        ...(c
          ? {
              contest_end_at: new Date(
                (c.startTimeSeconds + c.durationSeconds) * 1000,
              ).toISOString(),
            }
          : {}),
      });
    }
    if (subs.length < 1000 || subs.at(-1)!.creationTimeSeconds < since) break;
    page += subs.length;
  }
  return rows;
}

export async function publicHandleReport(handle: string, call: PublicCall) {
  const [user] = await call(
    "user.info",
    { handles: handle },
    z.array(
      z.object({
        handle: z.string(),
        rating: z.number().optional(),
        rank: z.string().optional(),
      }),
    ),
  );
  if (!user) throw new Error("Codeforces returned no profile for this handle.");
  const contests = await call(
    "user.rating",
    { handle: user.handle },
    z.array(
      z.object({
        contestId: z.number(),
        contestName: z.string(),
        rank: z.number(),
        oldRating: z.number(),
        newRating: z.number(),
        ratingUpdateTimeSeconds: z.number(),
      }),
    ),
  );
  const attended = new Map<number, z.infer<typeof contest>>();
  const rows = await loadRows(user.handle, call, 0, attended);
  const rated = new Set(contests.map((c) => c.contestId));
  const records = [
    ...contests,
    ...[...attended.values()]
      .filter((c) => !rated.has(c.id))
      .map((c) => ({
        contestId: c.id,
        contestName: c.name,
        rank: null,
        oldRating: null,
        newRating: null,
        ratingUpdateTimeSeconds: c.startTimeSeconds + c.durationSeconds,
      })),
  ].sort((a, b) => a.ratingUpdateTimeSeconds - b.ratingUpdateTimeSeconds);
  const report = reportFromRows(user, rows);
  return {
    ...report,
    contests: records,
  };
}
export type LearnerPreferences = {
  goal: string;
  target: number;
  minutes: number;
  language: string;
};
export const learningGoals = graph.map((c) => c.id);
export function reportFromRows(
  user: { handle: string; rank?: string; rating?: number },
  rows: PracticeRow[],
  prefs?: LearnerPreferences,
  diagnosticGoal?: string,
  checks: CheckEvidence[] = [],
  baseline?: string,
  now = new Date(),
) {
  const trend: Record<string, { date: string; estimate: number }[]> = {};
  const profile = fitHistory(
    rows,
    undefined,
    now,
    undefined,
    (id, at, estimate) => {
      const date = new Date(at).toISOString().slice(0, 10);
      const points = trend[id] ?? (trend[id] = []);
      if (points.at(-1)?.date === date)
        points[points.length - 1].estimate = estimate;
      else points.push({ date, estimate });
    },
  );
  const { episodes } = profile;
  const solved = new Set(
    episodes
      .filter((e) => e.state === "solved")
      .map((e) => JSON.stringify([e.platform, e.key])),
  );
  const topics = new Map<
    string,
    { topic: string; problems: number; unresolved: number; retries: number }
  >();
  for (const e of episodes) {
    if (e.topic === "unmapped") continue;
    const t = topics.get(e.topic) ?? {
      topic: e.topic,
      problems: 0,
      unresolved: 0,
      retries: 0,
    };
    t.problems++;
    t.unresolved += Number(e.state !== "solved");
    t.retries += e.attempts - 1;
    topics.set(e.topic, t);
  }
  const priorities = [...topics.values()].sort(
    (a, b) =>
      b.unresolved - a.unresolved ||
      b.retries - a.retries ||
      b.problems - a.problems,
  );
  const focus =
    !profile.liveLocked && prefs?.goal && learningGoals.includes(prefs.goal)
      ? prefs.goal
      : !profile.liveLocked &&
          diagnosticGoal &&
          learningGoals.includes(diagnosticGoal)
        ? diagnosticGoal
        : priorities[0]?.topic;
  const path = focus
    ? order(focus)
        .map((id) => profile.concepts.find((c) => c.id === id)!)
        .filter((c) => c.status !== "Mastered")
        .map((c) => ({
          label: c.label,
          status: c.status,
          episodes: c.episodes,
        }))
    : [];
  const catalogue = cards(profile, archiveSnapshot.problems, new Set()).filter(
    (c) => !c.solved,
  );
  const matching = focus
    ? new Set(
        cards(profile, archiveSnapshot.problems, new Set(), focus).map(
          (c) => c.key,
        ),
      )
    : new Set<string>();
  const suggestions =
    !profile.liveLocked && (episodes.length || focus)
      ? catalogue
          .sort(
            (a, b) =>
              Number(matching.has(b.key)) - Number(matching.has(a.key)) ||
              (prefs
                ? Number(b.rating <= prefs.target) -
                  Number(a.rating <= prefs.target)
                : 0) ||
              Math.abs(a.probability - 0.65) - Math.abs(b.probability - 0.65),
          )
          .slice(
            0,
            prefs
              ? Math.min(3, Math.max(1, Math.floor(prefs.minutes / 25)))
              : 3,
          )
      : [];
  const recent = episodes
    .slice(-10)
    .reverse()
    .map((e) => ({
      platform: e.platform,
      key: e.key,
      topic: e.topic,
      attempts: e.attempts,
      state: e.state,
      last: e.last,
    }));
  const revisit = episodes
    .slice()
    .reverse()
    .find(
      (e) =>
        e.topic === focus && !solved.has(JSON.stringify([e.platform, e.key])),
    );
  return {
    user,
    trend,
    dashboard: dashboard(
      profile,
      focus,
      checks,
      prefs?.minutes ?? 30,
      prefs?.target,
      now,
      baseline,
    ),
    focus,
    rows: profile.liveLocked
      ? []
      : rows.filter(
          (r) =>
            !r.team &&
            finishedPractice(r, now.getTime()) &&
            Date.parse(r.submitted_at) <= now.getTime(),
        ),
    fetchedAt: now.toISOString(),
    submissions: profile.accepted,
    locked: profile.liveLocked,
    problems: new Set(episodes.map((e) => JSON.stringify([e.platform, e.key])))
      .size,
    solved: solved.size,
    priorities: priorities.slice(0, 5),
    mastery: profile.concepts
      .filter((c) => c.episodes > 0)
      .map((c) => ({
        topic: c.id,
        status: c.status,
        estimate: c.estimate,
        episodes: c.episodes,
      })),
    recent,
    path,
    revisit: revisit?.key ?? null,
    suggestions,
  };
}
