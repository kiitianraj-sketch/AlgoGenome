import { spawnSync } from "node:child_process";
import { lookup } from "node:dns/promises";
import { setTimeout as wait } from "node:timers/promises";
let local = false;
try {
  await lookup("postgres");
  local = true;
} catch {}
if (local) {
  if (!process.env.POSTGRES_PASSWORD)
    throw Error("Set POSTGRES_PASSWORD for the local-db profile");
  const url = new URL("postgres://postgres:5432/prereq");
  url.username = "prereq";
  url.password = process.env.POSTGRES_PASSWORD;
  process.env.DATABASE_URL = url.href;
  process.env.DATABASE_URL_UNPOOLED = url.href;
}
if (!process.env.DATABASE_URL || !process.env.DATABASE_URL_UNPOOLED)
  throw Error("Configure the runtime and migration database connections");
let migrated = false;
for (let i = 0; i < 10; i++) {
  if (
    spawnSync("npm", ["run", "db:migrate"], { stdio: "inherit" }).status === 0
  ) {
    migrated = true;
    break;
  }
  await wait(1500);
}
if (!migrated) throw Error("Database migrations failed");
if (
  spawnSync(process.execPath, ["packages/db/dist/seed.js"], {
    stdio: "inherit",
  }).status !== 0
)
  throw Error("Database seeding failed");
delete process.env.DATABASE_URL_UNPOOLED;
delete process.env.POSTGRES_PASSWORD;
await import("../apps/api/dist/main.js");
