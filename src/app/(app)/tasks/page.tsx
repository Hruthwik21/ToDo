"use client";

import { ItemDialog } from "@/components/ItemDialog";
import { formatItemTime, localDateKey } from "@/lib/datetime";
import { useItemDialog, useItems, useToggleItem } from "@/lib/items";
import { useProfile } from "@/lib/queries";
import type { Item } from "@/lib/types";
import { useMemo, useState } from "react";

type Filter = "all" | "today" | "upcoming" | "done";

const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "today", label: "Today" },
  { id: "upcoming", label: "Upcoming" },
  { id: "done", label: "Done" },
];

export default function TasksPage() {
  const { data: profile } = useProfile();
  const { data: items = [], isLoading } = useItems();
  const toggle = useToggleItem();
  const dialog = useItemDialog();
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");

  const tz = profile?.timezone ?? "UTC";

  const filtered = useMemo(() => {
    const now = new Date();
    const todayKey = localDateKey(now.toISOString(), tz);
    const q = search.trim().toLowerCase();
    return items.filter((it) => {
      if (q && !it.title.toLowerCase().includes(q) && !(it.notes ?? "").toLowerCase().includes(q)) return false;
      if (filter === "done") return it.status === "DONE";
      if (it.status !== "TODO") return false;
      if (filter === "today") return localDateKey(it.start_at ?? it.due_at, tz) === todayKey;
      if (filter === "upcoming") {
        const key = localDateKey(it.start_at ?? it.due_at, tz);
        return key !== "" && key > todayKey;
      }
      return true;
    });
  }, [items, filter, search, tz]);

  const counts = useMemo(() => {
    const todayKey = localDateKey(new Date().toISOString(), tz);
    const open = items.filter((i) => i.status === "TODO");
    return {
      all: open.length,
      today: open.filter((i) => localDateKey(i.start_at ?? i.due_at, tz) === todayKey).length,
      upcoming: open.filter((i) => {
        const k = localDateKey(i.start_at ?? i.due_at, tz);
        return k !== "" && k > todayKey;
      }).length,
      done: items.filter((i) => i.status === "DONE").length,
    };
  }, [items, tz]);

  function groupLabel(it: Item): string {
    if (it.due_at) return `Due ${formatItemTime(it.due_at, tz, "EEE, MMM d")}`;
    if (it.start_at) return formatItemTime(it.start_at, tz, it.all_day ? "EEE, MMM d" : "EEE, MMM d · HH:mm");
    return "No date";
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Tasks</h1>
        <button
          onClick={() => dialog.create()}
          className="rounded-lg px-4 py-2 text-sm font-medium"
          style={{ background: "var(--accent, #4f7cff)", color: "#fff" }}
        >
          + New item
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            onClick={() => setFilter(f.id)}
            className="rounded-lg border px-3 py-1.5 text-sm"
            style={{
              borderColor: "var(--glass-border)",
              background: filter === f.id ? "var(--glass-border)" : "transparent",
              color: filter === f.id ? "var(--text)" : "var(--text-muted)",
            }}
          >
            {f.label} <span className="opacity-70">({counts[f.id]})</span>
          </button>
        ))}
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search…"
          className="ml-auto w-44 rounded-lg border px-3 py-1.5 text-sm outline-none"
          style={{ borderColor: "var(--glass-border)", background: "rgba(0,0,0,.15)", color: "var(--text)" }}
        />
      </div>

      <div className="glass divide-y" style={{ borderColor: "var(--glass-border)" }}>
        {isLoading && <div className="p-4 text-sm" style={{ color: "var(--text-muted)" }}>Loading…</div>}
        {!isLoading && filtered.length === 0 && (
          <div className="p-8 text-center text-sm" style={{ color: "var(--text-muted)" }}>
            Nothing here. Create your first item.
          </div>
        )}
        {filtered.map((it) => (
          <div key={it.id} className="flex items-start gap-3 p-3">
            <input
              type="checkbox"
              checked={it.status === "DONE"}
              onChange={(e) => toggle.mutate({ item: it, done: e.target.checked })}
              className="mt-1 h-4 w-4 shrink-0"
              aria-label={`Mark ${it.title} ${it.status === "DONE" ? "not done" : "done"}`}
            />
            <button onClick={() => dialog.edit(it)} className="min-w-0 flex-1 text-left">
              <div
                className="truncate text-sm font-medium"
                style={{
                  color: it.status === "DONE" ? "var(--text-muted)" : "var(--text)",
                  textDecoration: it.status === "DONE" ? "line-through" : "none",
                }}
              >
                {it.title}
                {it.kind === "EVENT" && (
                  <span className="ml-2 rounded border px-1.5 py-0.5 text-[10px] uppercase" style={{ borderColor: "var(--glass-border)", color: "var(--text-muted)" }}>
                    event
                  </span>
                )}
                {it.rrule && (
                  <span className="ml-2 text-[11px]" style={{ color: "var(--text-muted)" }}>
                    ↻ repeats
                  </span>
                )}
              </div>
              <div className="mt-0.5 text-xs" style={{ color: "var(--text-muted)" }}>
                {groupLabel(it)}
              </div>
              {it.notes && (
                <div className="mt-0.5 truncate text-xs" style={{ color: "var(--text-muted)" }}>
                  {it.notes}
                </div>
              )}
            </button>
          </div>
        ))}
      </div>

      <ItemDialog open={dialog.open} item={dialog.editing} defaults={dialog.defaults} onClose={dialog.close} />
    </div>
  );
}
