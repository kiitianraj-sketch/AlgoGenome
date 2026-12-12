import {
  BadRequestException,
  NotFoundException,
  Param,
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpException,
  Post,
  Req,
  Res,
  UnauthorizedException,
  ServiceUnavailableException,
} from "@nestjs/common";
import {
  createHash,
  randomBytes,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";
import * as crypto from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import {
  credentials,
  registration,
  uploadSchema,
  practiceRow,
  privateProfileSchema,
  pathVersion,
  type PracticeRow,
} from "@prereq/shared";
import { database, type Connection } from "@prereq/db";
import { fitHistory, parseHistory, submissionKey, order } from "@prereq/engine";
import { z } from "zod";

import { conceptGraph } from "./concepts";
type Argon = (
  algorithm: "argon2id",
  options: {
    message: string;
    nonce: Buffer;
    memory: number;
    passes: number;
    parallelism: number;
    tagLength: number;
  },
  cb: (err: Error | null, key: Buffer) => void,
) => void;
const hash = (value: string) =>
  createHash("sha256").update(value).digest("hex");
function derive(password: string, salt: string) {
  const argon = (crypto as unknown as { argon2?: Argon }).argon2;
  if (!argon)
    throw new ServiceUnavailableException(
      "Password authentication requires Node 24.7 or later",
    );
  return new Promise<Buffer>((resolve, reject) =>
    argon(
      "argon2id",
      {
        message: password,
        nonce: Buffer.from(salt, "hex"),
        memory: 19456,
        passes: 2,
        parallelism: 1,
        tagLength: 32,
      },
      (err, b) => (err ? reject(err) : resolve(b)),
    ),
  );
}
function checked<T>(schema: z.ZodType<T>, body: unknown) {
  const parsed = schema.safeParse(body);
  if (!parsed.success)
    throw new BadRequestException(
      parsed.error.issues.map((i) => i.path.join(".") + " " + i.message),
    );
  return parsed.data;
}
const attempts = new Map<string, { until: number; count: number }>();
/** Enforce same-origin writes and bound expensive account operations before hashing or fitting. */
export function requestGuard(
  req: IncomingMessage,
  res: ServerResponse,
  next: () => void,
) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "same-origin");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Cache-Control", "no-store");
  if (["GET", "HEAD", "OPTIONS"].includes(req.method ?? "GET")) return next();
  const origin = process.env.APP_ORIGIN || "http://localhost:3000";
  if (
    req.headers.origin !== origin ||
    req.headers["x-prereq-request"] !== "1"
  ) {
    res.writeHead(403, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ message: "Origin or request header rejected" }));
    return;
  }
  const now = Date.now();
  for (const [k, v] of attempts) if (v.until <= now) attempts.delete(k);
  const key =
    req.socket.remoteAddress +
    "|" +
    (req.url?.includes("/auth/") ? "auth" : "write");
  const rate = attempts.get(key) ?? { until: now + 60000, count: 0 };
  attempts.set(key, rate);
  if (++rate.count > (key.endsWith("|auth") ? 20 : 60)) {
    res.writeHead(429, {
      "Content-Type": "application/json",
      "Retry-After": "60",
    });
    res.end(
      JSON.stringify({ message: "Too many requests. Retry in a minute." }),
    );
    return;
  }
  next();
}
function cookie(res: ServerResponse, token: string, age: number) {
  res.setHeader(
    "Set-Cookie",
    "prereq_session=" +
      token +
      "; Path=/; HttpOnly; SameSite=Strict; Max-Age=" +
      age +
      (process.env.NODE_ENV === "production" ? "; Secure" : ""),
  );
}
function digest(req: IncomingMessage) {
  const token = /(?:^|;\s*)prereq_session=([a-f0-9]{64})(?:;|$)/.exec(
    req.headers.cookie ?? "",
  )?.[1];
  if (!token) throw new UnauthorizedException("Sign in to your workspace");
  return hash(token);
}
type User = { id: string; email: string; settings: unknown };
/** Session lookup scopes every private query to its authenticated owner. */
export async function owner(req: IncomingMessage) {
  const db = await database();
  const [u] = await db.query<User>(
    'SELECT u.id,u.email,u.settings FROM "Session" s JOIN "User" u ON u.id=s."userId" WHERE digest=$1 AND s."expiresAt">now()',
    [digest(req)],
  );
  if (!u) throw new UnauthorizedException("Session expired");
  return u;
}
async function issue(db: Connection, id: string) {
  const token = randomBytes(32).toString("hex");
  await db.query(
    'INSERT INTO "Session" (digest,"userId","expiresAt") VALUES ($1,$2,now()+interval \'7 days\')',
    [hash(token), id],
  );
  return token;
}
async function audit(
  db: Connection,
  id: string,
  action: string,
  info: object = {},
) {
  await db.query(
    'INSERT INTO "AuditLog" (id,"userId",action,details) VALUES ($1,$2,$3,$4::jsonb)',
    [randomUUID(), id, action, JSON.stringify(info)],
  );
}
async function history(db: Connection, userId: string) {
  return (
    await db.query<{ details: unknown }>(
      'SELECT details FROM "Submission" WHERE "userId"=$1 ORDER BY "createdAt","submissionId"',
      [userId],
    )
  ).map((r) => practiceRow.parse(r.details));
}
const settings = z.object({ goal: z.string().default("lis") });
export async function accountReport(db: Connection, u: User, at = new Date()) {
  const rows = await history(db, u.id);
  const goal = settings.parse(u.settings).goal;
  const fit = fitHistory(rows, goal, at, await conceptGraph(db));
  const [stale] = await db.query<{ n: number }>(
    'SELECT count(*)::int AS n FROM "Handle" WHERE "userId"=$1 AND "verifiedAt" IS NOT NULL AND ("lastSyncedAt" IS NULL OR "lastSyncedAt"<now()-interval \'15 minutes\')',
    [u.id],
  );
  if (stale.n) {
    fit.liveLocked = true;
    fit.concepts = [];
    fit.plan = [];
    fit.focus = null;
    fit.episodes = [];
    fit.open = 0;
  }
  const [ver] = await db.query<{ n: number }>(
    'SELECT count(*)::int AS n FROM "PathVersion" WHERE "userId"=$1',
    [u.id],
  );
  return privateProfileSchema.parse({
    ...fit,
    email: u.email,
    revisions: ver.n,
    snapshot:
      "history-" +
      hash(JSON.stringify([rows, goal, at.toISOString().slice(0, 10)])).slice(
        0,
        12,
      ),
  });
}
export async function revisePath(db: Connection, u: User, trigger: string) {
  const r = await accountReport(db, u);
  if (r.liveLocked) return;
  const [prev] = await db.query<{
    version: number;
    goal: string;
    stages: { plan: string[]; focus: string | null };
  }>(
    'SELECT version,goal,stages FROM "PathVersion" WHERE "userId"=$1 ORDER BY version DESC LIMIT 1',
    [u.id],
  );
  const stages = { plan: r.plan, focus: r.focus };
  if (
    prev &&
    prev.goal === r.goal &&
    prev.stages.focus === r.focus &&
    JSON.stringify(prev.stages.plan) === JSON.stringify(r.plan)
  )
    return;
  await db.query(
    'INSERT INTO "PathVersion" ("userId",version,goal,trigger,stages) VALUES ($1,$2::int,$3,$4,$5::jsonb)',
    [
      u.id,
      String((prev?.version ?? 0) + 1),
      r.goal,
      trigger,
      JSON.stringify(stages),
    ],
  );
}
/** Import a validated batch in one transaction, preserving the prior history on error. */
export async function saveRows(
  u: User,
  rows: PracticeRow[],
  trigger: string,
  syncedAt?: Date,
) {
  const db = await database();
  return db.transaction(async (tx) => {
    const [current] = await tx.query<User>(
      'SELECT id,email,settings FROM "User" WHERE id=$1 FOR UPDATE',
      [u.id],
    );
    if (!current) throw new UnauthorizedException();
    const unique = new Map(rows.map((r) => [hash(submissionKey(r)), r]));
    const batch = [...unique].map(([id, r]) => ({
      id,
      platform: r.platform,
      key: r.problem_key,
      at: r.submitted_at,
      participant: r.participant_type,
      verdict: r.verdict,
      details: r,
    }));
    if (trigger === "verified sync") {
      await tx.query(
        "UPDATE \"Submission\" s SET verdict=b.details->>'verdict',details=b.details || (CASE WHEN s.details ? 'assistance' THEN jsonb_build_object('assistance',s.details->'assistance') ELSE '{}'::jsonb END) FROM jsonb_to_recordset($2::jsonb) AS b(id text,platform text,details jsonb) WHERE s.\"userId\"=$1 AND s.platform=b.platform AND s.\"submissionId\"=b.id AND s.details IS DISTINCT FROM b.details",
        [u.id, JSON.stringify(batch)],
      );
    }
    const inserted = await tx.query<{ id: string }>(
      'INSERT INTO "Submission" ("userId",platform,"submissionId","problemKey","createdAt","participantType",verdict,details) SELECT $1,platform,id,key,at,participant,verdict,details FROM jsonb_to_recordset($2::jsonb) AS b(id text,platform text,key text,at timestamptz,participant text,verdict text,details jsonb) ON CONFLICT DO NOTHING RETURNING "submissionId" AS id',
      [u.id, JSON.stringify(batch)],
    );
    await audit(tx, u.id, trigger, {
      inserted: inserted.length,
      received: rows.length,
    });
    if (syncedAt)
      await tx.query(
        'UPDATE "Handle" SET "lastSyncedAt"=$2::timestamptz WHERE "userId"=$1',
        [u.id, syncedAt.toISOString()],
      );
    await revisePath(tx, current, trigger);
    return {
      inserted: inserted.length,
      duplicates: rows.length - inserted.length,
    };
  });
}
@Controller()
export class AccountController {
  @Post("auth/register") async register(
    @Body() body: unknown,
    @Res({ passthrough: true }) res: ServerResponse,
  ) {
    const { email, password } = checked(registration, body),
      id = randomUUID(),
      salt = randomBytes(16).toString("hex"),
      key = await derive(password, salt),
      db = await database();
    const token = await db.transaction(async (tx) => {
      const created = await tx.query(
        'INSERT INTO "User" (id,email,"passwordHash","attestationAcceptedAt") VALUES ($1,$2,$3,now()) ON CONFLICT(email) DO NOTHING RETURNING id',
        [id, email, salt + "." + key.toString("hex")],
      );
      if (!created.length) throw new ConflictException("Email unavailable");
      await audit(tx, id, "registration");
      return issue(tx, id);
    });
    cookie(res, token, 604800);
    return { email };
  }
  @Post("auth/login") async login(
    @Body() body: unknown,
    @Res({ passthrough: true }) res: ServerResponse,
  ) {
    const { email, password } = checked(credentials, body),
      db = await database();
    const [u] = await db.query<{ id: string; passwordHash: string }>(
      'SELECT id,"passwordHash" FROM "User" WHERE email=$1 AND NOT "isDemo"',
      [email],
    );
    const [salt, expected] = (u?.passwordHash ?? "").split(".");
    const key = await derive(password, salt || "00".repeat(16));
    if (!u || !expected || !timingSafeEqual(key, Buffer.from(expected, "hex")))
      throw new UnauthorizedException("Invalid credentials");
    cookie(res, await issue(db, u.id), 604800);
    return { email };
  }
  @Post("auth/logout") async logout(
    @Req() req: IncomingMessage,
    @Res({ passthrough: true }) res: ServerResponse,
  ) {
    const db = await database();
    await db.query('DELETE FROM "Session" WHERE digest=$1', [digest(req)]);
    cookie(res, "", 0);
    return { ok: true };
  }
  @Get("profile") async profile(@Req() req: IncomingMessage) {
    return accountReport(await database(), await owner(req));
  }
  @Post("imports") async ingest(
    @Req() req: IncomingMessage,
    @Body() body: unknown,
  ) {
    const u = await owner(req),
      payload = checked(uploadSchema, body);
    let rows: PracticeRow[];
    try {
      rows = parseHistory(payload.text, payload.format);
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : "Invalid history",
      );
    }
    return saveRows(
      u,
      rows.map((r) =>
        r.platform === "codeforces"
          ? { ...r, platform: "import-codeforces" }
          : r,
      ),
      "file import",
    );
  }
  @Post("path/goal") async goal(
    @Req() req: IncomingMessage,
    @Body() body: unknown,
  ) {
    const u = await owner(req),
      { goal } = checked(z.object({ goal: z.string().max(80) }).strict(), body);
    try {
      order(goal, await conceptGraph(await database()));
    } catch {
      throw new BadRequestException("Unknown goal concept");
    }
    const db = await database();
    await db.transaction(async (tx) => {
      const [updated] = await tx.query<User>(
        "UPDATE \"User\" SET settings=jsonb_set(settings,'{goal}',to_jsonb($2::text)) WHERE id=$1 RETURNING id,email,settings",
        [u.id, goal],
      );
      await revisePath(tx, updated, "goal changed");
      await audit(tx, u.id, "goal changed", { goal });
    });
    return { goal };
  }
  @Get("path/versions") async versions(@Req() req: IncomingMessage) {
    const u = await owner(req),
      db = await database();
    if ((await accountReport(db, u)).liveLocked)
      throw new ForbiddenException(
        "Contest in progress: analysis resumes after it ends.",
      );
    const rows = pathVersion
      .array()
      .parse(
        await db.query(
          'SELECT version,goal,trigger,stages,"createdAt" FROM "PathVersion" WHERE "userId"=$1 ORDER BY version DESC',
          [u.id],
        ),
      );
    return rows.map((row, i) => {
      const previous = rows[i + 1],
        prior = previous?.stages.plan ?? [];
      return {
        ...row,
        previousGoal: previous?.goal ?? null,
        previousFocus: previous?.stages.focus ?? null,
        added: row.stages.plan.filter((id) => !prior.includes(id)),
        removed: prior.filter((id) => !row.stages.plan.includes(id)),
      };
    });
  }
  @Get("path/versions/:version/diff") async diff(
    @Req() req: IncomingMessage,
    @Param("version") version: string,
  ) {
    const row = (await this.versions(req)).find(
      (r) => String(r.version) === version,
    );
    if (!row) throw new NotFoundException("Path version not found");
    return row;
  }
  @Get("me/export") async exportData(@Req() req: IncomingMessage) {
    const u = await owner(req),
      db = await database();
    await audit(db, u.id, "data export");
    return {
      schema: 1,
      email: u.email,
      settings: settings.parse(u.settings),
      handles: await db.query(
        'SELECT platform,handle,"verifiedAt","lastSyncedAt" FROM "Handle" WHERE "userId"=$1',
        [u.id],
      ),
      upsolves: await db.query(
        'SELECT "problemKey",source,status FROM "UpsolveItem" WHERE "userId"=$1',
        [u.id],
      ),
      reveals: await db.query(
        'SELECT "problemKey","revealedAt" FROM "Reveal" WHERE "userId"=$1',
        [u.id],
      ),
      versions: await db.query(
        'SELECT version,goal,trigger,stages,"createdAt" FROM "PathVersion" WHERE "userId"=$1',
        [u.id],
      ),
      audit: await db.query(
        'SELECT action,at,details FROM "AuditLog" WHERE "userId"=$1',
        [u.id],
      ),
      submissions: await history(db, u.id),
      notes: await db.query(
        'SELECT "problemKey",body FROM "ProblemNote" WHERE "userId"=$1',
        [u.id],
      ),
      sheets: await db.query(
        'SELECT name,items FROM "Sheet" WHERE "userId"=$1',
        [u.id],
      ),
    };
  }
  @Delete("me") async remove(
    @Req() req: IncomingMessage,
    @Body() body: unknown,
    @Res({ passthrough: true }) res: ServerResponse,
  ) {
    const u = await owner(req);
    checked(z.object({ confirm: z.literal("DELETE") }), body);
    await (await database()).query('DELETE FROM "User" WHERE id=$1', [u.id]);
    cookie(res, "", 0);
    return { deleted: true };
  }
  @Get("health/db") async dbHealth() {
    try {
      const [row] = await (
        await database()
      ).query<{ concepts: number }>(
        'SELECT COUNT(*)::int AS concepts FROM "Concept"',
      );
      return { status: "ready", ...row };
    } catch {
      throw new HttpException("Database unavailable", 503);
    }
  }
}
