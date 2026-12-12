import { describe, it, expect } from "vitest";
import {
  optimiseMission,
  transferMap,
  judgeHistory,
  judgeProfiles,
  judgeStart,
  missionBenchmark,
  failureReplay,
  reportFromRows,
} from "../src";
import {
  diagnosticBank,
  diagnosticEvidence,
  nextCheck,
} from "../../../apps/web/app/diagnostics";
const now = new Date(judgeStart);
describe("daily mission optimisation", () => {
  it("matches an exhaustive search with mixed costs, budgets and locked prerequisites", () => {
    for (let scenario = 0; scenario < 17; scenario++) {
      const tasks = Array.from({ length: 7 }, (_, i) => ({
        id: String(i),
        requires: (scenario + i) % 3 === 0 ? ["parent"] : [],
        minutes: 1 + ((scenario + i * 3) % 8),
        value: 1 + ((i * 7 + scenario) % 13),
      }));
      const mastered = new Set(scenario % 2 ? ["parent"] : []);
      for (let budget = 0; budget < 18; budget++) {
        let maximum = 0;
        for (let mask = 0; mask < 1 << tasks.length; mask++) {
          const bag = tasks.filter((_, i) => mask & (1 << i));
          if (
            bag.every((t) => t.requires.every((p) => mastered.has(p))) &&
            bag.reduce((s, t) => s + t.minutes, 0) <= budget
          )
            maximum = Math.max(
              maximum,
              bag.reduce((s, t) => s + t.value, 0),
            );
        }
        const plan = optimiseMission(tasks, mastered, budget);
        expect(plan.value).toBe(maximum);
        expect(new Set(plan.ids).size).toBe(plan.ids.length);
      }
    }
  });
  it("rejects invalid budgets", () => {
    for (const b of [-1, NaN, 1.5, 1441])
      expect(() => optimiseMission([], new Set(), b)).toThrow();
  });
  it("counts diamonds once and distinguishes downstream reach from immediate eligibility", () => {
    const nodes = [
      { id: "root", requires: [] },
      { id: "a", requires: ["root"] },
      { id: "b", requires: ["root"] },
      { id: "c", requires: ["a", "b"] },
    ];
    const t = transferMap(nodes, new Set());
    expect(t.get("root")!.descendants.sort()).toEqual(["a", "b", "c"]);
    expect(t.get("a")!.immediate).toEqual([]);
    expect(transferMap(nodes, new Set(["b"])).get("a")!.immediate).toEqual([
      "c",
    ]);
  });
});
it("replays deduplicated attempts with observed intervals and fails closed for unfinished contests", () => {
  const rows = judgeHistory(1);
  const a = failureReplay([...rows, ...rows].reverse(), now);
  expect(a[0].events.map((e) => e.gapMinutes)).toEqual([null, 7, 7, 7]);
  expect(a[0].repeated).toBe(2);
  for (const participant_type of ["contest", "virtual"] as const) {
    const locked = [
      ...rows,
      {
        ...rows[0],
        problem_key: "active",
        participant_type,
        contest_phase: "CODING" as const,
      },
    ];
    expect(failureReplay(locked, now)).toEqual([]);
    const r = reportFromRows(
      { handle: "local" },
      locked,
      undefined,
      undefined,
      [],
      undefined,
      now,
    );
    expect(r.dashboard).toBeNull();
    expect(r.rows).toEqual([]);
  }
  const denied = rows.map((r) => ({ ...r, team: true }));
  expect(failureReplay(denied, now)).toEqual([]);
});
it("detects editorial dependence and requires multiple first-attempt checks to clear it", () => {
  const rows = judgeHistory(0),
    bank = diagnosticBank("Mira").filter((q) => q.topic === "sorting");
  const answers: Record<string, number> = {};
  const fit = () =>
    reportFromRows(
      { handle: "Mira" },
      rows,
      undefined,
      undefined,
      diagnosticEvidence(bank, answers),
      undefined,
      now,
    ).dashboard!.topics.find((c) => c.id === "sorting")!;
  expect(fit().falseMastery).toContain("Assisted");
  const q = nextCheck(answers, ["sorting"], bank)!;
  answers[q.id] = (q.answer + 1) % 3;
  expect(fit().falseMastery).toContain("conflicts");
  for (let i = 0; i < bank.length; i++) {
    const fresh = nextCheck(answers, ["sorting"], bank);
    if (!fresh) break;
    expect(fresh.id in answers).toBe(false);
    answers[fresh.id] = fresh.answer;
  }
  expect(fit().falseMastery).toBeNull();
  expect(fit().check?.recovered).toBe(true);
});
it("produces distinct repeatable judge histories and benchmark cohorts", () => {
  expect(judgeHistory(1)).toEqual(judgeHistory(1));
  expect(judgeHistory(0)).not.toEqual(judgeHistory(2));
  for (let i = 0; i < judgeProfiles.length; i++) {
    const r = reportFromRows(
      { handle: "demo" },
      judgeHistory(i),
      { goal: "lis", target: 1600, minutes: 15, language: "C++" },
      undefined,
      [],
      undefined,
      now,
    );
    expect(r.dashboard!.mission.selected.length).toBeGreaterThan(0);
    expect(
      r.dashboard!.mission.selected.reduce((n, c) => n + c.minutes, 0),
    ).toBeLessThanOrEqual(15);
  }
  const a = missionBenchmark(7);
  expect(a).toEqual(missionBenchmark(7));
  expect(a.policies[0].blocked).toBe(0);
  expect(a.policies[2].blocked).toBe(0);
  expect(a.policies).not.toEqual(missionBenchmark(8).policies);
  expect(() => missionBenchmark(7, 0)).toThrow();
});
