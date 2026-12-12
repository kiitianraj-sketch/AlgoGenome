import request from "supertest";
import { expect, it } from "vitest";
import { createApp } from "../src/app";
it("isolates two accounts, fits imported history once, rejects invalid writes and revokes sessions", async () => {
  const app = await createApp();
  await app.init();
  try {
    const api = app.getHttpServer(),
      a = request.agent(api),
      b = request.agent(api);
    const headers = {
      Origin: "http://localhost:3000",
      "X-Prereq-Request": "1",
    };
    const credentials = { password: "archive passphrase 2026!", attest: true };
    await a
      .post("/api/auth/register")
      .send({ ...credentials, email: "a@example.test" })
      .expect(403);
    await a
      .post("/api/auth/register")
      .set(headers)
      .send({ ...credentials, email: "a@example.test" })
      .expect(201);
    await b
      .post("/api/auth/register")
      .set(headers)
      .send({ ...credentials, email: "b@example.test" })
      .expect(201);
    await a.post("/api/sync").set(headers).send({}).expect(403);
    const row = {
      platform: "synthetic",
      problem_key: "training",
      problem_rating: 1200,
      tags: ["binary search"],
      submitted_at: "2026-01-01T10:00:00Z",
      verdict: "AC",
      participant_type: "practice",
    };
    const payload = { format: "json", text: JSON.stringify([row]) };
    expect(
      (await a.post("/api/imports").set(headers).send(payload).expect(201)).body
        .inserted,
    ).toBe(1);
    expect(
      (await a.post("/api/imports").set(headers).send(payload).expect(201)).body
        .duplicates,
    ).toBe(1);
    await a
      .post("/api/imports")
      .set(headers)
      .send({ ...payload, text: "[{}]" })
      .expect(400);
    expect((await b.get("/api/profile").expect(200)).body.accepted).toBe(0);
    expect(
      (await a.get("/api/profile").expect(200)).body.episodes,
    ).toHaveLength(1);
    await a
      .post("/api/path/goal")
      .set(headers)
      .send({ goal: "bfs" })
      .expect(201);
    expect((await a.get("/api/path/versions")).body).toHaveLength(2);
    const diff = (await a.get("/api/path/versions/2/diff").expect(200)).body;
    expect(diff.previousGoal).toBe("lis");
    expect(diff.goal).toBe("bfs");
    expect(diff.added).toContain("bfs");
    expect(diff.removed).toContain("lis");
    await b.get("/api/path/versions/2/diff").expect(404);
    await a
      .post("/api/imports")
      .set(headers)
      .send({
        format: "json",
        text: JSON.stringify([
          {
            ...row,
            problem_key: "ongoing",
            participant_type: "contest",
            contest_phase: "CODING",
          },
        ]),
      })
      .expect(201);
    const locked = (await a.get("/api/profile")).body;
    expect(locked.liveLocked).toBe(true);
    expect(locked.concepts).toHaveLength(0);
    await a.get("/api/path/versions").expect(403);
    await a.post("/api/auth/logout").set(headers).send({}).expect(201);
    await a.get("/api/profile").expect(401);
    await a
      .post("/api/auth/login")
      .set(headers)
      .send({ email: "a@example.test", password: credentials.password })
      .expect(201);
    await a
      .delete("/api/me")
      .set(headers)
      .send({ confirm: "DELETE" })
      .expect(200);
    await a.get("/api/profile").expect(401);
  } finally {
    await app.close();
  }
}, 30000);
