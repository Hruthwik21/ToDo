"use client";

import { layoutFlow, type FlowEdge } from "@/lib/flow";
import { findConflicts, resolve, sanityIssues, type DraftT } from "@/lib/planner";
import { Background, Controls, Handle, MarkerType, MiniMap, Position, ReactFlow, type Node } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useMemo } from "react";

interface Props {
  draft: DraftT;
  tz: string;
  busy: { start: Date; end: Date }[];
  onChange: (nodes: DraftT["nodes"]) => void;
}

interface DraftNodeData extends Record<string, unknown> {
  label: string;
  timeLabel: string;
  kind: string;
  done: boolean;
  issue?: string;
  conflict: boolean;
}

type RFNode = Node<DraftNodeData>;

function DraftCard({ data }: { data: DraftNodeData }) {
  return (
    <div
      className="glass w-[200px] px-3 py-2 text-xs"
      style={{
        borderColor: data.conflict ? "#f59e0b" : data.issue ? "#ef4444" : "var(--glass-border)",
        opacity: data.done ? 0.55 : 1,
      }}
    >
      <Handle type="target" position={Position.Left} />
      <div className="mb-0.5 flex items-center gap-1.5">
        <span
          className="rounded px-1 text-[9px] uppercase"
          style={{ background: "var(--glass-border)", color: "var(--text-muted)" }}
        >
          {data.kind}
        </span>
        {data.conflict && <span className="text-[10px] text-amber-400">busy</span>}
        {data.issue && <span className="text-[10px] text-red-400">{data.issue}</span>}
      </div>
      <div className="truncate font-medium" style={{ color: "var(--text)" }}>
        {data.label}
      </div>
      <div className="truncate" style={{ color: "var(--text-muted)" }}>
        {data.timeLabel}
      </div>
      <Handle type="source" position={Position.Right} />
    </div>
  );
}

const nodeTypes = { draft: DraftCard };

export function PlanPreview({ draft, tz, busy, onChange }: Props) {
  const resolved = useMemo(() => resolve(draft, tz), [draft, tz]);
  const issues = useMemo(() => sanityIssues(resolved, tz), [resolved, tz]);
  const conflicts = useMemo(() => new Set(findConflicts(resolved, busy)), [resolved, busy]);

  const rfNodes: RFNode[] = useMemo(() => {
    const pos = layoutFlow(
      draft.nodes.map((n) => ({ id: n.tempId })),
      draft.nodes.flatMap((n) => n.dependsOn.map((d): FlowEdge => ({ source: d, target: n.tempId }))),
    );
    return draft.nodes.map((n) => {
      const r = resolved.find((x) => x.tempId === n.tempId);
      const issue = issues.find((i) => i.tempId === n.tempId && i.blocking);
      return {
        id: n.tempId,
        type: "draft",
        position: pos.find((p) => p.id === n.tempId)?.position ?? { x: 0, y: 0 },
        data: {
          label: n.title,
          timeLabel:
            r?.start && !n.date?.endsWith("")
              ? r.start.toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })
              : r?.due
                ? `due ${r.due.toLocaleDateString(undefined, { month: "short", day: "numeric" })}`
                : n.date ?? "no time",
          kind: n.kind,
          done: false,
          issue: issue ? (issue.code === "past" ? "past" : "far") : undefined,
          conflict: conflicts.has(n.tempId),
        },
      };
    });
  }, [draft, resolved, issues, conflicts]);

  const rfEdges = useMemo(
    () =>
      draft.nodes.flatMap((n) =>
        n.dependsOn.map((d) => ({
          id: `${d}-${n.tempId}`,
          source: d,
          target: n.tempId,
          markerEnd: { type: MarkerType.ArrowClosed },
        })),
      ),
    [draft.nodes],
  );

  function removeNode(tempId: string) {
    onChange(draft.nodes.filter((n) => n.tempId !== tempId).map((n) => ({ ...n, dependsOn: n.dependsOn.filter((d) => d !== tempId) })));
  }

  function updateNode(tempId: string, patch: Partial<DraftT["nodes"][number]>) {
    onChange(draft.nodes.map((n) => (n.tempId === tempId ? { ...n, ...patch } : n)));
  }

  return (
    <div className="space-y-4">
      <div className="h-[380px] w-full">
        <ReactFlow
          nodes={rfNodes}
          edges={rfEdges}
          nodeTypes={nodeTypes}
          fitView
          proOptions={{ hideAttribution: true }}
          nodesDraggable={false}
          nodesConnectable={false}
          elementsSelectable={false}
        >
          <Background gap={18} size={1} />
          <Controls showInteractive={false} />
          <MiniMap pannable zoomable />
        </ReactFlow>
      </div>

      <div className="space-y-3">
        {draft.nodes.map((n) => {
          const issue = issues.find((i) => i.tempId === n.tempId);
          return (
            <div key={n.tempId} className="glass flex flex-wrap items-end gap-3 p-3">
              <label className="min-w-40 flex-1 text-xs">
                <span className="mb-1 block" style={{ color: "var(--text-muted)" }}>
                  Title
                </span>
                <input
                  value={n.title}
                  onChange={(e) => updateNode(n.tempId, { title: e.target.value })}
                  className="w-full rounded border px-2 py-1.5 text-sm outline-none"
                  style={{ borderColor: "var(--glass-border)", background: "rgba(0,0,0,.15)", color: "var(--text)" }}
                />
              </label>
              <label className="text-xs">
                <span className="mb-1 block" style={{ color: "var(--text-muted)" }}>
                  Date
                </span>
                <input
                  type="date"
                  value={n.date ?? ""}
                  onChange={(e) => updateNode(n.tempId, { date: e.target.value || null })}
                  className="rounded border px-2 py-1.5 text-sm outline-none"
                  style={{ borderColor: "var(--glass-border)", background: "rgba(0,0,0,.15)", color: "var(--text)" }}
                />
              </label>
              <label className="text-xs">
                <span className="mb-1 block" style={{ color: "var(--text-muted)" }}>
                  Time
                </span>
                <input
                  type="time"
                  value={n.time ?? ""}
                  onChange={(e) => updateNode(n.tempId, { time: e.target.value || null })}
                  className="rounded border px-2 py-1.5 text-sm outline-none"
                  style={{ borderColor: "var(--glass-border)", background: "rgba(0,0,0,.15)", color: "var(--text)" }}
                />
              </label>
              <label className="text-xs">
                <span className="mb-1 block" style={{ color: "var(--text-muted)" }}>
                  Min
                </span>
                <input
                  type="number"
                  min={1}
                  max={1440}
                  value={n.durationMin ?? ""}
                  onChange={(e) => updateNode(n.tempId, { durationMin: e.target.value ? Number(e.target.value) : null })}
                  className="w-20 rounded border px-2 py-1.5 text-sm outline-none"
                  style={{ borderColor: "var(--glass-border)", background: "rgba(0,0,0,.15)", color: "var(--text)" }}
                />
              </label>
              {issue && (
                <span
                  className="text-xs"
                  style={{ color: issue.blocking ? "#ef4444" : "#f59e0b" }}
                >
                  {issue.code === "past" ? "in the past" : issue.code === "too_far" ? "too far ahead" : "odd hour"}
                </span>
              )}
              <button
                onClick={() => removeNode(n.tempId)}
                className="ml-auto rounded border px-2.5 py-1.5 text-xs text-red-400"
                style={{ borderColor: "var(--glass-border)" }}
              >
                Remove
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
