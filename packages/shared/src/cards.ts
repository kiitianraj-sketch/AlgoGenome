import { z } from "zod";
export const cardSchema = z.object({
  key: z.string(),
  name: z.string(),
  url: z.url(),
  rating: z.number(),
  probability: z.number().min(0).max(1),
  expected: z.number().nullable(),
  observations: z.number(),
  solved: z.boolean(),
  bucket: z.enum(["Warm-up", "Growth", "Stretch", "Not yet"]),
  tags: z.array(z.string()).optional(),
  concepts: z.array(z.string()).optional(),
});
