import "../interior.css";
import Link from "next/link";
import { demoSchema, type DemoReport, type Concept } from "@prereq/shared";
import { Atlas } from "../atlas";
import { AppShell, NavGroup } from "../app-shell";
import { Icon } from "@/components/ui/icon";

type Tab = "overview" | "path" | "atlas" | "evidence";
const titles = {
  overview: "Training overview",
  path: "Learning path",
  atlas: "Concept atlas",
  evidence: "Practice evidence",
};
const nav = {
  overview: "Overview",
  path: "Learning path",
  atlas: "Concept atlas",
  evidence: "Practice evidence",
};
const tabs = Object.keys(titles) as Tab[];
const pct = (n: number) => Math.round(n * 100) + "%";
function Brand() {
  return (
    <div className="brand">
      <svg viewBox="0 0 32 32" width="32" height="32" aria-hidden="true">
        <rect width="32" height="32" fill="#243aba" rx="7" />
        <path d="m6 21 8-14h5l-8 14zm8 4 9-16 3 5-6 11z" fill="white" />
      </svg>
      AlgoGenome
    </div>
  );
}
function Trend({ report }: { report: DemoReport }) {
  const values = report.trend;
  const xy = (i: number, n: number) =>
    ((i / (values.length - 1)) * 520).toFixed(1) +
    "," +
    (118 - 110 * n).toFixed(1);
  const line = values.map((v, i) => xy(i, v.estimate)).join(" ");
  const band = [
    ...values.map((v, i) => xy(i, v.high)),
    ...values.map((v, i) => xy(i, v.low)).reverse(),
  ].join(" ");
  return (
    <div className="chart">
      <div className="chart-title">
        <h2>Mastery trend</h2>
        <span className="legend">{report.trendLabel}</span>
      </div>
      <div className="plot">
        <div className="ticks">
          <span>100%</span>
          <span>50%</span>
          <span>0%</span>
        </div>
        <svg
          viewBox="0 0 520 124"
          preserveAspectRatio="none"
          role="img"
          aria-label={
            report.trendLabel +
            " mastery from " +
            pct(values[0].estimate) +
            " to " +
            pct(values.at(-1)!.estimate) +
            ", shaded one standard deviation band."
          }
        >
          {[8, 63, 118].map((y) => (
            <path
              key={y}
              d={`M0 ${y}H520`}
              stroke="#d7d5cd"
              strokeDasharray="3 5"
            />
          ))}
          <polygon points={band} fill="#e97646" opacity=".16" />
          <polyline
            points={line}
            fill="none"
            stroke="#d4522e"
            strokeWidth="2.8"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      </div>
      <div className="axis">
        <span>Day 1</span>
        <span>Day {Math.round(report.horizon / 2)}</span>
        <span>Day {report.horizon}</span>
      </div>
    </div>
  );
}
function Network({ focus, goal }: { focus: Concept; goal: Concept }) {
  return (
    <div className="network">
      <svg
        viewBox="0 0 320 130"
        role="img"
        aria-label={
          focus.requires.length +
          " prerequisites lead to " +
          focus.name +
          ", a prerequisite for " +
          goal.name
        }
      >
        <defs>
          <pattern
            id="dots"
            width="13"
            height="13"
            patternUnits="userSpaceOnUse"
          >
            <circle cx="1" cy="1" r=".8" fill="#718075" />
          </pattern>
        </defs>
        <rect width="320" height="130" fill="url(#dots)" />
        {focus.requires.map((p, i) => {
          const y = 22 + i * 74;
          return (
            <g key={p}>
              <path
                d={`M27 ${y} H67 L108 64 H145`}
                fill="none"
                stroke="#a4af9d"
                strokeWidth="1.5"
              />
              <circle cx="27" cy={y} r="6" fill="#b6c5ad" />
            </g>
          );
        })}
        <path d="M151 64H294" stroke="#f99162" strokeDasharray="4 4" />
        <circle cx="150" cy="64" r="26" fill="#f58250" opacity=".12" />
        <circle cx="150" cy="64" r="14" fill="#f88756" />
        <circle cx="150" cy="64" r="5" fill="#2b342e" />
        <circle
          cx="294"
          cy="64"
          r="7"
          fill="#29362e"
          stroke="#e5e6cd"
          strokeWidth="2"
        />
      </svg>
    </div>
  );
}
function Stage({
  c,
  active,
  index,
}: {
  c: Concept;
  active: boolean;
  index: number;
}) {
  return (
    <li className={"stage " + (active ? "active" : "")}>
      <b className="number">{String(index + 1).padStart(2, "0")}</b>
      <div>
        <strong>{c.name}</strong>
        <small>
          {c.solved} independent solves / {c.attempts} episodes
        </small>
      </div>
      <span className="badge">{active ? "Current focus" : c.status}</span>
    </li>
  );
}

