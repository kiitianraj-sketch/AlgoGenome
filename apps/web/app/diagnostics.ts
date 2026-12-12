export type Check = {
  id: string;
  topic: string;
  level: number;
  prompt: string;
  choices: string[];
  answer: number;
  why: string;
};
export const checks: Check[] = [
  {
    id: "sort-1",
    topic: "sorting",
    level: 1,
    prompt:
      "Which operation preserves the original order of records with equal keys?",
    choices: [
      "A stable sort",
      "Any in-place sort",
      "Reversing the sorted array",
    ],
    answer: 0,
    why: "Stability means equal keys retain their relative order.",
  },
  {
    id: "sort-2",
    topic: "sorting",
    level: 2,
    prompt:
      "To order by team, then by score within each team, which stable-sort sequence works?",
    choices: ["Team then score", "Score then team", "Team twice"],
    answer: 1,
    why: "The last pass sets the primary key. Stability preserves score order within each team.",
  },
  {
    id: "sort-3",
    topic: "sorting",
    level: 0,
    prompt: "After sorting [4, 1, 4] in ascending order, which list results?",
    choices: ["[4, 4, 1]", "[1, 4]", "[1, 4, 4]"],
    answer: 2,
    why: "Sorting preserves every item, including duplicates.",
  },
  {
    id: "bs-1",
    topic: "binary-search",
    level: 1,
    prompt:
      "What property allows binary search for the first feasible integer?",
    choices: [
      "Every value is unique",
      "Feasibility changes from false to true at most once",
      "Feasibility alternates",
    ],
    answer: 1,
    why: "A monotone predicate lets each probe rule out an entire interval.",
  },
  {
    id: "bs-2",
    topic: "binary-search",
    level: 2,
    prompt:
      "With lo known false and hi known true, when does hi identify the first true integer?",
    choices: [
      "When hi − lo equals 1",
      "When lo equals zero",
      "After any successful probe",
    ],
    answer: 0,
    why: "At distance one there is no untested integer between the two bounds.",
  },
  {
    id: "bs-3",
    topic: "binary-search",
    level: 0,
    prompt:
      "In a sorted array, the middle value is smaller than the target. Where can the target still be?",
    choices: [
      "Only before the middle",
      "Only after the middle",
      "Only at the middle",
    ],
    answer: 1,
    why: "Everything up to and including the middle is too small.",
  },
  {
    id: "dp-1",
    topic: "dp-1d",
    level: 1,
    prompt:
      "You can climb one or two steps. What counts the ways to reach step n from step zero?",
    choices: ["ways[n−1] × 2", "ways[n−2] + 1", "ways[n−1] + ways[n−2]"],
    answer: 2,
    why: "The two possible last moves partition all routes into disjoint sets.",
  },
  {
    id: "dp-2",
    topic: "dp-1d",
    level: 2,
    prompt:
      "In one-dimensional 0/1 knapsack, why traverse capacities downward for each item?",
    choices: [
      "To sort items by weight",
      "To prevent using the same item twice",
      "To discard unused capacity",
    ],
    answer: 1,
    why: "Each transition reads a capacity that still represents the previous set of items.",
  },
  {
    id: "dp-3",
    topic: "dp-1d",
    level: 0,
    prompt: "Why store the solution to an overlapping subproblem?",
    choices: [
      "To reuse its result",
      "To enumerate more states",
      "To change the input",
    ],
    answer: 0,
    why: "Memoization avoids computing the same state repeatedly.",
  },
];
/** Deterministic, previously unattempted transfer items. Answers are keyed by variant and only the first response counts. */
export function diagnosticBank(profileKey: string) {
  let seed = 17;
  for (const c of profileKey)
    seed = (Math.imul(seed, 31) + c.charCodeAt(0)) >>> 0;
  const extra: Check[] = [];
  for (let variant = 0; variant < 3; variant++) {
    const n = 3 + (((seed % 5) + variant) % 7);
    const add = (
      topic: string,
      prompt: string,
      result: number,
      why: string,
    ) => {
      const answer = ((seed % 3) + variant + extra.length) % 3;
      const choices = [String(result - 1), String(result + 1)];
      choices.splice(answer, 0, String(result));
      extra.push({
        id: "transfer-" + topic + "-" + n,
        topic,
        level: variant === 0 ? 0 : 2,
        prompt,
        choices,
        answer,
        why,
      });
    };
    add(
      "binary-search",
      "A sorted list contains " +
        n +
        " copies of 2 followed by two 5s. What is the zero-based lower bound of 5?",
      n,
      "The first value at least 5 follows every copy of 2.",
    );
    add(
      "sorting",
      "A stable sort receives " +
        n +
        " equal-key records before record Z, which has the same key. What is the one-based position of Z afterwards?",
      n + 1,
      "A stable sort preserves relative order within equal keys.",
    );
    let a = 1,
      b = 1;
    for (let i = 2; i <= n; i++) {
      const sum = a + b;
      a = b;
      b = sum;
    }
    add(
      "dp-1d",
      "Using jumps of one or two steps from zero, how many ordered paths reach step " +
        n +
        "?",
      b,
      "The last jump comes from the previous step or the one before it.",
    );
    add(
      "complexity",
      "Starting at one, how many doublings are needed to reach " + 2 ** n + "?",
      n,
      "After k doublings the value is two to the power k.",
    );
    add(
      "recursion",
      "A function calls itself with n minus one until zero. Counting the base case, how many frames are entered starting from " +
        n +
        "?",
      n + 1,
      "Each positive argument contributes a frame and zero contributes one more.",
    );
    add(
      "impl-basics",
      "With zero-based indices, what is the last valid index in an array of length " +
        n +
        "?",
      n - 1,
      "The indices start at zero and stop one before the length.",
    );
  }
  return [...checks, ...extra];
}
export function diagnosticEvidence(
  bank: Check[],
  answers: Record<string, number>,
) {
  return [...new Set(bank.map((q) => q.topic))].map((topic) => {
    const trials = Object.keys(answers)
      .map((id) => bank.find((q) => q.id === id))
      .filter((q): q is Check => !!q && q.topic === topic);
    const right = (q: Check) => answers[q.id] === q.answer;
    const lastMiss = trials.reduce((last, q, i) => (right(q) ? last : i), -1);
    const since = trials.slice(lastMiss + 1);
    return {
      topic,
      missed: trials.filter((q) => !right(q)).map((q) => q.prompt),
      passed: trials.filter(right).map((q) => q.prompt),
      recovered: since.length >= 2 && since.some((q) => q.level === 2),
    };
  });
}
export function nextCheck(
  answers: Record<string, number>,
  priority: string[],
  bank = checks,
) {
  const topics = [...new Set(bank.map((q) => q.topic))];
  const scored = (topic: string) => {
    const group = bank.filter((q) => q.topic === topic);
    const done = group.filter((q) => q.id in answers);
    return [
      done.some((q) => answers[q.id] !== q.answer) ? 0 : 1,
      priority.includes(topic) ? priority.indexOf(topic) : 100,
      done.length ? 0 : 1,
    ];
  };
  topics.sort((a, b) => {
    const x = scored(a),
      y = scored(b);
    return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
  });
  for (const topic of topics) {
    const group = bank.filter((q) => q.topic === topic);
    const wrong = group.some(
      (q) => q.id in answers && answers[q.id] !== q.answer,
    );
    const levels = wrong ? [0, 1, 2] : [1, 2, 0];
    for (const level of levels) {
      const q = group.find((q) => q.level === level && !(q.id in answers));
      if (q) return q;
    }
  }
}
