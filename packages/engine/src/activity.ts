import graph from "./concepts.json";
import type { PracticeRow } from "@prereq/shared";
import { weights } from "./history";
import { label as name } from "./labels";

const DAY = 86400000;
const groupOf = new Map(graph.map((c) => [c.id, c.group]));

/** Signed percentage change; "new" when there is nothing to compare against. */
export function change(current: number, previous: number) {
  if (!previous) return current ? "new" : "0%";
  const d = ((current - previous) / previous) * 100;
  return (Math.abs(d) >= 10 ? Math.round(d) : Math.round(d * 10) / 10) + "%";
}

/**
 * Aggregate practice history into the four dashboard views: solved trend,
 * hour-of-day rhythm, concept mix by period and month-by-month seasonality.
 * `hourOf` is injectable so tests do not depend on the machine's time zone.
 */
export function activityDashboard(
  input: PracticeRow[],
  now = Date.now(),
  hourOf = (t: number) => new Date(t).getHours(),
) {
  const rows = input
    .filter((r) => !r.team)
    .map((r) => ({ ...r, t: Date.parse(r.submitted_at) }))
    .filter((r) => Number.isFinite(r.t) && r.t <= now)
    .sort((a, b) => a.t - b.t);
  if (!rows.length) return null;
  const within = (from: number, to: number) =>
    rows.filter((r) => r.t > now - from * DAY && r.t <= now - to * DAY);

  // First accepted submission per problem is the moment it counts as solved.
  const firstSolve = new Map<string, (typeof rows)[number]>();
  for (const r of rows)
    if (r.verdict === "AC") {
      const key = r.platform + "/" + r.problem_key;
      if (!firstSolve.has(key)) firstSolve.set(key, r);
    }
  const solves = [...firstSolve.values()];
  const solvedBy = (t: number) => solves.filter((s) => s.t <= t).length;
  const recent = solves.filter((s) => s.t > now - 30 * DAY);
  const rated = recent.filter((s) => s.problem_rating !== null);
  const solved = {
    total: solves.length,
    delta: change(
      recent.length,
      solves.filter((s) => s.t > now - 60 * DAY && s.t <= now - 30 * DAY)
        .length,
    ),
    averageRating: rated.length
      ? Math.round(
          rated.reduce((n, s) => n + s.problem_rating!, 0) / rated.length,
        )
      : null,
    series: Array.from({ length: 30 }, (_, i) => {
      const t = now - (29 - i) * DAY;
      return {
        label: new Date(t).toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
        }),
        value: solvedBy(t),
      };
    }),
  };

  // Hour 24 repeats hour 0 so the curve closes like a clock face.
  const byHour = (list: typeof rows, accepted: boolean) => {
    const out = Array<number>(25).fill(0);
    for (const r of list)
      if ((r.verdict === "AC") === accepted) out[hourOf(r.t)]++;
    out[24] = out[0];
    return out;
  };
  const windows = [within(28, 0), within(56, 28), within(84, 56)];
  const hours = {
    total: windows[0].length,
    delta: change(windows[0].length, windows[1].length),
    accepted: windows.map((w) => byHour(w, true)),
    rejected: windows.map((w) => byHour(w, false)),
  };

  const topic = (r: (typeof rows)[number]) =>
    weights(r.tags, r.problem_rating)[0]?.id;
  const spans = [
    { label: "Week", days: 7, previous: "the week before" },
    { label: "Month", days: 30, previous: "the month before" },
    { label: "Year", days: 365, previous: "the year before" },
  ];
  const counts = new Map<string, number[]>();
  spans.forEach(({ days }, i) => {
    for (const r of within(days, 0)) {
      // Untagged or unmapped submissions still count, under "Other concepts".
      const id = topic(r) ?? "";
      const v = counts.get(id) ?? [0, 0, 0];
      v[i]++;
      counts.set(id, v);
    }
  });
  const ranked = [...counts]
    .filter(([id]) => id)
    .sort((a, b) => b[1][2] - a[1][2] || a[0].localeCompare(b[0]));
  const items = ranked.slice(0, 10).map(([id, values]) => ({
    name: name(id),
    group: groupOf.get(id)!,
    values,
  }));
  // Everything outside the top ten keeps the tile shares honest against the period totals.
  const other = [
    ...ranked.slice(10),
    ["", counts.get("") ?? [0, 0, 0]] as const,
  ]
    .map(([, v]) => v)
    .reduce((s, v) => s.map((n, i) => n + v[i]), [0, 0, 0]);
  if (other.some(Boolean))
    items.push({ name: "Other concepts", group: "Other", values: other });
  const rate = (list: typeof rows) =>
    list.length
      ? Math.round(
          (list.filter((r) => r.verdict === "AC").length / list.length) * 100,
        ) + "%"
      : "–";
  const categories = {
    groups: [...new Set(items.map((i) => i.group))],
    periods: spans.map(({ label, days, previous }) => {
      const before = within(days * 2, days).length;
      return {
        label,
        total: within(days, 0).length,
        delta: change(within(days, 0).length, before),
        compare: `vs ${before} ${previous}`,
      };
    }),
    items,
    table: {
      columns: ["Outcome", ...spans.map((s) => s.label)],
      rows: [
        {
          label: "Accepted",
          values: spans.map(
            (s) =>
              "" + within(s.days, 0).filter((r) => r.verdict === "AC").length,
          ),
        },
        {
          label: "Rejected",
          values: spans.map(
            (s) =>
              "" + within(s.days, 0).filter((r) => r.verdict !== "AC").length,
          ),
        },
        {
          label: "Acceptance rate",
          values: spans.map((s) => rate(within(s.days, 0))),
        },
      ],
    },
  };

  const thisYear = new Date(now).getFullYear();
  const yearRows = (y: number) =>
    rows.filter((r) => new Date(r.t).getFullYear() === y);
  const monthsElapsed = (y: number) =>
    y === thisYear ? new Date(now).getMonth() + 1 : 12;
  const shown = [thisYear, thisYear - 1].filter((y) => yearRows(y).length);
  // An older history still gets one radar: its most recent year.
  if (!shown.length) shown.push(new Date(rows.at(-1)!.t).getFullYear());
  const years = shown.map((y) => {
    const list = yearRows(y),
      prev = yearRows(y - 1);
    const values = Array<number>(12).fill(0);
    for (const r of list) values[new Date(r.t).getMonth()]++;
    const avg = list.length / monthsElapsed(y),
      prevAvg = prev.length / monthsElapsed(y - 1);
    const solvedIn = solves.filter((s) => new Date(s.t).getFullYear() === y);
    const top = new Map<string, number>();
    for (const s of solvedIn) {
      const id = topic(s);
      if (id) top.set(id, (top.get(id) ?? 0) + 1);
    }
    return {
      label: String(y),
      values,
      stats: [
        {
          label: "Monthly average",
          value: Math.round(avg),
          delta: change(avg, prevAvg),
          note: solvedIn.length + " solved",
        },
        {
          label: "Year total",
          value: list.length,
          delta: change(list.length, prev.length),
          note: rate(list) + " accepted",
        },
      ],
      rows: [...top]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, 3)
        .map(([id, n]) => ({ label: name(id), value: n + " solved" })),
    };
  });
  return { solved, hours, categories, years };
}

