"use client";
import { Icon } from "@/components/ui/icon";
import { useMemo, useState } from "react";
import { failureReplay, type reportFromRows } from "@prereq/engine";
type Report = ReturnType<typeof reportFromRows>;
const label = (s: string) => s.replaceAll("-", " ");
export function Intelligence({
  report: r,
  assess,
}: {
  report: Report;
  assess: (id: string) => void;
}) {
  const d = r.dashboard!,
    m = d.mission;
  const journeys = useMemo(
    () => failureReplay(r.rows, new Date(r.fetchedAt)),
    [r.rows, r.fetchedAt],
  );
  const [journey, setJourney] = useState(0);
  const [step, setStep] = useState(0);
  const current = journeys[journey] ?? journeys[0];
  const flags = d.topics.filter((t) => t.falseMastery);
  return (
    <div className="intelligence">
      <h2>Daily mission</h2>
      <p>
        {m.today} UTC · {m.sessionLimit} allocated minutes · {m.week} active
        days in the last week.{" "}
        {m.week < 3 || m.struggles >= 3
          ? "A shorter session supports a return to consistent practice."
          : "Your session uses your daily time preference."}
      </p>
      {m.selected.map((task) => (
        <article className="mission-item" key={task.id}>
          <small>
            {task.minutes} min ·{" "}
            {task.minutes < task.fullMinutes
              ? "Partial practice block"
              : "Practice block"}
          </small>
          <h3>{label(task.id)}</h3>
          {task.pick ? (
            <a className="icon-link" href={task.pick.url}>
              {task.pick.name} · rating {task.pick.rating}{" "}
              <Icon name="arrow-up-right" size={15} />
            </a>
          ) : (
            <p>
              Trace a worked example and an edge case for this prerequisite.
              Record the outcome in your history.
            </p>
          )}
          {d.topics.find((t) => t.id === task.id)?.check && (
            <button onClick={() => assess(task.id)}>
              Take a concept check
            </button>
          )}
          <details>
            <summary>Why this mission?</summary>
            <p>
              All direct prerequisites are cleared. Priority is{" "}
              {task.value.toFixed(2)} points after scaling by the fraction of
              the task that fits today.
            </p>
            <dl className="reason-grid">
              {Object.entries(task.reasons).map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v.toFixed(2)}</dd>
                </div>
              ))}
            </dl>
          </details>
        </article>
      ))}
      {m.completed.map((t) => (
        <p key={t.id}>
          Completed today · {label(t.id)} · independent solve recorded.
        </p>
      ))}
      {!m.selected.length && (
        <p>
          {m.completed.length
            ? "Today's eligible work is complete."
            : "Choose a goal or record practice to generate an eligible mission."}
        </p>
      )}
      <details>
        <summary>False mastery checks</summary>
        <p>
          Accepted verdicts alone cannot establish independence. The engine
          checks reported assistance against first attempts on unseen concept
          questions.
        </p>
        {flags.map((t) => (
          <div key={t.id} className="mission-item">
            <strong>{label(t.id)}</strong>
            <p>
              {t.falseMastery}. {t.independent} independent, {t.editorial}{" "}
              editorial, {t.hinted} hinted and {t.unknown} unspecified solves.
              Model confidence {t.confidence}%.
            </p>
            {t.check?.missed.map((q) => (
              <p key={q}>Missed · {q}</p>
            ))}
            {t.check && (
              <button onClick={() => assess(t.id)}>
                Validate with a fresh check
              </button>
            )}
          </div>
        ))}
        {!flags.length && (
          <p>
            No conflicting mastery signal is supported by the current evidence.
          </p>
        )}
      </details>
      <details>
        <summary>Failure replay</summary>
        {current ? (
          <>
            <label>
              Problem journey
              <select
                value={Math.min(journey, journeys.length - 1)}
                onChange={(e) => {
                  setJourney(+e.target.value);
                  setStep(0);
                }}
              >
                {journeys.map((j, i) => (
                  <option key={j.platform + "/" + j.problem} value={i}>
                    {j.platform} / {j.problem} · {j.errors} unsuccessful
                    attempts
                  </option>
                ))}
              </select>
            </label>
            <p>
              {current.repeated} consecutive repeated error verdicts. Elapsed
              intervals include time away from the problem. The verdict alone
              cannot identify the underlying code mistake.
            </p>
            <label>
              Replay position: attempt{" "}
              {Math.min(step + 1, current.events.length)} of{" "}
              {current.events.length}
              <input
                type="range"
                min={0}
                max={current.events.length - 1}
                value={Math.min(step, current.events.length - 1)}
                onChange={(e) => setStep(+e.target.value)}
              />
            </label>
            <div aria-live="polite">
              Observed verdict:{" "}
              {
                current.events[Math.min(step, current.events.length - 1)]
                  .verdict
              }
            </div>
            <ol className="replay-track">
              {current.events.slice(0, step + 1).map((e, i) => (
                <li key={i}>
                  <strong>{e.verdict}</strong> ·{" "}
                  {new Date(e.at).toLocaleString()}{" "}
                  {e.gapMinutes !== null
                    ? " · " + e.gapMinutes + " min since previous attempt"
                    : ""}
                  {e.assistance !== "unknown" ? " · " + e.assistance : ""}
                </li>
              ))}
            </ol>
          </>
        ) : (
          <p>No unsuccessful attempts in eligible history yet.</p>
        )}
      </details>
      <details>
        <summary>Knowledge transfer</summary>
        <p>
          Goal-related concepts are ranked first, then by immediately available
          next stages and remaining descendants. These are graph opportunities
          conditional on mastering the concept.
        </p>
        {d.transfer
          .filter((x) => x.descendants.length)
          .slice(0, 5)
          .map((t) => (
            <details key={t.id}>
              <summary>
                {label(t.id)} · {t.immediate.length} immediate unlocks ·{" "}
                {t.descendants.length} downstream concepts
              </summary>
              <p>
                {t.ready ? "Ready to practise." : "Prerequisite work remains."}{" "}
                {t.onPath ? "On your goal path." : ""}
              </p>
              <p>
                Immediate unlocks ·{" "}
                {t.immediate.map(label).join(", ") || "None yet"}
              </p>
              <p>Downstream · {t.descendants.map(label).join(", ")}</p>
            </details>
          ))}
        <details>
          <summary>How to interpret the scores</summary>
          <p>
            Mastery estimates solve probability at a concept’s reference rating.
            Tag weights distribute each resolved episode across related
            concepts. Editorial solves receive no independent success credit.
            Hinted solves receive reduced weight. Confidence is the percentage
            reduction from the initial 350-point uncertainty. Retention alerts
            use a 21-day inactivity rule.
          </p>
          <p>
            The daily selector maximises the sum of its displayed priority
            points under the allocated minutes. Those points express planning
            preferences, not predicted rating gain.
          </p>
        </details>
      </details>
    </div>
  );
}
