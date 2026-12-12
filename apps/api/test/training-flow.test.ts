import request from "supertest";
import { it, expect, vi } from "vitest";
import { createApp } from "../src/app";
it("verifies a name token once, locks a live contestant and unlocks after a finished-contest resync", async () => {
  const app = await createApp();
  await app.init();
  const h = { Origin: "http://localhost:3000", "X-Prereq-Request": "1" },
    a = request.agent(app.getHttpServer());
  let phase = "CODING",
    token = "";
  const api = vi
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (input) => {
      const url = new URL(String(input));
      expect(url.hostname).toBe("codeforces.com");
      const contest = {
        id: 4,
        name: "Fixture round",
        phase,
        startTimeSeconds: 1700000000,
        durationSeconds: 7200,
      };
      const s = {
        id: 1,
        creationTimeSeconds: 1700001000,
        relativeTimeSeconds: 1000,
        verdict: "OK",
        author: {
          participantType: "CONTESTANT",
          members: [{ handle: "fixture_user" }],
        },
        problem: {
          contestId: 4,
          index: "A",
          name: "Watermelon",
          rating: 800,
          tags: ["math"],
        },
      };
      return Response.json({
        status: "OK",
        result: url.pathname.endsWith("user.info")
          ? [{ handle: "fixture_user", firstName: token }]
          : url.pathname.endsWith("contest.list")
            ? [contest]
            : [
                {
                  ...s,
                  author: {
                    ...s.author,
                    members: [{ handle: "teammate" }, ...s.author.members],
                  },
                },
                ...(phase === "FINISHED" ? [{ ...s, id: 2 }] : []),
              ],
      });
    });
  try {
    await a
      .post("/api/auth/register")
      .set(h)
      .send({
        email: "fixture@example.test",
        password: "sample passphrase123",
        attest: true,
      })
      .expect(201);
    const start = await a
      .post("/api/handles")
      .set(h)
      .send({ handle: "fixture_user", method: "name" })
      .expect(201);
    token = start.body.instruction.match(/prereq-[a-f0-9]+/)[0];
    await a.post("/api/handles/verify").set(h).send({}).expect(201);
    await a.post("/api/handles/verify").set(h).send({}).expect(400);
    await a.post("/api/sync").set(h).send({}).expect(201);
    expect((await a.get("/api/profile")).body.liveLocked).toBe(true);
    await a.get("/api/recommendations").expect(403);
    phase = "FINISHED";
    await a.post("/api/sync").set(h).send({}).expect(201);
    const profile = (await a.get("/api/profile")).body;
    expect(profile.liveLocked).toBe(false);
    expect(profile.accepted).toBe(2);
    expect(profile.episodes).toHaveLength(1);
    expect((await a.get("/api/problems/4A")).body.solved).toBe(true);
  } finally {
    api.mockRestore();
    await app.close();
  }
}, 40000);
it("withholds spoilers on every problem card and keeps sheets and notes private", async () => {
  const app = await createApp();
  await app.init();
  try {
    const h = { Origin: "http://localhost:3000", "X-Prereq-Request": "1" },
      a = request.agent(app.getHttpServer()),
      b = request.agent(app.getHttpServer());
    for (const [agent, email] of [
      [a, "sheet-a@example.test"],
      [b, "sheet-b@example.test"],
    ] as const)
      await agent
        .post("/api/auth/register")
        .set(h)
        .send({ email, password: "sample passphrase123", attest: true })
        .expect(201);
    const url = "https://codeforces.com/problemset/problem/474/B";
    const s = await a
      .post("/api/sheets/import")
      .set(h)
      .send({ name: "Archive", links: url })
      .expect(201);
    const path = "/api/sheets/" + s.body.id;
    expect((await a.get(path)).body.problems[0]).not.toHaveProperty("tags");
    await b.get(path).expect(404);
    await a.post("/api/problems/474B/reveal").set(h).send({}).expect(201);
    expect((await a.get(path)).body.problems[0].tags).toContain(
      "binary search",
    );
    await a
      .put("/api/notes/474B")
      .set(h)
      .send({ body: "my study note" })
      .expect(200);
    expect((await b.get("/api/notes/474B")).body.body).toBe("");
    await a.post("/api/upsolve").set(h).send({ url }).expect(201);
    expect((await a.get("/api/upsolve")).body[0].key).toBe("474B");
    await a
      .post("/api/upsolve")
      .set(h)
      .send({ url: "https://codeforces.com.example/problemset/problem/474/B" })
      .expect(400);
  } finally {
    await app.close();
  }
}, 30000);
import { database } from "@prereq/db";
it("accepts a recent individual compilation-error proof only for the assigned finished problem", async () => {
  const app = await createApp();
  await app.init();
  const a = request.agent(app.getHttpServer()),
    h = { Origin: "http://localhost:3000", "X-Prereq-Request": "1" };
  let expected = { contestId: 0, index: "A" },
    verdict = "WRONG_ANSWER";
  const api = vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
    Response.json({
      status: "OK",
      result: [
        {
          id: 999,
          creationTimeSeconds: Math.floor(Date.now() / 1000),
          verdict,
          problem: { ...expected, name: "Fixture", tags: [] },
          author: {
            participantType: "PRACTICE",
            members: [{ handle: "ce_fixture" }],
          },
        },
      ],
    }),
  );
  try {
    await a
      .post("/api/auth/register")
      .set(h)
      .send({
        email: "ce@example.test",
        password: "sample passphrase123",
        attest: true,
      })
      .expect(201);
    const start = await a
      .post("/api/handles")
      .set(h)
      .send({ handle: "ce_fixture", method: "ce" })
      .expect(201);
    const match = start.body.instruction.match(/problem (\d+)([A-Z]\d?)/);
    expect(match).toBeTruthy();
    expected = { contestId: Number(match[1]), index: match[2] };
    await a.post("/api/handles/verify").set(h).send({}).expect(403);
    verdict = "COMPILATION_ERROR";
    await a.post("/api/handles/verify").set(h).send({}).expect(201);
    await a.post("/api/handles/verify").set(h).send({}).expect(400);
    await a
      .post("/api/handles")
      .set(h)
      .send({ handle: "ce_fixture", method: "name" })
      .expect(201);
    await (
      await database()
    ).query(
      `UPDATE "User" SET settings=jsonb_set(settings,'{challenge,issued}','0'::jsonb) WHERE email=$1`,
      ["ce@example.test"],
    );
    await a.post("/api/handles/verify").set(h).send({}).expect(400);
  } finally {
    api.mockRestore();
    await app.close();
  }
}, 30000);
it("rejects a cyclic admin edit atomically and makes a valid graph edit visible to personal paths", async () => {
  const app = await createApp();
  await app.init();
  const a = request.agent(app.getHttpServer()),
    h = { Origin: "http://localhost:3000", "X-Prereq-Request": "1" };
  try {
    await a
      .post("/api/auth/register")
      .set(h)
      .send({
        email: "graph@example.test",
        password: "sample passphrase123",
        attest: true,
      })
      .expect(201);
    const topic = {
      id: "training-test",
      group: "Testing",
      core: 1400,
      tags: ["testing"],
      requires: ["sorting"],
    };
    await a.post("/api/admin/concepts").set(h).send(topic).expect(403);
    await (
      await database()
    ).query(
      `UPDATE "User" SET settings=jsonb_set(settings,'{role}','"admin"'::jsonb) WHERE email=$1`,
      ["graph@example.test"],
    );
    await a.post("/api/admin/concepts").set(h).send(topic).expect(201);
    await a
      .post("/api/admin/concepts")
      .set(h)
      .send({ ...topic, requires: [topic.id] })
      .expect(400);
    expect(
      (await a.get("/api/concepts/training-test").expect(200)).body.requires,
    ).toEqual(["sorting"]);
    await a.post("/api/path/goal").set(h).send({ goal: topic.id }).expect(201);
    expect((await a.get("/api/path").expect(200)).body.stages).toEqual([
      "impl-basics",
      "sorting",
      topic.id,
    ]);
  } finally {
    await app.close();
  }
}, 30000);
