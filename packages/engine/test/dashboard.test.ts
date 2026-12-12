import { expect, it } from "vitest";
import { dashboard, fitHistory, skillScenario } from "../src";
import type { PracticeRow } from "@prereq/shared";
const now = new Date("2026-09-16T12:00:00Z");
const row = (
  id: number,
  day: string,
  verdict: PracticeRow["verdict"] = "WA",
): PracticeRow => ({
  platform: "codeforces",
  problem_key: "fixture" + id,
  problem_rating: 900,
  tags: ["sortings"],
  submitted_at: day + "T12:00:00Z",
  verdict,
  participant_type: "practice",
  assistance: "solo",
});
const missed = [
  {
    topic: "sorting",
    missed: ["stable ordering"],
    passed: [],
    recovered: false,
  },
];
it("corroborates a prerequisite gap and retires its practice evidence after subsequent independent solves", () => {
  const rows = [row(1, "2026-08-05"), row(2, "2026-08-06")];
  const go = (r: PracticeRow[]) =>
    dashboard(fitHistory(r, "lis", now), "lis", missed, 12, 1300, now)!;
  const first = go(rows);
  const sorting = first.topics.find((c) => c.id === "sorting")!;
  expect(sorting.finding).toBe("Corroborated gap");
  expect(sorting.evidence.map((e) => e.key)).toEqual(["fixture1", "fixture2"]);
  expect(first.roadmap.at(-1)?.end).toBe(
    Math.ceil(first.roadmap.reduce((n, s) => n + s.minutes, 0) / 12),
  );
  expect(
    go([
      ...rows,
      row(3, "2026-08-07", "AC"),
      row(4, "2026-08-08", "AC"),
    ]).topics.find((c) => c.id === "sorting")!.finding,
  ).toBe("Diagnostic gap");
  expect(go([row(5, "2026-08-01", "AC")]).alerts).toContain("sorting");
});
it("adjusts pace only with comparable before-and-after evidence and keeps projections separate", () => {
  const rows = Array.from({ length: 6 }, (_, i) =>
    row(i, "2026-08-10", "AC"),
  ).concat(Array.from({ length: 6 }, (_, i) => row(i + 8, "2026-08-29")));
  const p = fitHistory(rows, "sorting", now);
  const d = dashboard(p, "sorting", [], 30, 1600, now, "2026-08-20")!;
  expect(d.pace).toBe("Consolidate");
  expect(d.targetChance).toBe(0.8);
  expect(dashboard(p, "sorting", [], 30, 1600, now)?.pace).toBe("Steady");
  expect(skillScenario(1200, 1200, 0)).toEqual({ before: 0.5, after: 0.5 });
  expect(skillScenario(1200, 1200, 100).after).toBeGreaterThan(0.5);
  expect(
    dashboard({ ...p, liveLocked: true }, "sorting", [], 30, 1600, now),
  ).toBeNull();
});
