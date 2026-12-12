# Demonstration

## Interactive judge run

Start the local app using the README. Open /judge. The three named learners use a fixed synthetic clock, with no external requests needed for the simulation.

1. Choose Mira and open Intelligence. Inspect the independent and editorial counts, mission rationale and dependency reach.
2. Try an unseen diagnostic. Submit an answer and inspect the updated signal. Record an independent solve or an editorial solve and compare the displayed mastery and mission before and after.
3. Choose Dev. Use the Failure replay slider to reconstruct repeated wrong answers. The intervals measure elapsed time between submissions.
4. Choose Ira to inspect unresolved DP practice, then reset the simulation. The reset only affects this temporary learner.
5. Open /lab. Run seed 7 with 25% credit, then 100% credit for blocked tasks. Compare both topic baselines and observe how the assumptions change the ranking.

## Existing workspace and CLI demonstrations

1. Open the original synthetic overview at /demo. Inspect Learner A's binary-search trend, the path prerequisites and recent independent outcomes. Switch from Day 28 to Day 42 and inspect the changed focus. The sidebar also opens the implementation, modular-inverse and slow-solver personas.
2. Open Model lab. Compare holdout AUC, log loss, Brier score and calibration. Expand the calibration table. Compare paired simulated policy gains and read the simulator caveat.
3. Open My practice workspace and register a local demonstration account. Accept the finished-contest attestation. Under History import, download and upload the clearly labelled synthetic CSV. Reimport it to demonstrate deduplication.
4. In Overview, choose a goal, inspect prerequisite stages and change an accepted episode's assistance report. Open Insights for evidence and before/after sample counts. A fresh account has insufficient follow-up data.
5. In Practice, generate a binary-search ladder and reveal a problem's topics. Save a private note, then import a sheet or add an upsolve using the archived link on a card.
6. Under Codeforces, select a verification method. Live verification requires the handle owner's cooperation and network access. Fixture tests exercise the lock and finished-contest release without an external account.
7. Under Settings, download private account data. Use the System status screen or /api/health/db to inspect local service availability.

Offline command-line fallback: run npm run prereq -- graph validate, then npm run prereq -- import file apps/web/public/practice-example.csv --as-of 2026-03-01T00:00:00Z. The synthetic validation report is available in reports as JSON and HTML.
