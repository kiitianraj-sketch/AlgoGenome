import { z } from "zod";
const id = z.string().regex(/^[a-z0-9-]{1,80}$/);
export const graphNode = z
  .object({
    id,
    core: z.number().int().min(100).max(6000),
    group: z.string().trim().min(1).max(80),
    tags: z.array(z.string().trim().min(1).max(80)).max(50),
    requires: z.array(id).max(88),
  })
  .strict();
