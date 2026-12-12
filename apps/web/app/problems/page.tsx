"use client";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState, type FormEvent } from "react";
import { conceptNodes } from "@prereq/engine";
import { Icon } from "@/components/ui/icon";
import { AppShell } from "../app-shell";
import "../report.css";
import "../catalog.css";

type Problem = {
  contestId: number;
  index: string;
  name: string;
  rating?: number;
  tags: string[];
};
type Row = Problem & { id: string; solvedBy: number };
const graphTags = new Set(conceptNodes.flatMap((c) => c.tags));
const pageSize = 50;
const handleKey = "prereq-problems-handle";

async function cf<T>(method: string, params: Record<string, string> = {}) {
  const url = new URL("https://codeforces.com/api/" + method);
  url.search = new URLSearchParams(params).toString();
  const res = await fetch(url, {
    credentials: "omit",
    signal: AbortSignal.timeout(30000),
  });
  const body = await res.json().catch(() => null);
  if (body?.status !== "OK")
    throw Error(body?.comment ?? "Codeforces could not be reached.");
  return body.result as T;
}

function Problems() {
  const params = useSearchParams();
  const [all, setAll] = useState<Row[] | null>(null),
    [error, setError] = useState(""),
    [query, setQuery] = useState(""),
    [tag, setTag] = useState(params.get("tag") ?? ""),
    [min, setMin] = useState(params.get("min") ?? ""),
    [max, setMax] = useState(params.get("max") ?? ""),
    [show, setShow] = useState("all"),
    [sort, setSort] = useState("recent"),
    [page, setPage] = useState(0),
    [handle, setHandle] = useState(""),
    [status, setStatus] = useState<Map<string, "solved" | "tried">>(new Map()),
    [statusNote, setStatusNote] = useState("");

  useEffect(() => {
    cf<{
      problems: Problem[];
      problemStatistics: {
        contestId: number;
        index: string;
        solvedCount: number;
      }[];
    }>("problemset.problems")
      .then(({ problems, problemStatistics }) => {
        const solved = new Map(
          problemStatistics.map((s) => [s.contestId + s.index, s.solvedCount]),
        );
        setAll(
          problems.map((p) => ({
            ...p,
            id: p.contestId + p.index,
            solvedBy: solved.get(p.contestId + p.index) ?? 0,
          })),
        );
      })
      .catch((e) =>
        setError(e instanceof Error ? e.message : "Could not load problems."),
      );
    const saved = localStorage.getItem(handleKey);
    if (saved) {
      setHandle(saved);
      void loadStatus(saved);
    }
  }, []);

  async function loadStatus(h: string) {
    setStatusNote("Reading submissions for " + h + "...");
    try {
      const subs = await cf<
        { verdict?: string; problem: { contestId?: number; index: string } }[]
      >("user.status", { handle: h });
      const next = new Map<string, "solved" | "tried">();
      for (const s of subs) {
        const id = String(s.problem.contestId) + s.problem.index;
        if (s.verdict === "OK") next.set(id, "solved");
        else if (!next.has(id)) next.set(id, "tried");
      }
      setStatus(next);
      localStorage.setItem(handleKey, h);
      const solved = [...next.values()].filter((v) => v === "solved").length;
      setStatusNote(`${h}: ${solved} solved, ${next.size - solved} attempted.`);
    } catch (e) {
      setStatusNote(
        e instanceof Error ? e.message : "Could not read submissions.",
      );
    }
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    const h = handle.trim();
    if (/^[A-Za-z0-9_.-]{1,24}$/.test(h)) void loadStatus(h);
    else setStatusNote("Enter the handle shown on your Codeforces profile.");
  }

  const tags = useMemo(
    () => [...new Set((all ?? []).flatMap((p) => p.tags))].sort(),
    [all],
  );
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const lo = min ? Number(min) : -Infinity,
      hi = max ? Number(max) : Infinity;
    const list = (all ?? []).filter(
      (p) =>
        (!tag || p.tags.includes(tag)) &&
        (!q || (p.id + " " + p.name).toLowerCase().includes(q)) &&
        (min || max
          ? p.rating !== undefined && p.rating >= lo && p.rating <= hi
          : true) &&
        (show === "all" ||
          (show === "unsolved"
            ? status.get(p.id) !== "solved"
            : status.get(p.id) === show)),
    );
    if (sort === "easy")
      list.sort((a, b) => (a.rating ?? 9999) - (b.rating ?? 9999));
    else if (sort === "popular") list.sort((a, b) => b.solvedBy - a.solvedBy);
    return list;
  }, [all, tag, query, min, max, show, sort, status]);
  useEffect(() => setPage(0), [tag, query, min, max, show, sort]);
  const pages = Math.max(1, Math.ceil(shown.length / pageSize));

  return (
    <main id="main-content" className="catalog">
      <header className="catalog-head">
        <p className="eyebrow">Problem archive</p>
        <h1>Problems</h1>
        <p>
          Every finished Codeforces problem with its rating and tags. Green tags
          map onto the concept graph that drives your learning path.
        </p>
      </header>
      <form className="catalog-handle" onSubmit={submit}>
        <label htmlFor="cf-handle">Mark my solves</label>
        <input
          id="cf-handle"
          value={handle}
          onChange={(e) => setHandle(e.target.value)}
          placeholder="Codeforces handle"
          autoCapitalize="none"
          spellCheck={false}
        />
        <button>Load status</button>
        <p role="status">{statusNote}</p>
      </form>
      <div className="catalog-filters" role="search">
        <label>
          Search
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ID or title"
          />
        </label>
        <label>
          Tag
          <select value={tag} onChange={(e) => setTag(e.target.value)}>
            <option value="">All tags</option>
            {tags.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <label>
          Rating from
          <input
            type="number"
            min="800"
            max="3500"
            step="100"
            value={min}
            onChange={(e) => setMin(e.target.value)}
            placeholder="800"
          />
        </label>
        <label>
          to
          <input
            type="number"
            min="800"
            max="3500"
            step="100"
            value={max}
            onChange={(e) => setMax(e.target.value)}
            placeholder="3500"
          />
        </label>
        <label>
          Status
          <select value={show} onChange={(e) => setShow(e.target.value)}>
            <option value="all">All</option>
            <option value="unsolved">Not solved</option>
            <option value="tried">Attempted</option>
            <option value="solved">Solved</option>
          </select>
        </label>
        <label>
          Sort
          <select value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="recent">Newest contest</option>
            <option value="easy">Rating, low to high</option>
            <option value="popular">Most solved</option>
          </select>
        </label>
      </div>
      {error ? (
        <p role="alert">
          {error}{" "}
          <button type="button" onClick={() => location.reload()}>
            Retry
          </button>
        </p>
      ) : !all ? (
        <p role="status">Loading the Codeforces problemset...</p>
      ) : (
        <>
          <p className="catalog-count" aria-live="polite">
            {shown.length.toLocaleString()} problems
          </p>
          <div className="catalog-table-wrap">
            <table className="catalog-table">
              <thead>
                <tr>
                  <th scope="col">
                    <span className="sr-only">Status</span>
                  </th>
                  <th scope="col">ID</th>
                  <th scope="col">Title</th>
                  <th scope="col">Rating</th>
                  <th scope="col">Tags</th>
                  <th scope="col">Solved by</th>
                </tr>
              </thead>
              <tbody>
                {shown
                  .slice(page * pageSize, (page + 1) * pageSize)
                  .map((p) => {
                    const s = status.get(p.id);
                    return (
                      <tr key={p.id} data-status={s}>
                        <td>
                          <span
                            className="dot"
                            title={s ?? "not attempted"}
                            aria-label={s ?? "not attempted"}
                          />
                        </td>
                        <td className="mono">{p.id}</td>
                        <td>
                          <a
                            href={`https://codeforces.com/problemset/problem/${p.contestId}/${p.index}`}
                            target="_blank"
                            rel="noreferrer"
                          >
                            {p.name}
                          </a>
                        </td>
                        <td className="mono">{p.rating ?? "—"}</td>
                        <td>
                          <ul className="tags">
                            {p.tags.map((t) => (
                              <li
                                key={t}
                                data-graph={graphTags.has(t) ? "" : undefined}
                              >
                                <button type="button" onClick={() => setTag(t)}>
                                  {t}
                                </button>
                              </li>
                            ))}
                          </ul>
                        </td>
                        <td className="mono">{p.solvedBy.toLocaleString()}</td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
          <nav className="catalog-pages" aria-label="Pages">
            <button
              type="button"
              disabled={page === 0}
              onClick={() => setPage(page - 1)}
            >
              <Icon name="arrow-left" size={16} />
              Previous
            </button>
            <span>
              Page {page + 1} of {pages}
            </span>
            <button
              type="button"
              disabled={page + 1 >= pages}
              onClick={() => setPage(page + 1)}
            >
              Next
              <Icon name="arrow-right" size={16} />
            </button>
          </nav>
        </>
      )}
    </main>
  );
}

export default function ProblemsPage() {
  return (
    <AppShell title="Problem set">
      <Suspense fallback={<p role="status">Loading...</p>}>
        <Problems />
      </Suspense>
    </AppShell>
  );
}
