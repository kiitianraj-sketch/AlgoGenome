"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { conceptLabel, conceptNodes, trackOrder } from "@prereq/engine";
import WorkflowBlueprint, {
  type WorkflowAction,
  type WorkflowApp,
  type WorkflowGraph,
  type WorkflowKind,
} from "@/components/ui/interactive-workflow-blueprint";
import { Icon } from "@/components/ui/icon";
import { AppShell, NavGroup } from "../app-shell";

type Concept = (typeof conceptNodes)[number];
const byId = new Map(conceptNodes.map((c) => [c.id, c]));
const groups = new Map<string, Concept[]>();
for (const c of conceptNodes)
  groups.set(c.group, [...(groups.get(c.group) ?? []), c]);
const tracks = [...groups]
  .map(([group, nodes]) => {
    const ordered = trackOrder(nodes);
    const buildsOn = [
      ...new Set(
        nodes.flatMap((n) =>
          n.requires.map((r) => byId.get(r)!.group).filter((g) => g !== group),
        ),
      ),
    ];
    return {
      group,
      ordered,
      buildsOn,
      low: ordered[0].core,
      high: Math.max(...nodes.map((n) => n.core)),
    };
  })
  .sort((a, b) => a.low - b.low || a.high - b.high);

const kinds = ["trigger", "agent", "integration", "review", "delivery"];
const kindLabels = {
  trigger: "Start here",
  agent: "Core step",
  integration: "Bridge",
  review: "Checkpoint",
  delivery: "Goal",
};
const storeKey = (group: string) => "roadmap-canvas:" + group;

function practice(c: Concept) {
  const tag = c.tags[0];
  return tag
    ? `/problems?tag=${encodeURIComponent(tag)}&min=${c.core - 100}&max=${c.core + 300}`
    : null;
}
const unlocks = (id: string) =>
  conceptNodes.filter((c) => c.requires.includes(id));
function kindOf(c: Concept): WorkflowKind {
  const local = c.requires.filter((r) => byId.get(r)!.group === c.group);
  if (!local.length) return c.requires.length ? "integration" : "trigger";
  return unlocks(c.id).some((u) => u.group === c.group) ? "agent" : "delivery";
}
const action = (c: Concept): WorkflowAction => ({
  label: conceptLabel(c.id),
  detail: c.requires.length
    ? "Needs " + c.requires.map(conceptLabel).join(", ")
    : "Starting point, no prerequisites",
  kind: kindOf(c),
  tool: "~" + c.core + " rating",
  concept: c.id,
});

/** Layered layout: column = longest in-track prerequisite chain, wrapped at three rows. */
function graphFor(ordered: Concept[]): WorkflowGraph {
  const depth = new Map<string, number>();
  for (const c of ordered)
    depth.set(
      c.id,
      Math.max(
        0,
        ...c.requires.filter((r) => depth.has(r)).map((r) => depth.get(r)! + 1),
      ),
    );
  const layers: Concept[][] = [];
  for (const c of ordered) (layers[depth.get(c.id)!] ??= []).push(c);
  let column = 0;
  const position = new Map<string, { x: number; y: number }>();
  for (const layer of layers) {
    layer.forEach((c, i) =>
      position.set(c.id, {
        x: 20 + (column + Math.floor(i / 3)) * 250,
        y: 20 + (i % 3) * 190,
      }),
    );
    column += Math.ceil(layer.length / 3);
  }
  return {
    nodes: ordered.map((c) => ({
      id: c.id,
      type: "blueprint" as const,
      position: position.get(c.id)!,
      data: action(c),
    })),
    edges: ordered.flatMap((c) =>
      c.requires
        .filter((r) => depth.has(r))
        .map((r) => ({ id: r + ">" + c.id, source: r, target: c.id })),
    ),
  };
}
const apps = (first: string): WorkflowApp[] =>
  [...tracks]
    .sort((a, b) => Number(b.group === first) - Number(a.group === first))
    .map((t) => ({
      id: t.group,
      name: t.group,
      actions: t.ordered.map(action),
    }));

// React Flow reports measurements and selection as changes too; only these count as edits.
const shape = (g: WorkflowGraph) =>
  JSON.stringify([
    g.nodes.map((n) => [
      n.id,
      n.position.x,
      n.position.y,
      n.data.label,
      n.data.detail,
    ]),
    g.edges.map((e) => [e.source, e.target]),
  ]);
/** Saved canvases come from localStorage, so check the shape before React Flow sees it. */
function readSaved(group: string): WorkflowGraph | null {
  try {
    const g = JSON.parse(localStorage.getItem(storeKey(group)) ?? "null");
    const ok =
      Array.isArray(g?.nodes) &&
      Array.isArray(g?.edges) &&
      g.nodes.length <= 20 &&
      g.nodes.every(
        (n: WorkflowGraph["nodes"][number]) =>
          typeof n?.id === "string" &&
          Number.isFinite(n.position?.x) &&
          Number.isFinite(n.position?.y) &&
          typeof n.data?.label === "string" &&
          typeof n.data?.detail === "string" &&
          kinds.includes(n.data?.kind),
      ) &&
      g.edges.every(
        (e: WorkflowGraph["edges"][number]) =>
          typeof e?.source === "string" && typeof e?.target === "string",
      );
    return ok ? g : null;
  } catch {
    return null;
  }
}

