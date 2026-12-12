import { expect, it } from "vitest";
import { experiment, interval, metrics } from "../src/evaluation";
it("handles ties, missing classes and constant bootstrap data", () => {
  expect(
    metrics([
      { p: 0.5, y: 1 },
      { p: 0.5, y: 0 },
    ])?.auc,
  ).toBe(0.5);
  expect(metrics([{ p: 0.5, y: 1 }])?.auc).toBeNull();
  expect(
    metrics([
      { p: 0.1, y: 0 },
      { p: 0.9, y: 1 },
    ])?.auc,
  ).toBe(1);
  expect(interval([2, 2])).toEqual({ mean: 2, low: 2, high: 2, n: 2 });
});
it("replays paired experiments deterministically with a chronological holdout", () => {
  const r = experiment(3, 10, 7);
  expect(r).toEqual(experiment(3, 10, 7));
  expect(r.models[0].metrics.n).toBe(60);
});
