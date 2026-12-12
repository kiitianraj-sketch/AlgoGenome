import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  Post,
  Put,
  Query,
  Req,
} from "@nestjs/common";
import type { IncomingMessage } from "node:http";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { database } from "@prereq/db";
import {
  archiveSnapshot,
  cards,
  csvRows,
  problemLink,
  trainingStats,
  type ArchiveProblem,
} from "@prereq/engine";
import { conceptGraph } from "./concepts";
import { owner, accountReport } from "./accounts";
import { readSnapshot } from "./codeforces";

async function catalogue(): Promise<ArchiveProblem[]> {
  let latest;
  try {
    latest = await readSnapshot();
  } catch {
    return archiveSnapshot.problems;
  }
  const phases = new Map(latest.contests.map((c) => [c.id, c.phase]));
  return latest.problems.flatMap((p) =>
    !p.contestId || !p.rating || phases.get(p.contestId) !== "FINISHED"
      ? []
      : [
          {
            key: String(p.contestId) + p.index,
            contestId: p.contestId,
            index: p.index,
            name: p.name,
            rating: p.rating,
            tags: p.tags,
            phase: "FINISHED",
            url:
              "https://codeforces.com/problemset/problem/" +
              p.contestId +
              "/" +
              p.index,
          },
        ],
  );
}
async function data(req: IncomingMessage) {
  const u = await owner(req),
    db = await database(),
    profile = await accountReport(db, u);
  if (profile.liveLocked)
    throw new ForbiddenException(
      "Contest in progress: analysis resumes after it ends.",
    );
  const problems = await catalogue(),
    reveal = new Set(
      (
        await db.query<{ problemKey: string }>(
          'SELECT "problemKey" FROM "Reveal" WHERE "userId"=$1',
          [u.id],
        )
      ).map((r) => r.problemKey),
    );
  return { u, db, profile, problems, reveal, nodes: await conceptGraph(db) };
}
function requireKey(all: ArchiveProblem[], key: string) {
  if (!all.some((p) => p.key === key && p.phase === "FINISHED"))
    throw new NotFoundException("Problem absent from the finished catalogue");
  return key;
}
function link(text: unknown) {
  if (typeof text !== "string")
    throw new BadRequestException("Expected problem link");
  try {
    return problemLink(text);
  } catch {
    throw new BadRequestException("Invalid problem link");
  }
}
@Controller()
export class TrackerController {
  @Get("recommendations") async recommendations(@Req() req: IncomingMessage) {
    const d = await data(req);
    return cards(
      d.profile,
      d.problems,
      d.reveal,
      d.profile.focus ?? undefined,
      d.nodes,
    )
      .filter((c) => !c.solved && c.probability >= 0.3 && c.probability < 0.8)
      .sort(
        (a, b) =>
          Math.abs(0.67 - a.probability) - Math.abs(0.67 - b.probability),
      )
      .slice(0, 5);
  }
  @Get("ladders/:concept") async ladders(
    @Req() req: IncomingMessage,
    @Param("concept") concept: string,
    @Query("band") band?: string,
  ) {
    const d = await data(req);
    return cards(d.profile, d.problems, d.reveal, concept, d.nodes)
      .filter(
        (c) =>
          !c.solved &&
          (!band ||
            (c.rating >= Number(band) && c.rating < Number(band) + 200)),
      )
      .sort((a, b) => b.probability - a.probability)
      .slice(0, 50);
  }
  @Post("problems/:key/reveal") async reveal(
    @Req() req: IncomingMessage,
    @Param("key") key: string,
  ) {
    const d = await data(req);
    requireKey(d.problems, key);
    await d.db.query(
      'INSERT INTO "Reveal" ("userId","problemKey") VALUES ($1,$2) ON CONFLICT DO NOTHING',
      [d.u.id, key],
    );
    return { revealed: true };
  }
  @Get("problems/:key") async card(
    @Req() req: IncomingMessage,
    @Param("key") key: string,
  ) {
    const d = await data(req);
    requireKey(d.problems, key);
    return cards(
      d.profile,
      d.problems.filter((p) => p.key === key),
      d.reveal,
      undefined,
      d.nodes,
    )[0];
  }
  @Get("notes/:key") async note(
    @Req() req: IncomingMessage,
    @Param("key") key: string,
  ) {
    const u = await owner(req);
    const [n] = await (
      await database()
    ).query<{ body: string }>(
      'SELECT body FROM "ProblemNote" WHERE "userId"=$1 AND "problemKey"=$2',
      [u.id, key],
    );
    return { body: n?.body ?? "" };
  }
  @Put("notes/:key") async write(
    @Req() req: IncomingMessage,
    @Param("key") key: string,
    @Body() body: unknown,
  ) {
    const d = await data(req);
    requireKey(d.problems, key);
    const value = z.object({ body: z.string().max(10000) }).safeParse(body);
    if (!value.success)
      throw new BadRequestException("Note must be at most 10,000 characters");
    await d.db.query(
      'INSERT INTO "ProblemNote" ("userId","problemKey",body,"updatedAt") VALUES ($1,$2,$3,now()) ON CONFLICT("userId","problemKey") DO UPDATE SET body=excluded.body,"updatedAt"=now()',
      [d.u.id, key, value.data.body],
    );
    return { saved: true };
  }
  @Post("upsolve") async add(
    @Req() req: IncomingMessage,
    @Body("url") url: unknown,
  ) {
    const d = await data(req),
      k = requireKey(d.problems, link(url));
    await d.db.query(
      'INSERT INTO "UpsolveItem" ("userId","problemKey",source,status) VALUES ($1,$2,\'manual_link\',\'todo\') ON CONFLICT DO NOTHING',
      [d.u.id, k],
    );
    return { key: k };
  }
  @Get("upsolve") async upsolve(@Req() req: IncomingMessage) {
    const d = await data(req),
      recorded = await d.db.query<{ problemKey: string }>(
        'SELECT "problemKey" FROM "UpsolveItem" WHERE "userId"=$1',
        [d.u.id],
      );
    const wanted = new Set(recorded.map((r) => r.problemKey));
    const contestAttempts = d.profile.episodes.filter(
      (e) => e.platform === "codeforces" && e.context === "contest",
    );
    for (const id of new Set(
      contestAttempts.map((e) => e.key.match(/^\d+/)?.[0]),
    )) {
      const set = d.problems
        .filter((p) => String(p.contestId) === id)
        .sort((a, b) => a.index.localeCompare(b.index));
      const last = set.reduce(
        (n, p, i) =>
          contestAttempts.some((e) => e.key === p.key && e.state === "solved")
            ? i
            : n,
        -1,
      );
      set.slice(0, last + 2).forEach((p) => wanted.add(p.key));
    }
    return cards(
      d.profile,
      d.problems.filter((p) => wanted.has(p.key)),
      d.reveal,
      undefined,
      d.nodes,
    ).filter((p) => !p.solved);
  }
  @Post("sheets/import") async sheet(
    @Req() req: IncomingMessage,
    @Body() body: unknown,
  ) {
    const d = await data(req);
    const input = z
      .object({
        name: z.string().trim().min(1).max(80),
        links: z.string().max(100000),
      })
      .safeParse(body);
    if (!input.success)
      throw new BadRequestException("Provide a sheet name and up to 500 links");
    let cells: string[];
    try {
      cells = csvRows(input.data.links)
        .flat()
        .filter((x) => x.toLowerCase() !== "url");
    } catch {
      throw new BadRequestException("Invalid CSV");
    }
    if (!cells.length || cells.length > 500)
      throw new BadRequestException("Provide 1–500 links");
    const items = [
        ...new Set(cells.map((x) => requireKey(d.problems, link(x)))),
      ],
      id = randomUUID();
    await d.db.query(
      'INSERT INTO "Sheet" (id,"userId",name,items) VALUES ($1,$2,$3,$4::jsonb)',
      [id, d.u.id, input.data.name, JSON.stringify(items)],
    );
    return { id, count: items.length };
  }
  @Get("sheets") async sheets(@Req() req: IncomingMessage) {
    const d = await data(req);
    return d.db.query(
      'SELECT id,name,jsonb_array_length(items) AS count FROM "Sheet" WHERE "userId"=$1 ORDER BY name,id',
      [d.u.id],
    );
  }
  @Get("sheets/:id") async sheetDetail(
    @Req() req: IncomingMessage,
    @Param("id") id: string,
  ) {
    const d = await data(req);
    const [s] = await d.db.query<{ name: string; items: string[] }>(
      'SELECT name,items FROM "Sheet" WHERE id=$1 AND "userId"=$2',
      [id, d.u.id],
    );
    if (!s) throw new NotFoundException();
    const byKey = new Map(d.problems.map((p) => [p.key, p]));
    return {
      name: s.name,
      problems: cards(
        d.profile,
        s.items.flatMap((k) => (byKey.has(k) ? [byKey.get(k)!] : [])),
        d.reveal,
        undefined,
        d.nodes,
      ),
    };
  }
  @Delete("sheets/:id") async remove(
    @Req() req: IncomingMessage,
    @Param("id") id: string,
  ) {
    const u = await owner(req);
    await (
      await database()
    ).query('DELETE FROM "Sheet" WHERE id=$1 AND "userId"=$2', [id, u.id]);
    return { deleted: true };
  }
  @Get("analytics/training") async analytics(@Req() req: IncomingMessage) {
    const d = await data(req);
    return trainingStats(d.profile);
  }
}
