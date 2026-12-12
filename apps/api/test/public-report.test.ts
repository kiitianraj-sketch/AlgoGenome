import { it, expect, vi } from "vitest";
import { fetchBrowserReport } from "../../web/app/fetch-browser-report";
import { cfCall } from "../src/codeforces";
import { z } from "zod";
import request from "supertest";
import { createApp } from "../src/app";
it("builds a guest report from the requested public handle and leaves an empty history empty", async () => {
  const app = await createApp();
  await app.init();
  const api = request(app.getHttpServer());
  const remote = vi
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (input) => {
      const url = new URL(String(input));
      const handle = url.searchParams.get("handle");
      const result = url.pathname.endsWith("user.info")
        ? [{ handle: url.searchParams.get("handles") }]
        : url.pathname.endsWith("user.rating")
          ? [
              {
                contestId: 4,
                contestName: "Completed",
                rank: 5,
                oldRating: 1000,
                newRating: 1100,
                ratingUpdateTimeSeconds: 2000,
              },
            ]
          : url.pathname.endsWith("contest.list")
            ? [
                {
                  id: 4,
                  name: "Completed",
                  phase: "FINISHED",
                  startTimeSeconds: 1000,
                  durationSeconds: 200,
                },
              ]
            : handle === "First_user"
              ? [
                  {
                    id: 123,
                    creationTimeSeconds: 2000,
                    problem: {
                      contestId: 4,
                      index: "A",
                      name: "Watermelon",
                      rating: 800,
                      tags: ["math"],
                    },
                    verdict: "OK",
                    author: {
                      participantType: "PRACTICE",
                      members: [{ handle: "first_user" }],
                    },
                  },
                ]
              : [];
      return Response.json({ status: "OK", result });
    });
  try {
    await api.get("/api/public-report?handle=bad%20id").expect(400);
    const first = (
      await api.get("/api/public-report?handle=First_user").expect(200)
    ).body;
    expect(first.contests[0].newRating).toBe(1100);
    const calls = remote.mock.calls.length;
    const ratings = await cfCall(
      "user.rating",
      { handle: "first_USER" },
      z.array(z.object({ newRating: z.number() })),
    );
    expect(ratings[0].newRating).toBe(1100);
    expect(remote.mock.calls.length).toBe(calls);
    expect(first.rows[0].verdict).toBe("AC");
    expect(first.solved).toBe(1);
    expect(first.recent[0].key).toBe("4A");
    expect(first.path.length).toBeGreaterThan(0);
    expect(first.suggestions.some((p: { key: string }) => p.key === "4A")).toBe(
      false,
    );
    const steps: string[] = [];
    const fromBrowser = await fetchBrowserReport("First_user", (s) =>
      steps.push(s),
    );
    expect(fromBrowser.recent).toEqual(first.recent);
    expect(fromBrowser.path).toEqual(first.path);
    expect(steps.at(-1)).toContain("submissions");
    const second = (
      await api.get("/api/public-report?handle=Empty_user").expect(200)
    ).body;
    expect(second.solved).toBe(0);
    expect(second.path).toEqual([]);
    expect(second.suggestions).toEqual([]);
  } finally {
    remote.mockRestore();
    await app.close();
  }
}, 30000);
