import graph from "./concepts.json";
import archive from "./archive.json";
import { weights } from "./history";
import type { PrivateProfile } from "@prereq/shared";
export const archiveSnapshot = archive;
export type ArchiveProblem = (typeof archive.problems)[number];
/** Accept only canonical HTTPS Codeforces problem links and return a local catalogue key. */
export function problemLink(text: string) {
  const match =
    /^https:\/\/codeforces\.com\/(?:problemset\/problem\/(\d{1,6})\/([A-Z]\d?)|contest\/(\d{1,6})\/problem\/([A-Z]\d?))\/?$/.exec(
      text.trim(),
    );
  if (!match || text.length > 160)
    throw Error("Use a Codeforces archive problem link");
  return (match[1] ?? match[3]) + (match[2] ?? match[4]);
}
/** Predict from the soft-min across mapped concepts; never return unrevealed tags in the card. */
export function cards(
  profile: {
    liveLocked: boolean;
    concepts: { id: string; theta: number }[];
    episodes: (Pick<
      PrivateProfile["episodes"][number],
      "platform" | "key" | "rating" | "seconds"
    > & { state: string })[];
  },
  problems: ArchiveProblem[],
  reveal: Set<string>,
  filter?: string,
  nodes = graph,
) {
  if (profile.liveLocked) return [];
  const solved = new Set(
    profile.episodes
      .filter((e) => e.platform === "codeforces" && e.state === "solved")
      .map((e) => e.key),
  );
  const skills = new Map(profile.concepts.map((c) => [c.id, c.theta]));
  return problems
    .filter((p) => p.phase === "FINISHED")
    .flatMap((p) => {
      const q = weights(p.tags, p.rating, nodes);
      if (!q.length || (filter && !q.some((c) => c.id === filter))) return [];
      const skill =
        -150 *
        Math.log(
          q.reduce(
            (n, c) => n + c.w * Math.exp(-(skills.get(c.id) ?? 1000) / 150),
            0,
          ),
        );
      const probability = 1 / (1 + 10 ** ((p.rating - skill) / 400));
      const times = profile.episodes
        .filter(
          (e) =>
            e.state === "solved" &&
            e.seconds !== null &&
            e.seconds > 0 &&
            e.rating !== null &&
            Math.floor(e.rating / 200) === Math.floor(p.rating / 200),
        )
        .map((e) => e.seconds!)
        .sort((a, b) => a - b);
      const expected =
        times.length >= 3
          ? (times[Math.floor((times.length - 1) / 2)] +
              times[Math.floor(times.length / 2)]) /
            2
          : null;
      return [
        {
          key: p.key,
          name: p.name,
          url: p.url,
          rating: p.rating,
          probability,
          expected,
          observations: times.length,
          solved: solved.has(p.key),
          bucket:
            probability >= 0.8
              ? "Warm-up"
              : probability >= 0.55
                ? "Growth"
                : probability >= 0.3
                  ? "Stretch"
                  : "Not yet",
          ...(reveal.has(p.key) || solved.has(p.key)
            ? { tags: p.tags, concepts: q.map((c) => c.id) }
            : {}),
        },
      ];
    });
}
/** Compute UTC practice streaks, daily counts and first-AC shares by difficulty band. */
export function trainingStats(profile: PrivateProfile, asOf = new Date()) {
  const days = new Map<string, number>(),
    bands = new Map<
      number,
      { count: number; clean: number; times: number[] }
    >();
  for (const e of profile.episodes) {
    const date = e.at.slice(0, 10);
    days.set(date, (days.get(date) ?? 0) + 1);
    if (e.state !== "solved" || e.rating === null) continue;
    const band = Math.floor(e.rating / 200) * 200;
    const b = bands.get(band) ?? { count: 0, clean: 0, times: [] };
    b.count++;
    b.clean += Number(e.attempts === 1);
    if (e.seconds !== null) b.times.push(e.seconds);
    bands.set(band, b);
  }
  const dates = [...days.keys()].sort();
  let longest = 0,
    run = 0,
    last = 0;
  for (const date of dates) {
    const n = Date.parse(date) / 86400000;
    run = n === last + 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
    last = n;
  }
  const today = Math.floor(asOf.getTime() / 86400000);
  return {
    activity: Object.fromEntries(days),
    longest,
    current: today - last <= 1 ? run : 0,
    bands: [...bands]
      .sort((a, b) => a[0] - b[0])
      .map(([rating, b]) => ({
        rating,
        count: b.count,
        firstAc: b.clean / b.count,
      })),
  };
}
