import { Command } from "commander";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve, extname } from "node:path";
import {
  experiment,
  fitHistory,
  order,
  parseHistory,
  archiveSnapshot,
} from "@prereq/engine";
import graph from "@prereq/engine/dist/concepts.json";
const program = new Command()
  .name("prereq")
  .description("Competitive programming training engine")
  .version("0.2.0");
const root = resolve(__dirname, "../../..");
const print = (v: unknown) => console.log(JSON.stringify(v, null, 2));
program
  .command("graph")
  .command("validate")
  .action(() => {
    for (const c of graph) {
      order(c.id);
      if (c.core <= 0) throw Error("Invalid core rating");
    }
    print({
      concepts: graph.length,
      edges: graph.reduce((n, c) => n + c.requires.length, 0),
      valid: true,
    });
  });
program
  .command("import")
  .command("file <path>")
  .option("--as-of <ISO-date>", "UTC evaluation timestamp")
  .option("--goal <id>", "training goal", "lis")
  .action(async (path: string, args: { asOf?: string; goal: string }) => {
    const date = args.asOf ? new Date(args.asOf) : new Date();
    if (!Number.isFinite(+date)) throw Error("Invalid evaluation date");
    const ext = extname(path).toLowerCase();
    if (ext !== ".json" && ext !== ".csv")
      throw Error("Expected .json or .csv");
    const rows = parseHistory(
      await readFile(path, "utf8"),
      ext === ".json" ? "json" : "csv",
    );
    print(fitHistory(rows, args.goal, date));
  });
program
  .command("snapshot")
  .command("fetch")
  .action(async () => {
    const { spawnSync } = await import("node:child_process");
    const result = spawnSync(
      process.execPath,
      [resolve(root, "apps/api/dist/snapshot.js")],
      { stdio: "inherit" },
    );
    if (result.status !== 0) throw Error("Catalogue snapshot was not updated");
  });
program.command("archive").action(() =>
  print({
    snapshot: archiveSnapshot.snapshot,
    problems: archiveSnapshot.problems.length,
  }),
);
const run = async (opts: { n: string; seed: string; steps: string }) => {
  const data = experiment(
      Number(opts.n),
      Number(opts.steps),
      Number(opts.seed),
    ),
    dir = resolve(root, "reports");
  await mkdir(dir, { recursive: true });
  const basename = "model_validation_" + data.id;
  await writeFile(
    resolve(dir, basename + ".json"),
    JSON.stringify(data, null, 2) + "\n",
  );
  const html =
    "<!DOCTYPE html><html lang=en><meta charset=utf-8><title>Prereq synthetic validation</title><h1>Synthetic model validation</h1><p>" +
    data.id +
    "</p><table><thead><tr><th>Model</th><th>AUC</th><th>Log loss</th><th>Brier</th></tr></thead><tbody>" +
    data.models
      .map(
        (m) =>
          "<tr><td>" +
          m.name +
          "</td><td>" +
          m.metrics.auc?.toFixed(3) +
          "</td><td>" +
          m.metrics.logLoss.toFixed(3) +
          "</td><td>" +
          m.metrics.brier.toFixed(3) +
          "</td></tr>",
      )
      .join("") +
    "</tbody></table><h2>Simulated policy comparison</h2><ul>" +
    data.policies
      .map(
        (p) =>
          "<li>" +
          p.name +
          " — mean gain " +
          p.gain.mean.toFixed(1) +
          " (" +
          p.gain.low.toFixed(1) +
          " to " +
          p.gain.high.toFixed(1) +
          ")</li>",
      )
      .join("") +
    "</ul><p>" +
    data.caveat +
    "</p></html>";
  await writeFile(resolve(dir, basename + ".html"), html);
  print({
    id: data.id,
    precision: data.diagnosisPrecision,
    pairedGain: data.pairedGain,
    models: data.models.map((m) => ({ name: m.name, auc: m.metrics.auc })),
  });
};
for (const [group, cmd] of [
  ["model", "validate"],
  ["sim", "run"],
])
  program
    .command(group)
    .command(cmd)
    .option("--n <n>", "learners", "200")
    .option("--steps <steps>", "practice steps", "150")
    .option("--seed <seed>", "random seed", "7")
    .action(run);
program.parseAsync().catch((error) => {
  console.error(error instanceof Error ? error.message : "Command failed");
  process.exitCode = 1;
});
