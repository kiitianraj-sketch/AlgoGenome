import type { PracticeRow } from "@prereq/shared";
import { submissionKey, finishedPractice } from "./history";
/** Replay observed events. Inter-submission gaps include time spent away. */
export function failureReplay(rows: PracticeRow[], now: Date) {
  const groups = new Map<
    string,
    {
      platform: string;
      problem: string;
      events: {
        at: string;
        verdict: string;
        assistance: string;
        gapMinutes: number | null;
      }[];
      errors: number;
      repeated: number;
    }
  >();
  const ordered = [
    ...new Map(rows.map((r) => [submissionKey(r), r])).values(),
  ].sort(
    (a, b) =>
      a.submitted_at.localeCompare(b.submitted_at) ||
      submissionKey(a).localeCompare(submissionKey(b)),
  );
  if (
    ordered.some(
      (r) =>
        r.participant_type !== "practice" &&
        !finishedPractice(r, now.getTime()),
    )
  )
    return [];
  for (const r of ordered) {
    if (
      r.team ||
      !finishedPractice(r, now.getTime()) ||
      Date.parse(r.submitted_at) > now.getTime()
    )
      continue;
    const k = JSON.stringify([r.platform, r.problem_key]);
    const journey = groups.get(k) ?? {
      platform: r.platform,
      problem: r.problem_key,
      events: [],
      errors: 0,
      repeated: 0,
    };
    const last = journey.events.at(-1),
      verdict = r.source_verdict ?? r.verdict;
    if (r.verdict !== "AC") {
      journey.errors++;
      if (last?.verdict === verdict) journey.repeated++;
    }
    journey.events.push({
      at: r.submitted_at,
      verdict,
      assistance: r.assistance ?? "unknown",
      gapMinutes: last
        ? Math.floor((Date.parse(r.submitted_at) - Date.parse(last.at)) / 60000)
        : null,
    });
    groups.set(k, journey);
  }
  return [...groups.values()]
    .filter((g) => g.errors)
    .sort(
      (a, b) =>
        b.repeated - a.repeated ||
        b.errors - a.errors ||
        b.events.at(-1)!.at.localeCompare(a.events.at(-1)!.at),
    );
}
