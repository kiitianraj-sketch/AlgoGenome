import request from "supertest";
import { expect, it } from "vitest";
import { demoSchema, healthSchema } from "@prereq/shared";
import { createApp } from "../src/app";

it("serves the shared health contract and API documentation", async () => {
  const app = await createApp();
  try {
    await app.init();
    const response = await request(app.getHttpServer())
      .get("/api/health")
      .expect(200);
    expect(healthSchema.parse(response.body).status).toBe("ready");
    await request(app.getHttpServer()).get("/api/docs-json").expect(200);
  } finally {
    await app.close();
  }
});

it("serves both synthetic checkpoints and rejects an unknown day", async () => {
  const app = await createApp();
  try {
    await app.init();
    for (const day of [28, 42]) {
      const response = await request(app.getHttpServer())
        .get("/api/demo?day=" + day)
        .expect(200);
      expect(demoSchema.parse(response.body).horizon).toBe(day);
    }
    await request(app.getHttpServer()).get("/api/demo?day=invalid").expect(400);
  } finally {
    await app.close();
  }
});