/** Serve the learner workspace using the same checked report as the API. */
export default async function Workspace({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; day?: string; persona?: string }>;
}) {
  const params = await searchParams;
  const tab = tabs.find((key) => key === params.view) ?? "overview",
    day = params.day === "42" ? 42 : 28;
  const persona = ["A", "B", "C", "D"].find((x) => x === params.persona) ?? "A";
  const url = (t: Tab, d = day) =>
    `/demo?view=${t}&day=${d}&persona=${persona}`;
  let report: DemoReport;
  try {
    const response = await fetch(
      (process.env.API_ORIGIN || "http://127.0.0.1:3001") +
        "/api/demo?day=" +
        day +
        "&persona=" +
        persona,
      { cache: "no-store", signal: AbortSignal.timeout(6000) },
    );
    if (!response.ok) throw new Error();
    report = demoSchema.parse(await response.json());
  } catch {
    return (
      <main className="unavailable">
        <Brand />
        <h1>Training data unavailable</h1>
        <p>The demo API could not load the practice history.</p>
        <a href={url(tab)}>Try again</a> · <a href="/status">Service status</a>
      </main>
    );
  }
  const concept = (id: string) => report.concepts.find((c) => c.id === id)!;
  const focus = concept(report.next),
    goal = concept(report.goal);
  const count = report.episodes.filter((e) => e.solved).length;
  const pending = report.path.filter((id) => concept(id).status !== "Mastered");
  return (
    <AppShell
      title={"Sample report / " + nav[tab]}
      nav={
        <>
          <NavGroup
            title="Sample report"
            items={tabs.map((t) => ({
              label: nav[t],
              href: url(t),
              current: t === tab,
            }))}
          />
          <NavGroup
            title="Demo learners"
            items={["A", "B", "C", "D"].map((id, i) => ({
              label:
                "Learner " +
                id +
                " · " +
                [
                  "Binary search",
                  "Implementation",
                  "Modular inverse",
                  "Solve speed",
                ][i],
              href: `/demo?view=${tab}&day=${day}&persona=${id}`,
              current: id === persona,
            }))}
          />
        </>
      }
    >
      <main id="content" className="sample-studio">
        <div className="pagehead">
          <div>
            <div className="eyebrow">
              <span className="square" />
              Training workspace
            </div>
            <h1>{titles[tab]}</h1>
          </div>
          <div className="switcher" aria-label="Synthetic practice checkpoint">
            {[28, 42].map((d) => (
              <Link
                key={d}
                href={url(tab, d)}
                aria-current={d === day ? "true" : undefined}
              >
                Day {d}
              </Link>
            ))}
          </div>
        </div>
        {tab === "overview" && (
          <>
            <section className="focus">
              <div>
                <div className="eyebrow">Current practice focus</div>
                <h2>{focus.name}</h2>
                <p>
                  {focus.solved} of {focus.attempts} practice episodes solved.
                  Build this prerequisite for {goal.name.toLowerCase()}.
                </p>
                <Link className="cta" href={url("path")}>
                  Explore learning path <Icon name="arrow-right" />
                </Link>
              </div>
              <Network focus={focus} goal={goal} />
            </section>
            <section className="metrics" aria-label="Practice summary">
              {[
                ["Practice episodes", report.episodes.length],
                ["Independent solves", count],
                ["Solve rate", pct(count / report.episodes.length)],
                [
                  "Mastered concepts",
                  report.concepts.filter((c) => c.status === "Mastered").length,
                ],
              ].map(([title, n]) => (
                <div key={title}>
                  <span>{title}</span>
                  <strong>{n}</strong>
                </div>
              ))}
            </section>
            <div className="panels">
              <Trend report={report} />
              <section className="nextup">
                <div className="chart-title">
                  <h2>Up next</h2>
                  <Link href={url("path")} aria-label="Open full learning path">
                    <Icon name="arrow-up-right" />
                  </Link>
                </div>
                {[
                  focus,
                  ...pending.filter((id) => id !== focus.id).map(concept),
                ]
                  .slice(0, 3)
                  .map((c, i) => (
                    <div className="up" key={c.id}>
                      <span>{String(i + 1).padStart(2, "0")}</span>
                      <strong>{c.name}</strong>
                    </div>
                  ))}
              </section>
            </div>
          </>
        )}
        {tab === "path" && (
          <>
            <section className="paper">
              <div className="eyebrow">Training goal</div>
              <h2>{goal.name}</h2>
              <p>
                Prioritise the weakest available prerequisite. A stage completes
                after three independent solves and a lower mastery estimate of
                at least 70%.
              </p>
              <ol className="stages">
                {report.path.map((id, i) => (
                  <Stage
                    key={id}
                    c={concept(id)}
                    active={id === focus.id}
                    index={i}
                  />
                ))}
              </ol>
            </section>
            <section className="paper">
              <h2>Prerequisite diagnosis</h2>
              {report.hypotheses.map((id) => {
                const c = concept(id);
                return (
                  <div className="row" key={id}>
                    <strong>{c.name}</strong>
                    <span>
                      {pct(c.estimate)} mastery · band {pct(c.low)}–
                      {pct(c.high)} · {c.attempts} episodes
                    </span>
                  </div>
                );
              })}
              <Link className="icon-link" href={url("evidence")}>
                Inspect practice evidence <Icon name="arrow-right" size={16} />
              </Link>
            </section>
          </>
        )}
        {tab === "atlas" && <Atlas concepts={report.concepts} />}
        {tab === "evidence" && (
          <section className="paper">
            <h2>Archive practice episodes</h2>
            <p>
              Independent attempts on synthetic problems, most recent first.
            </p>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    {[
                      "Episode",
                      "Day",
                      "Concept",
                      "Rating",
                      "Retries",
                      "Minutes",
                      "Outcome",
                    ].map((h) => (
                      <th key={h}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {report.episodes.toReversed().map((e) => (
                    <tr key={e.id}>
                      <td>{e.id}</td>
                      <td>{e.day}</td>
                      <td>{concept(e.concept).name}</td>
                      <td>{e.rating}</td>
                      <td>{e.retries}</td>
                      <td>{e.minutes}</td>
                      <td>{e.solved ? "Solved" : "Unsolved"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
        <footer>
          <span>Synthetic demo history</span>
          <code>{report.snapshot}</code>
        </footer>
      </main>
    </AppShell>
  );
}
