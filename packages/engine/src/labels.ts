/** Display names for concept ids; anything missing falls back to sentence case. */
const labels: Record<string, string> = {
  "impl-basics": "Implementation basics",
  "dp-1d": "One-dimensional DP",
  lis: "Longest increasing subsequence",
  "binary-search-answer": "Binary search on the answer",
  "gcd-lcm": "GCD and LCM",
  "stl-containers": "STL containers",
  bfs: "Breadth-first search",
  dfs: "Depth-first search",
  dsu: "Disjoint set union",
  "lcs-edit-distance": "LCS and edit distance",
  "prefix-function-kmp": "KMP prefix function",
  "dag-dp": "DP on DAGs",
  "tree-dp": "Tree DP",
  "bitmask-dp": "Bitmask DP",
  "combinatorics-ncr": "Combinatorics (nCr)",
};
export function label(id: string) {
  return labels[id] ?? id[0].toUpperCase() + id.slice(1).replaceAll("-", " ");
}
