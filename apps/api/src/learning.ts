import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Post,
  Req,
} from "@nestjs/common";
import { database } from "@prereq/db";
import {
  archiveSnapshot,
  effectiveness,
  order,
  trainingStats,
} from "@prereq/engine";
import { conceptGraph } from "./concepts";
import { owner, accountReport, revisePath } from "./accounts";
import type { IncomingMessage } from "node:http";
import { z } from "zod";

async function context(req: IncomingMessage) {
  const db = await database(),
    user = await owner(req),
    r = await accountReport(db, user);
  if (r.liveLocked)
    throw new ForbiddenException(
      "Contest in progress: analysis resumes after it ends.",
    );
  return { db, user, r };
}
@Controller()
export class LearningController {
  @Get("concepts") async graph() {
    return conceptGraph(await database());
  }
  @Get("graph") async edges() {
    return (await this.graph()).map((c) => ({ id: c.id, parents: c.requires }));
  }
  @Get("concepts/:id") async concept(@Param("id") id: string) {
    const c = (await this.graph()).find((c) => c.id === id);
    if (!c) throw new BadRequestException("Unknown concept");
    return c;
  }
  @Get("path") async path(@Req() req: IncomingMessage) {
    const { r } = await context(req);
    return {
      goal: r.goal,
      focus: r.focus,
      stages: r.plan,
      version: r.revisions,
    };
  }
  @Get("mastery") async mastery(@Req() req: IncomingMessage) {
    return (await context(req)).r.concepts;
  }
  @Get("diagnosis/:id") async diagnosis(
    @Req() req: IncomingMessage,
    @Param("id") id: string,
  ) {
    const { r } = await context(req),
      node = await this.concept(id);
    return {
      target: id,
      hypotheses: [...node.requires, id]
        .map((key) => {
          const c = r.concepts.find((c) => c.id === key)!;
          return {
            id: key,
            kind: key === id ? "concept" : "prerequisite",
            finding:
              c.status === "Weak"
                ? "supported gap"
                : c.status === "Mastered"
                  ? "ruled out"
                  : c.status === "Unknown"
                    ? "insufficient data"
                    : "suspected",
            upper: c.high,
            lower: c.low,
            n: c.episodes,
            evidence: r.episodes
              .filter((e) => e.topic === key)
              .slice(-8)
              .map((e) => e.id),
          };
        })
        .sort((a, b) => a.upper - b.upper),
    };
  }
  @Get("activity/heatmap") async heatmap(@Req() req: IncomingMessage) {
    const { r } = await context(req);
    return trainingStats(r);
  }
  @Get("profile/breakdown") async breakdown(@Req() req: IncomingMessage) {
    const { r } = await context(req);
    const groups = new Map<string, typeof r.episodes>();
    for (const e of r.episodes) {
      const key =
        e.topic +
        " / " +
        (e.rating === null ? "unrated" : Math.floor(e.rating / 200) * 200) +
        " / " +
        e.context;
      const batch = groups.get(key) ?? [];
      batch.push(e);
      groups.set(key, batch);
    }
    return [...groups].map(([group, rows]) => {
      const resolved = rows.filter((e) => e.state !== "open"),
        times = rows
          .flatMap((e) => (e.seconds === null ? [] : [e.seconds]))
          .sort((a, b) => a - b);
      return {
        group,
        n: rows.length,
        resolved: resolved.length,
        solved: rows.filter((e) => e.state === "solved").length,
        abandoned: rows.filter((e) => e.state === "abandoned").length,
        retries: rows.reduce((n, e) => n + e.attempts - 1, 0),
        medianSeconds: times.length
          ? (times[Math.floor(times.length / 2)] +
              times[Math.floor((times.length - 1) / 2)]) /
            2
          : null,
      };
    });
  }
  @Post("episodes/self-report") async assistance(
    @Req() req: IncomingMessage,
    @Body() body: unknown,
  ) {
    const { db, user, r } = await context(req),
      input = z
        .object({
          id: z.string().max(1024),
          assistance: z.enum(["solo", "hint", "editorial"]),
        })
        .safeParse(body);
    if (!input.success)
      throw new BadRequestException("Invalid assistance report");
    const e = r.episodes.find(
      (e) => e.id === input.data.id && e.state === "solved",
    );
    if (!e) throw new BadRequestException("Choose a solved episode");
    await db.transaction(async (tx) => {
      await tx.query('SELECT id FROM "User" WHERE id=$1 FOR UPDATE', [user.id]);
      await tx.query(
        'UPDATE "Submission" SET details=jsonb_set(details,\'{assistance}\',to_jsonb($1::text)) WHERE "userId"=$2 AND platform=$3 AND "problemKey"=$4 AND "createdAt"=$5::timestamptz AND verdict=\'AC\'',
        [input.data.assistance, user.id, e.platform, e.key, e.last],
      );
      await revisePath(tx, user, "solve assistance updated");
    });
    return { saved: true };
  }
  @Get("evaluation/summary") async evaluation(@Req() req: IncomingMessage) {
    const { db, user, r } = await context(req);
    const [version] = await db.query<{
      goal: string;
      createdAt: Date;
      stages: { plan: string[] };
    }>(
      'SELECT goal,stages,"createdAt" FROM "PathVersion" WHERE "userId"=$1 ORDER BY version LIMIT 1',
      [user.id],
    );
    return version
      ? effectiveness(
          r.episodes,
          new Date(version.createdAt).toISOString(),
          version.stages.plan ?? order(version.goal),
        )
      : { reason: "No path has been recorded yet" };
  }
  @Get("catalogue/status") catalogue() {
    return {
      snapshot: archiveSnapshot.snapshot,
      offlineProblems: archiveSnapshot.problems.length,
    };
  }
}
