"use client";
import { useMemo, useState } from "react";
import {
  activityDashboard,
  conceptLabel,
  type reportFromRows,
} from "@prereq/engine";
import { coachRequest, type CoachRequest } from "@prereq/shared";
import type { PracticeRow } from "@prereq/shared";
import { AnalyticsBento } from "@/components/ui/analytics-bento";
import { Icon } from "@/components/ui/icon";
import type { ReportView } from "./results";
import "./dashboard.css";

type Report = ReturnType<typeof reportFromRows>;
// Muted tiles with dark ink stay readable in both themes.
const groupColor: Record<string, string> = {
  Foundations: "#d9d4cb",
  Techniques: "#c9dfc4",
  Math: "#c6dbef",
  "Dynamic programming": "#f2c9b1",
  Graphs: "#e0d0ee",
  Trees: "#bfe0dc",
  "Data structures": "#f1e0b0",
  Strings: "#f3c6cf",
  Geometry: "#d0d0e8",
  Other: "#e9e5de",
};
const isTopic = (s: string) => /^[a-z0-9-]{1,60}$/.test(s);

/** Aggregate-only summary for the coach; validated here so the API never sees a bad shape. */
function summary(
  report: Report,
  rows: PracticeRow[],
  target?: number,
  goal?: string,
) {
  const d = report.dashboard;
  const recent = rows.filter(
    (r) => Date.parse(r.submitted_at) > Date.now() - 30 * 86400000,
  );
  const body: CoachRequest = {
    rating: report.user.rating ?? null,
    target: target ?? null,
    goal: goal && isTopic(goal) ? goal : null,
    focus: report.focus && isTopic(report.focus) ? report.focus : null,
    locked: Boolean(report.locked),
    solved: report.solved,
    attempted: report.problems,
    recentSubmissions: recent.length,
    acceptance: rows.length
      ? rows.filter((r) => r.verdict === "AC").length / rows.length
      : null,
    priorities: report.priorities
      .filter((p) => isTopic(p.topic))
      .map(({ topic, problems, unresolved, retries }) => ({
        topic,
        problems,
        unresolved,
        retries,
      })),
    weakest: [...report.mastery]
      .filter((m) => isTopic(m.topic))
      .sort((a, b) => a.estimate - b.estimate)
      .slice(0, 8)
      .map(({ topic, status, estimate, episodes }) => ({
        topic,
        status,
        estimate: Math.min(1, Math.max(0, estimate)),
        episodes,
      })),
    path: (d?.roadmap ?? [])
      .map((s) => s.id)
      .filter(isTopic)
      .slice(0, 10),
  };
  return coachRequest.parse(body);
}

function Coach({
  report,
  rows,
  target,
  goal,
}: {
  report: Report;
  rows: PracticeRow[];
  target?: number;
  goal?: string;
}) {
  const [state, setState] = useState<
    | { kind: "idle" | "loading" }
    | { kind: "advice"; text: string; model: string }
    | { kind: "fallback"; reason: string }
  >({ kind: "idle" });
  const first = report.dashboard?.roadmap[0];
  const builtIn = first
    ? `Focus next: ${conceptLabel(first.id)}. Why: ${first.reason}. This week: ${first.pick ? `start with ${first.pick.name} (rating ${first.pick.rating})` : "take a concept check to confirm the prerequisite"}, then follow the roadmap in order.`
    : "Record a few more submissions or take a concept check so the coach has evidence to work with.";
  async function ask() {
    setState({ kind: "loading" });
    try {
      const response = await fetch("/api/coach", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Prereq-Request": "1",
        },
        body: JSON.stringify(summary(report, rows, target, goal)),
        signal: AbortSignal.timeout(30000),
      });
      const data = await response.json().catch(() => ({}));
      if (response.ok)
        setState({ kind: "advice", text: data.advice, model: data.model });
      else
        setState({
          kind: "fallback",
          reason: data.message ?? "The AI coach is unavailable right now.",
        });
    } catch {
      setState({
        kind: "fallback",
        reason: "The AI coach could not be reached.",
      });
    }
  }
  return (
    <section
      className="coach"
      aria-labelledby="coach-title"
      aria-busy={state.kind === "loading"}
    >
      <div className="coach-head">
        <div>
          <p className="eyebrow">AI study coach · optional</p>
          <h2 id="coach-title">Turn this profile into a weekly plan</h2>
          <p>
            Sends only counts, concept ids and mastery estimates to Gemini.
            Never your handle or code, and it pauses during live contests.
          </p>
        </div>
        <button
          type="button"
          className="coach-button"
          onClick={ask}
          disabled={state.kind === "loading" || Boolean(report.locked)}
        >
          {state.kind === "loading"
            ? "Thinking…"
            : state.kind === "idle"
              ? "Get a study plan"
              : "Ask again"}
          <span aria-hidden="true">
            <Icon name="sparkle" size={16} />
          </span>
        </button>
      </div>
      <div role="status" aria-live="polite">
        {state.kind === "advice" && (
          <>
            <p className="coach-text">{state.text}</p>
            <small className="coach-note">
              Generated by {state.model} from your aggregated statistics. Check
              it against the roadmap.
            </small>
          </>
        )}
        {state.kind === "fallback" && (
          <>
            <p className="coach-note">
              {state.reason} Showing the built-in recommendation instead.
            </p>
            <p className="coach-text">{builtIn}</p>
          </>
        )}
      </div>
    </section>
  );
}

