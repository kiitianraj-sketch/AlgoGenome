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
void main().catch(() => {
  console.error("Database seeding failed. Check connection and migrations.");
  process.exitCode = 1;
});
