"use client";
import { useMemo, useState } from "react";
import {
  judgeHistory,
  judgeProfiles,
  judgeStart,
  reportFromRows,
} from "@prereq/engine";
import type { PracticeRow } from "@prereq/shared";
import { diagnosticBank, diagnosticEvidence, nextCheck } from "../diagnostics";
import { Results } from "../results";
import { AppShell } from "../app-shell";
import "../report.css";
import "./judge.css";
export default function Judge() {
  const [persona, setPersona] = useState(0),
    [run, setRun] = useState(0);
  return (
    <AppShell title="Practice observatory">
      <main className="judge-shell learner">
        <div className="observatory-head">
          <div>
            <p className="eyebrow">Offline judge demo · Synthetic data</p>
            <h1>Practice observatory</h1>
            <p>
              Choose a learner, run a fresh diagnostic and record a simulated
              outcome. Each action reruns the same model used for personal
              reports.
            </p>
          </div>
          <div className="observatory-art" aria-hidden="true" />
        </div>
        <div className="persona-grid">
          {judgeProfiles.map((p, i) => (
            <button
              key={p.name}
              aria-pressed={persona === i}
              onClick={() => setPersona(i)}
            >
              <strong>{p.name}</strong>
              <span>{p.description}</span>
            </button>
          ))}
        </div>
        <button className="reset-demo" onClick={() => setRun((n) => n + 1)}>
          Reset this simulation
        </button>
        <Session key={persona + "-" + run} index={persona} />
      </main>
    </AppShell>
  );
}
function Session({ index }: { index: number }) {
  const profile = judgeProfiles[index];
  const [extra, setExtra] = useState<PracticeRow[]>([]),
    [answers, setAnswers] = useState<Record<string, number>>({}),
    [notice, setNotice] = useState(""),
    [checking, setChecking] = useState(false),
    [topic, setTopic] = useState<string>(profile.topic);
  const base = useMemo(() => judgeHistory(index), [index]);
  const bank = useMemo(() => diagnosticBank(profile.name), [profile]);
  const time = judgeStart + extra.length * 3600000;
  const report = useMemo(
    () =>
      reportFromRows(
        { handle: profile.name + " · synthetic" },
        [...base, ...extra],
        { goal: "lis", minutes: 30, target: 1600, language: "C++" },
        undefined,
        diagnosticEvidence(bank, answers),
        new Date(judgeStart - 14 * 86400000).toISOString(),
        new Date(time),
      ),
    [profile, base, extra, bank, answers, time],
  );
  const question = nextCheck(
    answers,
    [topic],
    bank.filter((q) => q.topic === topic),
  );
  const t = report.dashboard!.topics.find((c) => c.id === profile.topic)!;
  const missionNames =
    report
      .dashboard!.mission.selected.map((x) => x.id.replaceAll("-", " "))
      .join(", ") || "complete";
  const [previous, setPrevious] = useState<{
    estimate: number;
    mission: string;
  } | null>(null);
  function capture() {
    setPrevious({ estimate: t.estimate, mission: missionNames });
  }
  function practice(assistance: "solo" | "editorial") {
    capture();
    setExtra((prev) => [
      ...prev,
      {
        platform: "synthetic",
        problem_key: "new-" + profile.topic + "-" + prev.length,
        problem_rating: profile.rating,
        tags: [profile.tag],
        submitted_at: new Date(time + 3600000).toISOString(),
        verdict: "AC",
        participant_type: "practice",
        assistance,
      },
    ]);
    setNotice(
      "Recorded a simulated " +
        assistance +
        " solve. The profile and mission have been recalculated.",
    );
  }
  return (
    <>
      <section className="judge-console">
        <div>
          <small>Simulation controls</small>
          <h2>{profile.topic.replaceAll("-", " ")}</h2>
          <p>
            Estimated mastery {Math.round(t.estimate * 100)}% · {extra.length}{" "}
            new practice outcomes
          </p>
        </div>
        <div>
          <button onClick={() => practice("solo")}>
            Record independent solve
          </button>
          <button onClick={() => practice("editorial")}>
            Record editorial solve
          </button>
          <button
            onClick={() => {
              setTopic(profile.topic);
              setChecking(true);
            }}
          >
            Try unseen diagnostic
          </button>
        </div>
      </section>
      <div aria-live="polite">
        <p>{notice}</p>
        {previous && (
          <p>
            Mastery {(previous.estimate * 100).toFixed(1)}% to{" "}
            {(t.estimate * 100).toFixed(1)}%. Previous mission:{" "}
            {previous.mission}. Current mission: {missionNames}.
          </p>
        )}
      </div>
      {checking && (
        <section id="judge-check" className="judge-check">
          <h2>Unseen transfer check</h2>
          {question ? (
            <>
              <p>{question.prompt}</p>
              {question.choices.map((c, i) => (
                <button
                  key={c}
                  onClick={() => {
                    capture();
                    setAnswers((a) => ({ ...a, [question.id]: i }));
                    setNotice(
                      (i === question.answer ? "Correct. " : "Missed check. ") +
                        question.why,
                    );
                    setChecking(false);
                  }}
                >
                  {c}
                </button>
              ))}
            </>
          ) : (
            <p>All checks for this concept have been attempted in this run.</p>
          )}
        </section>
      )}
      <Results
        report={report}
        baseline={new Date(judgeStart - 14 * 86400000).toISOString()}
        assess={(id) => {
          setTopic(id || profile.topic);
          setChecking(true);
          requestAnimationFrame(() =>
            document
              .getElementById("judge-check")
              ?.scrollIntoView({ block: "center" }),
          );
        }}
      />
    </>
  );
}
