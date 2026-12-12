# Testing evidence

| Command                                                       | Coverage                                                                                                                                                                                   |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| npm test                                                      | Workspace routing/configuration, engine mathematics, paired experiments, DAG and Q-weight properties, import validation, embedded migration/seed, shared contracts and NestJS integration. |
| npm run lint                                                  | ESLint, Prettier and strict type checks across six workspaces.                                                                                                                             |
| npm run build                                                 | Prisma client generation, TypeScript compilation and the production Next.js build.                                                                                                         |
| npm run prereq -- model validate --n 200 --steps 150 --seed 7 | Reproduces the checked-in synthetic report synthetic-s7-n200-t150-v1.                                                                                                                      |

The mission, replay, transfer and diagnostic regression cases are in packages/engine/test/intelligence.test.ts. The optimiser test compares returned utility with exhaustive enumeration across 306 budget and readiness combinations. The API suite uses isolated embedded PostgreSQL and mocked Codeforces responses. It covers session and account isolation, private notes and sheets, account deletion, single-use verification, expired challenges, live team-contest locks, finished resync, private path diffs, administrator authorization and cycle rejection.

A local engine-only performance check fitted 5,000 distinct synthetic problems with alternating AC/WA outcomes (two ACs per WA) in 54 ms on this workstation. Each had a binary-search tag, rating 1200 and its own timestamp. The check asserted 5,000 episodes and a 10-second ceiling. This excludes database access, HTTP and rendering.

HTTP smoke checks returned 200 for /, /workspace, /lab, /admin, /status, /api/docs and /api/health/db. They verify routing and service responses. Browser interaction coverage, hosted latency percentiles, percentage code coverage and a remote CI run remain unmeasured.
