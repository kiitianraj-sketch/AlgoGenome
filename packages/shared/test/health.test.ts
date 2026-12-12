import { expect, it } from "vitest";
import { healthSchema } from "../src";

it("rejects an unexpected service state", () => {
  expect(
    healthSchema.safeParse({ service: "Prereq", status: "offline" }).success,
  ).toBe(false);
});
