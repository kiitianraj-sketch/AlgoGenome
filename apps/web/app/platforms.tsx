import "./catalog.css";
import {
  conceptLabel,
  conceptNodes,
  type PlatformSummary,
} from "@prereq/engine";
import Link from "next/link";

const names = {
  codeforces: "Codeforces",
  leetcode: "LeetCode",
  codechef: "CodeChef",
} as const;
/** Easiest concept that practises each graph tag; this is where a weak tag starts. */
const entryConcept = new Map<string, { id: string; core: number }>();
for (const c of [...conceptNodes].sort((a, b) => a.core - b.core))
  for (const t of c.tags) if (!entryConcept.has(t)) entryConcept.set(t, c);

/** Cross-platform coverage: which concept areas have the fewest solves, and a one-click goal. */
export function PlatformPanel({
  platforms,
  target,
  goal,
  choose,
}: {
  platforms: PlatformSummary[];
  target: number;
  goal?: string;
  choose: (concept: string) => void;
}) {
  const live = platforms.filter((p) => !p.error);
  const rows = [...entryConcept.entries()]
    .map(([tag, concept]) => ({
      tag,
      concept,
      counts: live.map((p) => p.coverage[tag] ?? 0),
    }))
    .map((r) => ({ ...r, total: r.counts.reduce((a, b) => a + b, 0) }));
  const reachable = rows
    .filter((r) => r.concept.core <= target + 200)
    .sort((a, b) => a.total - b.total || a.concept.core - b.concept.core);
  const weakest = reachable.slice(0, 4);
  return (
    <section className="platforms" aria-labelledby="platforms-title">
      <div className="platforms-head">
        <p className="eyebrow">Connected judges</p>
        <h2 id="platforms-title">Where your practice comes from</h2>
      </div>
      <ul className="platform-cards">
        {platforms.map((p) => (
          <li key={p.platform} data-error={p.error ? "" : undefined}>
            <span className="tag">{names[p.platform]}</span>
            <a href={p.profile} target="_blank" rel="noreferrer">
              {p.handle}
            </a>
            {p.error ? (
              <p role="alert">{p.error}</p>
            ) : (
              <dl>
                <div>
                  <dt>Rating</dt>
                  <dd>{p.rating ?? "Unrated"}</dd>
                </div>
                <div>
                  <dt>Solved</dt>
                  <dd>{p.solved ?? "—"}</dd>
                </div>
              </dl>
            )}
            {p.note && <p className="note">{p.note}</p>}
          </li>
        ))}
      </ul>
      {live.length > 0 && (
        <>
          <h3>Least-practised areas within reach of {target}</h3>
          <ol className="gap-list">
            {weakest.map((r) => (
              <li key={r.tag}>
                <div>
                  <strong>{r.tag}</strong>
                  <p>
                    {r.total
                      ? live
                          .map(
                            (p, i) => r.counts[i] + " on " + names[p.platform],
                          )
                          .join(", ") + "."
                      : "No accepted solves on any connected judge yet."}{" "}
                    The path starts at <em>{conceptLabel(r.concept.id)}</em>{" "}
                    (core rating {r.concept.core}), so its prerequisites come
                    first.
                  </p>
                </div>
                <div className="gap-actions">
                  <Link
                    href={`/problems?tag=${encodeURIComponent(r.tag)}&min=${r.concept.core - 100}&max=${r.concept.core + 300}`}
                  >
                    Problems
                  </Link>
                  <button
                    type="button"
                    disabled={goal === r.concept.id}
                    onClick={() => choose(r.concept.id)}
                  >
                    {goal === r.concept.id ? "Current goal" : "Focus here"}
                  </button>
                </div>
              </li>
            ))}
          </ol>
          <details>
            <summary>All areas by solves</summary>
            <table className="coverage-table">
              <thead>
                <tr>
                  <th scope="col">Area</th>
                  {live.map((p) => (
                    <th scope="col" key={p.platform}>
                      {names[p.platform]}
                    </th>
                  ))}
                  <th scope="col">Goal</th>
                </tr>
              </thead>
              <tbody>
                {rows
                  .sort((a, b) => a.concept.core - b.concept.core)
                  .map((r) => (
                    <tr key={r.tag}>
                      <th scope="row">{r.tag}</th>
                      {r.counts.map((n, i) => (
                        <td key={i}>{n}</td>
                      ))}
                      <td>
                        <button
                          type="button"
                          className="plain-action"
                          disabled={goal === r.concept.id}
                          onClick={() => choose(r.concept.id)}
                        >
                          {goal === r.concept.id ? "Current" : "Choose"}
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </details>
        </>
      )}
    </section>
  );
}
