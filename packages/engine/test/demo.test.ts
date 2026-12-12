import { expect, it } from "vitest";
import { demoReport } from "../src";
it("replays the same history, including the prefix of the follow-up", () => {
  const a = demoReport(),
    b = demoReport(true);
  expect(a).toEqual(demoReport());
  expect(b.episodes.slice(0, a.episodes.length)).toEqual(a.episodes);
  expect(b.next).not.toBe(a.next);
});
it("orders every prerequisite before its dependent and distinguishes unseen concepts", () => {
  const r = demoReport();
  expect(r.concepts).toHaveLength(88);
  for (const id of r.path) {
    const c = r.concepts.find((c) => c.id === id)!;
    for (const parent of c.requires)
      expect(r.path.indexOf(parent)).toBeLessThan(r.path.indexOf(id));
  }
  expect(r.hypotheses[0]).toBe("binary-search");
  expect(
    r.concepts.filter((c) => !c.attempts).every((c) => c.status === "Unknown"),
  ).toBe(true);
});
