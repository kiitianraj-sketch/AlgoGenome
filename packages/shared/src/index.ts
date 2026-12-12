import { z } from "zod";

export const healthSchema = z.object({
  service: z.literal("Prereq"),
  status: z.literal("ready"),
});
export type Health = z.infer<typeof healthSchema>;
export * from "./demo";
export * from "./training";
export * from "./cards";
export * from "./graph";
export * from "./coach";
