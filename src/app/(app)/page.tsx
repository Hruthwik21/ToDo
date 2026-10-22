"use client";

import ClientTime from "@/components/ClientTime";
import { ItemDialog } from "@/components/ItemDialog";
import { Ring } from "@/components/Ring";
import { localDateKey } from "@/lib/datetime";
import { useItemDialog, useItems, useProjects, useToggleItem } from "@/lib/items";
import { projectProgress } from "@/lib/progress";
import { useProfile } from "@/lib/queries";
import { useMounted } from "@/lib/useMounted";
import Link from "next/link";
import { useMemo } from "react";

export default function TodayPage() {
  const mounted = useMounted();
  const { data: profile } = useProfile();
  const { data: items = [] } = useItems();
  const { data: projects = [] } = useProjects();
  const toggle = useToggleItem();
  const dialog = useItemDialog();

  const tz = profile?.timezone ?? "UTC";
  const todayKey = mounted ? localDateKey(new Date().toISOString(), tz) || "" : "";

  const todays = useMemo(() => items.filter((i) => localDateKey(i.start_at ?? i.due_at, tz) === todayKey), [items, tz, todayKey]);
  const todaysDone = todays.filter((i) => i.status === "DONE");
  const openToday = todays.filter((i) => i.status === "TODO");
  const ringValue = todays.length ? todaysDone.length / todays.length : 0;

  const hour = mounted ? new Date().getHours() : 12;
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{greeting}</h1>
          <p className="mt-1 text-sm" style={{ color: "var(--text-muted)" }}>
            <ClientTime value={mounted ? new Date() : null} options={{ weekday: "long", month: "long", day: "numeric" }} />
          </p>
          <div className="mt-4 flex items-center gap-3">
            <button
              onClick={() => dialog.create({ date: todayKey })}
              className="rounded-lg px-4 py-2 text-sm font-medium text-white"
              style={{ background: "var(--accent)" }}
            >
              + Add for today
            </button>
            <Link
              href="/plan"
              className="rounded-lg border px-4 py-2 text-sm"
              style={{ borderColor: "var(--glass-border)", color: "var(--text-muted)" }}
            >
              Plan with AI
            </Link>
          </div>
        </div>
        <div className="glass flex items-center gap-4 px-5 py-4">
          <Ring value={ringValue} label={`${todaysDone.length}/${todays.length}`} />
          <div className="text-sm">
            <p className="font-medium">Today&apos;s progress</p>
            <p style={{ color: "var(--text-muted)" }}>
              {todays.length === 0 ? "Nothing scheduled" : `${openToday.length} to go`}
            </p>
          </div>
        </div>
      </div>

      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide" style={{ color: "var(--text-muted)" }}>
          Today
        </h2>
        <div className="glass divide-y" style={{ borderColor: "var(--glass-border)" }}>
          {todays.length === 0 && (
            <div className="p-6 text-center text-sm" style={{ color: "var(--text-muted)" }}>
              Clear day. Add a task or let the AI planner fill it.
            </div>
          )}
          {todays.map((it) => (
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
                </div>
              </button>
            </div>
          ))}
        </div>
      </section>

      {projects.length > 0 && (
        <section>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide" style={{ color: "var(--text-muted)" }}>
            Projects
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {projects.map((p) => {
              const nodes = items.filter((i) => i.project_id === p.id);
              const { done, total, pct } = projectProgress(nodes);
              return (
                <Link key={p.id} href={`/projects/${p.id}`} className="glass block p-4 transition hover:opacity-80">
                  <div className="flex items-center justify-between">
                    <span className="truncate text-sm font-medium">{p.title}</span>
                    <span className="text-xs tabular-nums" style={{ color: "var(--text-muted)" }}>
                      {done}/{total}
                    </span>
                  </div>
                  <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full" style={{ background: "var(--glass-border)" }}>
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${Math.round(pct * 100)}%`, background: "var(--accent)" }}
                    />
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      <ItemDialog open={dialog.open} item={dialog.editing} defaults={dialog.defaults} onClose={dialog.close} />
    </div>
  );
}
