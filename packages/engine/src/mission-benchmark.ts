import { optimiseMission } from "./missions";
/** Paired one-session trial. Both policies see the same estimates, costs, budget and solved prerequisites. */
export function missionBenchmark(
  seed: number,
  learners = 120,
  blockedCredit = 0.25,
) {
  if (
    !Number.isFinite(blockedCredit) ||
    blockedCredit < 0 ||
    blockedCredit > 1 ||
    !Number.isSafeInteger(seed) ||
    !Number.isInteger(learners) ||
    learners < 1 ||
    learners > 1000
  )
    throw Error("Invalid benchmark configuration");
  let state = seed >>> 0;
  const draw = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const totals = Array.from({ length: 3 }, () => ({
    reward: 0,
    blocked: 0,
    minutes: 0,
  }));
  const differences: number[] = [];
  for (let i = 0; i < learners; i++) {
    const known = new Set<string>(),
      budget = 15 + Math.floor(draw() * 31);
    const tasks = Array.from({ length: 10 }, (_, j) => {
      const id = String(j),
        requires = j < 3 ? [] : [String(Math.floor((j - 1) / 2))];
      if (j < 3 && draw() < 0.5) known.add(id);
      const weakness = draw(),
        goal = draw() < 0.5 ? 4 : 0,
        transfer = Math.floor(draw() * 4);
      const minutes = 5 + Math.floor(draw() * 11);
      const value = goal + transfer + 3 * weakness + 1;
      return {
        id,
        requires,
        minutes,
        value,
        weakness,
        holdout: Math.max(0, value + (draw() - 0.5) * 5),
      };
    });
    const optimum = optimiseMission(tasks, known, budget).ids;
    const byWeakness = (readyOnly: boolean) => {
      let left = budget;
      return tasks
        .filter(
          (t) =>
            !known.has(t.id) &&
            (!readyOnly || t.requires.every((p) => known.has(p))),
        )
        .sort((a, b) => b.weakness - a.weakness)
        .filter((t) => {
          if (t.minutes > left) return false;
          left -= t.minutes;
          return true;
        })
        .map((t) => t.id);
    };
    const scores = [optimum, byWeakness(false), byWeakness(true)].map(
      (ids, k) => {
        let reward = 0;
        for (const t of tasks.filter((t) => ids.includes(t.id))) {
          const ready = t.requires.every((p) => known.has(p));
          reward += t.holdout * (ready ? 1 : blockedCredit);
          totals[k].blocked += Number(!ready);
          totals[k].minutes += t.minutes;
        }
        totals[k].reward += reward;
        return reward;
      },
    );
    differences.push(scores[0] - scores[1]);
  }
  const mean = differences.reduce((a, b) => a + b, 0) / learners;
  const se =
    learners > 1
      ? Math.sqrt(
          differences.reduce((s, d) => s + (d - mean) ** 2, 0) /
            (learners - 1) /
            learners,
        )
      : null;
  return {
    seed,
    blockedCredit,
    learners,
    policies: totals.map((t) => ({
      reward: t.reward / learners,
      blocked: t.blocked / learners,
      minutes: t.minutes / learners,
    })),
    difference: mean,
    interval: se === null ? null : [mean - 1.96 * se, mean + 1.96 * se],
  };
}
