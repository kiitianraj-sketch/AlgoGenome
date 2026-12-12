import { expect, it, vi } from "vitest";
import request from "supertest";
import { createApp } from "../src/app";

it("merges LeetCode evidence and reports an unreachable CodeChef user without failing", async () => {
  const app = await createApp();
  await app.init();
  const api = request(app.getHttpServer());
  const remote = vi
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.startsWith("https://www.codechef.com/users/"))
        return new Response(null, { status: 302 });
      if (url === "https://leetcode.com/graphql") {
        const { query } = JSON.parse(String(init?.body));
        return Response.json({
          data: query.includes("matchedUser")
            ? {
                matchedUser: {
                  username: "Lc_user",
                  submitStatsGlobal: {
                    acSubmissionNum: [{ difficulty: "All", count: 42 }],
                  },
                  tagProblemCounts: {
                    fundamental: [{ tagSlug: "array", problemsSolved: 30 }],
                    advanced: [
                      { tagSlug: "dynamic-programming", problemsSolved: 3 },
                    ],
                  },
                },
                userContestRanking: null,
                recentAcSubmissionList: [
                  { id: "1", titleSlug: "two-sum", timestamp: "1700000000" },
                ],
              }
            : {
                q0: {
                  difficulty: "Easy",
                  topicTags: [{ slug: "array" }],
                },
              },
        });
      }
      throw Error("unexpected " + url);
    });
  try {
    await api.get("/api/public-report").expect(400);
    await api.get("/api/public-report?leetcode=bad%20name").expect(400);
    const body = (
      await api
        .get("/api/public-report?leetcode=Lc_user&codechef=nobody_here")
        .expect(200)
    ).body;
    expect(body.key).toBe("le:lc_user");
    expect(body.user.handle).toBe("Lc_user");
    expect(body.rows).toHaveLength(1);
    expect(body.rows[0].platform).toBe("leetcode");
    const [lc, cc] = body.platforms;
    expect(lc).toMatchObject({
      platform: "leetcode",
      solved: 42,
      coverage: { implementation: 30, dp: 3 },
    });
    expect(cc).toMatchObject({
      platform: "codechef",
      error: expect.any(String),
    });
    await api.get("/api/public-report?codechef=nobody_here").expect(400);
  } finally {
    remote.mockRestore();
    await app.close();
  }
}, 30000);
