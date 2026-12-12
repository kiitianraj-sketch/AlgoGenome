"use client";
import {
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  learningGoals,
  finishedPractice,
  parseHistory,
  reportFromRows,
  submissionKey,
  type publicHandleReport,
  type PlatformSummary,
} from "@prereq/engine";
import type { PracticeRow } from "@prereq/shared";
import { emptyLearner, learnerStore, type LearnerData } from "./learner-data";
import { diagnosticBank, diagnosticEvidence, nextCheck } from "./diagnostics";
import { Results, reportViews, type ReportView } from "./results";
import { AppShell, NavGroup } from "./app-shell";
import { Icon } from "@/components/ui/icon";
import { PlatformPanel } from "./platforms";
import { Dashboard } from "./dashboard";
type Source = Awaited<ReturnType<typeof publicHandleReport>> & {
  key?: string;
  platforms?: PlatformSummary[];
};
export type Entry = "Codeforces" | "Upload" | "Manual" | "Saved";
const label = (s: string) => s.replaceAll("-", " ");
export function Learner({
  source,
  entry,
  exit,
}: {
  source: Source | null;
  entry: Entry;
  exit: () => void;
}) {
  const key = source
    ? (source.key ?? "cf:" + source.user.handle.toLowerCase())
    : "local";
  const [data, setData] = useState(emptyLearner),
    [ready, setReady] = useState(false),
    [temporary, setTemporary] = useState(false),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [tab, setTab] = useState(
      entry === "Codeforces" || entry === "Saved" ? "Dashboard" : entry,
    ),
    [view, setView] = useState<ReportView>("Performance"),
    [page, setPage] = useState(0),
    [assessmentTopic, setAssessmentTopic] = useState(""),
    [explanation, setExplanation] = useState("");
  useEffect(() => {
    let current = true;
    learnerStore(key, (s) =>
      s.trackingSince ? s : { ...s, trackingSince: new Date().toISOString() },
    )
      .then((s) => {
        if (current) {
          setData(s);
          setReady(true);
        }
      })
      .catch(() => {
        if (current) {
          setTemporary(true);
          setReady(true);
          setMessage(
            "Device storage is unavailable. Changes last for this session.",
          );
        }
      });
    return () => {
      current = false;
    };
  }, [key, entry, source]);
  const rows = useMemo(() => {
    const merged = new Map<string, PracticeRow>();
    for (const row of [...data.rows, ...(source?.rows ?? [])]) {
      const id = submissionKey(row);
      merged.set(
        id,
        data.assistance[id] ? { ...row, assistance: data.assistance[id] } : row,
      );
    }
    return [...merged.values()].sort((a, b) =>
      b.submitted_at.localeCompare(a.submitted_at),
    );
  }, [data, source]);
  const checks = useMemo(() => diagnosticBank(key), [key]);
  const evidence = useMemo(
    () => diagnosticEvidence(checks, data.answers),
    [checks, data.answers],
  );
  const needsReview = (topic: string) =>
    evidence.some((q) => q.topic === topic && q.missed.length && !q.recovered);
  const gap = evidence.find((q) => q.missed.length && !q.recovered)?.topic;
  const report = useMemo(
    () =>
      reportFromRows(
        source?.user ?? { handle: "My practice" },
        rows,
        data.preferences,
        gap,
        evidence,
        data.trackingSince,
      ),
    [source, rows, data.preferences, gap, evidence, data.trackingSince],
  );
  const locked = source?.locked || report.locked;
  const prefs = data.preferences;
  const priorities = [
    prefs?.goal ?? "",
    ...report.priorities.map((p) => p.topic),
  ];
  const check = nextCheck(
    data.answers,
    assessmentTopic ? [assessmentTopic, ...priorities] : priorities,
    assessmentTopic
      ? checks.filter((q) => q.topic === assessmentTopic)
      : checks,
  );
  const eligible = rows.filter(
    (r) =>
      !r.team &&
      finishedPractice(r, Date.now()) &&
      Date.parse(r.submitted_at) <= Date.now(),
  );
  const attempts = new Map<string, number>(),
    retries = new Map<string, number>();
  for (const r of [...eligible].reverse()) {
    const k = JSON.stringify([r.platform, r.problem_key]);
    const n = attempts.get(k) ?? 0;
    retries.set(submissionKey(r), n);
    attempts.set(k, n + 1);
  }
  async function save(update: (s: LearnerData) => LearnerData) {
    if (temporary) {
      setData(update);
      return;
    }
    const saved = await learnerStore(key, update);
    setData(saved);
  }
  async function act(fn: () => Promise<void>) {
    setBusy(true);
    setMessage("");
    try {
      await fn();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Could not save the update.");
    } finally {
      setBusy(false);
    }
  }
  function form(
    e: FormEvent<HTMLFormElement>,
    fn: (f: FormData) => Promise<void>,
  ) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    void act(() => fn(f));
  }
  async function add(newRows: PracticeRow[]) {
    await save((s) => {
      const all = new Map(s.rows.map((r) => [submissionKey(r), r]));
      for (const r of newRows) all.set(submissionKey(r), r);
      return { ...s, rows: [...all.values()] };
    });
    setPage(0);
    setTab("Dashboard");
    setMessage("History saved. Your profile has been recalculated.");
  }
  const handle = source?.user.handle ?? "My practice";
  const shell = (nav: ReactNode, body: ReactNode) => (
    <AppShell
      title={handle}
      nav={nav}
      profile={{
        name: handle,
        detail: [
          source?.user.rating
            ? "Rated " + source.user.rating
            : "Practice profile",
          source?.platforms?.length
            ? source.platforms.length + " platforms"
            : source?.key?.startsWith("demo:")
              ? "Demo account"
              : null,
        ]
          .filter(Boolean)
          .join(" · "),
      }}
      action={
        <button type="button" className="top-action" onClick={exit}>
          <Icon name="swap" size={16} />
          Switch profile
        </button>
      }
    >
      {body}
    </AppShell>
  );
  if (!ready)
    return shell(
      null,
      <main className="learner learner-studio">
        <p role="status">{message || "Opening learner profile..."}</p>
      </main>,
    );
  const go = (next: string) => {
    setTab(next);
    setMessage("");
    scrollTo({ top: 0 });
  };
  const sectionLabels: Record<string, string> = {
    History: "Submission history",
    Upload: "Import history",
    Manual: "Log practice",
    Preferences: "Learning preferences",
    Assessment: "Concept checks",
  };
  const tabs = locked
    ? ["Report", "Upload", "Preferences"]
    : ["Report", "History", "Upload", "Manual", "Preferences", "Assessment"];
  return shell(
    <>
      <NavGroup
        title="Practice report"
        items={[
          {
            label: "Dashboard",
            current: tab === "Dashboard",
            select: () => go("Dashboard"),
          },
          ...(Object.keys(reportViews) as ReportView[]).map((v) => ({
            label: reportViews[v],
            current: tab === "Report" && view === v,
            select: () => {
              setView(v);
              go("Report");
            },
          })),
        ]}
      />
      <NavGroup
        title="Your data"
        items={tabs
          .filter((t) => t !== "Report")
          .map((t) => ({
            label: sectionLabels[t],
            badge:
              t === "History"
                ? eligible.length
                : t === "Assessment" && check
                  ? "Next"
                  : t === "Preferences" && !prefs
                    ? "Set up"
                    : undefined,
            current: tab === t,
            select: () => go(t),
          }))}
      />
    </>,
    <main
      className={tab === "Dashboard" ? "dash-studio" : "learner learner-studio"}
    >
      <p role="status">{message}</p>
      {locked && tab !== "Preferences" && tab !== "Upload" ? (
        <h2>
          Contest in progress. After it finishes, refresh the handle or upload
          updated contest phases.
        </h2>
      ) : (
        <>
          {tab === "Dashboard" && (
            <>
              {!prefs && (
                <button
                  type="button"
                  className="dash-banner"
                  onClick={() => go("Preferences")}
                >
                  <span>
                    <b>Personalise your roadmap.</b> Pick a goal, target rating
                    and daily time so the plan fits you.
                  </span>
                  <Icon name="arrow-right" />
                </button>
              )}
              <Dashboard
                report={report}
                rows={rows}
                target={prefs?.target}
                goal={prefs?.goal}
                open={(next) => {
                  if (next in reportViews) {
                    setView(next as ReportView);
                    go("Report");
                  } else go(next);
                }}
              />
            </>
          )}
          {tab === "Report" && (
            <>
              {!prefs && (
                <button onClick={() => setTab("Preferences")}>
                  Set my goal and practice schedule
                </button>
              )}
              {source?.platforms && (
                <PlatformPanel
                  platforms={source.platforms}
                  target={prefs?.target ?? 1600}
                  goal={prefs?.goal}
                  choose={(goal) =>
                    void act(async () => {
                      await save((s) => ({
                        ...s,
                        preferences: {
                          target: 1600,
                          minutes: 30,
                          language: "C++",
                          ...s.preferences,
                          goal,
                        },
                      }));
                      setMessage(
                        "Goal set. Your path now builds toward this area, starting with any missing prerequisites.",
                      );
                    })
                  }
                />
              )}
              <Results
                report={report}
                view={view}
                onView={setView}
                baseline={data.trackingSince}
                assess={(id) => {
                  setAssessmentTopic(id);
                  setTab("Assessment");
                }}
              />
              {prefs && (
                <p>
                  Practice plan · {prefs.minutes} minutes per day · Target{" "}
                  {prefs.target} · {prefs.language}
                </p>
              )}
              <button onClick={() => setTab("Assessment")}>
                Check my understanding <Icon name="arrow-right" />
              </button>
            </>
          )}
          {tab === "Preferences" && (
            <section>
              <h2>Learning preferences</h2>
              <p>
                Your goal shapes the prerequisite path. Daily time and target
                rating guide the practice shortlist.
              </p>
              <form
                onSubmit={(e) =>
                  form(e, async (f) => {
                    await save((s) => ({
                      ...s,
                      preferences: {
                        goal: String(f.get("goal")),
                        target: Number(f.get("target")),
                        minutes: Number(f.get("minutes")),
                        language: String(f.get("language")).trim(),
                      },
                    }));
                    setMessage("Preferences saved on this device.");
                    setTab("Dashboard");
                  })
                }
              >
                <label>
                  Learning goal
                  <select name="goal" defaultValue={prefs?.goal ?? ""}>
                    <option value="">Focus on my practice gaps</option>
                    {learningGoals.map((id) => (
                      <option key={id} value={id}>
                        {label(id)}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Target rating
                  <input
                    name="target"
                    type="number"
                    required
                    min="1"
                    max="6000"
                    defaultValue={prefs?.target ?? 1600}
                  />
                </label>
                <label>
                  Daily practice time (minutes)
                  <input
                    name="minutes"
                    type="number"
                    min="1"
                    max="1440"
                    required
                    defaultValue={prefs?.minutes ?? 30}
                  />
                </label>
                <label>
                  Preferred programming language
                  <input
                    name="language"
                    maxLength={60}
                    required
                    pattern=".*\S.*"
                    defaultValue={prefs?.language ?? ""}
                    placeholder="e.g. C++20"
                  />
                </label>
                <button disabled={busy}>Save preferences</button>
              </form>
              <details>
                <summary>Local data controls</summary>
                <p>
                  Remove the preferences, imports, feedback and assessment
                  answers saved for this learner in this browser.
                </p>
                <button
                  disabled={busy}
                  onClick={() => {
                    if (
                      window.confirm(
                        "Clear the saved data for this learner on this device?",
                      )
                    )
                      void act(async () => {
                        await save(() => ({
                          ...emptyLearner(),
                          trackingSince: new Date().toISOString(),
                        }));
                        setExplanation("");
                        setAssessmentTopic("");
                        setPage(0);
                        setTab("Dashboard");
                        setMessage("Local learner data cleared.");
                      });
                  }}
                >
                  Clear this local profile
                </button>
              </details>
            </section>
          )}
          {tab === "Upload" && (
            <section>
              <h2>Upload practice history</h2>
              <p>
                Import one submission per row. CSV tags use a vertical bar. JSON
                uses an array of objects with the same fields and a list of
                tags.
              </p>
              <a href="/practice-example.csv" download>
                Download CSV example
              </a>{" "}
              ·{" "}
              <a href="/practice-example.json" download>
                Download JSON example
              </a>
              <form
                onSubmit={(e) =>
                  form(e, async (f) => {
                    const file = f.get("file");
                    if (
                      !(file instanceof File) ||
                      !file.size ||
                      file.size > 10485760
                    )
                      throw Error("Choose a file up to 10 MiB.");
                    const ext = file.name.split(".").pop()?.toLowerCase();
                    if (ext !== "csv" && ext !== "json")
                      throw Error("Choose a CSV or JSON file.");
                    await add(parseHistory(await file.text(), ext));
                  })
                }
              >
                <label>
                  History file
                  <input type="file" name="file" accept=".csv,.json" required />
                </label>
                <button disabled={busy}>Import submissions</button>
              </form>
            </section>
          )}
          {tab === "Manual" && (
            <section>
              <h2>Record a practice submission</h2>
              <p>Add each attempt separately to track retries.</p>
              <form
                onSubmit={(e) =>
                  form(e, async (f) => {
                    const row = {
                      platform: String(f.get("platform")).trim().toLowerCase(),
                      problem_key: String(f.get("problem")).trim(),
                      problem_rating: f.get("rating")
                        ? Number(f.get("rating"))
                        : null,
                      tags: String(f.get("tags"))
                        .split(",")
                        .map((t) => t.trim())
                        .filter(Boolean),
                      verdict: f.get("verdict"),
                      submitted_at: new Date(String(f.get("at"))).toISOString(),
                      participant_type: "practice",
                      assistance: f.get("assistance"),
                    };
                    await add(parseHistory(JSON.stringify([row]), "json"));
                  })
                }
              >
                <label>
                  Platform
                  <input name="platform" required defaultValue="codeforces" />
                </label>
                <label>
                  Problem key
                  <input name="problem" required placeholder="4A" />
                </label>
                <label>
                  Difficulty rating
                  <input
                    name="rating"
                    type="number"
                    min="0"
                    max="6000"
                    placeholder="Unrated"
                  />
                </label>
                <label>
                  Problem tags
                  <input name="tags" placeholder="math, implementation" />
                </label>
                <label>
                  Submitted at (local time)
                  <input type="datetime-local" name="at" required />
                </label>
                <label>
                  Verdict
                  <select name="verdict">
                    {["AC", "WA", "TLE", "MLE", "RE", "CE", "OTHER"].map(
                      (v) => (
                        <option key={v}>{v}</option>
                      ),
                    )}
                  </select>
                </label>
                <label>
                  Solve context
                  <select name="assistance">
                    <option value="unknown">Unspecified</option>
                    <option value="solo">Solo</option>
                    <option value="hint">Used a hint</option>
                    <option value="editorial">Read the editorial</option>
                  </select>
                </label>
                <button disabled={busy}>Save submission</button>
              </form>
            </section>
          )}
          {tab === "History" && (
            <section>
              <h2>Submission history</h2>
              <p>
                {eligible.length} eligible individual submissions. For accepted
                attempts, record how you solved the problem to update your
                mastery estimates.
              </p>
              {eligible.slice(page * 15, page * 15 + 15).map((r) => (
                <details key={submissionKey(r)}>
                  <summary>
                    {r.platform} / {r.problem_key} ·{" "}
                    {r.source_verdict ?? r.verdict} ·{" "}
                    {new Date(r.submitted_at).toLocaleString()}
                  </summary>
                  <p>
                    Rating {r.problem_rating ?? "unrated"} ·{" "}
                    {r.tags.join(", ") || "Untagged"} ·{" "}
                    {retries.get(submissionKey(r))} prior attempts
                  </p>
                  {r.verdict === "AC" && (
                    <label>
                      Solve context
                      <select
                        disabled={busy}
                        value={r.assistance ?? "unknown"}
                        onChange={(e) => {
                          const v = e.target.value as
                            "solo" | "hint" | "editorial";
                          void act(async () => {
                            await save((s) => ({
                              ...s,
                              assistance: {
                                ...s.assistance,
                                [submissionKey(r)]: v,
                              },
                            }));
                            setMessage(
                              "Feedback saved. Mastery estimates updated.",
                            );
                          });
                        }}
                      >
                        <option value="unknown" disabled>
                          Choose context
                        </option>
                        <option value="solo">Solo</option>
                        <option value="hint">Used a hint</option>
                        <option value="editorial">Read the editorial</option>
                      </select>
                    </label>
                  )}
                </details>
              ))}
              {page > 0 && (
                <button onClick={() => setPage(page - 1)}>Previous</button>
              )}
              {(page + 1) * 15 < eligible.length && (
                <button onClick={() => setPage(page + 1)}>Next</button>
              )}
              {source && (
                <>
                  <h2>Completed contests</h2>
                  {source.contests.length ? (
                    <ol>
                      {source.contests
                        .slice()
                        .reverse()
                        .map((c) => (
                          <li key={c.contestId}>
                            <a
                              href={
                                "https://codeforces.com/contest/" + c.contestId
                              }
                            >
                              {c.contestName}
                            </a>{" "}
                            ·{" "}
                            {c.rank === null
                              ? "Unrated participation"
                              : "Rank " +
                                c.rank +
                                " / " +
                                c.oldRating +
                                " to " +
                                c.newRating}{" "}
                            {new Date(
                              c.ratingUpdateTimeSeconds * 1000,
                            ).toLocaleDateString()}
                          </li>
                        ))}
                    </ol>
                  ) : (
                    <p>No completed contest records.</p>
                  )}
                </>
              )}
            </section>
          )}
          {tab === "Assessment" && (
            <section>
              <h2>Adaptive concept checks</h2>
              <p>
                Checks cover foundations, sorting, binary search and dynamic
                programming. The next question uses your practice focus and
                previous answers.
              </p>
              {explanation && <p role="status">{explanation}</p>}
              {check ? (
                <form
                  key={check.id}
                  onSubmit={(e) =>
                    form(e, async (f) => {
                      const answer = Number(f.get("answer"));
                      await save((s) => ({
                        ...s,
                        answers:
                          check.id in s.answers
                            ? s.answers
                            : { ...s.answers, [check.id]: answer },
                      }));
                      setExplanation(
                        (answer === check.answer
                          ? "Correct. "
                          : "Review this concept. ") + check.why,
                      );
                    })
                  }
                >
                  <fieldset>
                    <legend>
                      {label(check.topic)} · {check.prompt}
                    </legend>
                    {check.choices.map((c, i) => (
                      <label className="choice" key={c}>
                        <input type="radio" name="answer" required value={i} />
                        {c}
                      </label>
                    ))}
                  </fieldset>
                  <button disabled={busy}>Check answer</button>
                </form>
              ) : (
                <p>
                  The available checks for this selection are complete. Continue
                  recording practice to strengthen the evidence.
                </p>
              )}
              {assessmentTopic && (
                <button onClick={() => setAssessmentTopic("")}>
                  Continue across all concepts
                </button>
              )}
              <h3>Assessment evidence</h3>
              {[...new Set(checks.map((q) => q.topic))].map((topic) => {
                const tested = checks.filter(
                  (q) => q.topic === topic && q.id in data.answers,
                );
                const correct = tested.filter(
                  (q) => q.answer === data.answers[q.id],
                );
                return (
                  <p key={topic}>
                    {label(topic)} ·{" "}
                    {tested.length === 0
                      ? "Awaiting assessment"
                      : !needsReview(topic) &&
                          correct.some((q) => q.level === 2)
                        ? "Passed concept and transfer checks"
                        : correct.length < tested.length
                          ? "Needs review"
                          : "Initial check passed"}{" "}
                    · {correct.length}/{tested.length} correct
                  </p>
                );
              })}
            </section>
          )}
        </>
      )}
      <p className="device-note">
        {temporary
          ? "Session-only profile for "
          : "Preferences, imports and feedback are stored in this browser for "}
        {source ? source.user.handle : "your local practice profile"}.
      </p>
    </main>,
  );
}
