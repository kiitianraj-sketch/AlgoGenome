"use client";
import { useState } from "react";
import type { Concept } from "@prereq/shared";

/** Find concepts and inspect their direct dependencies and learner evidence. */
export function Atlas({ concepts }: { concepts: Concept[] }) {
  const [query, setQuery] = useState("");
  const found = concepts.filter((c) =>
    (c.name + " " + c.group + " " + c.id)
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  return (
    <section className="paper">
      <label htmlFor="filter">Find a concept</label>
      <input
        id="filter"
        type="search"
        placeholder="Search by concept or topic"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <p aria-live="polite">{found.length} matching concepts</p>
      {found.map((c) => (
        <details key={c.id}>
          <summary>
            <strong>{c.name}</strong>
            <span>
              {c.group} · {c.status}
            </span>
          </summary>
          <p>
            Prerequisites ·{" "}
            {c.requires
              .map((id) => concepts.find((n) => n.id === id)!.name)
              .join(", ") || "None"}
          </p>
          <p>
            Core rating {c.core} ·{" "}
            {c.attempts
              ? c.solved + " solves in " + c.attempts + " episodes"
              : "Insufficient data"}
          </p>
        </details>
      ))}
    </section>
  );
}
