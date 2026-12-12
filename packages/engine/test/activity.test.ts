import { expect, it } from "vitest";
import { practiceRow, type PracticeRow } from "@prereq/shared";
import {
  activityDashboard,
  change,
  demoLearnerRows,
  reportFromRows,
} from "../src";

const now = Date.parse("2026-12-10T12:00:00Z");
const utcHour = (t: number) => new Date(t).getUTCHours();
const at = (daysAgo: number, hour: number) =>
  new Date(now - daysAgo * 86400000).toISOString().slice(0, 11) +
  String(hour).padStart(2, "0") +
  ":00:00.000Z";
const row = (
  daysAgo: number,
  verdict: PracticeRow["verdict"],
  key = "1A",
  extra: Partial<PracticeRow> = {},
): PracticeRow => ({
  platform: "codeforces",
  problem_key: key,
  problem_rating: 1200,
  tags: ["binary search"],
  verdict,
  submitted_at: at(daysAgo, 20),
  participant_type: "practice",
  ...extra,
});

it("formats signed changes and marks a missing baseline as new", () => {
  expect(change(12, 10)).toBe("20%");
  expect(change(9, 10)).toBe("-10%");
  expect(change(10.5, 10)).toBe("5%");
  expect(change(5, 0)).toBe("new");
  expect(change(0, 0)).toBe("0%");
});

it("returns null for an empty or entirely future history", () => {
  expect(activityDashboard([], now)).toBeNull();
  expect(activityDashboard([row(-2, "AC")], now)).toBeNull();
});

it("counts first solves once and ignores team submissions", () => {
  const d = activityDashboard(
    [
      row(3, "WA"),
      row(3, "AC"),
      row(2, "AC"), // a resubmission does not add a second solve
      row(1, "AC", "2B", { team: true }),
      row(40, "AC", "3C"),
    ],
    now,
    utcHour,
  )!;
  expect(d.solved.total).toBe(2);
  expect(d.solved.series.at(-1)!.value).toBe(2);
  expect(d.solved.delta).toBe("0%"); // one solve in each 30-day window
  expect(d.hours.accepted[0][20]).toBe(2);
  expect(d.hours.rejected[0][20]).toBe(1);
  expect(d.hours.accepted[0]).toHaveLength(25);
  const week = d.categories.periods[0];
  expect(week.total).toBe(3);
  expect(d.categories.table.rows[2].values[0]).toBe("67%");
  expect(d.categories.items[0].values[0]).toBe(3);
});

it("builds a deterministic, schema-valid demo learner with visible weak spots", () => {
  const a = demoLearnerRows(now),
    b = demoLearnerRows(now);
  expect(a).toEqual(b);
  expect(a.length).toBeGreaterThan(300);
  for (const r of a) expect(practiceRow.safeParse(r).success).toBe(true);
  expect(Math.max(...a.map((r) => Date.parse(r.submitted_at)))).toBeLessThan(
    now,
  );
  const d = activityDashboard(a, now, utcHour)!;
  expect(d.years.length).toBe(2);
  expect(d.years[0].values.reduce((x, y) => x + y)).toBe(
    d.years[0].stats[1].value,
  );
  const report = reportFromRows({ handle: "demo" }, a);
  expect(report.dashboard?.topics.length).toBeGreaterThan(5);
});

it("keeps one seasonality year for a history older than last year", () => {
  const d = activityDashboard([row(900, "AC")], now, utcHour)!;
  expect(d.years).toHaveLength(1);
  expect(d.years[0].label).toBe("2024");
  expect(d.hours.total).toBe(0);
  expect(d.solved.total).toBe(1);
});

it("tiles add up to the period totals, with an Other bucket", () => {
  const rows = demoLearnerRows(now);
  const d = activityDashboard(
    [...rows, row(1, "WA", "9Z", { tags: [] })],
    now,
    utcHour,
  )!;
  d.categories.periods.forEach((p, i) =>
    expect(d.categories.items.reduce((n, it) => n + it.values[i], 0)).toBe(
      p.total,
    ),
  );
  expect(d.categories.items.at(-1)!.name).toBe("Other concepts");
  expect(d.categories.groups).toContain("Other");
  expect(d.categories.items.map((i) => i.name)).not.toContain("Bfs");
});
