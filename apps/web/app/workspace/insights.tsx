"use client";
import { useEffect, useState } from "react";
import type { PrivateProfile } from "@prereq/shared";
import { z } from "zod";
const stat = z.object({
  activity: z.record(z.string(), z.number()),
  current: z.number(),
  longest: z.number(),
  bands: z.array(
    z.object({ rating: z.number(), count: z.number(), firstAc: z.number() }),
  ),
});
const change = z.object({
  before: z.number(),
  after: z.number(),
  estimate: z.number().nullable(),
  low: z.number().nullable(),
  high: z.number().nullable(),
});
const effect = z.union([
  z.object({ reason: z.string() }),
  z.object({
    start: z.string(),
    days: z.number(),
    path: change,
    control: change,
    did: z.number().nullable(),
  }),
]);
const diagnosis = z.object({
  hypotheses: z.array(
    z.object({
      id: z.string(),
      finding: z.string(),
      upper: z.number(),
      lower: z.number(),
      n: z.number(),
      evidence: z.array(z.string()),
    }),
  ),
});
const bundle = z.tuple([stat, effect, diagnosis]);
/** Show activity, prerequisite evidence and difficulty-adjusted outcomes for the current learner. */
export function Insights({
  profile,
  send,
}: {
  profile: PrivateProfile;
  send: (p: string) => Promise<unknown>;
}) {
  const [data, setData] = useState<z.infer<typeof bundle> | null>(null),
    [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    Promise.all([
      send("analytics/training"),
      send("evaluation/summary"),
      send("diagnosis/" + profile.goal),
    ])
      .then((r) => {
        if (live) setData(bundle.parse(r));
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [send, profile.goal, profile.snapshot]);
  if (!data)
    return <p role="status">{error || "Loading training analysis…"}</p>;
  const [stats, impact, why] = data;
  const today = new Date().toISOString().slice(0, 10);
  const end = Date.parse(Object.keys(stats.activity).sort().at(-1) ?? today);
  return (
    <>
      <section className="paper">
        <h2>Practice activity</h2>
        <p>
          {stats.current} day current streak · {stats.longest} day longest
          streak. The grid covers the last 84 days through{" "}
          {new Date(end).toISOString().slice(0, 10)}.
        </p>
        <div className="heatmap">
          {Array.from({ length: 84 }, (_, i) => {
            const date = new Date(end - (83 - i) * 86400000)
                .toISOString()
                .slice(0, 10),
              n = stats.activity[date] ?? 0;
            return (
              <span
                key={date}
                title={date + " · " + n + " episodes started"}
                aria-label={date + " · " + n + " episodes started"}
                style={{
                  background: n
                    ? "hsl(103 32% " + Math.max(28, 73 - n * 8) + "%)"
                    : "var(--edge)",
                }}
              />
            );
          })}
        </div>
        <h2>First-attempt solves</h2>
        {stats.bands.length ? (
          <table>
            <thead>
              <tr>
                <th>Difficulty band</th>
                <th>Solved</th>
                <th>First attempt</th>
              </tr>
            </thead>
            <tbody>
              {stats.bands.map((b) => (
                <tr key={b.rating}>
                  <td>
                    {b.rating}–{b.rating + 199}
                  </td>
                  <td>{b.count}</td>
                  <td>{Math.round(b.firstAc * 100)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p>Insufficient solved episodes.</p>
        )}
      </section>
      <section className="paper">
        <h2>Why this path?</h2>
        <p>Goal · {profile.goal}</p>
        {why.hypotheses.map((h) => (
          <details key={h.id}>
            <summary>
              {h.id} · {h.finding}
            </summary>
            <p>
              {h.n} resolved episodes · mastery band {Math.round(h.lower * 100)}
              –{Math.round(h.upper * 100)}%.
            </p>
            <p>
              {h.evidence.length
                ? h.evidence.join(" · ")
                : "No matching direct episodes."}
            </p>
          </details>
        ))}
      </section>
      <section className="paper">
        <h2>Learning effectiveness</h2>
        {"reason" in impact ? (
          <p>{impact.reason}</p>
        ) : (
          <>
            <p>
              Comparing {impact.days} days either side of the first path on{" "}
              {impact.start.slice(0, 10)}. Shared difficulty bands are weighted
              by their pre-path counts.
            </p>
            {[
              ["Path concepts", impact.path],
              ["Comparison concepts", impact.control],
            ].map(([title, v]) => {
              const result = v as z.infer<typeof change>;
              return (
                <p key={String(title)}>
                  <strong>{String(title)}</strong> · {result.before} before and{" "}
                  {result.after} after.{" "}
                  {result.estimate === null
                    ? "Insufficient matched data."
                    : (result.estimate * 100).toFixed(1) +
                      " percentage-point change, 95% bootstrap interval " +
                      (result.low! * 100).toFixed(1) +
                      " to " +
                      (result.high! * 100).toFixed(1) +
                      "."}
                </p>
              );
            })}
            <p>
              Difference-in-differences ·{" "}
              {impact.did === null
                ? "insufficient data"
                : (impact.did * 100).toFixed(1) + " percentage points"}
            </p>
          </>
        )}
      </section>
    </>
  );
}
