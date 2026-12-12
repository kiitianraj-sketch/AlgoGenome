import {
  archiveSnapshot,
  publicHandleReport,
  loadRows,
  key,
  contest,
  submission,
  problem,
  coverageFromRows,
  reportFromRows,
  type PlatformSummary,
} from "@prereq/engine";
import {
  BadGatewayException,
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  Post,
  Query,
  Req,
} from "@nestjs/common";
import { randomBytes, randomInt } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { IncomingMessage } from "node:http";
import { z } from "zod";
import { database } from "@prereq/db";
import { type PracticeRow } from "@prereq/shared";
import { owner, saveRows } from "./accounts";
import { loadCodechef, loadLeetcode } from "./platforms";

const catalogue = z.object({
  at: z.string(),
  contests: z.array(contest),
  problems: z.array(problem),
});
const selection = z
  .object({
    handle: z.string().regex(/^[A-Za-z0-9_.-]{3,24}$/),
    method: z.enum(["name", "ce"]),
  })
  .strict();
const challengeSchema = selection.extend({
  nonce: z.string(),
  issued: z.number(),
  key: z.string(),
});
const challenges = z.object({ challenge: challengeSchema });
const directory = resolve(__dirname, "../../../data/snapshots");
let queued = Promise.resolve(),
  nextCall = 0;
// Rating changes describe completed contests. Fetch submission and phase data fresh.
const ratingHistory = new Map<string, { until: number; result: unknown }>();
const wait = (n: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, n));
/** Fixed-host, serialized public API calls with the platform's two-second rate limit. */
export function cfCall<T>(
  method:
    | "user.info"
    | "user.rating"
    | "user.status"
    | "contest.list"
    | "problemset.problems",
  params: Record<string, string>,
  schema: z.ZodType<T>,
): Promise<T> {
  const task = queued.then(async () => {
    const ratingKey =
      method === "user.rating" ? params.handle?.toLowerCase() : undefined;
    const cached = ratingKey && ratingHistory.get(ratingKey);
    if (cached && cached.until > Date.now()) return schema.parse(cached.result);
    for (let attempt = 0; attempt < 3; attempt++) {
      await wait(Math.max(0, nextCall - Date.now()));
      nextCall = Date.now() + 2050;
      try {
        const url = new URL("https://codeforces.com/api/" + method);
        url.search = new URLSearchParams(params).toString();
        const res = await fetch(url, {
          signal: AbortSignal.timeout(12000),
          redirect: "error",
        });
        if (!res.ok && res.status !== 400)
          throw Error("HTTP status " + res.status);
        const envelope = z
          .object({
            status: z.enum(["OK", "FAILED"]),
            result: z.unknown().optional(),
            comment: z.string().optional(),
          })
          .parse(await res.json());
        if (
          envelope.status === "FAILED" &&
          !envelope.comment?.includes("limit")
        )
          throw new BadRequestException(
            method === "user.info" &&
              envelope.comment?.toLowerCase().includes("not found")
              ? "Codeforces could not find that handle."
              : "Codeforces rejected the request.",
          );
        if (envelope.status !== "OK") throw Error("Rate limited");
        const result = schema.parse(envelope.result);
        if (ratingKey) {
          ratingHistory.delete(ratingKey);
          ratingHistory.set(ratingKey, { result, until: Date.now() + 300000 });
          if (ratingHistory.size > 128)
            ratingHistory.delete(ratingHistory.keys().next().value!);
        }
        return result;
      } catch (e) {
        if (e instanceof BadRequestException) throw e;
        if (attempt === 2)
          throw new BadGatewayException(
            "Codeforces is unavailable. Your saved history is intact.",
          );
        await wait(500 * 2 ** attempt);
      }
    }
    throw new BadGatewayException();
  });
  queued = task.then(
    () => undefined,
    () => undefined,
  );
  return task;
}
/** Write a complete public snapshot with an atomic rename. */
export async function fetchSnapshot() {
  const contests = await cfCall(
      "contest.list",
      { gym: "false" },
      z.array(contest),
    ),
    problems = await cfCall(
      "problemset.problems",
      {},
      z.object({ problems: z.array(problem) }),
    );
  const data = {
    at: new Date().toISOString(),
    contests,
    problems: problems.problems,
  };
  await mkdir(directory, { recursive: true });
  const temp = resolve(
    directory,
    "snapshot-" + randomBytes(8).toString("hex") + ".tmp",
  );
  await writeFile(temp, JSON.stringify(data));
  await rename(temp, resolve(directory, "codeforces.json"));
  return data;
}
/** Read only previously fetched public problem metadata. */
export async function readSnapshot() {
  try {
    return catalogue.parse(
      JSON.parse(await readFile(resolve(directory, "codeforces.json"), "utf8")),
    );
  } catch {
    throw new BadRequestException("Fetch the Codeforces snapshot first.");
  }
}
const cfStatus = (handle: string, from: number, count: number) =>
  cfCall(
    "user.status",
    { handle, from: String(from), count: String(count) },
    z.array(submission),
  );
