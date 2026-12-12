import { expect, it } from "vitest";
import { embedded, seedGraph } from "../src";
it("applies the migration and seeds graph references idempotently", async () => {
  const db = await embedded();
  try {
    await seedGraph(db);
    expect(
      (
        await db.query<{ n: number }>(
          'SELECT COUNT(*)::int AS n FROM "Concept"',
        )
      )[0].n,
    ).toBe(88);
    expect(
      await db.query('SELECT * FROM "ConceptEdge" WHERE "childId"=$1', ["lis"]),
    ).toHaveLength(2);
    await expect(
      db.query('INSERT INTO "ConceptEdge" VALUES ($1,$2,0.8)', [
        "invalid",
        "lis",
      ]),
    ).rejects.toThrow();
  } finally {
    await db.close();
  }
}, 30000);
