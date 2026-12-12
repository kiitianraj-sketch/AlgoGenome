import { optimiseMission, transferMap } from "./missions";
import { effectiveness } from "./effectiveness";
import graph from "./concepts.json";
import { fitHistory, order, weights } from "./history";
import { archiveSnapshot, cards } from "./tracker";
type Profile = ReturnType<typeof fitHistory>;
export type CheckEvidence = {
  topic: string;
  missed: string[];
  passed: string[];
  recovered: boolean;
};
const day = 86400000;
const chance = (theta: number, rating: number) =>
  1 / (1 + 10 ** ((rating - theta) / 400));
export function skillScenario(theta: number, rating: number, gain: number) {
  return { before: chance(theta, rating), after: chance(theta + gain, rating) };
}
export function dashboard(
  profile: Profile,
  goal: string | undefined,
  checks: CheckEvidence[],
  daily: number,
  target: number | undefined,
  now: Date,
  baseline?: string,
) {
  if (profile.liveLocked) return null;
  const stages = goal ? order(goal) : [];
  const acceptedMastery = new Set(
    profile.concepts.filter((c) => c.status === "Mastered").map((c) => c.id),
  );
  const topics = profile.concepts.map((c) => {
    const node = graph.find((n) => n.id === c.id)!;
    const check = checks.find((q) => q.topic === c.id);
    const direct = profile.episodes.filter((e) => e.topic === c.id);
    const resolved = direct.filter((e) => e.state !== "open").slice(-8);
    const failures = resolved.filter(
      (e) => e.state === "abandoned" || e.assistance === "editorial",
    );
    const recovered =
      failures.length > 0 &&
      resolved.filter(
        (e) =>
          e.last > failures.at(-1)!.last &&
          e.state === "solved" &&
          e.assistance === "solo",
      ).length >= 2;
    const failed = recovered ? [] : failures;
    const diagnostic = Boolean(check?.missed.length && !check.recovered);
    const wins = direct.filter((e) => e.state === "solved");
    const independent = wins.filter((e) => e.assistance === "solo").length;
    const editorial = wins.filter((e) => e.assistance === "editorial").length;
    const hinted = wins.filter((e) => e.assistance === "hint").length;
    const falseMastery =
      wins.length && diagnostic
        ? "Solve evidence conflicts with an unseen check"
        : editorial + hinted >= 2 &&
            editorial + hinted >= 2 * independent &&
            !check?.recovered
          ? "Assisted solves need independent validation"
          : null;
    if (check?.recovered) acceptedMastery.add(c.id);
    if (falseMastery) acceptedMastery.delete(c.id);
    const finding =
      failed.length && diagnostic
        ? "Corroborated gap"
        : failed.length >= 2 || c.status === "Weak"
          ? "Practice gap"
          : diagnostic
            ? "Diagnostic gap"
            : failed.length
              ? "Needs another check"
              : null;
    return {
      ...c,
      falseMastery,
      independent,
      editorial,
      hinted,
      unknown: wins.length - independent - editorial - hinted,
      group: node.group,
      requires: node.requires,
      unlocks: graph.filter((n) => n.requires.includes(c.id)).map((n) => n.id),
      confidence: c.episodes
        ? Math.round(100 * Math.max(0, 1 - c.sigma / 350))
        : 0,
      daysSince: c.last
        ? Math.max(0, Math.floor((now.getTime() - c.last) / day))
        : null,
      finding,
      check,
      failed: failed.length,
      evidence: (failed.length ? failed : resolved).slice(-3).map((e) => ({
        platform: e.platform,
        key: e.key,
        state: e.state,
        attempts: e.attempts,
        assistance: e.assistance,
        date: e.last,
      })),
      blocked: stages.filter((id) => id !== c.id && order(id).includes(c.id))
        .length,
    };
  });
  const ranked = topics
    .filter((t) => stages.includes(t.id) && t.finding)
    .sort(
      (a, b) =>
        Number(b.finding === "Corroborated gap") -
          Number(a.finding === "Corroborated gap") ||
        b.blocked - a.blocked ||
        b.failed - a.failed,
    );
  const alerts = topics
    .filter((c) => c.daysSince !== null && c.daysSince >= 21 && c.solved >= 1)
    .sort((a, b) => b.daysSince! - a.daysSince!);
  const compareStart = baseline
    ? new Date(
        Math.max(
          Date.parse(baseline.slice(0, 10) + "T00:00:00Z"),
          now.getTime() - 28 * day,
        ),
      ).toISOString()
    : undefined;
  const impact =
    compareStart && stages.length
      ? effectiveness(profile.episodes, compareStart, stages).path
      : null;
  const pace =
    impact?.high != null && impact.high < 0
      ? "Consolidate"
      : impact?.low != null && impact.low > 0
        ? "Stretch"
        : "Steady";
  const targetChance =
    pace === "Consolidate" ? 0.8 : pace === "Stretch" ? 0.55 : 0.65;
  const shortlist = cards(profile, archiveSnapshot.problems, new Set()).filter(
    (c) => !c.solved,
  );
  const solvedKeys = new Set(
    profile.episodes
      .filter((e) => e.platform === "codeforces" && e.state === "solved")
      .map((e) => e.key),
  );
  const revisits = profile.episodes
    .filter(
      (e) =>
        e.platform === "codeforces" &&
        /^\d+[A-Z]\d?$/.test(e.key) &&
        !solvedKeys.has(e.key) &&
        e.rating !== null,
    )
    .slice()
    .reverse();
  const used = new Set<string>();
  const priorities = [
    ...new Set([...ranked.flatMap((c) => order(c.id)), ...stages]),
  ];
  const stagesToDo = priorities.filter((id) => !acceptedMastery.has(id));
  // Each stage consumes the remaining daily budget before spilling into the next session.
  let consumed = 0;
  const review = alerts.find((t) => !stagesToDo.includes(t.id));
  const scheduled = review ? [review.id, ...stagesToDo] : stagesToDo;
  const roadmap = scheduled.map((id) => {
    const topic = topics.find((t) => t.id === id)!;
    const candidates = shortlist.filter(
      (c) =>
        !used.has(c.key) &&
        weights(
          archiveSnapshot.problems.find((p) => p.key === c.key)!.tags,
          c.rating,
        ).some((q) => q.id === id),
    );
    candidates.sort(
      (a, b) =>
        Number((b.expected ?? 1500) <= daily * 60) -
          Number((a.expected ?? 1500) <= daily * 60) ||
        Number(target !== undefined && b.rating <= target) -
          Number(target !== undefined && a.rating <= target) ||
        Math.abs(a.probability - targetChance) -
          Math.abs(b.probability - targetChance),
    );
    const previous = revisits.find((e) => e.topic === id && !used.has(e.key));
    const revisit =
      previous && (!candidates.length || topic.finding) ? previous : null;
    const pick = revisit
      ? {
          key: revisit.key,
          name: "Retry " + revisit.key,
          url:
            "https://codeforces.com/problemset/problem/" +
            revisit.key.replace(/^(\d+)/, "$1/"),
          rating: revisit.rating!,
          expected: null,
          bucket: "Previously attempted",
          probability: chance(topic.theta, revisit.rating!),
        }
      : candidates[0];
    if (pick) used.add(pick.key);
    const minutes = pick?.expected
      ? Math.max(1, Math.ceil(pick.expected / 60))
      : pick
        ? 25
        : 10;
    const start = 1 + Math.floor(consumed / daily);
    consumed += minutes;
    return {
      id,
      start,
      end: Math.ceil(consumed / daily),
      minutes,
      pick: pick ?? null,
      reason: revisit
        ? "Revisit an unsolved problem after " +
          revisit.attempts +
          " recorded attempt(s)"
        : id === review?.id
          ? "Retention review after " +
            review.daysSince +
            " days without resolved practice"
          : (topic.finding ??
            (topic.episodes
              ? "Build on your recorded practice"
              : "Check this prerequisite before advancing")),
    };
  });
  const leverage = transferMap(graph, acceptedMastery);
  const today = now.toISOString().slice(0, 10);
  const week = new Set(
    profile.episodes
      .filter((e) => Date.parse(e.last) >= now.getTime() - 7 * day)
      .map((e) => e.last.slice(0, 10)),
  );
  const activeToday = profile.episodes.filter(
    (e) => e.last.slice(0, 10) === today,
  );
  const resolved = profile.episodes.filter((e) => e.state !== "open").slice(-8);
  const struggles = resolved.filter(
    (e) => e.state === "abandoned" || e.assistance === "editorial",
  ).length;
  const sessionLimit = Math.min(
    daily,
    week.size < 3 || struggles >= 3 ? 20 : daily,
  );
  const candidates = roadmap.map((stage) => {
    const t = topics.find((c) => c.id === stage.id)!;
    const transfer = leverage.get(t.id)!;
    const reasons = {
      goal: stages.includes(t.id) ? 4 : 0,
      practiceGap: t.finding ? 3 : 0,
      validation: t.falseMastery ? 3 : 0,
      transfer: Math.min(4, transfer.immediate.length),
      retention: alerts.some((c) => c.id === t.id) ? 2 : 0,
      uncertainty: 1 - t.confidence / 100,
    };
    const value = Object.values(reasons).reduce((sum, n) => sum + n, 0);
    const block = Math.min(stage.minutes, sessionLimit);
    return {
      id: t.id,
      requires: t.requires,
      minutes: block,
      value: (value * block) / stage.minutes,
      reasons,
      fullMinutes: stage.minutes,
      pick: stage.pick,
      completed: activeToday.some(
        (e) =>
          e.topic === t.id && e.state === "solved" && e.assistance === "solo",
      ),
    };
  });
  const completed = candidates.filter((c) => c.completed);
  const remaining = Math.max(
    0,
    sessionLimit - completed.reduce((n, c) => n + c.minutes, 0),
  );
  const best = optimiseMission(
    candidates.filter((c) => !c.completed),
    acceptedMastery,
    remaining,
  );
  const mission = {
    today,
    sessionLimit,
    remaining,
    week: week.size,
    struggles,
    selected: candidates.filter((c) => best.ids.includes(c.id)),
    completed,
    value: best.value,
  };
  const first = new Set(best.ids);
  const orderedRoadmap = [
    ...roadmap.filter((s) => first.has(s.id)),
    ...roadmap.filter((s) => !first.has(s.id)),
  ];
  consumed = 0;
  for (const stage of orderedRoadmap) {
    stage.start = 1 + Math.floor(consumed / daily);
    consumed += stage.minutes;
    stage.end = Math.ceil(consumed / daily);
  }
  const transfer = topics
    .filter((t) => !acceptedMastery.has(t.id))
    .map((t) => ({
      id: t.id,
      ...leverage.get(t.id)!,
      ready: t.requires.every((id) => acceptedMastery.has(id)),
      onPath: stages.includes(t.id),
    }))
    .sort(
      (a, b) =>
        Number(b.onPath) - Number(a.onPath) ||
        b.immediate.length - a.immediate.length ||
        b.descendants.length - a.descendants.length,
    );
  const practice = profile.episodes.map((e) => ({
    topic: e.topic,
    key: e.key,
    at: e.at,
    last: e.last,
    rating: e.rating,
    state: e.state,
    assistance: e.assistance,
  }));
  return {
    topics,
    mission,
    transfer,
    pace,
    targetChance,
    compareStart,
    ranked: ranked.map((c) => c.id),
    alerts: alerts.map((c) => c.id),
    roadmap: orderedRoadmap,
    practice,
    daily,
  };
}
