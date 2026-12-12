"use client";
import "./account.css";
import { Insights } from "./insights";
import { Practice } from "./practice";
import { WorkspaceFrame } from "../workspace-frame";
import { AppShell } from "../app-shell";
import { useEffect, useState, type FormEvent } from "react";
import {
  privateProfileSchema,
  pathRevision,
  type PathRevision,
  type PrivateProfile,
} from "@prereq/shared";

async function call(path: string, method = "GET", body?: unknown) {
  const res = await fetch("/api/" + path, {
    method,
    cache: "no-store",
    headers: { "Content-Type": "application/json", "X-Prereq-Request": "1" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 401 && path === "profile") return null;
  const data = await res.json();
  if (!res.ok)
    throw Error(
      Array.isArray(data.message)
        ? data.message.join(", ")
        : data.message || "Request failed",
    );
  return data as unknown;
}
// Shared, public demo credentials: the account is created on first use.
const demoAccount = {
  email: "demo@algogenome.dev",
  password: "algogenome-demo-2027",
};
const percent = (v: number) => Math.round(v * 100) + "%";
/** Private training workspace; authenticated results are fetched from the same-origin API. */
export default function MyWorkspace() {
  const [profile, setProfile] = useState<PrivateProfile | null>(null),
    [loading, setLoading] = useState(true),
    [register, setRegister] = useState(false),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [tab, setTab] = useState("Overview");
  const [versions, setVersions] = useState<PathRevision[] | null>(null),
    [challenge, setChallenge] = useState("");
  async function refresh() {
    const data = await call("profile");
    setProfile(data ? privateProfileSchema.parse(data) : null);
    setVersions(null);
  }
  useEffect(() => {
    refresh()
      .catch((e) => setMessage(e.message))
      .finally(() => setLoading(false));
  }, []);
  async function act(fn: () => Promise<void>) {
    setBusy(true);
    setMessage("");
    try {
      await fn();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Request failed");
    } finally {
      setBusy(false);
    }
  }
  function submit(
    e: FormEvent<HTMLFormElement>,
    action: (f: FormData) => Promise<void>,
  ) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    void act(() => action(f));
  }
  const buttons = [
    "Overview",
    "Practice",
    "Insights",
    "History import",
    "Codeforces",
    "Settings",
  ];
  return (
    <AppShell title="Private workspace">
      <main className={profile ? "account private-studio" : "account"}>
        <div className="eyebrow">Personal training</div>
        <h1>My workspace</h1>
        <p role="status">{busy ? "Working…" : message}</p>
        {loading ? (
          <p>Loading workspace…</p>
        ) : !profile ? (
          <section className="paper">
            <h2>{register ? "Create an account" : "Sign in"}</h2>
            <form
              onSubmit={(e) =>
                submit(e, async (f) => {
                  await call(
                    "auth/" + (register ? "register" : "login"),
                    "POST",
                    {
                      email: f.get("email"),
                      password: f.get("password"),
                      ...(register ? { attest: true } : {}),
                    },
                  );
                  await refresh();
                })
              }
            >
              <label>
                Email
                <input
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                />
              </label>
              <label>
                Password
                <input
                  name="password"
                  type="password"
                  minLength={12}
                  maxLength={128}
                  autoComplete={register ? "new-password" : "current-password"}
                  required
                />
              </label>
              {register && (
                <label className="check">
                  <input type="checkbox" required />I will use this platform for
                  training on finished contests and practice only, and not for
                  assistance during live contests.
                </label>
              )}
              <button disabled={busy}>
                {register ? "Create account" : "Sign in"}
              </button>
            </form>
            <button
              className="secondary"
              onClick={() => setRegister(!register)}
            >
              {register ? "Use an existing account" : "Create an account"}
            </button>
            <div className="demo-account">
              <button
                className="secondary"
                disabled={busy}
                onClick={() =>
                  void act(async () => {
                    try {
                      await call("auth/login", "POST", demoAccount);
                    } catch {
                      await call("auth/register", "POST", {
                        ...demoAccount,
                        attest: true,
                      });
                    }
                    await refresh();
                    setMessage("Signed in to the shared demo account.");
                  })
                }
              >
                Sign in with the demo account
              </button>
              <small>
                Shared with everyone trying the app, so do not import personal
                data. For a pre-filled report without an account,{" "}
                <a href="/?demo">open the demo learner</a>.
              </small>
            </div>
          </section>
        ) : (
          <>
            <WorkspaceFrame
              title="My workspace"
              sections={buttons}
              current={tab}
              label={(t) => t}
              select={setTab}
            >
              {tab === "Overview" &&
                (profile.liveLocked ? (
                  <section className="paper">
                    <h2>Contest in progress</h2>
                    <p>
                      Sync your verified handle to refresh contest phases.
                      Analysis resumes after the contest ends.
                    </p>
                  </section>
                ) : (
                  <>
                    <section className="metrics" aria-label="Practice summary">
                      {[
                        ["Submissions", profile.accepted],
                        ["Episodes", profile.episodes.length],
                        ["Open", profile.open],
                        ["Quarantined", profile.quarantined],
                      ].map(([k, v]) => (
                        <div key={k}>
                          <span>{k}</span>
                          <strong>{v}</strong>
                        </div>
                      ))}
                    </section>
                    <section className="paper">
                      <div className="eyebrow">Next stage</div>
                      <h2>
                        {profile.accepted
                          ? (profile.focus?.replaceAll("-", " ") ??
                            "Goal complete")
                          : "Import your first practice history"}
                      </h2>
                      <p>
                        {profile.accepted
                          ? "Goal · " +
                            profile.goal +
                            " · " +
                            profile.plan.length +
                            " remaining prerequisite stages."
                          : "Add a CSV or JSON file to generate concept estimates and a prerequisite path."}
                      </p>
                      <form
                        onSubmit={(e) =>
                          submit(e, async (f) => {
                            await call("path/goal", "POST", {
                              goal: f.get("goal"),
                            });
                            await refresh();
                            setMessage("Learning goal saved.");
                          })
                        }
                      >
                        <label>
                          Training goal
                          <select name="goal" defaultValue={profile.goal}>
                            {profile.concepts.map((c) => (
                              <option value={c.id} key={c.id}>
                                {c.label}
                              </option>
                            ))}
                          </select>
                        </label>
                        <button disabled={busy}>Update goal</button>
                      </form>
                      <details>
                        <summary>Remaining stages</summary>
                        <ol>
                          {profile.plan.map((id) => (
                            <li key={id}>{id.replaceAll("-", " ")}</li>
                          ))}
                        </ol>
                      </details>
                      <button
                        className="secondary"
                        onClick={() =>
                          void act(async () =>
                            setVersions(
                              pathRevision
                                .array()
                                .parse(await call("path/versions")),
                            ),
                          )
                        }
                      >
                        View path revisions ({profile.revisions})
                      </button>
                      {versions &&
                        (versions.length ? (
                          versions.map((v) => (
                            <details key={v.version}>
                              <summary>
                                Version {v.version} ? {v.trigger}
                              </summary>
                              <p>
                                {v.createdAt.toLocaleDateString()} ? Goal{" "}
                                {v.previousGoal && v.previousGoal !== v.goal
                                  ? v.previousGoal + " ? "
                                  : ""}
                                {v.goal}
                              </p>
                              <p>
                                Focus ?{" "}
                                {v.previousFocus &&
                                v.previousFocus !== v.stages.focus
                                  ? v.previousFocus + " ? "
                                  : ""}
                                {v.stages.focus ?? "Goal complete"}
                              </p>
                              {v.added.length > 0 && (
                                <p>Added ? {v.added.join(", ")}</p>
                              )}
                              {v.removed.length > 0 && (
                                <p>Removed ? {v.removed.join(", ")}</p>
                              )}
                            </details>
                          ))
                        ) : (
                          <p>No revisions recorded yet.</p>
                        ))}
                    </section>
                    <section className="paper">
                      <h2>Concept evidence</h2>
                      {profile.concepts.filter((c) => c.episodes).length ===
                      0 ? (
                        <p>
                          Insufficient data. At least one resolved, mapped
                          episode is needed.
                        </p>
                      ) : (
                        <div className="table-wrap">
                          <table>
                            <thead>
                              <tr>
                                <th>Concept</th>
                                <th>State</th>
                                <th>Mastery band</th>
                                <th>Episodes</th>
                              </tr>
                            </thead>
                            <tbody>
                              {profile.concepts
                                .filter((c) => c.episodes > 0)
                                .map((c) => (
                                  <tr key={c.id}>
                                    <td>{c.label}</td>
                                    <td>{c.status}</td>
                                    <td>
                                      {percent(c.estimate)} ({percent(c.low)}–
                                      {percent(c.high)})
                                    </td>
                                    <td>{c.episodes}</td>
                                  </tr>
                                ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </section>
                    <section className="paper">
                      <h2>Recent episodes</h2>
                      {profile.episodes
                        .toReversed()
                        .slice(0, 40)
                        .map((e) => (
                          <details key={e.id}>
                            <summary>
                              {e.platform} · {e.key} · {e.state}
                            </summary>
                            <p>
                              {e.topic} · {e.context} · {e.attempts} submissions
                              · {e.verdicts.join(" → ")}
                            </p>
                            {e.state === "solved" && (
                              <form
                                onSubmit={(ev) =>
                                  submit(ev, async (f) => {
                                    await call("episodes/self-report", "POST", {
                                      id: e.id,
                                      assistance: f.get("assistance"),
                                    });
                                    await refresh();
                                    setMessage("Solve context saved.");
                                  })
                                }
                              >
                                <label>
                                  How did you solve it?
                                  <select
                                    name="assistance"
                                    defaultValue={
                                      e.assistance === "unknown"
                                        ? "solo"
                                        : e.assistance
                                    }
                                  >
                                    <option value="solo">Solo</option>
                                    <option value="hint">Used a hint</option>
                                    <option value="editorial">
                                      Read the editorial
                                    </option>
                                  </select>
                                </label>
                                <button>Save solve context</button>
                              </form>
                            )}
                          </details>
                        ))}
                    </section>
                  </>
                ))}
              {tab === "Insights" &&
                (profile.liveLocked ? (
                  <p>
                    Analysis paused pending a finished contest and fresh sync.
                  </p>
                ) : (
                  <Insights profile={profile} send={call} />
                ))}
              {tab === "Practice" &&
                (profile.liveLocked ? (
                  <p>Contest in progress: analysis resumes after it ends.</p>
                ) : (
                  <Practice call={call} profile={profile} />
                ))}
              {tab === "History import" && (
                <section className="paper">
                  <h2>Import practice history</h2>
                  <p>
                    Upload a CSV or JSON file up to 10 MiB. Include the
                    platform, problem key, rating, tags, submission timestamp,
                    verdict and participant type. Reimporting the same
                    submissions preserves a single copy.
                  </p>
                  <a href="/practice-example.csv" download>
                    Download synthetic CSV example ↓
                  </a>
                  <form
                    onSubmit={(e) =>
                      submit(e, async (f) => {
                        const file = f.get("file");
                        if (
                          !(file instanceof File) ||
                          !file.size ||
                          file.size > 10 * 1024 * 1024
                        )
                          throw Error(
                            "Choose a file between 1 byte and 10 MiB",
                          );
                        const format = file.name.toLowerCase().endsWith(".json")
                          ? "json"
                          : file.name.toLowerCase().endsWith(".csv")
                            ? "csv"
                            : null;
                        if (!format) throw Error("Choose a CSV or JSON file");
                        const data = (await call("imports", "POST", {
                          format,
                          text: await file.text(),
                        })) as { inserted: number; duplicates: number };
                        await refresh();
                        setTab("Overview");
                        setMessage(
                          data.inserted +
                            " new submissions, " +
                            data.duplicates +
                            " duplicates.",
                        );
                      })
                    }
                  >
                    <label>
                      Practice history file
                      <input
                        type="file"
                        name="file"
                        accept=".csv,.json"
                        required
                      />
                    </label>
                    <button disabled={busy}>Import history</button>
                  </form>
                </section>
              )}
              {tab === "Codeforces" && (
                <section className="paper">
                  <h2>Connect Codeforces</h2>
                  <p>Verify ownership before syncing your practice history.</p>
                  <form
                    onSubmit={(e) =>
                      submit(e, async (f) => {
                        const data = (await call("handles", "POST", {
                          handle: f.get("handle"),
                          method: f.get("method"),
                        })) as { instruction: string };
                        setChallenge(data.instruction);
                      })
                    }
                  >
                    <label>
                      Codeforces handle
                      <input name="handle" required maxLength={24} />
                    </label>
                    <label>
                      Verification method
                      <select name="method">
                        <option value="name">First name token</option>
                        <option value="ce">Compilation error</option>
                      </select>
                    </label>
                    <button disabled={busy}>Start verification</button>
                  </form>
                  {challenge && <p>{challenge}</p>}
                  <button
                    className="secondary"
                    disabled={busy}
                    onClick={() =>
                      void act(async () => {
                        await call("handles/verify", "POST", {});
                        setMessage("Ownership verified.");
                        setChallenge("");
                      })
                    }
                  >
                    Check verification
                  </button>
                  <button
                    disabled={busy}
                    onClick={() =>
                      void act(async () => {
                        await call("sync", "POST", {});
                        await refresh();
                        setMessage("History synced.");
                        setTab("Overview");
                      })
                    }
                  >
                    Sync verified history
                  </button>
                </section>
              )}
              {tab === "Settings" && (
                <section className="paper">
                  <h2>Account settings</h2>
                  <p>{profile.email}</p>
                  <a href="/api/me/export" download="prereq-export.json">
                    Download private data ↓
                  </a>
                  <button
                    className="secondary"
                    onClick={() =>
                      void act(async () => {
                        await call("auth/logout", "POST", {});
                        setProfile(null);
                        setVersions(null);
                        setChallenge("");
                        setTab("Overview");
                      })
                    }
                  >
                    Sign out
                  </button>
                  <details>
                    <summary>Delete account</summary>
                    <form
                      onSubmit={(e) =>
                        submit(e, async (f) => {
                          await call("me", "DELETE", {
                            confirm: f.get("confirm"),
                          });
                          setProfile(null);
                          setVersions(null);
                          setChallenge("");
                          setTab("Overview");
                          setMessage("Account deleted.");
                        })
                      }
                    >
                      <label>
                        Type DELETE to remove your account and history
                        <input name="confirm" required pattern="DELETE" />
                      </label>
                      <button disabled={busy}>
                        Delete account permanently
                      </button>
                    </form>
                  </details>
                </section>
              )}
              <footer>
                <span>Private workspace</span>
                <code>{profile.snapshot}</code>
              </footer>
            </WorkspaceFrame>
          </>
        )}
      </main>
    </AppShell>
  );
}
