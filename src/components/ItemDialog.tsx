"use client";

import { fromLocalDateEnd, fromLocalInput, toLocalInput } from "@/lib/datetime";
import { useCreateItem, useDeleteItem, useUpdateItem, type ItemDraftInput } from "@/lib/items";
import { useProfile } from "@/lib/queries";
import type { Item, ItemKind } from "@/lib/types";
import { useState } from "react";

const REPEATS: { label: string; rule: string | null }[] = [
  { label: "Never", rule: null },
  { label: "Every day", rule: "FREQ=DAILY" },
  { label: "Weekdays", rule: "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR" },
  { label: "Every week", rule: "FREQ=WEEKLY" },
  { label: "Every month", rule: "FREQ=MONTHLY" },
];

interface Props {
  open: boolean;
  item: Item | null;
  defaults?: { date?: string };
  onClose: () => void;
}

interface FormState {
  title: string;
  kind: ItemKind;
  notes: string;
  start: string;
  durationMin: string;
  due: string;
  allDay: boolean;
  rrule: string | null;
}

const field = "w-full rounded-lg border px-3 py-2 text-sm outline-none";
const fieldStyle = { borderColor: "var(--glass-border)", background: "rgba(0,0,0,.15)", color: "var(--text)" };

function initFields(item: Item | null, defaults: { date?: string } | undefined, tz: string): FormState {
  return {
    title: item?.title ?? "",
    kind: item?.kind ?? "TASK",
    notes: item?.notes ?? "",
    start: item ? toLocalInput(item.start_at, tz) : defaults?.date ? `${defaults.date}T09:00` : "",
    durationMin:
      item?.start_at && item?.end_at
        ? String(Math.round((new Date(item.end_at).getTime() - new Date(item.start_at).getTime()) / 60000))
        : "60",
    due: item ? toLocalInput(item.due_at, tz, false) : "",
    allDay: item?.all_day ?? false,
    rrule: item?.rrule ?? null,
  };
}

function ItemDialogInner({ item, defaults, onClose, tz }: Omit<Props, "open"> & { tz: string }) {
  const createItem = useCreateItem();
  const updateItem = useUpdateItem();
  const deleteItem = useDeleteItem();

  const [form, setForm] = useState<FormState>(() => initFields(item, defaults, tz));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const set = (patch: Partial<FormState>) => setForm((f) => ({ ...f, ...patch }));
  const repeatLabel = REPEATS.find((r) => r.rule === form.rrule)?.label ?? "Never";

  async function save() {
    const trimmed = form.title.trim();
    if (!trimmed) {
      setError("Give it a title.");
      return;
    }
    if (trimmed.length > 300) {
      setError("Title is too long (max 300).");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const start_at = form.start ? fromLocalInput(form.start, tz) : null;
      const mins = Math.max(0, Number(form.durationMin) || 0);
      const end_at = start_at && mins > 0 ? new Date(new Date(start_at).getTime() + mins * 60_000).toISOString() : null;
      const due_at = form.due ? fromLocalDateEnd(form.due, tz) : null;

      const draft: ItemDraftInput = {
        kind: form.kind,
        title: trimmed,
        notes: form.notes.trim() ? form.notes.trim() : null,
        start_at,
        end_at,
        due_at,
        all_day: form.allDay,
        rrule: form.rrule,
      };

      if (item) {
        await updateItem.mutateAsync({ id: item.id, patch: draft });
      } else {
        await createItem.mutateAsync({ ...draft, id: crypto.randomUUID() });
      }
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save.");
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!item) return;
    setSaving(true);
    try {
      await deleteItem.mutateAsync(item.id);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not delete.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      onClick={onClose}
      role="presentation"
    >
      <div
        className="glass max-h-[90dvh] w-full max-w-lg overflow-y-auto p-6"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <h2 className="mb-4 text-lg font-semibold">{item ? "Edit item" : "New item"}</h2>

        {error && (
          <p className="mb-3 rounded-lg border border-red-400/40 bg-red-500/10 px-3 py-2 text-sm text-red-500">
            {error}
          </p>
        )}

        <div className="space-y-4">
          <input
            autoFocus
            value={form.title}
            onChange={(e) => set({ title: e.target.value })}
            placeholder="Title"
            className={field}
            style={fieldStyle}
            maxLength={300}
          />

          <div className="flex gap-2">
            {(["TASK", "EVENT"] as ItemKind[]).map((k) => (
              <button
                key={k}
                onClick={() => set({ kind: k })}
                className="flex-1 rounded-lg border px-3 py-2 text-sm"
                style={{
                  borderColor: "var(--glass-border)",
                  background: form.kind === k ? "var(--glass-border)" : "transparent",
                }}
              >
                {k === "TASK" ? "Task" : "Event"}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="mb-1 block" style={{ color: "var(--text-muted)" }}>
                Starts
              </span>
              <input
                type="datetime-local"
                value={form.start}
                onChange={(e) => set({ start: e.target.value })}
                className={field}
                style={fieldStyle}
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block" style={{ color: "var(--text-muted)" }}>
                Duration (min)
              </span>
              <input
                type="number"
                min={0}
                step={5}
                value={form.durationMin}
                onChange={(e) => set({ durationMin: e.target.value })}
                className={field}
                style={fieldStyle}
                disabled={!form.start}
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block" style={{ color: "var(--text-muted)" }}>
                Due date
              </span>
              <input
                type="date"
                value={form.due}
                onChange={(e) => set({ due: e.target.value })}
                className={field}
                style={fieldStyle}
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block" style={{ color: "var(--text-muted)" }}>
                Repeat
              </span>
              <select
                value={repeatLabel}
                onChange={(e) => set({ rrule: REPEATS.find((r) => r.label === e.target.value)?.rule ?? null })}
                className={field}
                style={fieldStyle}
              >
                {REPEATS.map((r) => (
                  <option key={r.label} value={r.label}>
                    {r.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={form.allDay} onChange={(e) => set({ allDay: e.target.checked })} />
            All-day
          </label>

          <label className="block text-sm">
            <span className="mb-1 block" style={{ color: "var(--text-muted)" }}>
              Notes
            </span>
            <textarea
              value={form.notes}
              onChange={(e) => set({ notes: e.target.value })}
              rows={3}
              className={field}
              style={fieldStyle}
            />
          </label>
        </div>

        <div className="mt-6 flex items-center gap-2">
          <button
            onClick={save}
            disabled={saving}
            className="flex-1 rounded-lg px-4 py-2.5 text-sm font-medium text-white disabled:opacity-60"
            style={{ background: "var(--accent)" }}
          >
            {saving ? "Saving…" : item ? "Save changes" : "Create"}
          </button>
          {item && (
            <button
              onClick={remove}
              disabled={saving}
              className="rounded-lg border px-4 py-2.5 text-sm text-red-400 disabled:opacity-60"
              style={{ borderColor: "var(--glass-border)" }}
            >
              Delete
            </button>
          )}
          <button
            onClick={onClose}
            disabled={saving}
            className="rounded-lg px-4 py-2.5 text-sm disabled:opacity-60"
            style={{ color: "var(--text-muted)" }}
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

export function ItemDialog(props: Props) {
  const { data: profile, isFetched } = useProfile();
  if (!props.open || !isFetched || !profile) return null;
  const key = `${props.item ? `edit:${props.item.id}` : `create:${props.defaults?.date ?? ""}`}:${profile.timezone}`;
  return <ItemDialogInner key={key} {...props} tz={profile.timezone} />;
}
