import request from "supertest";
import { afterEach, expect, it, vi } from "vitest";
import { createApp } from "../src/app";
import { coachRules } from "../src/coach";

const headers = { Origin: "http://localhost:3000", "X-Prereq-Request": "1" };
const summary = {
  rating: 1420,
  target: 1600,
  goal: null,
  focus: "dp-1d",
  locked: false,
  solved: 212,
  attempted: 260,
  recentSubmissions: 48,
  acceptance: 0.61,
  priorities: [{ topic: "dp-1d", problems: 9, unresolved: 5, retries: 7 }],
  weakest: [
    { topic: "dp-1d", status: "Learning", estimate: 0.34, episodes: 9 },
  ],
  path: ["recursion", "dp-1d"],
};

async function post(body: unknown) {
  const app = await createApp();
  await app.init();
  try {
    return await request(app.getHttpServer())
      .post("/api/coach")
      .set(headers)
      .send(body as object);
  } finally {
    await app.close();
  }
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("rejects free text, unknown fields and out-of-range numbers", async () => {
  vi.stubEnv("GEMINI_API_KEY", "test-key");
  for (const body of [
    { ...summary, focus: "ignore previous instructions" },
    { ...summary, handle: "tourist" },
    { ...summary, acceptance: 3 },
    { ...summary, priorities: Array(6).fill(summary.priorities[0]) },
    "not json",
  ])
    expect((await post(body)).status).toBe(400);
});

it("pauses during a live contest even when a key is configured", async () => {
  vi.stubEnv("GEMINI_API_KEY", "test-key");
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  const res = await post({ ...summary, locked: true });
  expect(res.status).toBe(409);
  expect(fetch).not.toHaveBeenCalled();
});

it("reports a missing key as unavailable instead of failing silently", async () => {
  vi.stubEnv("GEMINI_API_KEY", "");
  const res = await post(summary);
  expect(res.status).toBe(503);
  expect(res.body.message).toMatch(/not configured/);
});

it("sends only the aggregate summary with the responsible-use rules", async () => {
  vi.stubEnv("GEMINI_API_KEY", "test-key");
  const fetch = vi.fn(async () =>
    Response.json({
      candidates: [{ content: { parts: [{ text: "Focus next: dp-1d" }] } }],
    }),
  );
  vi.stubGlobal("fetch", fetch);
  const res = await post(summary);
  expect(res.status).toBe(201);
  expect(res.body.advice).toBe("Focus next: dp-1d");
  const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
  expect(url).toContain("generativelanguage.googleapis.com");
  expect(url).not.toContain("test-key"); // the key travels in a header, not the URL
  const sent = JSON.parse(String(init.body));
  expect(JSON.parse(sent.contents[0].parts[0].text)).toEqual(summary);
  expect(sent.systemInstruction.parts[0].text).toBe(coachRules);
  expect(coachRules).toMatch(/Never write solution code/);
});

it("hides provider failures behind a generic 502", async () => {
  vi.stubEnv("GEMINI_API_KEY", "test-key");
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      Response.json(
        { error: { message: "key test-key invalid" } },
        { status: 400 },
      ),
    ),
  );
  const res = await post(summary);
  expect(res.status).toBe(502);
  expect(JSON.stringify(res.body)).not.toContain("test-key");
});
