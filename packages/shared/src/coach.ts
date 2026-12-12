import { z } from "zod";

// Only ids, enums and numbers cross to the model: no handles, no free text, no code.
const topic = z.string().regex(/^[a-z0-9-]{1,60}$/);
const count = z.number().int().min(0).max(1_000_000);

export const coachRequest = z
  .object({
    rating: z.number().int().min(0).max(5000).nullable(),
    target: z.number().int().min(0).max(6000).nullable(),
    goal: topic.nullable(),
    focus: topic.nullable(),
    locked: z.boolean(),
    solved: count,
    attempted: count,
    recentSubmissions: count,
    acceptance: z.number().min(0).max(1).nullable(),
    priorities: z
      .array(
        z
          .object({
            topic,
            problems: count,
            unresolved: count,
            retries: count,
          })
          .strict(),
      )
      .max(5),
    weakest: z
      .array(
        z
          .object({
            topic,
            status: z.string().regex(/^[A-Za-z ]{1,30}$/),
            estimate: z.number().min(0).max(1),
            episodes: count,
          })
          .strict(),
      )
      .max(8),
    path: z.array(topic).max(10),
  })
  .strict();
export type CoachRequest = z.infer<typeof coachRequest>;

export const coachResponse = z.object({
  advice: z.string().min(1).max(4000),
  model: z.string(),
});