const cfSummary = (
  report: Awaited<ReturnType<typeof publicHandleReport>>,
): PlatformSummary => ({
  platform: "codeforces",
  handle: report.user.handle,
  profile:
    "https://codeforces.com/profile/" + encodeURIComponent(report.user.handle),
  rating: report.user.rating ?? null,
  solved: report.solved,
  coverage: coverageFromRows(report.rows),
});
@Controller()
export class CodeforcesController {
  @Get("public-report")
  async publicReport(
    @Query("handle") input: unknown,
    @Query("leetcode") leetInput: unknown,
    @Query("codechef") chefInput: unknown,
  ) {
    const read = (value: unknown, pattern: RegExp, name: string) => {
      const text = typeof value === "string" ? value.trim() : "";
      if (!text) return null;
      if (!pattern.test(text))
        throw new BadRequestException(`Enter a valid ${name} handle.`);
      return text;
    };
    const cf = read(input, /^[A-Za-z0-9_.-]{1,24}$/, "Codeforces"),
      lc = read(leetInput, /^[A-Za-z0-9_-]{1,30}$/, "LeetCode"),
      cc = read(chefInput, /^[A-Za-z0-9_.]{1,30}$/, "CodeChef");
    if (!cf && !lc && !cc)
      throw new BadRequestException(
        "Enter at least one Codeforces, LeetCode or CodeChef handle.",
      );
    // Codeforces alone keeps its original errors so the browser fallback still triggers.
    if (cf && !lc && !cc) {
      const report = await publicHandleReport(cf, cfCall);
      return {
        ...report,
        key: "cf:" + report.user.handle.toLowerCase(),
        platforms: [cfSummary(report)],
      };
    }
    const [cfResult, ...others] = await Promise.allSettled([
      cf ? publicHandleReport(cf, cfCall) : Promise.resolve(null),
      lc ? loadLeetcode(lc) : Promise.resolve(null),
      cc ? loadCodechef(cc) : Promise.resolve(null),
    ]);
    const failed = (r: PromiseSettledResult<unknown>) =>
      r.status === "rejected"
        ? r.reason instanceof Error
          ? r.reason.message
          : "The platform could not be reached."
        : undefined;
    const platforms: PlatformSummary[] = [];
    const extra: PracticeRow[] = [];
    const names = [
      ["codeforces", cf, "https://codeforces.com/profile/"],
      ["leetcode", lc, "https://leetcode.com/u/"],
      ["codechef", cc, "https://www.codechef.com/users/"],
    ] as const;
    const cfReport = cfResult.status === "fulfilled" ? cfResult.value : null;
    if (cfReport) platforms.push(cfSummary(cfReport));
    [cfResult, ...others].forEach((r, i) => {
      const [platform, handle, url] = names[i];
      if (!handle) return;
      if (r.status === "rejected")
        platforms.push({
          platform,
          handle,
          profile: url + encodeURIComponent(handle),
          rating: null,
          solved: null,
          coverage: {},
          error: failed(r),
        });
      else if (i > 0 && r.value && "summary" in r.value) {
        platforms.push(r.value.summary);
        extra.push(...r.value.rows);
      }
    });
    if (platforms.every((p) => p.error))
      throw new BadRequestException(
        platforms.map((p) => p.platform + ": " + p.error).join(" "),
      );
    const handle =
      cfReport?.user.handle ?? platforms.find((p) => !p.error)!.handle;
    const base = cfReport ?? {
      ...reportFromRows({ handle }, extra),
      contests: [],
    };
    return {
      ...base,
      rows: cfReport ? [...cfReport.rows, ...extra] : base.rows,
      key: platforms
        .filter((p) => !p.error)
        .map((p) => p.platform.slice(0, 2) + ":" + p.handle.toLowerCase())
        .join("|"),
      platforms,
    };
  }
  @Post("handles") async start(
    @Req() req: IncomingMessage,
    @Body() body: unknown,
  ) {
    const u = await owner(req),
      args = selection.safeParse(body);
    if (!args.success)
      throw new BadRequestException(
        "Choose a valid handle and verification method",
      );
    let problemKey = "";
    if (args.data.method === "ce") {
      const pool = archiveSnapshot.problems.filter(
        (p) => p.phase === "FINISHED",
      );
      problemKey = pool[randomInt(pool.length)].key;
    }
    const challenge = {
      ...args.data,
      nonce: "prereq-" + randomBytes(9).toString("hex"),
      issued: Date.now(),
      key: problemKey,
    };
    await (
      await database()
    ).query(
      "UPDATE \"User\" SET settings=jsonb_set(settings,'{challenge}',$2::jsonb) WHERE id=$1",
      [u.id, JSON.stringify(challenge)],
    );
    return {
      instruction:
        challenge.method === "name"
          ? "Temporarily set your Codeforces First Name to " +
            challenge.nonce +
            " and verify within 10 minutes."
          : "Submit a compilation error to finished Codeforces problem " +
            problemKey +
            " within 5 minutes, then verify.",
    };
  }
  @Post("handles/verify") async verify(@Req() req: IncomingMessage) {
    const u = await owner(req),
      args = challenges.safeParse(u.settings);
    if (!args.success)
      throw new BadRequestException("Start a new verification");
    const c = args.data.challenge;
    if (Date.now() - c.issued >= 600000)
      throw new BadRequestException("Verification expired");
    const ok =
      c.method === "name"
        ? (
            await cfCall(
              "user.info",
              { handles: c.handle },
              z.array(
                z.object({
                  handle: z.string(),
                  firstName: z.string().optional(),
                }),
              ),
            )
          ).some(
            (p) =>
              p.handle.toLowerCase() === c.handle.toLowerCase() &&
              p.firstName === c.nonce,
          )
        : (await cfStatus(c.handle, 1, 50)).some(
            (s) =>
              s.author.members.length === 1 &&
              s.author.members[0].handle.toLowerCase() ===
                c.handle.toLowerCase() &&
              s.author.participantType === "PRACTICE" &&
              s.creationTimeSeconds * 1000 >= c.issued &&
              s.creationTimeSeconds * 1000 <= c.issued + 300000 &&
              s.verdict === "COMPILATION_ERROR" &&
              key(s.problem) === c.key,
          );
    if (!ok) throw new ForbiddenException("Ownership proof was not found");
    await (
      await database()
    ).transaction(async (tx) => {
      const consumed = await tx.query(
        "UPDATE \"User\" SET settings=settings-'challenge' WHERE id=$1 AND settings->'challenge'->>'nonce'=$2 RETURNING id",
        [u.id, c.nonce],
      );
      if (!consumed.length || Date.now() - c.issued >= 600000)
        throw new BadRequestException("Verification expired or consumed");
      const inserted = await tx.query(
        'INSERT INTO "Handle" (platform,handle,"userId","verifiedAt") VALUES (\'codeforces\',$1,$2,now()) ON CONFLICT(platform,handle) DO UPDATE SET "verifiedAt"=now() WHERE "Handle"."userId"=$2 RETURNING handle',
        [c.handle.toLowerCase(), u.id],
      );
      if (!inserted.length)
        throw new ConflictException("Handle already connected");
    });
    return { verified: true };
  }
  @Post("sync") async sync(@Req() req: IncomingMessage) {
    const u = await owner(req),
      db = await database();
    const started = new Date();
    const handles = await db.query<{
      handle: string;
      lastSyncedAt: Date | null;
    }>(
      'SELECT handle,"lastSyncedAt" FROM "Handle" WHERE "userId"=$1 AND "verifiedAt" IS NOT NULL',
      [u.id],
    );
    if (!handles.length)
      throw new ForbiddenException("Verify a handle before syncing");
    const rows: PracticeRow[] = [];
    const [pending] = await db.query<{ n: number }>(
      "SELECT count(*)::int AS n FROM \"Submission\" WHERE \"userId\"=$1 AND platform=$2 AND details->>'contest_phase' <> 'FINISHED'",
      [u.id, "codeforces"],
    );
    for (const { handle, lastSyncedAt } of handles) {
      const since =
        pending.n || !lastSyncedAt
          ? 0
          : new Date(lastSyncedAt).getTime() / 1000 - 300;
      for (const row of await loadRows(handle, cfCall, since)) rows.push(row);
    }
    return saveRows(u, rows, "verified sync", started);
  }
  @Get("calendar") async calendar() {
    const contests = await cfCall(
      "contest.list",
      { gym: "false" },
      z.array(contest),
    );
    return contests
      .filter((c) => c.phase === "BEFORE")
      .sort((a, b) => a.startTimeSeconds - b.startTimeSeconds)
      .map((c) => ({
        name: c.name,
        start: c.startTimeSeconds,
        url: "https://codeforces.com/contest/" + c.id,
      }));
  }
}
