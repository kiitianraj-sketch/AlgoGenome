type Episode = {
  rating: number | null;
  state: string;
  assistance: string;
  topic: string;
  at: string;
  last: string;
};
/** Stratify by 200-point rating bands shared across both periods, weighting by pre-period counts. */
export function adjustedChange(before: Episode[], after: Episode[], seed = 7) {
  const band = (e: Episode) =>
    e.rating === null ? -1 : Math.floor(e.rating / 200);
  const groups = [...new Set(before.map(band))]
    .filter((b) => b !== -1)
    .map((b) => ({
      before: before.filter((e) => band(e) === b),
      after: after.filter((e) => band(e) === b),
    }))
    .filter((g) => g.before.length && g.after.length);
  const pre = groups.reduce((n, g) => n + g.before.length, 0),
    post = groups.reduce((n, g) => n + g.after.length, 0);
  if (pre < 5 || post < 5)
    return {
      before: pre,
      after: post,
      beforeRate: null,
      afterRate: null,
      estimate: null,
      low: null,
      high: null,
    };
  let state = seed;
  function sample(items: Episode[], resample: boolean) {
    return (
      items.reduce((n, e) => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        const o = resample
          ? items[Math.floor((state / 4294967296) * items.length)]
          : e;
        return n + Number(o.state === "solved" && o.assistance !== "editorial");
      }, 0) / items.length
    );
  }
  const diff = (resample: boolean) =>
    groups.reduce(
      (n, g) =>
        n +
        (g.before.length / pre) *
          (sample(g.after, resample) - sample(g.before, resample)),
      0,
    );
  const estimate = diff(false),
    rep = Array.from({ length: 500 }, () => diff(true)).sort((a, b) => a - b);
  const beforeRate =
    groups.reduce(
      (n, g) =>
        n +
        g.before.filter(
          (e) => e.state === "solved" && e.assistance !== "editorial",
        ).length,
      0,
    ) / pre;
  return {
    before: pre,
    after: post,
    beforeRate,
    afterRate: beforeRate + estimate,
    estimate,
    low: rep[12],
    high: rep[487],
  };
}
/** Measure adjusted changes on path concepts and a non-path comparison over equal windows. */
export function effectiveness(
  episodes: Episode[],
  start: string,
  concepts: string[],
  days = 28,
) {
  const t = Date.parse(start),
    window = days * 86400000;
  const target = new Set(concepts);
  const eligible = episodes.filter(
    (e) => e.state !== "open" && e.topic !== "unmapped",
  );
  const compare = (path: boolean) => {
    const rows = eligible.filter((e) => target.has(e.topic) === path);
    return adjustedChange(
      rows.filter(
        (e) => Date.parse(e.last) >= t - window && Date.parse(e.last) < t,
      ),
      rows.filter(
        (e) => Date.parse(e.at) >= t && Date.parse(e.last) < t + window,
      ),
    );
  };
  const path = compare(true),
    control = compare(false);
  return {
    start,
    days,
    path,
    control,
    did:
      path.estimate === null || control.estimate === null
        ? null
        : path.estimate - control.estimate,
  };
}
