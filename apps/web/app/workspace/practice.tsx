"use client";
import { Icon } from "@/components/ui/icon";
import { useState } from "react";
import type { PrivateProfile } from "@prereq/shared";
import { cardSchema } from "@prereq/shared";
import type { z } from "zod";
type Card = z.infer<typeof cardSchema>;
type Sender = (
  path: string,
  method?: string,
  body?: unknown,
) => Promise<unknown>;
/** Load finished archive problems, reveal annotations, and manage private training lists. */
export function Practice({
  call,
  profile,
}: {
  call: Sender;
  profile: PrivateProfile;
}) {
  const [items, setItems] = useState<Card[]>([]),
    [list, setList] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [sheetList, setSheets] = useState<
      { id: string; name: string; count: number }[]
    >([]),
    [note, setNote] = useState<{ key: string; body: string } | null>(null);
  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load practice data");
    } finally {
      setBusy(false);
    }
  }
  async function load(path: string, title: string) {
    const rows = await call(path);
    setItems(cardSchema.array().parse(rows));
    setList(title);
  }
  return (
    <section className="paper">
      <h2>Archive practice</h2>
      <p>
        Browse finished problems. Each estimate uses your current concept
        skills. Solve times appear after three timed solves in the same rating
        band.
      </p>
      <div className="account-tabs">
        <button
          disabled={busy}
          onClick={() =>
            void run(() => load("recommendations", "Recommended practice"))
          }
        >
          Find practice
        </button>
        <button
          className="secondary"
          disabled={busy}
          onClick={() => void run(() => load("upsolve", "Upsolve queue"))}
        >
          Show upsolves
        </button>
      </div>
      <p role="status">{busy ? "Loading…" : error}</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          void run(() =>
            load(
              "ladders/" + encodeURIComponent(String(f.get("concept"))),
              "Concept ladder",
            ),
          );
        }}
      >
        <label>
          Concept ladder
          <select
            name="concept"
            defaultValue={profile.focus ?? "binary-search"}
          >
            {profile.concepts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
        <button disabled={busy} className="secondary">
          Generate ladder
        </button>
      </form>
      {list && (
        <>
          <h2>{list}</h2>
          {!items.length && (
            <p>
              No eligible problems in the available catalogue for this
              selection.
            </p>
          )}
          {items.map((c) => (
            <article className="row" key={c.key}>
              <div>
                <a
                  className="icon-link"
                  href={c.url}
                  target="_blank"
                  rel="noreferrer"
                >
                  <strong>
                    {c.key} · {c.name}
                  </strong>
                  <Icon name="arrow-up-right" size={15} />
                </a>
                <p>
                  Rating {c.rating} · {Math.round(100 * c.probability)}%
                  predicted success · {c.bucket} ·{" "}
                  {c.expected === null
                    ? "Insufficient solve-time data"
                    : Math.round(c.expected / 60) + " min expected"}
                  {c.solved ? " · Solved" : ""}
                </p>
                {c.concepts && (
                  <p>
                    {c.concepts.join(", ")} · {c.tags?.join(", ")}
                  </p>
                )}
              </div>
              <div>
                {!c.concepts && (
                  <button
                    disabled={busy}
                    className="secondary"
                    onClick={() =>
                      void run(async () => {
                        await call("problems/" + c.key + "/reveal", "POST", {});
                        const fresh = cardSchema.parse(
                          await call("problems/" + c.key),
                        );
                        setItems((old) =>
                          old.map((x) => (x.key === c.key ? fresh : x)),
                        );
                      })
                    }
                  >
                    Reveal topics
                  </button>
                )}
                <button
                  disabled={busy}
                  className="secondary"
                  onClick={() =>
                    void run(async () => {
                      const n = (await call("notes/" + c.key)) as {
                        body: string;
                      };
                      setNote({ key: c.key, body: n.body });
                    })
                  }
                >
                  Private note
                </button>
              </div>
            </article>
          ))}
        </>
      )}
      {note && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              await call("notes/" + note.key, "PUT", { body: note.body });
              setNote(null);
              setError("Note saved.");
            });
          }}
        >
          <label>
            Note for {note.key}
            <textarea
              value={note.body}
              maxLength={10000}
              onChange={(e) => setNote({ ...note, body: e.target.value })}
            />
          </label>
          <button disabled={busy}>Save note</button>
        </form>
      )}
      <details>
        <summary>Add an upsolve</summary>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const url = new FormData(e.currentTarget).get("url");
            void run(async () => {
              await call("upsolve", "POST", { url });
              await load("upsolve", "Upsolve queue");
            });
          }}
        >
          <label>
            Codeforces problem URL
            <input required type="url" name="url" />
          </label>
          <button disabled={busy}>Add problem</button>
        </form>
      </details>
      <details>
        <summary>Practice sheets</summary>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            void run(async () => {
              const file = f.get("file");
              if (file instanceof File && file.size > 100000)
                throw Error("Sheet CSV exceeds 100 KB");
              const links =
                file instanceof File && file.size
                  ? await file.text()
                  : f.get("links");
              await call("sheets/import", "POST", {
                name: f.get("name"),
                links,
              });
              setSheets((await call("sheets")) as typeof sheetList);
              setError("Sheet imported.");
            });
          }}
        >
          <label>
            Sheet name
            <input name="name" required maxLength={80} />
          </label>
          <label>
            Problem URLs, one per line
            <textarea name="links" />
          </label>
          <label>
            Or upload a URL CSV
            <input name="file" type="file" accept=".csv" />
          </label>
          <button disabled={busy}>Import sheet</button>
        </form>
        <button
          className="secondary"
          disabled={busy}
          onClick={() =>
            void run(async () =>
              setSheets((await call("sheets")) as typeof sheetList),
            )
          }
        >
          List my sheets
        </button>
        {sheetList.map((s) => (
          <button
            className="secondary"
            key={s.id}
            onClick={() =>
              void run(async () => {
                const value = (await call("sheets/" + s.id)) as {
                  problems: unknown;
                };
                setItems(cardSchema.array().parse(value.problems));
                setList(s.name);
              })
            }
          >
            {s.name} ({s.count})
          </button>
        ))}
      </details>
    </section>
  );
}
