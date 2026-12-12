import { fetchSnapshot } from "./codeforces";
fetchSnapshot()
  .then((s) =>
    console.log(
      JSON.stringify({
        at: s.at,
        contests: s.contests.length,
        problems: s.problems.length,
      }),
    ),
  )
  .catch((e) => {
    console.error(e instanceof Error ? e.message : "Snapshot fetch failed");
    process.exitCode = 1;
  });
