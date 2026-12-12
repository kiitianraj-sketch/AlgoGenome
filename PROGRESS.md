# Project progress

## Running locally

Use Node 24.7 or newer. Run `npm ci` and `npm run dev`. The overview, model lab, private workspace, concept editor, service status and API docs are reachable through port 3000. Embedded PostgreSQL persists local accounts between runs.

## Implemented and exercised

- Four synthetic learner personas, two deterministic checkpoints, an 88-concept graph and a 16-problem offline archive.
- Registration, login, logout, attestation, ownership challenges, verified sync, import deduplication, archive quarantine, private data export and deletion.
- CSV/JSON import, episode grouping, multi-concept fitting, uncertainty, prerequisite-first paths and persisted revisions. The workspace and version-diff API show changes of goal, focus and stage membership.
- Archive recommendation cards, spoiler reveal, private notes, sheets, concept ladders, upsolves, activity and before/after comparison.
- Graph administration with role checks, transactional cycle rejection and immediate visibility of accepted edits in personal paths.
- A synthetic model-validation and policy report with 200 learners, four predictors and paired bootstrap intervals. Its run ID is synthetic-s7-n200-t150-v1.

## Verification

Run `npm test`, `npm run lint` and `npm run build`. See [testing evidence](docs/TESTING.md). All four synthetic personas returned their checkpoint IDs from the running API. The embedded database health check reached PostgreSQL.

## Remaining acceptance work

The build remains partial against the original hackathon specification. Remaining areas include broader diagnosis and revision triggers, calibrated tuning, real-user validation, UI automation, and measured hosted performance. Live Codeforces access, hosted Neon branches, Docker deployment and remote CI have separate verification requirements. See [known issues](docs/KNOWN_ISSUES.md).
