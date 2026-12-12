# Architecture

The Next.js App Router serves the public demo and model lab. The private workspace calls the NestJS API through the same-origin /api rewrite. NestJS validates input and sessions, reads account-owned rows through packages/db and sends typed contracts from packages/shared. packages/engine handles replay, graph traversal, tag mapping, multi-concept fitting, recommendation scoring and evaluation. It has no database or network access.

A file import runs in a single database transaction. The user row is locked before inserting submissions and recording a path change. Subsequent analysis replays stored evidence in chronological order. This makes corrections to assistance or verified contest phase visible on the next fit. It also makes the cost of reading a profile proportional to its history.

The command-line validator and model lab share the same experiment implementation. The report includes its cohort, fixed seed, training steps and holdout measurements. The downloadable public problem catalogue and private learner history have separate storage.
