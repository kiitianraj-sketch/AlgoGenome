import "../interior.css";
import "../workspace/account.css";
import { MissionTrial } from "./mission-trial";
import { AppShell } from "../app-shell";
import report from "../../../../reports/model_validation_synthetic-s7-n200-t150-v1.json";
export const metadata = { title: "Model lab · AlgoGenome" };
/** Display the reproducible synthetic validation report. */
export default function Lab() {
  return (
    <AppShell
      title="Model lab"
      action={<code className="app-code">{report.id}</code>}
    >
      <main className="account lab-studio">
        <div className="pagehead">
          <div>
            <div className="eyebrow">Synthetic experiment</div>
            <h1>Intelligence benchmark lab</h1>
          </div>
        </div>
        <MissionTrial />
        <section className="paper">
          <h2>Temporal holdout</h2>
          <p>
            {report.learners} simulated learners. Each model predicted the final
            20 attempts from each learner using only their earlier history.
          </p>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Predictor</th>
                  <th>AUC</th>
                  <th>Log loss</th>
                  <th>Brier</th>
                  <th>Calibration error</th>
                </tr>
              </thead>
              <tbody>
                {report.models.map((m) => (
                  <tr key={m.name}>
                    <td>{m.name}</td>
                    {[
                      m.metrics.auc,
                      m.metrics.logLoss,
                      m.metrics.brier,
                      m.metrics.ece,
                    ].map((n, i) => (
                      <td key={i}>{n.toFixed(3)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <details>
            <summary>Predicted versus observed</summary>
            <table>
              <thead>
                <tr>
                  <th>Predicted</th>
                  <th>Observed</th>
                  <th>Attempts</th>
                </tr>
              </thead>
              <tbody>
                {report.models[0].metrics.bins
                  .filter((b) => b.n)
                  .map((b, i) => (
                    <tr key={i}>
                      <td>{Math.round(b.p * 100)}%</td>
                      <td>{Math.round(b.actual * 100)}%</td>
                      <td>{b.n}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </details>
        </section>
        <section className="paper">
          <h2>Training policies</h2>
          <p>
            After {report.steps} simulated practice steps per learner, the
            average paired difference between the prerequisite and rating-only
            policies was {report.pairedGain.mean.toFixed(1)} points of latent
            goal skill. The bootstrap 95% interval was{" "}
            {report.pairedGain.low.toFixed(1)} to{" "}
            {report.pairedGain.high.toFixed(1)}.
          </p>
          <table>
            <thead>
              <tr>
                <th>Policy</th>
                <th>Mean gain</th>
                <th>95% interval</th>
              </tr>
            </thead>
            <tbody>
              {report.policies.map((p) => (
                <tr key={p.name}>
                  <td>{p.name}</td>
                  <td>{p.gain.mean.toFixed(1)}</td>
                  <td>
                    {p.gain.low.toFixed(1)} – {p.gain.high.toFixed(1)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>
            The lower upper-bound mastery estimate identified the injected
            prerequisite gap in {(report.diagnosisPrecision * 100).toFixed(1)}%
            of learners.
          </p>
          <p>{report.caveat}</p>
        </section>
      </main>
    </AppShell>
  );
}
