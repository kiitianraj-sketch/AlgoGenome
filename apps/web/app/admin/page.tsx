"use client";
import "../interior.css";
import { useState } from "react";
import { AppShell } from "../app-shell";
/** Edit a persisted concept through the server-authorized administrator route. */
export default function Admin() {
  const [message, setMessage] = useState("");
  return (
    <AppShell title="Concept editor">
      <main className="account lab-studio">
        <h1>Concept editor</h1>
        <section className="paper">
          <p>
            Administrators can add a concept or replace its prerequisites and
            tag mapping. Existing concept IDs update in place.
          </p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const list = (name: string) =>
                String(f.get(name))
                  .split(",")
                  .map((t) => t.trim())
                  .filter(Boolean);
              try {
                const response = await fetch("/api/admin/concepts", {
                  method: "POST",
                  headers: {
                    "Content-Type": "application/json",
                    "X-Prereq-Request": "1",
                  },
                  body: JSON.stringify({
                    id: f.get("id"),
                    core: Number(f.get("core")),
                    group: f.get("group"),
                    tags: list("tags"),
                    requires: list("requires"),
                  }),
                });
                const data = await response.json();
                setMessage(response.ok ? "Saved " + data.saved : data.message);
              } catch {
                setMessage("The API is unavailable.");
              }
            }}
          >
            <label>
              Concept ID
              <input name="id" required pattern="[a-z0-9-]+" />
            </label>
            <label>
              Category
              <input name="group" required />
            </label>
            <label>
              Core difficulty
              <input name="core" type="number" min="100" max="6000" required />
            </label>
            <label>
              Prerequisite IDs, comma-separated
              <input name="requires" />
            </label>
            <label>
              Platform tags, comma-separated
              <input name="tags" />
            </label>
            <button>Save concept</button>
          </form>
          <p role="status">{message}</p>
        </section>
      </main>
    </AppShell>
  );
}
