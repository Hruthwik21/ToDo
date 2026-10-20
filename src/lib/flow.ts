import dagre from "@dagrejs/dagre";

export interface FlowEdge {
  source: string;
  target: string;
}

export function layoutFlow(nodes: { id: string }[], edges: FlowEdge[]) {
  const g = new dagre.graphlib.Graph();
  g.setGraph({ rankdir: "LR", ranksep: 90, nodesep: 40 });
  g.setDefaultEdgeLabel(() => ({}));
  nodes.forEach((n) => g.setNode(n.id, { width: 200, height: 70 }));
  edges.forEach((e) => g.setEdge(e.source, e.target));
  dagre.layout(g);
  return nodes.map((n) => {
    const p = g.node(n.id);
    return { id: n.id, position: { x: p.x - 100, y: p.y - 35 } };
  });
}