export function RoadmapExplorer() {
  const [group, setGroup] = useState(tracks[0].group),
    [saved, setSaved] = useState<{
      group: string;
      graph: WorkflowGraph | null;
    }>(),
    [custom, setCustom] = useState(false),
    [version, setVersion] = useState(0),
    [selected, setSelected] = useState("");
  const track = tracks.find((t) => t.group === group)!;
  useEffect(() => {
    const graph = readSaved(group);
    setSaved({ group, graph });
    setCustom(!!graph);
    setSelected("");
  }, [group, version]);
  const choose = (next: string) => {
    setGroup(next);
    scrollTo({ top: 0 });
  };
  const initial = saved?.graph ?? graphFor(track.ordered);
  const focus = byId.get(selected) ?? track.ordered[0];
  const link = practice(focus);
  return (
    <AppShell
      title="Roadmaps"
      nav={
        <NavGroup
          title="Tracks"
          items={tracks.map((t) => ({
            label: t.group,
            current: t.group === group,
            select: () => choose(t.group),
          }))}
        />
      }
    >
      <main className="catalog roadmap">
        <header className="catalog-head">
          <p className="eyebrow">
            {tracks.length} tracks · {conceptNodes.length} concepts
          </p>
          <h1>Roadmaps</h1>
          <p>
            Pick a track, then rearrange its concepts into your own plan. Your{" "}
            <Link href="/">personal report</Link> reorders these stages around
            the gaps in your submissions.
          </p>
        </header>
        <ul className="track-grid" aria-label="Tracks">
          {tracks.map((t, i) => (
            <li key={t.group} style={{ "--index": i } as React.CSSProperties}>
              <button
                type="button"
                aria-pressed={t.group === group}
                onClick={() => setGroup(t.group)}
              >
                <span className="tag">
                  {t.low}–{t.high}
                </span>
                <strong>{t.group}</strong>
                <span>
                  {t.ordered.length} stages
                  {t.buildsOn.length
                    ? " · builds on " + t.buildsOn.join(", ")
                    : " · no prerequisites"}
                </span>
              </button>
            </li>
          ))}
        </ul>

        <section className="roadmap-focus" aria-live="polite">
          <div>
            <p className="eyebrow">Selected concept · ~{focus.core} rating</p>
            <h2>{conceptLabel(focus.id)}</h2>
            <p>
              {focus.requires.length ? "Needs " : "Starting point. "}
              {focus.requires.map((r, j) => {
                const c = byId.get(r)!;
                return (
                  <span key={r}>
                    {j ? ", " : ""}
                    {c.group === group ? (
                      <button type="button" onClick={() => setSelected(r)}>
                        {conceptLabel(r)}
                      </button>
                    ) : (
                      <button type="button" onClick={() => choose(c.group)}>
                        {conceptLabel(r)} ({c.group})
                      </button>
                    )}
                  </span>
                );
              })}
              {focus.requires.length ? ". " : ""}
              {unlocks(focus.id).length
                ? "Unlocks " +
                  unlocks(focus.id)
                    .map((u) => conceptLabel(u.id))
                    .join(", ") +
                  "."
                : "End of this branch."}
            </p>
          </div>
          {link ? (
            <Link className="focus-cta" href={link}>
              Practice {conceptLabel(focus.id)}
              <span aria-hidden="true">
                <Icon name="arrow-right" />
              </span>
            </Link>
          ) : (
            <span className="muted">Practised through later stages</span>
          )}
        </section>

        {saved?.group === group ? (
          <WorkflowBlueprint
            key={group + version}
            className="roadmap-canvas"
            title={group + " roadmap"}
            initialGraph={initial}
            apps={apps(group)}
            kindLabels={kindLabels}
            addLabel="+ Add step"
            agentTemplate={{
              label: "Custom step",
              detail: "Describe what to practise here.",
              kind: "agent",
            }}
            stackTitle="Concept library"
            note={
              custom
                ? "Your layout · saved in this browser"
                : "Recommended order"
            }
            onChange={(graph) => {
              const pick = graph.nodes.find((n) => n.selected)?.data.concept;
              if (typeof pick === "string") setSelected(pick);
              if (shape(graph) === shape(initial)) return;
              setCustom(true);
              try {
                localStorage.setItem(
                  storeKey(group),
                  JSON.stringify({
                    nodes: graph.nodes.map(({ id, type, position, data }) => ({
                      id,
                      type,
                      position,
                      data,
                    })),
                    edges: graph.edges.map(({ id, source, target }) => ({
                      id,
                      source,
                      target,
                    })),
                  }),
                );
              } catch {
                // Storage full or blocked: the canvas still works for this visit.
              }
            }}
          />
        ) : (
          <div className="roadmap-canvas-placeholder" role="status">
            Loading canvas…
          </div>
        )}
        {custom && (
          <button
            type="button"
            className="roadmap-reset"
            onClick={() => {
              localStorage.removeItem(storeKey(group));
              setVersion((v) => v + 1);
            }}
          >
            Reset to the recommended order
          </button>
        )}

        <section className="track" aria-labelledby="stage-order">
          <h2 id="stage-order">Stage order</h2>
          <ol className="stages">
            {track.ordered.map((c) => {
              const href = practice(c);
              return (
                <li
                  key={c.id}
                  aria-current={c.id === focus.id ? "step" : undefined}
                >
                  <span className="mono">{c.core}</span>
                  <div>
                    <button
                      type="button"
                      className="stage-name"
                      onClick={() => setSelected(c.id)}
                    >
                      {conceptLabel(c.id)}
                    </button>
                    <p>
                      {c.requires.length
                        ? "Needs " + c.requires.map(conceptLabel).join(", ")
                        : "Starting point"}
                    </p>
                  </div>
                  {href ? (
                    <Link className="icon-link" href={href}>
                      Practice <Icon name="arrow-right" size={16} />
                    </Link>
                  ) : (
                    <span className="muted">
                      Practised through later stages
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      </main>
    </AppShell>
  );
}
