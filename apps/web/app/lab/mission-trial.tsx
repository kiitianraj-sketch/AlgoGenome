"use client";
import { useState } from "react";
import { missionBenchmark } from "@prereq/engine";
export function MissionTrial() {
  const [seed, setSeed] = useState("7"),
    [credit, setCredit] = useState(0.25),
    [result, setResult] = useState(() => missionBenchmark(7));
  return (
    <section className="paper">
      <h2>Mission planner trial</h2>
      <p>
        The same 120 synthetic learners, tasks, time budgets and hidden outcomes
        are paired across policies. Change the seed to reproduce another cohort.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setResult(missionBenchmark(Number(seed), 120, credit));
        }}
      >
        <label>
          Experiment seed{" "}
          <input
            type="number"
            required
            min="0"
            max="999999"
            value={seed}
            onChange={(e) => setSeed(e.target.value)}
          />
        </label>{" "}
        <label>
          Utility retained by a blocked task
          <select value={credit} onChange={(e) => setCredit(+e.target.value)}>
            {[0, 0.25, 0.5, 1].map((n) => (
              <option key={n} value={n}>
                {Math.round(n * 100)}%
              </option>
            ))}
          </select>
        </label>
        <button>Run trial</button>
      </form>
      <div aria-live="polite">
        <p>Seed {result.seed} · mean per learner</p>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Policy</th>
                <th>Simulated utility</th>
                <th>Blocked tasks</th>
                <th>Minutes</th>
              </tr>
            </thead>
            <tbody>
              {result.policies.map((p, i) => (
                <tr key={i}>
                  <td>
                    {
                      [
                        "Production mission optimiser",
                        "Weakest topic first",
                        "Weakest ready topic first",
                      ][i]
                    }
                  </td>
                  <td>{p.reward.toFixed(2)}</td>
                  <td>{p.blocked.toFixed(2)}</td>
                  <td>{p.minutes.toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          Paired utility difference versus weakest-topic first:{" "}
          {result.difference.toFixed(2)} units (approximate 95% interval{" "}
          {result.interval?.map((v) => v.toFixed(2)).join(" to ")}).
        </p>
      </div>
      <details>
        <summary>Experiment assumptions</summary>
        <p>
          Ten tasks have noisy utility based on weakness, transfer and goal
          relevance. All policies face the same hidden utility perturbation.
          Blocked tasks receive {100 * result.blockedCredit}% credit in this
          run. The third policy has the same readiness constraints as the
          optimiser. Utility is a simulation outcome; real learning
          effectiveness is measured separately in Progress.
        </p>
      </details>
    </section>
  );
}
