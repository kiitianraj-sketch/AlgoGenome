import type { PracticeRow } from "@prereq/shared";
export const judgeProfiles = [
  {
    name: "Mira",
    topic: "sorting",
    tag: "sortings",
    rating: 900,
    description: "Accepted submissions often follow editorial use.",
  },
  {
    name: "Dev",
    topic: "binary-search",
    tag: "binary search",
    rating: 1200,
    description: "Repeated wrong answers before a successful boundary search.",
  },
  {
    name: "Ira",
    topic: "dp-1d",
    tag: "dp",
    rating: 1300,
    description:
      "Infrequent practice and unresolved dynamic programming attempts.",
  },
] as const;
export const judgeStart = Date.UTC(2025, 5, 1, 12);
export function judgeHistory(index: number): PracticeRow[] {
  const p = judgeProfiles[index];
  if (!p) throw Error("Unknown synthetic learner");
  const rows: PracticeRow[] = [];
  for (let i = 0; i < 32; i++) {
    const foundation = i < 18,
      t = judgeStart - (50 - i) * 86400000;
    const trouble = !foundation && (i + index) % (index === 0 ? 4 : 3) !== 0;
    const base = {
      platform: "synthetic",
      problem_key: (foundation ? "arrays-" : p.topic + "-") + i,
      problem_rating: foundation ? 1000 : p.rating,
      tags: [foundation ? "implementation" : p.tag],
      participant_type: "practice" as const,
    };
    const events: PracticeRow["verdict"][] = !trouble
      ? ["AC"]
      : index === 0
        ? ["WA", "AC"]
        : index === 1
          ? ["WA", "WA", "WA", "AC"]
          : ["TLE", "WA"];
    events.forEach((verdict, j) =>
      rows.push({
        ...base,
        submitted_at: new Date(t + j * 7 * 60000).toISOString(),
        verdict,
        assistance:
          verdict === "AC"
            ? index === 0 && trouble
              ? "editorial"
              : "solo"
            : "unknown",
      }),
    );
  }
  return rows;
}
