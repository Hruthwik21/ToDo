"use client";

import { layoutFlow } from "@/lib/flow";
import { nodeStates } from "@/lib/progress";
import type { Dependency, Item } from "@/lib/types";
import { Background, Controls, Handle, MiniMap, Position, ReactFlow, type Edge, type Node } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useMemo } from "react";

interface Props {
  items: Item[];
  dependencies: Dependency[];
  onSelect?: (item: Item) => void;
}

interface TreeData extends Record<string, unknown> {
  title: string;
  state: "done" | "available" | "locked";
  kind: string;
  blockersLeft?: number;
}

type TreeNode = Node<TreeData>;

function TreeCard({ data }: { data: TreeData }) {
  const accent =
    data.state === "done"
      ? "#22c55e"
      : data.state === "available"
        ? "var(--accent)"
        : "var(--glass-border)";
  return (
    <div
      className="w-[200px] rounded-xl border px-3 py-2 text-xs backdrop-blur-md"
      style={{
        borderColor: accent,
        background: data.state === "done" ? "rgba(34,197,94,.12)" : data.state === "locked" ? "var(--glass-bg)" : "color-mix(in srgb, var(--accent) 16%, transparent)",
        opacity: data.state === "locked" ? 0.5 : 1,
        boxShadow: data.state === "done" ? "0 0 14px rgba(34,197,94,.35)" : undefined,
        animation: data.state === "available" ? "pulse 2s ease-in-out infinite" : undefined,
      }}
      title={data.state === "locked" ? `${data.blockersLeft ?? 0} blocker(s) remain` : undefined}
    >
      <Handle type="target" position={Position.Left} />
      <div className="mb-0.5 flex items-center gap-1.5">
        <span className="text-[10px]">{data.state === "done" ? "✓" : data.state === "locked" ? "🔒" : "●"}</span>
        <span className="rounded px-1 text-[9px] uppercase" style={{ background: "var(--glass-border)", color: "var(--text-muted)" }}>
          {data.kind}
        </span>
      </div>
      <div className="truncate font-medium" style={{ textDecoration: data.state === "done" ? "line-through" : "none" }}>
        {data.title}
      </div>
      {data.state === "locked" && data.blockersLeft ? (
        <div style={{ color: "var(--text-muted)" }}>{data.blockersLeft} blocker(s) left</div>
      ) : null}
      <Handle type="source" position={Position.Right} />
    </div>
  );
}

const nodeTypes = { skill: TreeCard };

export function SkillTree({ items, dependencies, onSelect }: Props) {
  const states = useMemo(() => nodeStates(items, dependencies), [items, dependencies]);

  const rfNodes: TreeNode[] = useMemo(() => {
    const edges = dependencies.map((d) => ({ source: d.blocker_id, target: d.dependent_id }));
    const pos = layoutFlow(
      items.map((i) => ({ id: i.id })),
      edges,
    );
    return states.map((n) => {
      const blockersLeft = dependencies.filter((d) => d.dependent_id === n.id).length;
      return {
        id: n.id,
        type: "skill",
        position: pos.find((p) => p.id === n.id)?.position ?? { x: 0, y: 0 },
        data: {
          title: n.title,
          state: n.state,
          kind: n.kind,
          blockersLeft: n.state === "locked" ? blockersLeft : undefined,
        },
      };
    });
  }, [states, items, dependencies]);

  const rfEdges: Edge[] = useMemo(
    () =>
      dependencies.map((d) => ({
        id: d.id,
        source: d.blocker_id,
        target: d.dependent_id,
        animated: false,
        style: { stroke: "var(--glass-border)" },
      })),
    [dependencies],
  );

  if (items.length === 0) {
    return (
      <div className="glass p-8 text-center text-sm" style={{ color: "var(--text-muted)" }}>
        No items in this project yet.
      </div>
    );
  }

  return (
    <div className="glass h-[460px] w-full overflow-hidden p-1">
      <ReactFlow
        nodes={rfNodes}
        edges={rfEdges}
        nodeTypes={nodeTypes}
        fitView
        proOptions={{ hideAttribution: true }}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        onNodeClick={(_, node) => {
          const item = items.find((i) => i.id === node.id);
          if (item) onSelect?.(item);
        }}
      >
        <Background gap={18} size={1} />
        <Controls showInteractive={false} />
        <MiniMap pannable zoomable />
      </ReactFlow>
      <div className="flex flex-wrap gap-4 px-3 py-2 text-[11px]" style={{ color: "var(--text-muted)" }}>
        <span>● available</span>
        <span>✓ done</span>
        <span>🔒 locked</span>
        <span className="ml-auto">the database enforces completion order</span>
      </div>
    </div>
  );
}
