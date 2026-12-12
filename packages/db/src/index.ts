import { PGlite } from "@electric-sql/pglite";
import { PrismaClient } from "@prisma/client";
import { PrismaNeon } from "@prisma/adapter-neon";
import postgres from "postgres";
import { existsSync, readFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import concepts from "@prereq/engine/dist/concepts.json";

export interface Connection {
  query<T extends object>(sql: string, params?: string[]): Promise<T[]>;
}
interface Database extends Connection {
  transaction<T>(work: (tx: Connection) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}
const base = resolve(__dirname, "../../..");
if (existsSync(resolve(base, ".env")))
  process.loadEnvFile(resolve(base, ".env"));
/** Seed the curated graph atomically; existing learner data is untouched. */
export async function seedGraph(db: Database) {
  await db.transaction(async (tx) => {
    await tx.query('LOCK TABLE "Concept" IN SHARE ROW EXCLUSIVE MODE');
    if ((await tx.query('SELECT id FROM "Concept" LIMIT 1')).length) return;
    await tx.query(
      'INSERT INTO "Concept" (id,core,category,tags) SELECT id,core,"group",tags FROM jsonb_to_recordset($1::jsonb) AS c(id text,core int,"group" text,tags text[]) ON CONFLICT(id) DO UPDATE SET core=excluded.core,category=excluded.category,tags=excluded.tags',
      [JSON.stringify(concepts)],
    );
    const edges = concepts.flatMap((c) =>
      c.requires.map((parent) => ({ parent, child: c.id })),
    );
    await tx.query(
      'INSERT INTO "ConceptEdge" ("parentId","childId",strength) SELECT parent,child,0.8 FROM jsonb_to_recordset($1::jsonb) AS e(parent text,child text) ON CONFLICT ("parentId","childId") DO UPDATE SET strength=excluded.strength',
      [JSON.stringify(edges)],
    );
  });
}
/** Open a migrated in-memory database for tests or a persistent local practice database. */
export async function embedded(directory?: string): Promise<Database> {
  if (directory) mkdirSync(directory, { recursive: true });
  const db = new PGlite(directory);
  try {
    await db.transaction(async (tx) => {
      await tx.exec(
        'CREATE TABLE IF NOT EXISTS "_PrereqMigration" (id text PRIMARY KEY)',
      );
      if (
        !(
          await tx.query('SELECT id FROM "_PrereqMigration" WHERE id=$1', [
            "0001_prereq",
          ])
        ).rows.length
      ) {
        await tx.exec(
          readFileSync(
            resolve(
              __dirname,
              "../prisma/migrations/0001_prereq/migration.sql",
            ),
            "utf8",
          ),
        );
        await tx.query('INSERT INTO "_PrereqMigration" VALUES ($1)', [
          "0001_prereq",
        ]);
      }
    });
    const result: Database = {
      async query<T extends object>(s: string, p: string[] = []) {
        return (await db.query<T>(s, p)).rows;
      },
      transaction: (work) =>
        db.transaction((tx) =>
          work({
            async query<T extends object>(s: string, p: string[] = []) {
              return (await tx.query<T>(s, p)).rows;
            },
          }),
        ),
      close: () => db.close(),
    };
    await seedGraph(result);
    return result;
  } catch (error) {
    await db.close();
    throw error;
  }
}
let opened: Promise<Database> | undefined;
async function connect(): Promise<Database> {
  if (process.env.NODE_ENV === "test") return embedded();
  const uri = process.env.DATABASE_URL;
  if (!uri) {
    if (process.env.NODE_ENV === "production")
      throw new Error("DATABASE_URL is required in production");
    return embedded(
      process.env.NODE_ENV === "test"
        ? undefined
        : resolve(base, ".prereq", "database"),
    );
  }
  if (new URL(uri).hostname.endsWith(".neon.tech")) {
    const client = new PrismaClient({
      adapter: new PrismaNeon({ connectionString: uri }),
    });
    const connection = (
      prisma: Pick<PrismaClient, "$queryRawUnsafe" | "$executeRawUnsafe">,
    ): Connection => ({
      async query<T extends object>(sql: string, p: string[] = []) {
        if (/^\s*SELECT/i.test(sql) || /\bRETURNING\b/i.test(sql))
          return prisma.$queryRawUnsafe<T[]>(sql, ...p);
        await prisma.$executeRawUnsafe(sql, ...p);
        return [];
      },
    });
    return {
      ...connection(client),
      transaction: (work) =>
        client.$transaction(
          (tx) => work(connection(tx)),
          {
            maxWait: 30000,
            timeout: 60000,
          },
        ),
      close: () => client.$disconnect(),
    };
  }
  const db = postgres(uri, { max: 5, connect_timeout: 6 });
  const connection = (runner: Pick<typeof db, "unsafe">): Connection => ({
    async query<T extends object>(s: string, p: string[] = []) {
      return Array.from(await runner.unsafe<T[]>(s, p));
    },
  });
  return {
    ...connection(db),
    transaction: async <T>(work: (tx: Connection) => Promise<T>) =>
      (await db.begin((tx) => work(connection(tx)))) as T,
    close: () => db.end(),
  };
}
/** Lazily open the configured database and permit recovery after a failed connection. */
export function database() {
  return (opened ??= connect().catch((error) => {
    opened = undefined;
    throw error;
  }));
}
