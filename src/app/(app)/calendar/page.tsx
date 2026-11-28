"use client";

import { ItemDialog } from "@/components/ItemDialog";
import { formatInTimeZone } from "date-fns-tz";
import { useEffect, useMemo, useState } from "react";

import { createClient } from "@/lib/supabase/client";
import { localDateKey } from "@/lib/datetime";
import { useItemDialog, useItems, useToggleItem } from "@/lib/items";
import { useProfile } from "@/lib/queries";
import { expandRecurrence } from "@/lib/recurrence";
import { useQuery } from "@tanstack/react-query";
import type { Item } from "@/lib/types";
import { useMounted } from "@/lib/useMounted";

type View = "month" | "week" | "day";

interface Occurrence {
  item: Item;
  dayKey: string;
  at: Date | null;
}

const pad = (n: number) => String(n).padStart(2, "0");

const keyToDate = (key: string) => new Date(`${key}T00:00:00Z`);
const dateToKey = (d: Date) => d.toISOString().slice(0, 10);
const addDaysKey = (key: string, days: number) => dateToKey(new Date(keyToDate(key).getTime() + days * 86_400_000));

function monthStartKey(key: string) {
  return `${key.slice(0, 7)}-01`;
}

function shiftKey(key: string, view: View, dir: number) {
  if (view === "day") return addDaysKey(key, dir);
  if (view === "week") return addDaysKey(key, 7 * dir);
  const [y, m] = key.slice(0, 7).split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 + dir, 1));
  return dateToKey(target);
}

function startOfWeekKey(key: string) {
  const d = keyToDate(key);
  const dow = (d.getUTCDay() + 6) % 7; // Monday = 0
  return addDaysKey(key, -dow);
}

function daysForView(view: View, cursorKey: string): string[] {
  if (view === "day") return [cursorKey];
  if (view === "week") {
    const start = startOfWeekKey(cursorKey);
    return Array.from({ length: 7 }, (_, i) => addDaysKey(start, i));
  }
  const first = monthStartKey(cursorKey);
  const gridStart = startOfWeekKey(first);
  return Array.from({ length: 42 }, (_, i) => addDaysKey(gridStart, i));
}

const WEEKDAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default function CalendarPage() {
  const mounted = useMounted();
  const { data: profile } = useProfile();
  const { data: items = [] } = useItems();
  const toggle = useToggleItem();
  const dialog = useItemDialog();

  // Per-occurrence completion tracking for recurring items.
  const { data: completions = [] } = useQuery({
    queryKey: ["item_completions"],
    queryFn: async () => {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("item_completions")
        .select("item_id, day_key");
      if (error) throw error;
      return data as Array<{ item_id: string; day_key: string }>;
    },
  });

  const [completedSet, setCompletedSet] = useState<Set<string>>(() =>
    new Set(completions.map((c) => `${c.item_id}-${c.day_key}`)),
  );
  useEffect(() => {
    setCompletedSet(new Set(completions.map((c) => `${c.item_id}-${c.day_key}`)));
  }, [completions]);
  const [view, setView] = useState<View>("month");
  // null = follow "today"; a string = user has navigated to a specific day
  const [cursorOverride, setCursorOverride] = useState<string | null>(null);

  const tz = profile?.timezone ?? "UTC";
  const todayKey = mounted ? localDateKey(new Date().toISOString(), tz) || dateToKey(new Date()) : "";
  const anchorKey = cursorOverride ?? todayKey;
  const days = useMemo(() => (anchorKey ? daysForView(view, anchorKey) : []), [view, anchorKey]);

  const byDay = useMemo(() => {
    const map = new Map<string, Occurrence[]>();
    if (days.length === 0) return map;
    const from = keyToDate(days[0]);
    const to = new Date(keyToDate(days[days.length - 1]).getTime() + 86_400_000);

    const push = (key: string, occ: Occurrence) => {
      const list = map.get(key);
      if (list) list.push(occ);
      else map.set(key, [occ]);
    };

    for (const item of items) {
      const anchor = item.start_at ?? item.due_at;
      if (!anchor) {
        push("", { item, dayKey: "", at: null });
        continue;
      }
      if (item.rrule) {
        let occs: Date[] = [];
        let ok = true;
        try {
          occs = expandRecurrence(item.rrule, new Date(anchor), tz, from, to);
        } catch {
          ok = false;
        }
        if (!ok || occs.length === 0) {
          // Invalid rrule or no occurrences in range: fall back to a single
          // occurrence on the item's anchor date so the task isn't lost.
          const key = localDateKey(anchor, tz);
          push(key, {
            item,
            dayKey: key,
            at: item.start_at && !item.all_day ? new Date(item.start_at) : null,
          });
        } else {
          for (const at of occs) {
            const dayKey = localDateKey(at.toISOString(), tz);
            push(dayKey, { item, dayKey, at });
          }
        }
      } else {
        const key = localDateKey(anchor, tz);
        push(key, { item, dayKey: key, at: item.start_at && !item.all_day ? new Date(item.start_at) : null });
      }
    }

    for (const [key, list] of map) {
      list.sort((a, b) => {
        if (!a.at && !b.at) return 0;
        if (!a.at) return 1;
        if (!b.at) return -1;
        return a.at.getTime() - b.at.getTime();
      });
      map.set(key, list);
    }
    return map;
  }, [items, days, tz]);

  const undated = byDay.get("") ?? [];
  const title =
    view === "month"
      ? formatInTimeZone(keyToDate(monthStartKey(anchorKey)).toISOString(), "UTC", "MMMM yyyy")
      : view === "week"
        ? `${formatInTimeZone(keyToDate(days[0]).toISOString(), "UTC", "MMM d")} – ${formatInTimeZone(keyToDate(days[6]).toISOString(), "UTC", "MMM d, yyyy")}`
        : formatInTimeZone(keyToDate(anchorKey).toISOString(), "UTC", "EEEE, MMMM d, yyyy");

  function occTime(occ: Occurrence): string {
    if (!occ.at || occ.item.all_day) return "";
    return formatInTimeZone(occ.at.toISOString(), tz, "HH:mm");
  }

  function renderOccurrence(occ: Occurrence, compact: boolean) {
    const { item } = occ;
    const done = !!(item.status === "DONE" || (item.rrule && completedSet.has(`${item.id}-${occ.dayKey}`)));
    const time = occTime(occ);
    return (
      <div
        key={`${item.id}-${occ.at?.toISOString() ?? ""}`}
        className="group flex items-start gap-1.5 rounded-md border px-2 py-1 text-xs"
        style={{
          borderColor: "var(--glass-border)",
          background: done ? "transparent" : "color-mix(in srgb, var(--accent) 14%, transparent)",
        }}
      >
        <input
          type="checkbox"
          checked={done}
          onChange={(e) => {
            const desired = e.target.checked;
            const key = `${item.id}-${occ.dayKey}`;
            if (item.rrule && occ.dayKey) {
              // Per-occurrence toggle for recurring items (optimistic)
              setCompletedSet((prev) => {
                const next = new Set(prev);
                if (desired) next.add(key);
                else next.delete(key);
                return next;
              });
              void fetch(`/api/items/${item.id}/toggle-occurrence`, {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ dayKey: occ.dayKey, done: desired }),
              }).then(async (res) => {
                if (!res.ok) {
                  setCompletedSet((prev) => {
                    const next = new Set(prev);
                    if (desired) next.delete(key);
                    else next.add(key);
                    return next;
                  });
                  const text = await res.text().catch(() => "");
                  alert(`Could not update occurrence: ${text}`);
                }
              });
            } else {
              toggle.mutate({ item, done: desired });
            }
          }}
          className="mt-0.5 h-3 w-3 shrink-0"
          aria-label={`Mark ${item.title} ${done ? "not done" : "done"}`}
          onClick={(e) => e.stopPropagation()}
        />
        <button onClick={() => dialog.edit(item)} className="min-w-0 flex-1 text-left">
          <span
            className="block truncate"
            style={{ color: done ? "var(--text-muted)" : "var(--text)", textDecoration: done ? "line-through" : "none" }}
          >
            {time && !compact && <span className="mr-1 font-medium">{time}</span>}
            {time && compact && <span className="mr-1">{time}</span>}
            {item.title}
          </span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {!anchorKey && (
        <div className="glass flex min-h-[300px] items-center justify-center text-sm" style={{ color: "var(--text-muted)" }}>
          Loading calendar…
        </div>
      )}
      {anchorKey && (
        <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Calendar</h1>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setCursorOverride(null)}
            className="rounded-lg border px-3 py-1.5 text-sm"
            style={{ borderColor: "var(--glass-border)", color: "var(--text-muted)" }}
          >
            Today
          </button>
          <div className="flex overflow-hidden rounded-lg border" style={{ borderColor: "var(--glass-border)" }}>
            <button
              onClick={() => setCursorOverride((k) => shiftKey(k ?? todayKey, view, -1))}
              className="px-3 py-1.5 text-sm"
              style={{ color: "var(--text-muted)" }}
              aria-label="Previous"
            >
              ←
            </button>
            <button
              onClick={() => setCursorOverride((k) => shiftKey(k ?? todayKey, view, 1))}
              className="px-3 py-1.5 text-sm"
              style={{ color: "var(--text-muted)" }}
              aria-label="Next"
            >
              →
            </button>
          </div>
          <div className="flex overflow-hidden rounded-lg border" style={{ borderColor: "var(--glass-border)" }}>
            {(["month", "week", "day"] as View[]).map((v) => (
              <button
                key={v}
                onClick={() => setView(v)}
                className="px-3 py-1.5 text-sm capitalize"
                style={{
                  background: view === v ? "var(--glass-border)" : "transparent",
                  color: view === v ? "var(--text)" : "var(--text-muted)",
                }}
              >
                {v}
              </button>
            ))}
          </div>
          <button
            onClick={() => dialog.create({ date: anchorKey })}
            className="rounded-lg px-4 py-1.5 text-sm font-medium text-white"
            style={{ background: "var(--accent)" }}
          >
            + New
          </button>
        </div>
      </div>

      <p className="text-sm font-medium" style={{ color: "var(--text-muted)" }}>
        {title}
      </p>

      {view === "month" && (
        <div className="glass overflow-hidden">
          <div className="grid grid-cols-7 border-b" style={{ borderColor: "var(--glass-border)" }}>
            {WEEKDAY_LABELS.map((d) => (
              <div key={d} className="px-2 py-2 text-center text-xs font-medium" style={{ color: "var(--text-muted)" }}>
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {days.map((key, i) => {
              const inMonth = key.startsWith(anchorKey.slice(0, 7));
              const isToday = key === todayKey;
              const occs = byDay.get(key) ?? [];
              return (
                <div
                  key={key}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    setCursorOverride(key);
                    dialog.create({ date: key });
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      setCursorOverride(key);
                      dialog.create({ date: key });
                    }
                  }}
                  className={`min-h-24 cursor-pointer border-b border-r p-1.5 text-left align-top ${i % 7 === 6 ? "border-r-0" : ""}`}
                  style={{
                    borderColor: "var(--glass-border)",
                    background: isToday ? "color-mix(in srgb, var(--accent) 12%, transparent)" : "transparent",
                    opacity: inMonth ? 1 : 0.45,
                  }}
                >
                  <span
                    className={`mb-1 inline-block rounded px-1.5 text-xs ${isToday ? "font-bold" : ""}`}
                    style={{
                      color: isToday ? "#fff" : "var(--text-muted)",
                      background: isToday ? "var(--accent)" : "transparent",
                    }}
                  >
                    {Number(key.slice(8, 10))}
                  </span>
                  <div className="space-y-1">
                    {occs.slice(0, 3).map((occ) => renderOccurrence(occ, true))}
                    {occs.length > 3 && (
                      <div className="px-1 text-[10px]" style={{ color: "var(--text-muted)" }}>
                        +{occs.length - 3} more
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {view === "week" && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-7">
          {days.map((key) => {
            const occs = byDay.get(key) ?? [];
            return (
              <div
                key={key}
                className="glass min-h-40 p-2"
                style={key === todayKey ? { outline: "1px solid var(--accent)" } : undefined}
              >
                <div className="mb-2 flex items-baseline justify-between">
                  <button
                    onClick={() => {
                      setView("day");
                      setCursorOverride(key);
                    }}
                    className="text-xs font-medium"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {formatInTimeZone(keyToDate(key).toISOString(), "UTC", "EEE d")}
                  </button>
                  <button
                    onClick={() => dialog.create({ date: key })}
                    className="text-xs"
                    style={{ color: "var(--accent)" }}
                    aria-label={`Add item on ${key}`}
                  >
                    +
                  </button>
                </div>
                <div className="space-y-1">
                  {occs.map((occ) => renderOccurrence(occ, false))}
                  {occs.length === 0 && <p className="text-xs" style={{ color: "var(--text-muted)" }}>—</p>}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {view === "day" && (
        <div className="grid gap-4 lg:grid-cols-[1fr_260px]">
          <div className="glass divide-y" style={{ borderColor: "var(--glass-border)" }}>
            {Array.from({ length: 24 }, (_, h) => {
              const occs = (byDay.get(anchorKey) ?? []).filter((o) => o.at && Number(formatInTimeZone(o.at.toISOString(), tz, "H")) === h);
              return (
                <div key={h} className="flex gap-3 px-3 py-2">
                  <span className="w-12 shrink-0 pt-1 text-xs" style={{ color: "var(--text-muted)" }}>
                    {pad(h)}:00
                  </span>
                  <div className="min-w-0 flex-1 space-y-1">
                    {occs.map((occ) => renderOccurrence(occ, false))}
                  </div>
                </div>
              );
            })}
            {(byDay.get(anchorKey) ?? []).some((o) => !o.at) && (
              <div className="flex gap-3 px-3 py-2">
                <span className="w-12 shrink-0 text-xs" style={{ color: "var(--text-muted)" }}>
                  all day
                </span>
                <div className="min-w-0 flex-1 space-y-1">
                  {(byDay.get(anchorKey) ?? [])
                    .filter((o) => !o.at)
                    .map((occ) => renderOccurrence(occ, false))}
                </div>
              </div>
            )}
          </div>

          <div className="space-y-3">
            <button
              onClick={() => dialog.create({ date: anchorKey })}
              className="w-full rounded-lg px-4 py-2 text-sm font-medium text-white"
              style={{ background: "var(--accent)" }}
            >
              + Add to this day
            </button>
            <div className="glass p-3 text-sm">
              <p className="mb-2 font-medium">No date</p>
              <div className="space-y-1">
                {undated.map((occ) => renderOccurrence(occ, false))}
                {undated.length === 0 && (
                  <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                    Tasks without dates show up here.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
        </>
      )}

      <ItemDialog open={dialog.open} item={dialog.editing} defaults={dialog.defaults} onClose={dialog.close} />
    </div>
  );
}
