import type { PracticeRow } from "@prereq/shared";
import { useMemo } from "react";

export function PracticeActivity({
  rows,
  asOf,
}: {
  rows: PracticeRow[];
  asOf: string;
}) {
  const days = useMemo(() => {
    const day = 86400000;
    const end = Date.parse(asOf.slice(0, 10) + "T00:00:00Z");
    const start = end - 13 * day;
    const bins = Array.from({ length: 14 }, (_, i) => ({
      date: new Date(start + i * day).toISOString().slice(0, 10),
      count: 0,
    }));
    for (const row of rows) {
      const i = Math.floor((Date.parse(row.submitted_at) - start) / day);
      if (bins[i]) bins[i].count++;
    }
    return bins;
  }, [rows, asOf]);
  const max = Math.max(1, ...days.map((d) => d.count));
  const total = days.reduce((sum, d) => sum + d.count, 0);
  return (
    <section className="activity-strip" aria-label="Recent submission activity">
      <div>
        <p className="eyebrow">Last 14 days · UTC</p>
        <h2>Practice activity</h2>
        <p>
          <strong>{total}</strong> {total === 1 ? "submission" : "submissions"}
        </p>
      </div>
      <div>
        <div className="activity-bars" aria-hidden="true">
          {days.map((d) => (
            <span
              key={d.date}
              title={d.date + " · " + d.count}
              style={{
                height: d.count
                  ? Math.max(6, (100 * d.count) / max) + "%"
                  : "2px",
              }}
              data-active={d.count > 0}
            />
          ))}
        </div>
        <div className="activity-dates">
          <time>{days[0].date.slice(5)}</time>
          <time>{days[13].date.slice(5)}</time>
        </div>
        <details>
          <summary>Daily counts</summary>
          <dl>
            {days.map((d) => (
              <div key={d.date}>
                <dt>{d.date}</dt>
                <dd>{d.count}</dd>
              </div>
            ))}
          </dl>
        </details>
      </div>
    </section>
  );
}
