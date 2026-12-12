# AlgoGenome

AlgoGenome uses your public Codeforces history, a submission file or manually recorded practice to build a prerequisite-ordered learning plan. First-time learners choose a goal and time budget. The overview highlights today’s mission, the evidence for a gap and observed progress.

Open the [offline judge walkthrough](http://localhost:3000/judge) to test three synthetic profiles with the live learner engine. The [benchmark lab](http://localhost:3000/lab) runs paired policy comparisons. The [feature notes](docs/FEATURE_NOTES.md) explain how to interpret missions and reproduce the benchmark.

## Run locally

Use Node 24.7 or later and npm.

    npm ci
    npm run dev

Open [Personal practice workspace](http://localhost:3000), [synthetic example](http://localhost:3000/demo), [My workspace](http://localhost:3000/workspace), [Model lab](http://localhost:3000/lab) or [API documentation](http://localhost:3000/api/docs). Development uses embedded PostgreSQL with persistent data in .prereq/database. Enter a public Codeforces handle, LeetCode username or CodeChef username (any combination) to fetch history without registering. LeetCode publicly exposes only the 20 most recent accepted submissions, plus per-tag solve counts. The CodeChef reader parses the 10 newest pages of its submission table. The local API fetches Codeforces over HTTPS. If that connection fails, the browser retries directly against the official public API. The labeled sample works offline. For Neon or Docker, see [database setup](docs/DATABASE.md).

The home screen also accepts CSV or JSON submission files and manual entries. Open Your data → Preferences in the sidebar to set a concept goal, target rating, daily minutes and language. History shows completed contests and retry counts, and accepts solve feedback. Assessment offers adaptive checks in sorting, binary search and dynamic programming. Guest preferences, imports, answers and feedback are stored in this browser, separately for each handle and the local practice profile.

The learner report opens a performance dashboard. Explore a skill family, follow a concept through its prerequisites, inspect the evidence behind a gap, or simulate a skill gain. The roadmap budgets practice across days and adjusts its difficulty when comparable outcomes change. Progress replays recorded mastery and compares equal windows around a selected UTC date.

### Try it in 30 seconds

Open [localhost:3000/?demo](http://localhost:3000/?demo), or choose **Try the demo account** on the home screen. It loads a deterministic 14-month synthetic learner with no network access. The dashboard shows solves over time, accepted and rejected submissions by hour, a concept treemap for each week, month and year, and a year-over-year comparison. The headline names the focus concept and its first prerequisite.

My workspace has **Sign in with the demo account** (demo@algogenome.dev / algogenome-demo-2027). This account is shared and its credentials are public, so do not import personal history into it.

The sidebar groups every page. Press Ctrl K (⌘ K on macOS) to jump to a page or report view. Badges show history size and pending setup.

### AI coach (optional)

The dashboard's coach card works without a key. It shows the first roadmap recommendation. To add a written Gemini summary, set these variables in the shell before you run `npm run dev`. The API does not read .env files.

    export GEMINI_API_KEY=your-key            # PowerShell: $env:GEMINI_API_KEY="your-key"
    export GEMINI_MODEL=gemini-2.5-flash      # optional

The browser never receives the key. It sends `/api/coach` a strictly validated summary: rating, target, acceptance, top priorities, weakest concepts and roadmap topic IDs. It sends no problem text, code, handles or submission rows. The API refuses while a contest is in progress (409). Its system instructions prohibit solution code and contest help. Missing keys and provider failures return 503 and 502, and the card falls back to the built-in recommendation.

### Styling

The web app uses plain CSS with Tailwind CSS v4 utilities for vendored components in `apps/web/components/ui`, the folder shadcn tooling expects. The `@tailwindcss/turbopack` loader in next.config.mjs compiles `app/tailwind.css`. That file loads only the theme and utilities (no preflight), scans only `components/ui`, and maps shadcn colour tokens to the house palette.

## What works

| Capability                 | Where to see it                                                                                                       |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Multidimensional modelling | Import CSV/JSON, inspect retries, verdicts, solve time, stage and uncertainty.                                        |
| Concept dependencies       | Search the 88-concept demo atlas. Authorized administrators can edit the persisted graph at /admin.                   |
| Prerequisite diagnosis     | Insights ranks goal prerequisites, links evidence and distinguishes unknown from weak.                                |
| Adaptive paths             | Change goal, import updated history or correct solve assistance. Inspect path versions.                               |
| Practice recommendations   | Finished archive cards show probability, bucket, rating and expected time where supported.                            |
| Mastery tracking           | Compare demo checkpoints. Private estimates refit from the account's submissions.                                     |
| Multi-platform import      | Enter any of a Codeforces, LeetCode or CodeChef handle. The overview compares solves per area and offers a goal.      |
| Roadmaps and problems      | /roadmaps orders the concept graph into nine tracks. /problems filters the live Codeforces set and marks your solves. |
| Learning effectiveness     | Compare difficulty-adjusted path and non-path outcomes, with intervals and insufficient-data handling.                |
| Activity dashboard         | Solves, hourly verdicts, concept shares and yearly totals, computed by `activityDashboard` in packages/engine.        |
| AI coach                   | Optional Gemini summary of aggregated metrics. It locks during contests and falls back to the built-in plan.          |

The included offline catalogue contains 16 finished Codeforces problems. Each record retains its official source URL. The snapshot command retrieves the larger catalogue when the platform is reachable. Accounts also support two handle verification methods, incremental sync, private notes, sheets, concept ladders, upsolves, account export and deletion. The platform recommends archive practice and offers no problem-specific hints.

## CLI and checks

    npm run prereq -- graph validate
    npm run prereq -- import file apps/web/public/practice-example.csv --as-of 2026-03-01T00:00:00Z
    npm run prereq -- snapshot fetch
    npm run prereq -- model validate --n 200 --steps 150 --seed 7
    npm test
    npm run lint
    npm run build

## Evaluation

[Report synthetic-s7-n200-t150-v1](reports/model_validation_synthetic-s7-n200-t150-v1.html) uses 200 synthetic learners and 4,000 held-out attempts. Prereq achieved AUC 0.891, compared with 0.871 for the rating-gap baseline and 0.883 for smoothed topic success. Prerequisite ranking recovered the injected gap for 96.5% of learners. The paired simulated policy gain difference was 380.0 latent skill points (95% bootstrap interval 359.0–400.8).

The simulator encodes assumptions (such as the prerequisite bottleneck) that the planner is designed to exploit. These results show the system behaves correctly under those assumptions; they are not proof of real-world learning gains.

## Architecture

```mermaid
flowchart LR
  Web[Next.js workspace] --> API[NestJS API]
  CLI[CLI] --> Engine[Pure TypeScript engine]
  API --> Engine
  API --> DB[(PostgreSQL)]
  API --> CF[Codeforces public API]
  Engine --> Report[Model and evaluation reports]
```

## Limitations

The synthetic policy comparison uses a simplified four-topic planner. Real-handle validation requires consenting users. Live platform calls, hosted Neon and Docker deployment have separate verification requirements. The current build has partial coverage of the larger hackathon specification, including advanced diagnosis, tuning and revision triggers. See the [progress record](PROGRESS.md), [known issues](docs/KNOWN_ISSUES.md) and [demo script](docs/DEMO_SCRIPT.md).
