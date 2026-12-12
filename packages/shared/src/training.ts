import { z } from "zod";
const instant = z.iso.datetime({ offset: true });
export const practiceRow = z
  .object({
    platform: z.string().regex(/^[a-z][a-z0-9_-]{0,39}$/),
    problem_key: z.string().trim().min(1).max(100),
    problem_rating: z.number().int().min(0).max(6000).nullable(),
    tags: z.array(z.string().trim().min(1).max(80)).max(50),
    submitted_at: instant,
    source_verdict: z.string().max(100).optional(),
    verdict: z.enum(["AC", "WA", "TLE", "MLE", "RE", "CE", "OTHER"]),
    participant_type: z.enum(["practice", "contest", "virtual"]),
    team: z.boolean().optional(),
    contest_id: z.string().min(1).max(40).optional(),
    contest_end_at: instant.optional(),
    contest_phase: z
      .enum([
        "BEFORE",
        "CODING",
        "PENDING_SYSTEM_TEST",
        "SYSTEM_TEST",
        "FINISHED",
      ])
      .optional(),
    submission_id: z.string().min(1).max(100).optional(),
    relative_time_s: z.number().int().nonnegative().optional(),
    assistance: z.enum(["solo", "hint", "editorial", "unknown"]).optional(),
  })
  .strict();
export type PracticeRow = z.infer<typeof practiceRow>;
export const uploadSchema = z
  .object({
    format: z.enum(["csv", "json"]),
    text: z
      .string()
      .min(1)
      .max(10 * 1024 * 1024),
  })
  .strict();
export const credentials = z
  .object({
    email: z
      .email()
      .max(254)
      .transform((x) => x.toLowerCase()),
    password: z.string().min(12).max(128),
  })
  .strict();
export const registration = credentials.extend({ attest: z.literal(true) });
export const privateProfileSchema = z.object({
  email: z.email(),
  snapshot: z.string(),
  liveLocked: z.boolean(),
  accepted: z.number(),
  quarantined: z.number(),
  open: z.number(),
  goal: z.string(),
  plan: z.array(z.string()),
  focus: z.string().nullable(),
  revisions: z.number(),
  concepts: z.array(
    z.object({
      id: z.string(),
      label: z.string(),
      status: z.string(),
      episodes: z.number(),
      solved: z.number(),
      estimate: z.number(),
      low: z.number(),
      high: z.number(),
      theta: z.number(),
      sigma: z.number(),
    }),
  ),
  episodes: z.array(
    z.object({
      id: z.string(),
      topic: z.string(),
      platform: z.string(),
      key: z.string(),
      at: z.string(),
      last: z.string(),
      context: z.string(),
      state: z.string(),
      attempts: z.number(),
      seconds: z.number().nullable(),
      rating: z.number().nullable(),
      verdicts: z.array(z.string()),
      assistance: z.string(),
    }),
  ),
});
export type PrivateProfile = z.infer<typeof privateProfileSchema>;

export const pathVersion = z.object({
  version: z.number().int().positive(),
  goal: z.string(),
  trigger: z.string(),
  stages: z.object({ plan: z.array(z.string()), focus: z.string().nullable() }),
  createdAt: z.coerce.date(),
});
export const pathRevision = pathVersion.extend({
  previousGoal: z.string().nullable(),
  previousFocus: z.string().nullable(),
  added: z.array(z.string()),
  removed: z.array(z.string()),
});
export type PathRevision = z.infer<typeof pathRevision>;