export function Dashboard({
  report,
  rows,
  target,
  goal,
  open,
}: {
  report: Report;
  rows: PracticeRow[];
  target?: number;
  goal?: string;
  open: (view: ReportView | "Assessment" | "Upload" | "Manual") => void;
}) {
  const a = useMemo(() => activityDashboard(rows), [rows]);
  const first = report.dashboard?.roadmap[0];
  const focus = report.focus;
  const gap = report.priorities.find((p) => p.topic === focus);
  return (
    <div className="dash">
      <header className="dash-head">
        <div>
          <p className="eyebrow">
            Dashboard · {rows.length} submissions analysed
          </p>
          <h1>
            {focus
              ? "Focus: " + conceptLabel(focus)
              : first
                ? "Next: " + conceptLabel(first.id)
                : "Your practice at a glance"}
          </h1>
          <p>
            {gap
              ? `${gap.unresolved} of ${gap.problems} problems here are still unresolved. `
              : ""}
            {first && first.id !== focus
              ? `The roadmap starts with ${conceptLabel(first.id)}, a prerequisite: ${first.reason.toLowerCase()}.`
              : first
                ? first.reason + "."
                : "Import history or log practice to unlock the diagnosis and roadmap."}
          </p>
        </div>
        <nav className="dash-actions" aria-label="Quick actions">
          <button type="button" onClick={() => open("Gap explorer")}>
            <Icon name="target" /> Diagnosis
          </button>
          <button type="button" onClick={() => open("Intelligence")}>
            <Icon name="list" /> Today&apos;s practice
          </button>
          <button type="button" onClick={() => open("Roadmap")}>
            <Icon name="map" /> Roadmap
          </button>
          <button type="button" onClick={() => open("Assessment")}>
            <Icon name="sparkle" /> Concept check
          </button>
        </nav>
      </header>
      <Coach report={report} rows={rows} target={target} goal={goal} />
      {a ? (
        <AnalyticsBento
          currency=""
          credit={false}
          fontFamily="var(--font-sans-stack)"
          monoFamily="var(--font-mono-stack)"
          colors={{
            revenue: ["var(--leaf)", "var(--accent)"],
            desktop: ["#7fb878", "#2f7a3b"],
            mobile: ["#f0a77f", "#a24a26"],
            radar: "var(--accent)",
          }}
          revenue={{
            label: "Problems solved",
            value: a.solved.total,
            delta: a.solved.delta,
            note: a.solved.averageRating ? (
              <>
                Avg. rating solved, 30 days <b>{a.solved.averageRating}</b>
              </>
            ) : (
              "No rated solves in the last 30 days"
            ),
            caption: "Cumulative, last 30 days",
            series: a.solved.series,
          }}
          sessions={{
            label: "Submissions",
            value: a.hours.total,
            delta: a.hours.delta,
            note: "By hour of day, last 4 weeks",
            desktop: a.hours.accepted,
            mobile: a.hours.rejected,
            labels: {
              desktop: "Accepted",
              mobile: "Rejected",
              prior: "Earlier 4-week blocks",
              current: "last 4 weeks",
            },
          }}
          categories={{
            title: "Where your practice goes",
            groups: a.categories.groups.map((g) => ({
              id: g,
              name: g,
              color: groupColor[g] ?? "#d9d4cb",
              ink: "dark" as const,
            })),
            periods: a.categories.periods,
            items: a.categories.items,
            table: a.categories.table,
          }}
          seasonality={{
            title: "Practice rhythm by month",
            metric: "Submissions",
            years: a.years,
          }}
        />
      ) : (
        <section className="dash-empty">
          <h2>No submissions yet</h2>
          <p>
            The dashboard fills in from your history: solves over time, when you
            practise, which concepts take your time, and monthly rhythm.
          </p>
          <div>
            <button type="button" onClick={() => open("Upload")}>
              Import history
            </button>
            <button type="button" onClick={() => open("Manual")}>
              Log a submission
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
