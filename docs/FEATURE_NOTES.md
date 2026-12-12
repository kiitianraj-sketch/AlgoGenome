# Feature notes

Failure Replay reconstructs recorded verdicts, retries and elapsed intervals. Independent, hinted, editorial and unspecified solves are visible in Diagnosis.

The dashboard (/?demo) turns history into solves, hourly verdicts, concept shares and yearly totals using packages/engine/src/activity.ts. In Overview → Daily practice, inspect the daily mission and transfer recommendations. The selector in packages/engine/src/missions.ts maximises declared priority under a minute budget over currently eligible tasks. Graph traversal counts each reachable descendant once and checks all parents for an immediate unlock.

Mission details show cost, partial blocks and score contributions. False-mastery signals cite solve context and unseen diagnostic answers. Progress reports difficulty-adjusted outcomes with sample counts.

missions.ts, replay.ts, mission-benchmark.ts and judge.ts have distinct responsibilities. Shared model and intake types are under packages/shared.

The judge, browser learner and API use the same TypeScript engine. The benchmark invokes the production mission selector. The demo needs only the local web app.

Selection takes O(tasks × daily minutes) work, with a bounded budget. Replay deduplicates then sorts events. The offline catalogue and diagnostic bank have finite coverage.

packages/engine/test/activity.test.ts checks dashboard aggregation, first-solve counting and treemap totals. packages/engine/test/intelligence.test.ts checks selection against exhaustive enumeration, transfer through a diamond, first-attempt assessment evidence, and ordered replay. dashboard.test.ts checks subsequent evidence, pace and lockout.

apps/api/test/coach.test.ts rejects free text, unknown fields, out-of-range values and malformed JSON at /api/coach. Tests cover invalid budgets, identical imports, missing evidence, completed team records, active contestants and virtual participants. API tests exercise invalid input and user isolation.

Run npm test. In the lab, the seed and blocked-task utility reproduce a cohort. The synthetic judge clock is fixed and reset recreates its starting history. The repository includes a CI workflow.

The judge console identifies the synthetic learner, visible mastery estimate, current mission and effects of a simulated outcome.

A sidebar groups every page, with Ctrl K quick jump and status badges. A one-click demo account loads at /?demo. The homepage links directly to /judge. Its learner cards switch histories; Intelligence links to fresh concept checks; /lab opens the comparison.

Layouts wrap at narrow widths. Buttons, labelled selects, replay slider, expandable evidence, live feedback and reduced-motion styling support keyboard interaction. Independent accessibility testing remains open.

Public fetching uses fixed Codeforces methods and a fixed origin. Validated imports, password handling, origin checks and private mutation rate limits are documented in SECURITY.md.

The optional Gemini coach receives only aggregated metrics and topic IDs. It never receives handles, code or submissions, and the key stays on the server. Guest evidence is device-local and can be cleared under Preferences. Private API queries use the authenticated owner. Judge interactions use temporary synthetic state.

The AI coach returns 409 during an active contest, before any model call. Its system instructions prohibit solution code, and tests cover the lock. finishedPractice is shared by modelling and replay. Unfinished or unknown-phase contest participation locks training output. Team submissions are excluded from individual analysis. Manual history relies on the supplied provenance.

README.md covers the demo, optional Gemini variables and the Tailwind setup. README.md and DATABASE.md describe local startup, database options and prerequisites.

DEMO_SCRIPT.md gives the offline judge sequence and the benchmark sensitivity check. EVALUATION.md documents the measurement assumptions.

TEAM.md maps responsibilities. Actual contributors still need to identify their ownership before submission.

## Interpreting a mission

The optimiser chooses practice blocks for one day, then moves those eligible stages to the front of the longer roadmap. A prerequisite must meet the model threshold with independent solve evidence or pass multiple unseen checks including a transfer question. An unresolved false-mastery warning reopens it for validation. The Intelligence panel displays the contributions from goal relevance, gaps, validation, transfer, retention and uncertainty. Partial blocks scale the score by the fraction of planned work. The assigned minutes are planning allowances. Observed gaps between submissions cannot establish time spent coding.

## Reproducing the benchmark

After building the contracts, run the command below or use the Mission planner trial in /lab.

    node -e "console.log(require('@prereq/engine').missionBenchmark(7,120,0.25))"

With seed 7 and 25% credit for a blocked task, mean synthetic utility was 16.49 for the optimiser, 11.32 for weakest-topic first and 15.86 for weakest-ready-topic first. The paired difference against weakest-topic first was 5.17 units with an approximate 95% interval of 4.25 to 6.08. At 100% credit, weakest-topic first reached 20.78 and overtook the optimiser. This sensitivity is important: the educational value of prerequisites is an assumption of the experiment. Measuring real learning gains requires follow-up evidence from learners.
