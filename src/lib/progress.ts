import type { Dependency, Item } from "@/lib/types";

type State = "done" | "available" | "locked";

export function nodeStates(nodes: Item[], edges: Dependency[]) {
  const done = new Set(nodes.filter((n) => n.status === "DONE").map((n) => n.id));
  return nodes.map((n) => {
    if (n.status === "DONE") return { ...n, state: "done" as State };
    const blockers = edges.filter((e) => e.dependent_id === n.id).map((e) => e.blocker_id);
    const hasBlockers = edges.some((e) => e.dependent_id === n.id);
    if (!hasBlockers) return { ...n, state: "available" as State };
    return { ...n, state: blockers.every((b) => done.has(b)) ? ("available" as State) : ("locked" as State) };
  });
}

export function projectProgress(nodes: Item[]): { done: number; total: number; pct: number } {
  const total = nodes.length;
  const done = nodes.filter((n) => n.status === "DONE").length;
  return { done, total, pct: total === 0 ? 0 : done / total };
}