/** Small deterministic PRNG so the demo learner is identical on every run. */
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const weak = new Set(["Dynamic programming", "Graphs"]);

/**
 * Fourteen months of synthetic practice for the one-click demo account:
 * steady growth from ~1150 to ~1500, evening practice, and a real weakness
 * in dynamic programming and graphs so the diagnosis has something to find.
 */
export function demoLearnerRows(now = Date.now()): PracticeRow[] {
  const random = mulberry32(2027);
  const pool = graph.filter((c) => c.tags.length && c.core <= 2000);
  const rows: PracticeRow[] = [];
  const days = 425;
  for (let d = days; d >= 1; d--) {
    const day = new Date(now - d * DAY);
    const weekend = day.getDay() === 0 || day.getDay() === 6;
    if (random() > (weekend ? 0.7 : 0.5)) continue;
    const skill = 1150 + ((days - d) / days) * 350;
    const sessions = 1 + Math.floor(random() * 4);
    let hour = weekend
      ? 11 + Math.floor(random() * 6)
      : 19 + Math.floor(random() * 4);
    for (let s = 0; s < sessions; s++) {
      // A third of sessions review foundations at their own level, the rest stretch.
      const review = random() < 0.35;
      const candidates = pool.filter((c) =>
        review ? c.core <= 1100 : c.core <= skill + 300 && c.core > skill - 500,
      );
      const c = candidates[Math.floor(random() * candidates.length)];
      const base = review ? c.core + 100 : skill;
      const rating = Math.max(
        800,
        Math.round((base + (random() - 0.65) * 500) / 100) * 100,
      );
      const effective = skill - (weak.has(c.group) ? 320 : 0);
      const key = 1500 + Math.floor(random() * 500) + "ABCDE"[s % 5];
      for (let attempt = 0; attempt < 4; attempt++) {
        const p = 1 / (1 + 10 ** ((rating - effective - attempt * 120) / 400));
        const ac = random() < p;
        const minute = Math.floor(random() * 50);
        rows.push({
          platform: "synthetic",
          problem_key: key,
          problem_rating: rating,
          tags: c.tags.slice(0, 2),
          verdict: ac ? "AC" : random() < 0.7 ? "WA" : "TLE",
          submitted_at: new Date(
            day.setHours(Math.min(hour, 23), minute, 0, 0),
          ).toISOString(),
          participant_type: "practice",
          ...(ac ? { assistance: "solo" as const } : {}),
          submission_id: "demo-" + rows.length,
        });
        if (ac || random() < 0.35) break;
      }
      hour = Math.min(23, hour + (random() < 0.5 ? 1 : 0));
    }
  }
  return rows;
}
