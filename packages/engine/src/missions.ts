export type MissionCandidate = {
  id: string;
  requires: string[];
  minutes: number;
  value: number;
};
/** Exact 0/1 knapsack on the prerequisite-ready frontier. Unknown prerequisites require independent evidence before advancement. */
export function optimiseMission(
  items: MissionCandidate[],
  mastered: Set<string>,
  budget: number,
) {
  if (!Number.isInteger(budget) || budget < 0 || budget > 1440)
    throw Error("Daily budget must be 0–1440 minutes");
  type Link = { id: string; prev: Link | null };
  const best = Array<number>(budget + 1).fill(0),
    paths: (Link | null)[] = Array(budget + 1).fill(null);
  for (const item of items) {
    if (
      mastered.has(item.id) ||
      !item.requires.every((id) => mastered.has(id)) ||
      !Number.isInteger(item.minutes) ||
      item.minutes < 1 ||
      !Number.isFinite(item.value) ||
      item.value <= 0
    )
      continue;
    for (let b = budget; b >= item.minutes; b--) {
      const value = best[b - item.minutes] + item.value;
      if (value > best[b]) {
        best[b] = value;
        paths[b] = { id: item.id, prev: paths[b - item.minutes] };
      }
    }
  }
  let end = paths[budget];
  const selected: string[] = [];
  while (end) {
    selected.push(end.id);
    end = end.prev;
  }
  return { ids: selected.reverse(), value: best[budget] };
}
export function transferMap(
  nodes: readonly { id: string; requires: readonly string[] }[],
  mastered: Set<string>,
) {
  const children = new Map<string, string[]>();
  for (const n of nodes)
    for (const p of n.requires) {
      const list = children.get(p) ?? [];
      list.push(n.id);
      children.set(p, list);
    }
  return new Map(
    nodes.map((n) => {
      const visited = new Set<string>(),
        queue = [...(children.get(n.id) ?? [])];
      while (queue.length) {
        const id = queue.pop()!;
        if (visited.has(id)) continue;
        visited.add(id);
        queue.push(...(children.get(id) ?? []));
      }
      const immediate = nodes
        .filter(
          (k) =>
            !mastered.has(n.id) &&
            !mastered.has(k.id) &&
            k.requires.includes(n.id) &&
            k.requires.every((p) => p === n.id || mastered.has(p)),
        )
        .map((k) => k.id);
      return [
        n.id,
        {
          descendants: [...visited].filter((id) => !mastered.has(id)),
          immediate,
        },
      ] as const;
    }),
  );
}
