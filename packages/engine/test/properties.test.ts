import { expect, it } from "vitest";
import fc from "fast-check";
import { order, weights } from "../src/history";
import graph from "../src/concepts.json";
it("keeps parent order across generated DAGs", () => {
  fc.assert(
    fc.property(
      fc.array(fc.array(fc.nat(30), { maxLength: 4 }), {
        minLength: 1,
        maxLength: 35,
      }),
      (rows) => {
        const dag = rows.map((row, i) => ({
          id: String(i),
          requires: i ? [...new Set(row.map((r) => String(r % i)))] : [],
        }));
        const path = order(String(rows.length - 1), dag);
        for (const id of path)
          for (const p of dag[Number(id)].requires)
            expect(path.indexOf(p)).toBeLessThan(path.indexOf(id));
      },
    ),
    { seed: 427, numRuns: 150 },
  );
});
it("normalizes every nonempty inferred vector", () => {
  fc.assert(
    fc.property(
      fc.array(fc.constantFrom(...graph.flatMap((c) => c.tags)), {
        minLength: 1,
        maxLength: 6,
      }),
      fc.integer({ min: 0, max: 6000 }),
      (tags, rating) => {
        const q = weights(tags, rating);
        expect(q.reduce((s, c) => s + c.w, 0)).toBeCloseTo(1);
        expect(q.every((c) => c.w > 0)).toBe(true);
      },
    ),
    { seed: 427, numRuns: 200 },
  );
});
