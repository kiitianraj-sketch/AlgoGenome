import { database, seedGraph } from "./index";

async function main() {
  const db = await database();
  try {
    await seedGraph(db);
    console.log("Seeded concept graph");
  } finally {
    await db.close();
  }
}

void main().catch((error) => {
  console.error("Database seeding failed:", error);
  process.exitCode = 1;
});