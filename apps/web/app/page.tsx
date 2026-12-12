"use client";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { Input } from "./report-ui";
import { Icon } from "@/components/ui/icon";
import "./report.css";

import { fetchBrowserReport } from "./fetch-browser-report";
import { Learner, type Entry } from "./learner";
import { learnerStore } from "./learner-data";
type Report = Awaited<ReturnType<typeof fetchBrowserReport>>;
export default function Home() {
  const [handle, setHandle] = useState(""),
    [leetcode, setLeetcode] = useState(""),
    [codechef, setCodechef] = useState(""),
    [entry, setEntry] = useState<Entry>("Codeforces"),
    [report, setReport] = useState<(Report & { key?: string }) | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [progress, setProgress] = useState("");
  const [hasLocal, setHasLocal] = useState(false);
  // /?demo opens the demo account directly, for walkthroughs and judging.
  useEffect(() => {
    if (new URLSearchParams(location.search).has("demo")) void openDemo();
  }, []);
  useEffect(() => {
    let current = true;
    learnerStore("local")
      .then((data) => {
        if (current)
          setHasLocal(
            !!data.preferences ||
              data.rows.length > 0 ||
              Object.keys(data.answers).length > 0,
          );
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [entry]);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const value = handle.trim(),
      lc = leetcode.trim(),
      cc = codechef.trim();
    if (!value && !lc && !cc) {
      setError("Enter at least one handle.");
      return;
    }
    if (value && !/^[A-Za-z0-9_.-]{1,24}$/.test(value)) {
      setError("Enter the handle shown on your Codeforces profile.");
      return;
    }
    if (lc && !/^[A-Za-z0-9_-]{1,30}$/.test(lc)) {
      setError("Enter the username shown on your LeetCode profile.");
      return;
    }
    if (cc && !/^[A-Za-z0-9_.]{1,30}$/.test(cc)) {
      setError("Enter the username shown on your CodeChef profile.");
      return;
    }
    setHandle(value);
    setProgress(
      "Fetching public history from " +
        [value && "Codeforces", lc && "LeetCode", cc && "CodeChef"]
          .filter(Boolean)
          .join(", ") +
        "...",
    );
    setBusy(true);
    setReport(null);
    setError("");
    try {
      const query = new URLSearchParams({
        handle: value,
        leetcode: lc,
        codechef: cc,
      });
      const response = await fetch("/api/public-report?" + query, {
        cache: "no-store",
      }).catch(() => null);
      if ((!response || response.status >= 500) && value && !lc && !cc) {
        setReport(await fetchBrowserReport(value, setProgress));
        return;
      }
      if (!response)
        throw Error("The server could not be reached. Please try again.");
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw Error(
          response.status === 400 && typeof body?.message === "string"
            ? body.message
            : "The platforms could not be reached. Please try again.",
        );
      }
      setReport(await response.json());
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Could not load the report. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  /** Offline demo learner: deterministic history, its own local storage key. */
  async function openDemo() {
    const { demoLearnerRows, reportFromRows } = await import("@prereq/engine");
    setError("");
    setReport({
      ...reportFromRows(
        { handle: "demo-learner", rank: "specialist", rating: 1460 },
        demoLearnerRows(),
      ),
      contests: [],
      key: "demo:v1",
    });
  }
  if (report || entry !== "Codeforces")
    return (
      <Learner
        source={report}
        entry={entry}
        exit={() => {
          setReport(null);
          setEntry("Codeforces");
          setError("");
        }}
      />
    );
  return (
    <div className="report-shell">
      <a className="skip-link" href="#main-content">
        Skip to workspace
      </a>
      <header className="report-head">
        <Link className="report-brand" href="/">
          <b aria-hidden="true">∕∕</b> AlgoGenome
        </Link>
        <nav className="report-nav" aria-label="Main">
          <Link href="/roadmaps">Roadmaps</Link>
          <Link href="/problems">Problems</Link>
          <Link href="/judge">Synthetic demo</Link>
        </nav>
        <Link className="icon-link" href="/workspace">
          Private workspace <Icon name="arrow-right" size={16} />
        </Link>
      </header>
      <main id="main-content" className="report-main">
        <>
          <div className="report-entry">
            <div className="report-intro" data-enter>
              <p className="eyebrow">Competitive programming</p>
              <h1>
                Find your
                <br />
                <em>next solve.</em>
              </h1>
              <p>
                Connect Codeforces, LeetCode or CodeChef. We map every solve
                onto a concept graph, find the prerequisite behind repeated
                misses, and build a practice plan that fits your day.
              </p>
            </div>
            <div className="report-login">
              <form onSubmit={submit} aria-busy={busy}>
                <p className="eyebrow">Practice workspace</p>
                <h2>Connect your history</h2>
                <label htmlFor="handle">Codeforces handle</label>
                <Input
                  id="handle"
                  value={handle}
                  onChange={(e) => {
                    setError("");
                    setHandle(e.target.value);
                  }}
                  placeholder="tourist"
                  autoCapitalize="none"
                  spellCheck={false}
                  disabled={busy}
                  title="1–24 letters, numbers, underscores, periods or hyphens"
                />
                <label htmlFor="leetcode">LeetCode username</label>
                <Input
                  id="leetcode"
                  value={leetcode}
                  onChange={(e) => {
                    setError("");
                    setLeetcode(e.target.value);
                  }}
                  placeholder="LeetCode username"
                  autoCapitalize="none"
                  spellCheck={false}
                  disabled={busy}
                />
                <label htmlFor="codechef">CodeChef username</label>
                <Input
                  id="codechef"
                  value={codechef}
                  onChange={(e) => {
                    setError("");
                    setCodechef(e.target.value);
                  }}
                  placeholder="CodeChef username"
                  autoCapitalize="none"
                  spellCheck={false}
                  disabled={busy}
                />
                <button disabled={busy}>
                  {busy ? "Fetching history…" : "Fetch my history"}
                  <span aria-hidden="true">
                    {busy ? "…" : <Icon name="arrow-right" />}
                  </span>
                </button>
                <p role="status">
                  {busy
                    ? progress
                    : "Fill in any of the three. Only public profiles are read."}
                </p>
                <button
                  type="button"
                  className="demo-login"
                  disabled={busy}
                  onClick={openDemo}
                >
                  <Icon name="sparkle" size={16} />
                  <span>
                    Try the demo account
                    <small>
                      14 months of synthetic practice, no handle needed
                    </small>
                  </span>
                </button>
                {hasLocal && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setEntry("Saved")}
                  >
                    Resume saved local practice
                  </button>
                )}
                <details className="input-alternatives">
                  <summary>Import a file or enter practice manually</summary>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setEntry("Upload")}
                  >
                    Upload CSV or JSON
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setEntry("Manual")}
                  >
                    Enter practice manually
                  </button>
                </details>
                {error && (
                  <p role="alert">
                    {error}{" "}
                    {/^[A-Za-z0-9_.-]{1,24}$/.test(handle) &&
                      !leetcode &&
                      !codechef && (
                        <a
                          href={
                            "https://codeforces.com/profile/" +
                            encodeURIComponent(handle)
                          }
                          target="_blank"
                          rel="noreferrer"
                        >
                          Open Codeforces profile
                        </a>
                      )}
                  </p>
                )}
              </form>
            </div>
          </div>
          <section className="how" aria-labelledby="how-title">
            <p className="eyebrow">How it works</p>
            <h2 id="how-title">
              Not more problems. <em>The right prerequisite.</em>
            </h2>
            <ul
              className="bento"
              onPointerMove={(e) => {
                const box = e.currentTarget.getBoundingClientRect();
                e.currentTarget.style.setProperty(
                  "--x",
                  e.clientX - box.left + "px",
                );
                e.currentTarget.style.setProperty(
                  "--y",
                  e.clientY - box.top + "px",
                );
              }}
            >
              <li className="bento-wide">
                <span className="mono">01 · Model</span>
                <strong>Every attempt becomes evidence</strong>
                <p>
                  Verdicts, retries, solve time and abandoned problems from
                  Codeforces, LeetCode and CodeChef feed one skill estimate per
                  concept, with its uncertainty.
                </p>
              </li>
              <li>
                <span className="mono">02 · Diagnose</span>
                <strong>Find the missing foundation</strong>
                <p>
                  An 88-concept dependency graph traces repeated misses in
                  advanced topics back to the prerequisite that causes them.
                </p>
              </li>
              <li>
                <span className="mono">03 · Practise</span>
                <strong>A path that revises itself</strong>
                <p>
                  Each stage explains why it is next, and the path reorders as
                  you improve or keep missing.
                </p>
              </li>
              <li className="bento-wide bento-links">
                <span className="mono">04 · Explore</span>
                <strong>Browse without an account</strong>
                <p>
                  <Link href="/roadmaps">Nine concept roadmaps</Link>,{" "}
                  <Link href="/problems">the live Codeforces problemset</Link>{" "}
                  and a <Link href="/demo">sample learner report</Link>.
                </p>
              </li>
            </ul>
          </section>
        </>
      </main>
      <div className="report-foot">
        <span>AlgoGenome / Practice workspace</span>
        <Link className="icon-link" href="/demo">
          Explore a sample report <Icon name="arrow-right" size={16} />
        </Link>
      </div>
    </div>
  );
}
