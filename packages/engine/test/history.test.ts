import { it, expect } from "vitest";
import {
  csvRows,
  fitHistory,
  order,
  parseHistory,
  weights,
} from "../src/history";
import graph from "../src/concepts.json";
import type { PracticeRow } from "@prereq/shared";
const r: PracticeRow = {
  platform: "test",
  problem_key: "p",
  problem_rating: 1300,
  tags: ["binary search"],
  submitted_at: "2026-01-01T10:00:00.000Z",
  verdict: "WA",
  participant_type: "practice",
};
const at = new Date("2026-03-02T00:00:00Z");
it("validates quoted CSV, row errors, date offsets and upload bounds", () => {
  expect(csvRows('a,"x,y","escaped ""quote"""')).toEqual([
    ["a", "x,y", 'escaped "quote"'],
  ]);
  expect(() => parseHistory("[{}]", "json")).toThrow("Row 1");
  expect(() => parseHistory("x".repeat(10485761), "csv")).toThrow("10 MiB");
  expect(() => csvRows('a,"unfinished')).toThrow();
  expect(parseHistory(JSON.stringify([r]), "json")).toEqual([r]);
});
it("splits after 30 days, groups retries through first AC, handles open attempts", () => {
  const rows = [
    r,
    { ...r, submitted_at: "2026-02-20T10:00:00.000Z" },
    { ...r, submitted_at: "2026-02-20T10:01:00.000Z", verdict: "AC" as const },
    { ...r, problem_key: "open", submitted_at: "2026-03-01T10:00:00.000Z" },
  ];
  const f = fitHistory([...rows, ...rows], "lis", at);
  expect(f.episodes.map((e) => e.state)).toEqual([
    "abandoned",
    "solved",
    "open",
  ]);
  expect(f.episodes[1].seconds).toBe(60);
  expect(f.accepted).toBe(4);
});
it("locks running contestants, withholds unknown contests, normalizes mapping and validates every seed ancestry", () => {
  expect(
    fitHistory([{ ...r, participant_type: "contest" }], "lis", at).liveLocked,
  ).toBe(true);
  expect(
    fitHistory([{ ...r, contest_id: "missing" }], "lis", at).quarantined,
  ).toBe(1);
  for (const c of graph) {
    expect(order(c.id).at(-1)).toBe(c.id);
    if (c.tags.length) {
      const w = weights(c.tags, c.core);
      expect(w.length).toBeLessThanOrEqual(4);
      expect(w.reduce((a, b) => a + b.w, 0)).toBeCloseTo(1);
    }
  }
  expect(() =>
    order("a", [
      { id: "a", requires: ["b"] },
      { id: "b", requires: ["a"] },
    ]),
  ).toThrow();
});
it("credits independent and editorial-assisted outcomes differently", () => {
  const a = fitHistory([{ ...r, verdict: "AC" }], "lis", at),
    b = fitHistory(
      [{ ...r, verdict: "AC", assistance: "editorial" }],
      "lis",
      at,
    );
  expect(
    a.concepts.find((c) => c.id === "binary-search")!.theta,
  ).toBeGreaterThan(1000);
  expect(b.concepts.find((c) => c.id === "binary-search")!.theta).toBeLessThan(
    1000,
  );
});
