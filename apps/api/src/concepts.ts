import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Post,
  Req,
} from "@nestjs/common";
import { database, type Connection } from "@prereq/db";
import { order } from "@prereq/engine";
import { graphNode } from "@prereq/shared";
import type { IncomingMessage } from "node:http";
import { owner } from "./accounts";
/** Read the persisted graph in a single statement for a consistent view of its edges. */
export async function conceptGraph(db: Connection) {
  const rows = await db.query(
    'SELECT c.id,c.core,c.category AS "group",c.tags,ARRAY(SELECT e."parentId" FROM "ConceptEdge" e WHERE e."childId"=c.id ORDER BY e."parentId") AS requires FROM "Concept" c ORDER BY c.id',
  );
  return graphNode.array().parse(rows);
}
@Controller("admin")
export class GraphAdmin {
  @Post("concepts") async update(
    @Req() req: IncomingMessage,
    @Body() input: unknown,
  ) {
    const u = await owner(req);
    if (
      typeof u.settings !== "object" ||
      !u.settings ||
      !("role" in u.settings) ||
      u.settings.role !== "admin"
    )
      throw new ForbiddenException("Administrator access required");
    const parsed = graphNode.safeParse(input);
    if (!parsed.success)
      throw new BadRequestException("Invalid concept fields");
    const node = parsed.data;
    const db = await database();
    await db.transaction(async (tx) => {
      await tx.query('LOCK TABLE "Concept" IN SHARE ROW EXCLUSIVE MODE');
      const graph = await conceptGraph(tx);
      const next = [...graph.filter((c) => c.id !== node.id), node];
      try {
        order(node.id, next);
      } catch {
        throw new BadRequestException("Unknown prerequisite or cycle");
      }
      await tx.query(
        'INSERT INTO "Concept" (id,core,category,tags) VALUES ($1,$2::int,$3,ARRAY(SELECT jsonb_array_elements_text($4::jsonb))) ON CONFLICT(id) DO UPDATE SET core=excluded.core,category=excluded.category,tags=excluded.tags',
        [node.id, String(node.core), node.group, JSON.stringify(node.tags)],
      );
      await tx.query('DELETE FROM "ConceptEdge" WHERE "childId"=$1', [node.id]);
      await tx.query(
        'INSERT INTO "ConceptEdge" ("parentId","childId",strength) SELECT DISTINCT p,$1,0.8 FROM jsonb_array_elements_text($2::jsonb) AS p',
        [node.id, JSON.stringify(node.requires)],
      );
    });
    return { saved: node.id };
  }
}
