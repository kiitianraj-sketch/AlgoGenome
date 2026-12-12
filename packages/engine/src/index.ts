import graph from "./concepts.json";

import { label } from "./labels";

function ancestors(goal: string) {
  const visiting = new Set<string>();
  const result = new Set<string>();
  function visit(id: string) {
    if (result.has(id)) return;
    const node = graph.find((c) => c.id === id);
    if (!node || visiting.has(id))
      throw new Error("Invalid concept dependency: " + id);
    visiting.add(id);
    node.requires.forEach(visit);
    visiting.delete(id);
    result.add(id);
  }
  visit(goal);
  return [...result];
}

const probability = (skill: number, rating: number) =>
  1 / (1 + 10 ** ((rating - skill) / 400));
const seed = 427;
const topics = [
  "impl-basics",
  "complexity",
  "sorting",
  "recursion",
  "dp-1d",
  "binary-search",
  "lis",
];
const ability = [0.98, 0.92, 0.96, 0.96, 0.98, 0.18, 0.26];

/** Replay independent, synthetic archive episodes and fit single-concept Elo estimates. */
export function demoReport(
  advanced = false,
  persona: "A" | "B" | "C" | "D" = "A",
) {
  const archetypes = {
    A: { topics, ability, focus: "binary-search", goal: "lis" },
    B: {
      topics,
      ability: [0.32, 0.85, 0.91, 0.9, 0.85, 0.8, 0.75],
      focus: "impl-basics",
      goal: "lis",
    },
    C: {
      topics: [
        "impl-basics",
        "math-basics",
        "gcd-lcm",
        "modular-arithmetic",
        "fast-exponentiation",
        "modular-inverse",
        "combinatorics-ncr",
      ],
      ability: [0.98, 0.96, 0.95, 0.94, 0.94, 0.15, 0.24],
      focus: "modular-inverse",
      goal: "combinatorics-ncr",
    },
    D: {
      topics,
      ability: [0.99, 0.98, 0.96, 0.95, 0.96, 0.91, 0.88],
      focus: "lis",
      goal: "lis",
    },
  };
  const profile = archetypes[persona],
    focusIndex = profile.topics.indexOf(profile.focus);
  const replaySeed = seed + persona.charCodeAt(0) - 65;
  let state = replaySeed;
  let timing = replaySeed * 11;
  const detail = () => {
    timing = (Math.imul(1664525, timing) + 1013904223) >>> 0;
    return timing / 4294967296;
  };
  function sample() {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  }
  const stats = graph.map((c) => ({
    ...c,
    name: label(c.id),
    theta: 1400,
    sigma: 350,
    solved: 0,
    attempts: 0,
  }));
  const episodes: {
    day: number;
    concept: string;
    id: string;
    solved: boolean;
    rating: number;
    minutes: number;
    retries: number;
  }[] = [];
  const trend: { day: number; estimate: number; low: number; high: number }[] =
    [];
  const horizon = advanced ? 42 : 28;
  for (let day = 1; day <= horizon; day++) {
    for (let turn = 0; turn < 5; turn++) {
      const i =
        day > 28 && turn < 3
          ? focusIndex
          : Math.floor(sample() * profile.topics.length);
      const c = stats.find((c) => c.id === profile.topics[i])!;
      const rating = c.core + (Math.floor(sample() * 3) - 1) * 100;
      const solved =
        sample() < (day > 28 && i === focusIndex ? 0.94 : profile.ability[i]);
      const p = probability(c.theta, rating);
      c.theta += Math.max(8, (80 * c.sigma) / 350) * (Number(solved) - p);
      c.sigma = Math.max(
        40,
        1 /
          Math.sqrt(
            1 / c.sigma ** 2 + (p * (1 - p)) / (400 / Math.log(10)) ** 2,
          ),
      );
      c.attempts++;
      c.solved += Number(solved);
      episodes.push({
        day,
        concept: c.id,
        minutes: Math.round((persona === "D" ? 55 : 12) + detail() * 30),
        retries: Math.floor(detail() * (persona === "B" ? 7 : 3)),
        id: "S-" + String(episodes.length + 1).padStart(3, "0"),
        solved,
        rating,
      });
    }
    const c = stats.find((c) => c.id === profile.focus)!;
    trend.push({
      day,
      estimate: probability(c.theta, c.core),
      low: probability(c.theta - c.sigma, c.core),
      high: probability(c.theta + c.sigma, c.core),
    });
  }
  const concepts = stats.map((c) => {
    const low = probability(c.theta - c.sigma, c.core),
      high = probability(c.theta + c.sigma, c.core);
    const status =
      c.attempts < 3
        ? "Unknown"
        : low >= 0.7 && c.solved >= 3
          ? "Mastered"
          : high < 0.4
            ? "Weak"
            : "Learning";
    return {
      id: c.id,
      name: c.name,
      group: c.group,
      core: c.core,
      requires: c.requires,
      attempts: c.attempts,
      solved: c.solved,
      estimate: probability(c.theta, c.core),
      low,
      high,
      status,
    };
  });
  const goal = profile.goal;
  const path = ancestors(goal);
  const lookup = (id: string) => concepts.find((c) => c.id === id)!;
  const hypotheses = lookup(goal)
    .requires.map(lookup)
    .sort((a, b) => a.high - b.high)
    .map((c) => c.id);
  const ready = path
    .map(lookup)
    .filter(
      (c) =>
        c.status !== "Mastered" &&
        c.requires.every((id) => lookup(id).status === "Mastered"),
    );
  const next = ready.sort((a, b) => a.high - b.high)[0]?.id ?? goal;
  return {
    persona,
    trendLabel: label(profile.focus),
    snapshot: "synthetic-" + replaySeed + "-d" + horizon,
    horizon,
    goal,
    next,
    path,
    hypotheses,
    concepts,
    episodes,
    trend,
  };
}
export * from "./history";
export * from "./tracker";
export * from "./evaluation";
export * from "./effectiveness";

export * from "./codeforces";
export * from "./platforms";
export * from "./activity";
export { graph as conceptNodes, label as conceptLabel };
/** Order one track so each stage follows its in-track prerequisites, easiest first. */
export function trackOrder<
  T extends { id: string; core: number; requires: string[] },
>(nodes: T[]) {
  const ids = new Set(nodes.map((n) => n.id)),
    placed = new Set<string>(),
    out: T[] = [];
  const rest = [...nodes].sort((a, b) => a.core - b.core);
  while (rest.length) {
    const i = rest.findIndex((n) =>
      n.requires.every((r) => !ids.has(r) || placed.has(r)),
    );
    // The graph is validated acyclic; on a cycle fall back to rating order instead of looping.
    const [next] = rest.splice(Math.max(i, 0), 1);
    placed.add(next.id);
    out.push(next);
  }
  return out;
}

export * from "./dashboard";

export * from "./missions";
export * from "./replay";

export * from "./mission-benchmark";

export * from "./judge";
