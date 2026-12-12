import { z } from "zod";
const concept = z.object({
  id: z.string(),
  name: z.string(),
  group: z.string(),
  core: z.number(),
  requires: z.array(z.string()),
  attempts: z.number(),
  solved: z.number(),
  estimate: z.number(),
  low: z.number(),
  high: z.number(),
  status: z.enum(["Unknown", "Weak", "Learning", "Mastered"]),
});
export const demoSchema = z.object({
  persona: z.enum(["A", "B", "C", "D"]),
  trendLabel: z.string(),
  snapshot: z.string(),
  horizon: z.number(),
  goal: z.string(),
  next: z.string(),
  path: z.array(z.string()),
  hypotheses: z.array(z.string()),
  concepts: z.array(concept),
  episodes: z.array(
    z.object({
      day: z.number(),
      concept: z.string(),
      id: z.string(),
      solved: z.boolean(),
      rating: z.number(),
      minutes: z.number(),
      retries: z.number(),
    }),
  ),
  trend: z.array(
    z.object({
      day: z.number(),
      estimate: z.number(),
      low: z.number(),
      high: z.number(),
    }),
  ),
});
export type DemoReport = z.infer<typeof demoSchema>;
export type Concept = z.infer<typeof concept>;
