import { practiceRow, type PracticeRow } from "@prereq/shared";
import graph from "./concepts.json";
const day = 86400000,
  maxBytes = 10 * 1024 * 1024;
const prob = (skill: number, rating: number) =>
  1 / (1 + 10 ** ((rating - skill) / 400));
/** Parse quoted CSV fields including escaped quotes and embedded newlines. */
export function csvRows(text: string) {
  const rows: string[][] = [];
  let fields: string[] = [],
    field = "",
    quoted = false,
    closed = false;
  function end() {
    fields.push(field);
    field = "";
    closed = false;
  }
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
          closed = true;
        }
      } else field += c;
      continue;
    }
    if (c === ",") {
      end();
      continue;
    }
    if (c === "\r" || c === "\n") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      end();
      if (fields.some((x) => x.length)) rows.push(fields);
      fields = [];
      continue;
    }
    if (closed) throw Error("Unexpected text after closing quote");
    if (c === '"') {
      if (field) throw Error("Unexpected quote in field");
      quoted = true;
    } else field += c;
  }
  if (quoted) throw Error("Unclosed quoted field");
  end();
  if (fields.some((x) => x.length)) rows.push(fields);
  return rows;
}
/** Validate every row before callers persist anything. */
export function parseHistory(
  text: string,
  format: "csv" | "json",
): PracticeRow[] {
  if (new TextEncoder().encode(text).length > maxBytes)
    throw Error("File exceeds 10 MiB");
  const input = text.replace(/^\uFEFF/, "");
  let values: unknown;
  if (format === "json") {
    try {
      values = JSON.parse(input);
    } catch {
      throw Error("Invalid JSON");
    }
  } else {
    const [header, ...rows] = csvRows(input);
    if (!header || new Set(header).size !== header.length)
      throw Error("Missing or duplicate CSV header");
    values = rows.map((row, i) => {
      if (row.length !== header.length)
        throw Error("Row " + (i + 2) + ": column count differs from header");
      const fields: Record<string, unknown> = Object.fromEntries(
        header.map((h, j) => [h, row[j]]),
      );
      fields.problem_rating =
        fields.problem_rating === "" ? null : Number(fields.problem_rating);
      fields.tags = String(fields.tags ?? "")
        .split("|")
        .map((x) => x.trim())
        .filter(Boolean);
      if (fields.relative_time_s)
        fields.relative_time_s = Number(fields.relative_time_s);
      for (const key of Object.keys(fields))
        if (fields[key] === "") delete fields[key];
      return fields;
    });
  }
  if (!Array.isArray(values) || !values.length || values.length > 50000)
    throw Error("Expected 1 to 50,000 submission rows");
  return values.map((value, i) => {
    const r = practiceRow.safeParse(value);
    if (!r.success)
      throw Error(
        "Row " +
          (i + (format === "csv" ? 2 : 1)) +
          ": " +
          r.error.issues
            .map((x) => x.path.join(".") + " " + x.message)
            .join(", "),
      );
    return {
      ...r.data,
      submitted_at: new Date(r.data.submitted_at).toISOString(),
      tags: [...new Set(r.data.tags.map((x) => x.toLowerCase()))].sort(),
    };
  });
}
/** Stable submission identity when an external submission ID is absent. */
export function submissionKey(r: PracticeRow) {
  return JSON.stringify([
    r.platform,
    r.submission_id ?? [
      r.problem_key,
      r.submitted_at,
      r.verdict,
      r.participant_type,
    ],
  ]);
}
/** Map tags to a normalized vector, retaining the four most plausible concepts. */
export function weights(tags: string[], rating: number | null, nodes = graph) {
  const ranked = nodes
    .map((c) => ({
      id: c.id,
      w:
        c.tags.filter((t) => tags.includes(t)).length *
        (rating === null
          ? 1
          : Math.exp(-((rating - c.core) ** 2) / (2 * 300 ** 2))),
    }))
    .filter((c) => c.w > 0)
    .sort((a, b) => b.w - a.w || a.id.localeCompare(b.id));
  const sum = ranked.reduce((n, c) => n + c.w, 0);
  let kept = ranked.filter((c) => c.w / sum >= 0.05).slice(0, 4);
  if (!kept.length) kept = ranked.slice(0, 4);
  const total = kept.reduce((n, c) => n + c.w, 0);
  return kept.map((c) => ({ id: c.id, w: c.w / total }));
}
/** Return prerequisite-first order or reject missing nodes and cycles. */
export function order(
  goal: string,
  nodes: ReadonlyArray<{ id: string; requires: readonly string[] }> = graph,
) {
  const visiting = new Set<string>(),
    done = new Set<string>();
  const map = new Map(nodes.map((c) => [c.id, c]));
  function visit(id: string) {
    if (done.has(id)) return;
    const c = map.get(id);
    if (!c || visiting.has(id)) throw Error("Invalid prerequisite " + id);
    visiting.add(id);
    c.requires.forEach(visit);
    visiting.delete(id);
    done.add(id);
  }
  visit(goal);
  return [...done];
}
export function finishedPractice(r: PracticeRow, now: number) {
  return r.contest_phase !== undefined
    ? r.contest_phase === "FINISHED" &&
        (!r.contest_end_at || Date.parse(r.contest_end_at) <= now)
    : r.contest_end_at
      ? Date.parse(r.contest_end_at) <= now
      : !r.contest_id && r.participant_type === "practice";
}
/** Group finished archive activity, fit multi-concept skills, and prioritise a goal. */
export function fitHistory(
  input: PracticeRow[],
  goal = "lis",
  asOf = new Date(),
  nodes = graph,
  onEstimate?: (id: string, at: number, estimate: number) => void,
) {
  const now = asOf.getTime();
  const all = [
    ...new Map(input.map((r) => [submissionKey(r), r])).values(),
  ].sort(
    (a, b) =>
      a.submitted_at.localeCompare(b.submitted_at) ||
      submissionKey(a).localeCompare(submissionKey(b)),
  );
  const finished = (r: PracticeRow) => finishedPractice(r, now);
  const withheld = all.filter((r) => !finished(r));
  const liveLocked = withheld.some((r) => r.participant_type !== "practice");
  const eligible = liveLocked
    ? []
    : all.filter(
        (r) => finished(r) && !r.team && Date.parse(r.submitted_at) <= now,
      );
  const participated = new Set(
    eligible
      .filter((r) => r.participant_type === "contest" && r.contest_id)
      .map((r) => JSON.stringify([r.platform, r.contest_id])),
  );
  const groups = new Map<string, PracticeRow[][]>();
  for (const r of eligible) {
    const k = JSON.stringify([r.platform, r.problem_key]);
    const list = groups.get(k) ?? [];
    let current = list.at(-1);
    if (current?.at(-1)?.verdict === "AC") continue;
    if (
      !current ||
      Date.parse(r.submitted_at) - Date.parse(current.at(-1)!.submitted_at) >
        30 * day
    ) {
      current = [];
      list.push(current);
    }
    current.push(r);
    groups.set(k, list);
  }
  const blocks = [...groups.values()]
    .flat()
    .sort((a, b) =>
      a.at(-1)!.submitted_at.localeCompare(b.at(-1)!.submitted_at),
    );
  const stats = new Map(
    nodes.map((c) => [
      c.id,
      {
        id: c.id,
        label: c.id.replaceAll("-", " "),
        status: "Unknown",
        episodes: 0,
        solved: 0,
        theta: 1000,
        sigma: 350,
        estimate: 0,
        low: 0,
        high: 1,
        last: 0,
        core: c.core,
      },
    ]),
  );
  const episodes = blocks.map((rows) => {
    const first = rows[0],
      last = rows.at(-1)!,
      timestamp = Date.parse(last.submitted_at),
      solved = last.verdict === "AC",
      state = solved
        ? "solved"
        : now - timestamp >= 14 * day
          ? "abandoned"
          : "open";
    const context =
      last.participant_type === "practice" &&
      last.contest_id &&
      last.contest_end_at &&
      timestamp >= Date.parse(last.contest_end_at) &&
      participated.has(JSON.stringify([last.platform, last.contest_id]))
        ? "upsolve"
        : last.participant_type;
    const vector = weights(last.tags, last.problem_rating, nodes);
    if (state !== "open" && vector.length) {
      const rating =
        last.problem_rating ??
        vector.reduce((n, c) => n + c.w * stats.get(c.id)!.core, 0);
      const eff = vector.map(
          (c) => c.w * Math.exp(-stats.get(c.id)!.theta / 150),
        ),
        total = eff.reduce((a, b) => a + b, 0),
        p = prob(-150 * Math.log(total), rating);
      const y = Number(solved && last.assistance !== "editorial"),
        w = !solved
          ? context === "contest"
            ? 1
            : 0.8
          : last.assistance === "editorial"
            ? 0.5
            : last.assistance === "hint"
              ? 0.4
              : context === "upsolve"
                ? 0.6
                : context === "practice"
                  ? 0.8
                  : 1;
      vector.forEach((c, i) => {
        const s = stats.get(c.id)!,
          g = eff[i] / total;
        const variance = Math.min(
          350 ** 2,
          s.sigma ** 2 + (s.last ? (100 * (timestamp - s.last)) / day : 0),
        );
        s.theta +=
          Math.max(8, (80 * Math.sqrt(variance)) / 350) * g * w * (y - p);
        s.sigma = Math.max(
          40,
          1 /
            Math.sqrt(
              1 / variance +
                (w * g * g * p * (1 - p)) / (400 / Math.log(10)) ** 2,
            ),
        );
        onEstimate?.(s.id, timestamp, prob(s.theta, s.core));
        s.last = timestamp;
        s.episodes++;
        s.solved += Number(
          y === 1 && last.assistance === "solo" && w >= 0.8 && c.w >= 0.3,
        );
      });
    }
    return {
      id: submissionKey(first),
      platform: first.platform,
      key: first.problem_key,
      at: first.submitted_at,
      last: last.submitted_at,
      context,
      state,
      attempts: rows.length,
      seconds: solved
        ? context === "contest"
          ? (last.relative_time_s ?? null)
          : (timestamp - Date.parse(first.submitted_at)) / 1000
        : null,
      rating: last.problem_rating,
      topic: vector[0]?.id ?? "unmapped",
      verdicts: rows.map((r) => r.verdict),
      assistance: last.assistance ?? "unknown",
    };
  });
  for (const s of stats.values()) {
    if (s.last)
      s.sigma = Math.min(
        350,
        Math.sqrt(s.sigma ** 2 + 100 * Math.max(0, (now - s.last) / day)),
      );
    s.estimate = prob(s.theta, s.core);
    s.low = prob(s.theta - s.sigma, s.core);
    s.high = prob(s.theta + s.sigma, s.core);
    s.status =
      s.low >= 0.7 && s.solved >= 3
        ? "Mastered"
        : s.high < 0.4 && s.episodes >= 3
          ? "Weak"
          : s.sigma > 200 || s.episodes < 2
            ? "Unknown"
            : "Learning";
  }
  const plan = liveLocked
    ? []
    : order(goal, nodes).filter((id) => stats.get(id)!.status !== "Mastered");
  const available = plan.filter((id) =>
    nodes
      .find((c) => c.id === id)!
      .requires.every((k) => stats.get(k)!.status === "Mastered"),
  );
  const focus =
    available.sort((a, b) => stats.get(a)!.high - stats.get(b)!.high).at(0) ??
    null;
  return {
    accepted: all.length,
    quarantined: withheld.length,
    liveLocked,
    goal,
    plan,
    focus,
    episodes,
    open: episodes.filter((e) => e.state === "open").length,
    concepts: liveLocked ? [] : [...stats.values()],
  };
}
