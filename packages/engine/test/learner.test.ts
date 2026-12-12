import { expect, it } from "vitest";
import { parseHistory, reportFromRows } from "../src";
import { checks, nextCheck } from "../../../apps/web/app/diagnostics";
it("recalculates a goal-directed report from practice and solve feedback", () => {
  const [row] = parseHistory(
    "platform,problem_key,problem_rating,tags,submitted_at,verdict,participant_type\ncodeforces,4A,800,math,2025-01-01T00:00:00Z,AC,practice",
    "csv",
  );
  const prefs = { goal: "sorting", target: 1300, minutes: 25, language: "C++" };
  const user = { handle: "guest" };
  const first = reportFromRows(user, [row, row], prefs);
  expect(first.submissions).toBe(1);
  expect(first.path.at(-1)?.label).toBe("sorting");
  expect(first.suggestions).toHaveLength(1);
  const later = reportFromRows(
    user,
    [{ ...row, assistance: "editorial" }],
    prefs,
  );
  expect(later.mastery[0].estimate).toBeLessThan(first.mastery[0].estimate);
  expect(reportFromRows(user, [], undefined, "dp-1d").focus).toBe("dp-1d");
});
it("chooses a foundation check after a miss and a transfer check after success", () => {
  const q = nextCheck({}, ["binary-search"])!;
  expect(q.topic).toBe("binary-search");
  expect(nextCheck({ [q.id]: q.answer }, [q.topic])?.level).toBe(2);
  expect(nextCheck({ [q.id]: (q.answer + 1) % 3 }, [q.topic])?.level).toBe(0);
  expect(
    nextCheck(Object.fromEntries(checks.map((c) => [c.id, c.answer])), []),
  ).toBeUndefined();
});
