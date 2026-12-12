import { expect, it } from "vitest";
import {
  codechefRows,
  codechefSubmissions,
  conceptNodes,
  coverageFromRows,
  graphTagsFor,
  leetcodeCoverage,
  leetcodeRows,
  reportFromRows,
  trackOrder,
} from "../src";

const row = (time: string, code: string, status: string, id = "") =>
  `<tr ><td  title='${time}'><span class='tooltiptext'>${time}</span></td><td  title='${code}'><a href='/START1/problems/${code}' title=''>${code}</a></td><td><span title='${status}'style='x'>(100)</span></td><td>C++</td><td>${id ? `<a href='/viewsolution/${id}'>View</a>` : "<a class='disabled'>View</a>"}</td></tr>`;

it("maps judge tags onto the concept graph vocabulary", () => {
  expect(
    graphTagsFor([
      "dynamic-programming",
      "Binary Search",
      "sortings",
      "Quantum",
    ]),
  ).toEqual(["binary search", "dp", "sortings"]);
});

it("parses CodeChef submissions as IST DD/MM/YY and keeps verdicts", () => {
  const subs = codechefSubmissions(
    row("01:52 AM 06/08/24", "BEAUTY_SUM", "accepted", "88") +
      row("11:18 PM 17/07/22", "DUMBLEDORE", "wrong answer"),
  );
  expect(subs).toEqual([
    {
      code: "BEAUTY_SUM",
      at: "2024-08-05T20:22:00.000Z",
      status: "accepted",
      id: "88",
    },
    {
      code: "DUMBLEDORE",
      at: "2022-07-17T17:48:00.000Z",
      status: "wrong answer",
      id: undefined,
    },
  ]);
  const rows = codechefRows(subs, {
    BEAUTY_SUM: { rating: 1450, tags: ["greedy", "piyush_2007"] },
  });
  expect(rows.map((r) => [r.verdict, r.problem_rating, r.tags])).toEqual([
    ["AC", 1450, ["greedy"]],
    ["WA", null, []],
  ]);
  expect(coverageFromRows([...rows, rows[0]])).toEqual({ greedy: 1 });
});

it("turns LeetCode solves into rows the learner model can fit", () => {
  const rows = leetcodeRows(
    [
      { id: "7", titleSlug: "two-sum", timestamp: "1700000000" },
      { id: "8", titleSlug: "deleted", timestamp: "1700000100" },
    ],
    {
      "two-sum": {
        difficulty: "Easy",
        topicTags: [{ slug: "array" }, { slug: "hash-table" }],
      },
      deleted: null,
    },
  );
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({
    platform: "leetcode",
    verdict: "AC",
    problem_rating: 1100,
    tags: ["data structures", "implementation"],
  });
  expect(reportFromRows({ handle: "lc" }, rows).solved).toBe(1);
  expect(
    leetcodeCoverage({
      fundamental: [{ tagSlug: "array", problemsSolved: 5 }],
      intermediate: [{ tagSlug: "simulation", problemsSolved: 2 }],
    }),
  ).toEqual({ implementation: 7 });
});

it("orders every roadmap track after its in-track prerequisites", () => {
  for (const group of new Set(conceptNodes.map((c) => c.group))) {
    const nodes = conceptNodes.filter((c) => c.group === group);
    const ordered = trackOrder(nodes);
    expect(ordered).toHaveLength(nodes.length);
    const at = new Map(ordered.map((c, i) => [c.id, i]));
    for (const c of ordered)
      for (const r of c.requires)
        if (at.has(r)) expect(at.get(r)!).toBeLessThan(at.get(c.id)!);
  }
});
