"use client";
import { Icon } from "@/components/ui/icon";
import { useMemo, useState } from "react";
import {
  effectiveness,
  order,
  skillScenario,
  type reportFromRows,
} from "@prereq/engine";
import "./performance.css";
import { WorkspaceFrame } from "./workspace-frame";
import { PracticeActivity } from "./practice-activity";
import { Intelligence } from "./intelligence";
type Report = ReturnType<typeof reportFromRows>;
type Dashboard = NonNullable<Report["dashboard"]>;
type Topic = Dashboard["topics"][number];
const name = (s: string) => s.replaceAll("-", " ");
const pct = (v: number) => Math.round(v * 100) + "%";
export const reportViews = {
  Performance: "Overview",
  "Gap explorer": "Diagnosis",
  Roadmap: "Roadmap",
  Intelligence: "Daily practice",
  Progress: "Progress",
  "What-if": "Simulator",
} as const;
export type ReportView = keyof typeof reportViews;
const views = Object.keys(reportViews) as ReportView[];
function TopicPicker({
  topics,
  id,
  choose,
}: {
  topics: Topic[];
  id: string;
  choose: (v: string) => void;
}) {
  return (
    <label className="topic-control">
      Explore a concept
      <select value={id} onChange={(e) => choose(e.target.value)}>
        {topics.map((t) => (
          <option key={t.id} value={t.id}>
            {name(t.id)}
          </option>
        ))}
      </select>
    </label>
  );
}
function TopicReadout({ t }: { t: Topic }) {
  return (
    <div className="topic-readout">
      <strong>{name(t.id)}</strong>
      <span>
        {t.episodes
          ? pct(t.estimate) + " estimated mastery"
          : "Awaiting practice evidence"}
      </span>
      <span>
        Primary-topic solves: {t.independent} solo, {t.hinted} hinted,{" "}
        {t.editorial} editorial, {t.unknown} unreported.{" "}
        {t.check?.recovered ? "Independent checks passed." : ""}
      </span>
      {t.episodes > 0 && (
        <span>
          {pct(t.low)}–{pct(t.high)} model band · {t.confidence}% confidence ·{" "}
          {t.episodes} resolved episodes
        </span>
      )}
    </div>
  );
}
function Progress({
  report,
  topic,
  baseline,
}: {
  report: Report;
  topic: Topic;
  baseline?: string;
}) {
  const d = report.dashboard!;
  const [split, setSplit] = useState(
      (baseline ?? report.fetchedAt).slice(0, 10),
    ),
    [days, setDays] = useState(28);
  const start = split ? split + "T00:00:00Z" : null;
  const impact = useMemo(
    () =>
      start
        ? effectiveness(
            d.practice,
            start,
            report.focus ? order(report.focus) : [topic.id],
            days,
          )
        : null,
    [d.practice, start, report.focus, topic.id, days],
  );
  const trend = report.trend[topic.id] ?? [];
  const first = trend[0],
    last = trend.at(-1);
  const stride = Math.max(1, Math.ceil(trend.length / 90));
  const points = trend.filter(
    (_, i) => i % stride === 0 || i === trend.length - 1,
  );
  const x = (date: string) =>
    8 +
    (284 * (Date.parse(date) - Date.parse(first.date))) /
      Math.max(1, Date.parse(last!.date) - Date.parse(first.date));
  return (
    <>
      <h2>Mastery over time</h2>
      <p>{name(topic.id)} · estimates after each day with resolved practice.</p>
      {first && last ? (
        <>
          <svg
            className="trend-plot"
            viewBox="0 0 300 110"
            role="img"
            aria-label={
              name(topic.id) +
              " mastery from " +
              pct(first.estimate) +
              " to " +
              pct(last.estimate)
            }
          >
            <path d="M8 8V101H292 M8 53H292" fill="none" stroke="#d1d6cb" />
            <polyline
              fill="none"
              stroke="var(--leaf)"
              strokeWidth="2"
              points={points
                .map((v) => x(v.date) + "," + (100 - 90 * v.estimate))
                .join(" ")}
            />
            <circle
              cx={x(last.date)}
              cy={100 - 90 * last.estimate}
              r="3"
              fill="var(--leaf)"
            />
          </svg>
          <p>
            {first.date} · {pct(first.estimate)} → {last.date} ·{" "}
            {pct(last.estimate)}
          </p>
        </>
      ) : (
        <p>
          Resolve a practice problem mapped to this concept to start tracking.
        </p>
      )}
      <h2>Before and after</h2>
      <p>
        Compare resolved practice in equal UTC windows around a change in your
        training. The initial date is the day tracking began on this device.
      </p>
      <div className="dash-controls">
        <label>
          Change date
          <input
            type="date"
            max={report.fetchedAt.slice(0, 10)}
            value={split}
            onChange={(e) => setSplit(e.target.value)}
          />
        </label>
        <label>
          Window
          <select value={days} onChange={(e) => setDays(+e.target.value)}>
            {[7, 14, 28].map((n) => (
              <option key={n} value={n}>
                {n} days on each side
              </option>
            ))}
          </select>
        </label>
      </div>
      {impact && (
        <>
          <p>
            {Date.parse(report.fetchedAt) <
            Date.parse(impact.start) + days * 86400000
              ? "The after window is still collecting evidence."
              : "Both observation windows have elapsed."}
          </p>
          {[
            ["Roadmap concepts", impact.path],
            ["Other concepts", impact.control],
          ].map((pair) => {
            const [title, v] = pair as [string, typeof impact.path];
            return (
              <div className="dash-line" key={title}>
                <strong>{title}</strong>
                <span>
                  {v.beforeRate !== null && (
                    <>
                      {pct(v.beforeRate)} → {pct(v.afterRate!)} ·{" "}
                    </>
                  )}
                  {v.before} before · {v.after} after
                </span>
                <span>
                  {v.estimate === null
                    ? "Need 5 observations per window in shared difficulty bands"
                    : (v.estimate >= 0 ? "+" : "") +
                      Math.round(100 * v.estimate) +
                      " pp solve-rate change (" +
                      Math.round(100 * v.low!) +
                      " to " +
                      Math.round(100 * v.high!) +
                      " pp bootstrap interval)"}
                </span>
              </div>
            );
          })}
          <p>
            Changes compare solve rates without editorial assistance at
            comparable difficulty. Other factors can affect the result.
          </p>
        </>
      )}
    </>
  );
}
export function Results({
  report: r,
  baseline,
  assess,
  view: shown,
  onView,
}: {
  report: Report;
  baseline?: string;
  assess: (topic: string) => void;
  /** Controlled section; the host renders the section nav itself. */
  view?: ReportView;
  onView?: (view: ReportView) => void;
}) {
  const [own, setOwn] = useState<ReportView>("Performance");
  const view = shown ?? own,
    setView = onView ?? setOwn;
  const [selection, setSelection] = useState(""),
    [group, setGroup] = useState("All"),
    [gain, setGain] = useState(100),
    [difficulty, setDifficulty] = useState<number | null>(null);
  const d = r.dashboard;
  if (!d || r.locked)
    return <p>Training analysis resumes after the contest finishes.</p>;
  const seen = d.topics.filter((t) => t.episodes),
    pick =
      d.topics.find((t) => t.id === selection) ||
      d.topics.find((t) => t.id === r.focus) ||
      seen[0] ||
      d.topics[0];
  const groups = [...new Set(d.topics.map((t) => t.group))],
    strengths = seen
      .filter((t) => t.episodes >= 3 && t.estimate >= 0.65)
      .sort((a, b) => b.low - a.low),
    weak = d.topics
      .filter((t) => t.finding)
      .sort((a, b) => b.failed - a.failed);
  const navigate = (id: string, tab: typeof view) => {
    setSelection(id);
    setView(tab);
  };
  const button = (id: string, tab: typeof view) => (
    <button className="concept-link" key={id} onClick={() => navigate(id, tab)}>
      {name(id)}
    </button>
  );
  const scenario = skillScenario(pick.theta, difficulty ?? pick.core, gain);
  const gainAtCore = skillScenario(pick.theta, pick.core, gain);
  const clears =
    pick.status !== "Mastered" &&
    pick.solved >= 3 &&
    skillScenario(pick.theta - pick.sigma, pick.core, gain).after >= 0.7;
  const unlocked = clears
    ? d.topics.filter(
        (t) =>
          t.requires.includes(pick.id) &&
          t.requires.every(
            (id) =>
              id === pick.id ||
              d.topics.find((n) => n.id === id)?.status === "Mastered",
          ),
      )
    : [];
  const bottleneck = d.topics.find((t) => t.id === d.ranked[0]) ?? weak[0];
  const focusTopic = d.topics.find((t) => t.id === r.focus) ?? seen[0];
  const trend = focusTopic ? (r.trend[focusTopic.id] ?? []) : [];
  const delta =
    trend.length > 1
      ? Math.round(100 * (trend[trend.length - 1].estimate - trend[0].estimate))
      : null;
  const mission = d.mission.selected[0];
  return (
    <article className="live-results performance">
      <header className="dashboard-head">
        <div>
          <p className="eyebrow">Learner profile</p>
          <h1>{r.user.handle}</h1>
          <p>
            {r.user.rank ?? "Practice profile"}
            {r.user.rating ? " · " + r.user.rating + " rating" : ""}
          </p>
        </div>
        <dl className="mast-stats">
          <div>
            <dt>Solved</dt>
            <dd>{r.solved}</dd>
          </div>
          <div>
            <dt>Attempted</dt>
            <dd>{r.problems}</dd>
          </div>
          <div>
            <dt>Concepts observed</dt>
            <dd>{seen.length}</dd>
          </div>
        </dl>
      </header>
      <WorkspaceFrame
        title="Practice report"
        current={view}
        sections={onView ? [] : views}
        select={setView}
        label={(v) => reportViews[v]}
      >
        {view === "Performance" && (
          <>
            <div className="next-session">
              <div>
                <p className="eyebrow">Today's practice</p>
                <h2>
                  {mission
                    ? name(mission.id)
                    : d.mission.completed.length
                      ? "Daily mission complete"
                      : "Build your practice baseline"}
                </h2>
                <p>
                  {mission
                    ? [
                        mission.minutes + " min",
                        mission.pick?.name,
                        mission.pick && "Rating " + mission.pick.rating,
                      ]
                        .filter(Boolean)
                        .join(" · ")
                    : "Use a concept check to add fresh evidence to your profile."}
                </p>
              </div>
              {mission ? (
                <button onClick={() => setView("Intelligence")}>
                  Open daily practice <Icon name="arrow-right" />
                </button>
              ) : (
                <button onClick={() => assess("")}>
                  Start a concept check <Icon name="arrow-right" />
                </button>
              )}
            </div>
            <PracticeActivity rows={r.rows} asOf={r.fetchedAt} />
            <dl className="decision-list">
              <div>
                <dt>Current level</dt>
                <dd>
                  {r.user.rating
                    ? "Codeforces rating " + r.user.rating
                    : "Unrated profile"}{" "}
                  · {r.solved} of {r.problems} problems solved across{" "}
                  {seen.length} observed concepts.
                </dd>
              </div>
              <div>
                <dt>Priority gap</dt>
                <dd>
                  {bottleneck ? (
                    <>
                      <button
                        className="concept-link"
                        onClick={() => navigate(bottleneck.id, "Gap explorer")}
                      >
                        {name(bottleneck.id)}
                      </button>{" "}
                      {bottleneck.finding} · {bottleneck.failed} difficult
                      episodes · {bottleneck.confidence}% model confidence.
                    </>
                  ) : (
                    "A priority gap needs more evidence. Record a practice outcome or take a concept check."
                  )}
                </dd>
              </div>
              <div>
                <dt>Progress</dt>
                <dd>
                  {delta === null || !focusTopic ? (
                    "Two observed practice days for the same concept are needed to show a change."
                  ) : (
                    <>
                      {name(focusTopic.id)} · {delta > 0 ? "+" : ""}
                      {delta} percentage points in estimated mastery from{" "}
                      {trend[0].date} to {trend[trend.length - 1].date}.
                    </>
                  )}
                </dd>
              </div>
            </dl>
            <details className="skill-details">
              <summary>Explore Skill DNA, strengths and retention</summary>
              <h2>Skill DNA</h2>
              <p>
                Each bar averages observed topic mastery in one skill family.
                Select a family to inspect its topics.
              </p>
              <div className="dna">
                {groups.map((g) => {
                  const a = seen.filter((t) => t.group === g),
                    score = a.length
                      ? a.reduce((n, t) => n + t.estimate, 0) / a.length
                      : null;
                  return (
                    <button
                      aria-pressed={group === g}
                      key={g}
                      onClick={() => setGroup(group === g ? "All" : g)}
                    >
                      <span>{g}</span>
                      <span className="dna-meter">
                        <i style={{ width: pct(score ?? 0) }} />
                      </span>
                      <b>{score === null ? "—" : pct(score)}</b>
                    </button>
                  );
                })}
              </div>
              <h3>Topic mastery · {group}</h3>
              <p>
                Confidence measures reduction in model uncertainty from its
                starting level. Topic estimates use each concept’s reference
                difficulty.
              </p>
              {seen
                .filter((t) => group === "All" || group === t.group)
                .map((t) => (
                  <button
                    className="topic-row"
                    key={t.id}
                    onClick={() => navigate(t.id, "Gap explorer")}
                  >
                    <strong>{name(t.id)}</strong>
                    <span>
                      {pct(t.estimate)} mastery · {t.confidence}% confidence
                    </span>
                  </button>
                ))}
              {!seen.some((t) => group === "All" || group === t.group) && (
                <p>No resolved, mapped practice in this group yet.</p>
              )}
              <div className="dash-pair">
                <div>
                  <h3>Strengths</h3>
                  {strengths.length ? (
                    strengths
                      .slice(0, 4)
                      .map((t) => button(t.id, "Gap explorer"))
                  ) : (
                    <p>
                      Needs three resolved episodes and at least 65% estimated
                      mastery.
                    </p>
                  )}
                </div>
                <div>
                  <h3>Weakness signals</h3>
                  {weak.length ? (
                    weak.slice(0, 4).map((t) => button(t.id, "Gap explorer"))
                  ) : (
                    <p>No practice or diagnostic gap detected yet.</p>
                  )}
                </div>
              </div>
              <h3>Retention alerts</h3>
              <p>
                Review concepts with a previously credited solve and at least 21
                days since the last resolved evidence.
              </p>
              {d.alerts.length ? (
                d.alerts.map((id) => (
                  <div key={id} className="dash-line">
                    {button(id, "Gap explorer")}
                    <span>
                      {d.topics.find((t) => t.id === id)?.daysSince} days since
                      practice
                    </span>
                  </div>
                ))
              ) : (
                <p>No reviews due.</p>
              )}
            </details>
          </>
        )}
        {view === "Gap explorer" && (
          <>
            <h2>Root cause detection</h2>
            <p>
              Inspect prerequisites for{" "}
              {r.focus ? name(r.focus) : "your learning goal"}. A corroborated
              gap requires both difficult practice episodes and an unresolved
              diagnostic miss.
            </p>
            {d.ranked.length ? (
              d.ranked.map((id) => {
                const t = d.topics.find((c) => c.id === id)!;
                return (
                  <div className="dash-line" key={id}>
                    {button(id, "Gap explorer")}
                    <span>
                      {t.finding} · {t.blocked} dependent roadmap stages
                    </span>
                  </div>
                );
              })
            ) : (
              <p>No evidence-supported bottleneck on the current path.</p>
            )}
            <h3>Concept dependency graph</h3>
            <TopicPicker topics={d.topics} id={pick.id} choose={setSelection} />
            <div className="dependency-map">
              <div>
                <small>Prerequisites</small>
                {pick.requires.length ? (
                  pick.requires.map((id) => button(id, "Gap explorer"))
                ) : (
                  <span>Foundation</span>
                )}
              </div>
              <b aria-hidden="true">
                <Icon name="arrow-right" />
              </b>
              <strong>{name(pick.id)}</strong>
              <b aria-hidden="true">
                <Icon name="arrow-right" />
              </b>
              <div>
                <small>Unlocks</small>
                {pick.unlocks.length ? (
                  pick.unlocks.map((id) => button(id, "Gap explorer"))
                ) : (
                  <span>End of branch</span>
                )}
              </div>
            </div>
            <TopicReadout t={pick} />
            <h3>{pick.finding ?? "Supporting evidence"}</h3>
            {pick.evidence.map((e) => (
              <p key={e.platform + e.key + e.date}>
                {e.platform} / {e.key} · {e.state} · {e.attempts} attempts ·{" "}
                {e.assistance === "editorial" ? "editorial used · " : ""}
                {e.date.slice(0, 10)}
              </p>
            ))}
            {pick.check?.missed.map((s) => (
              <p key={s}>Missed check · {s}</p>
            ))}
            {pick.check?.passed.map((s) => (
              <p key={s}>Passed check · {s}</p>
            ))}
            {!pick.evidence.length &&
              !pick.check?.missed.length &&
              !pick.check?.passed.length && (
                <p>No direct gap evidence recorded for this concept.</p>
              )}
            {pick.check && (
              <button onClick={() => assess(pick.id)}>
                Open adaptive assessment
              </button>
            )}
          </>
        )}
        {view === "Roadmap" && (
          <>
            <h2>
              {r.focus ? "Roadmap to " + name(r.focus) : "Learning roadmap"}
            </h2>
            <p>
              {d.daily} minutes per practice day. Supported bottlenecks and
              their prerequisites come first. A session can continue across
              days.
            </p>
            <p>
              {d.pace} pace · targeting about {pct(d.targetChance)} solve
              probability.{" "}
              {d.pace === "Steady"
                ? "The pace adjusts when the difficulty-adjusted change over comparable training windows is clearly positive or negative."
                : d.pace === "Stretch"
                  ? "Improved outcomes support a harder next problem."
                  : "Recent outcomes favor a higher-probability practice problem."}
            </p>
            {d.roadmap.map((s) => (
              <div className="stage" key={s.id}>
                <small>
                  Day {s.start}
                  {s.end > s.start ? "–" + s.end : ""} · {s.minutes} min
                </small>
                <div>
                  <h3>{name(s.id)}</h3>
                  <p>{s.reason}.</p>
                  {s.pick ? (
                    <>
                      <a className="icon-link" href={s.pick.url}>
                        {s.pick.name} <Icon name="arrow-up-right" size={15} />
                      </a>
                      <p>
                        Rating {s.pick.rating} · {s.pick.bucket} ·{" "}
                        {pct(s.pick.probability)} estimated solve chance.{" "}
                        {s.pick.expected
                          ? "Time based on your solves at similar difficulty."
                          : "25-minute practice allowance."}
                      </p>
                    </>
                  ) : (
                    <p>
                      Explain {name(s.id)} using a worked example, then test an
                      edge case. Log the outcome after this ten-minute check.
                    </p>
                  )}
                </div>
              </div>
            ))}
            {!d.roadmap.length && (
              <p>
                {r.focus
                  ? "All prerequisite stages currently meet the mastery threshold."
                  : "Choose a learning goal or add practice evidence to generate a roadmap."}
              </p>
            )}
            {r.suggestions.some(
              (s) => !d.roadmap.some((stage) => stage.pick?.key === s.key),
            ) && (
              <>
                <h3>Additional archive picks</h3>
                {r.suggestions
                  .filter(
                    (s) =>
                      !d.roadmap.some((stage) => stage.pick?.key === s.key),
                  )
                  .map((s) => (
                    <a className="report-row" key={s.key} href={s.url}>
                      {s.name}
                      <span>
                        {s.rating} · {s.bucket}{" "}
                        <Icon name="arrow-up-right" size={15} />
                      </span>
                    </a>
                  ))}
              </>
            )}
          </>
        )}
        {view === "What-if" && (
          <>
            <h2>What-if learning simulator</h2>
            <TopicPicker topics={d.topics} id={pick.id} choose={setSelection} />
            <TopicReadout t={pick} />
            <div className="dash-controls">
              <label>
                Hypothetical skill gain · {gain} rating points
                <input
                  type="range"
                  min="0"
                  max="400"
                  step="25"
                  value={gain}
                  onChange={(e) => setGain(+e.target.value)}
                />
              </label>
              <label>
                Problem difficulty · {difficulty ?? pick.core}
                <input
                  type="range"
                  min="600"
                  max="4000"
                  step="50"
                  value={difficulty ?? pick.core}
                  onChange={(e) => setDifficulty(+e.target.value)}
                />
              </label>
            </div>
            <output className="scenario">
              {pct(scenario.before)} → {pct(scenario.after)}
            </output>
            <p>
              Estimated solve chance on a single-concept problem at this
              difficulty. The scenario assumes the selected gain.{" "}
              {pick.episodes
                ? "Your recorded profile stays separate from this projection."
                : "The starting estimate uses the model prior because this topic has no practice evidence."}
            </p>
            <h3>Projected roadmap impact</h3>
            <p>
              Reference-difficulty mastery would move from{" "}
              {pct(gainAtCore.before)} to {pct(gainAtCore.after)}.{" "}
              {clears
                ? "The existing evidence would meet the mastery threshold with this gain."
                : pick.status === "Mastered"
                  ? "This stage already meets its mastery threshold."
                  : "This stage would still require stronger evidence or a larger gain."}
            </p>
            {unlocked.length > 0 && (
              <p>
                Newly available stages:{" "}
                {unlocked.map((t) => name(t.id)).join(", ")}.
              </p>
            )}
          </>
        )}
        {view === "Intelligence" && <Intelligence report={r} assess={assess} />}
        {view === "Progress" && (
          <>
            <TopicPicker topics={d.topics} id={pick.id} choose={setSelection} />
            <Progress report={r} topic={pick} baseline={baseline} />
          </>
        )}
      </WorkspaceFrame>
    </article>
  );
}
