import { fitHistory, weights } from "./history";
import type { PracticeRow } from "@prereq/shared";
const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;
const logistic = (s: number, r: number) => 1 / (1 + 10 ** ((r - s) / 400));
function rng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
/** Bootstrap a paired learner-level mean with a deterministic percentile interval. */
export function interval(values: number[], seed = 7) {
  if (!values.length) return null;
  const random = rng(seed);
  const samples = Array.from({ length: 500 }, () =>
    mean(values.map(() => values[Math.floor(random() * values.length)])),
  ).sort((a, b) => a - b);
  return {
    mean: mean(values),
    low: samples[12],
    high: samples[487],
    n: values.length,
  };
}
/** Binary predictive accuracy with tie-aware AUC and ten probability calibration bins. */
export function metrics(observations: { p: number; y: number }[]) {
  if (!observations.length) return null;
  const rows = [...observations].sort((a, b) => a.p - b.p),
    pos = rows.reduce((s, a) => s + a.y, 0),
    neg = rows.length - pos;
  let wins = 0,
    negBefore = 0;
  for (let i = 0; i < rows.length;) {
    let j = i,
      n = 0,
      y = 0;
    while (j < rows.length && rows[j].p === rows[i].p) {
      n++;
      y += rows[j++].y;
    }
    wins += y * (negBefore + (n - y) / 2);
    negBefore += n - y;
    i = j;
  }
  const bins = Array.from({ length: 10 }, (_, i) => {
    const sample = rows.filter((r) => Math.min(9, Math.floor(r.p * 10)) === i);
    return {
      n: sample.length,
      p: sample.length ? mean(sample.map((r) => r.p)) : 0,
      actual: sample.length ? mean(sample.map((r) => r.y)) : 0,
    };
  });
  return {
    n: rows.length,
    auc: pos && neg ? wins / (pos * neg) : null,
    brier: mean(rows.map((r) => (r.p - r.y) ** 2)),
    logLoss: -mean(
      rows.map((r) => Math.log(Math.max(1e-12, r.y ? r.p : 1 - r.p))),
    ),
    ece:
      bins.reduce((s, b) => s + Math.abs(b.actual - b.p) * b.n, 0) /
      rows.length,
    bins,
  };
}
const topics = [
  { id: "sorting", tags: ["sortings"], core: 900 },
  { id: "binary-search", tags: ["binary search"], core: 1200 },
  { id: "dp-1d", tags: ["dp"], core: 1300 },
  { id: "lis", tags: ["binary search", "dp"], core: 1600 },
];
const policies = ["prereq", "rating-only", "weakest-tag", "random"] as const;
/** Simulate paired training policies and validate the fitted importer on chronological holdouts. */
export function experiment(n = 200, steps = 150, seed = 7) {
  if (
    !Number.isSafeInteger(n) ||
    n < 1 ||
    n > 1000 ||
    !Number.isSafeInteger(steps) ||
    steps < 1 ||
    steps > 1000 ||
    !Number.isSafeInteger(seed)
  )
    throw Error("Invalid cohort, step count or seed");
  const models = ["Prereq", "Global Elo", "Tag rate", "Rating gap"];
  const predictions = models.map(() => [] as { p: number; y: number }[]);
  const gains = policies.map(() => [] as number[]),
    waste = policies.map(() => [] as number[]);
  let hits = 0;
  for (let learner = 0; learner < n; learner++) {
    const random = rng(seed + learner * 7919);
    const base = 1100 + random() * 500,
      gap = random() < 0.5 ? 1 : 2;
    const latent = topics.map(() => base + (random() - 0.5) * 260);
    latent[gap] -= 400 + 200 * random();
    const effective = (skill: number[], t: number) =>
      t === 3
        ? Math.min(skill[3], skill[1] + 200, skill[2] + 200)
        : t === 1
          ? Math.min(skill[1], skill[0] + 200)
          : skill[t];
    const records: PracticeRow[] = [];
    const hold: { t: number; r: number; y: number }[] = [];
    let global = 1000;
    const tag = topics.map(() => ({ s: 1, n: 2 }));
    for (let a = 0; a < 100; a++) {
      const t = Math.floor(random() * 4),
        rating = topics[t].core + 100 * (Math.floor(random() * 7) - 3);
      const y = Number(
        random() <
          logistic(effective(latent, t) + (random() - 0.5) * 120, rating),
      );
      if (a >= 80) {
        hold.push({ t, r: rating, y });
        continue;
      }
      const dt = new Date(Date.UTC(2020, 0, 1 + a));
      records.push({
        platform: "synthetic",
        problem_key: String(a),
        problem_rating: rating,
        tags: topics[t].tags,
        submitted_at: dt.toISOString(),
        verdict: y ? "AC" : "WA",
        participant_type: "practice",
      });
      global += 32 * (y - logistic(global, rating));
      tag[t].n++;
      tag[t].s += y;
    }
    const fit = fitHistory(records, "lis", new Date(Date.UTC(2020, 0, 95)));
    const state = new Map(fit.concepts.map((c) => [c.id, c]));
    const estimate = topics.map((c) => state.get(c.id)!.theta);
    hits += Number(
      (state.get(topics[1].id)!.high < state.get(topics[2].id)!.high
        ? 1
        : 2) === gap,
    );
    for (const o of hold) {
      const q = weights(topics[o.t].tags, o.r);
      const eff =
        -150 *
        Math.log(
          q.reduce(
            (s, c) => s + c.w * Math.exp(-state.get(c.id)!.theta / 150),
            0,
          ),
        );
      const probs = [
        logistic(eff, o.r),
        logistic(global, o.r),
        tag[o.t].s / tag[o.t].n,
        logistic(base, o.r),
      ];
      probs.forEach((p, i) => predictions[i].push({ p, y: o.y }));
    }
    policies.forEach((policy, i) => {
      const draw = rng(seed + learner * 7919 + 991);
      const skill = [...latent],
        est = [...estimate],
        tags = tag.map((x) => ({ ...x }));
      let wasted = 0;
      for (let step = 0; step < steps; step++) {
        const pick = draw(),
          level = draw(),
          outcome = draw(),
          struggle = draw();
        let t = Math.floor(pick * 4),
          r = base + 600 * (level - 0.5);
        if (policy === "prereq") {
          t =
            est[0] < 1050
              ? 0
              : est[1] < 1250 || est[2] < 1250
                ? est[1] < est[2]
                  ? 1
                  : 2
                : 3;
          r = est[t] - 80 + level * 100;
        }
        if (policy === "rating-only") r = base + 100 + level * 100;
        if (policy === "weakest-tag") {
          t = tags.reduce(
            (k, c, j) => (c.s / c.n < tags[k].s / tags[k].n ? j : k),
            0,
          );
          r = base;
        }
        r = Math.round(r / 100) * 100;
        const eff = effective(skill, t),
          p = logistic(eff, r),
          y = Number(outcome < p);
        wasted += Number(p < 0.2);
        tags[t].s += y;
        tags[t].n++;
        est[t] += 40 * (y - logistic(est[t], r));
        const ready =
          t === 3
            ? Math.min(skill[1], skill[2]) >= 1250
            : t === 1
              ? skill[0] >= 1050
              : true;
        skill[t] +=
          12 *
          Math.exp(-((r - eff - 100) ** 2) / (2 * 200 ** 2)) *
          (ready ? 1 : 0.2) *
          (y && struggle > 0.5 ? 1.3 : 1);
        skill.forEach((s, j) => {
          if (j !== t) skill[j] -= 0.0002 * Math.max(0, s - 700);
        });
      }
      gains[i].push(effective(skill, 3) - effective(latent, 3));
      waste[i].push(wasted);
    });
  }
  return {
    id: `synthetic-s${seed}-n${n}-t${steps}-v1`,
    learners: n,
    steps,
    seed,
    diagnosisPrecision: hits / n,
    models: models.map((name, i) => ({
      name,
      metrics: metrics(predictions[i])!,
    })),
    policies: policies.map((name, i) => ({
      name,
      gain: interval(gains[i])!,
      wasted: mean(waste[i]),
    })),
    pairedGain: interval(gains[0].map((v, i) => v - gains[1][i]))!,
    caveat:
      "The simulator encodes assumptions (such as the prerequisite bottleneck) that the planner is designed to exploit. These results show the system behaves correctly under those assumptions; they are not proof of real-world learning gains.",
  };
}
