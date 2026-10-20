"use client";

import { PlanPreview } from "@/components/PlanPreview";
import { useItems } from "@/lib/items";
import type { DraftT } from "@/lib/planner";
import { useProfile } from "@/lib/queries";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

type DraftResponse = { draft: DraftT; conflicts: string[]; issues: { tempId: string; code: string }[] };
type CommitResponse = { projectId?: string; error?: string };

export default function PlanPage() {
  const { data: profile } = useProfile();
  const { data: items = [] } = useItems();
  const router = useRouter();
  const tz = profile?.timezone ?? "UTC";

  const [prompt, setPrompt] = useState("");
  const [draft, setDraft] = useState<DraftT | null>(null);
  const [conflicts, setConflicts] = useState<Set<string>>(new Set());
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [approving, setApproving] = useState(false);

  const busySlots = useMemo(
    () =>
      items
        .filter((i) => i.start_at && i.end_at && i.status === "TODO")
        .map((i) => ({ start: new Date(i.start_at!), end: new Date(i.end_at!) })),
    [items],
  );

  async function generate(isRegen = false) {
    if (prompt.trim().length < 3) {
      setStatus("Describe your goal first (at least a few words).");
      return;
    }
    setBusy(true);
    setStatus(isRegen ? "Regenerating…" : "Drafting a plan…");
    try {
      const res = await fetch("/api/plan/draft", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ prompt }),
      });
      const data = (await res.json()) as DraftResponse & { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Failed to draft a plan");
      setDraft(data.draft);
      setConflicts(new Set(data.conflicts ?? []));
      setStatus(data.draft.summary || `Draft ready — ${data.draft.nodes.length} steps.`);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Something went wrong.");
      setDraft(null);
    } finally {
      setBusy(false);
    }
  }

  async function approve() {
    if (!draft) return;
    setApproving(true);
    setStatus("Committing plan…");
    try {
      const res = await fetch("/api/plan/commit", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ draft }),
      });
      const data = (await res.json()) as CommitResponse;
      if (!res.ok) throw new Error(data.error ?? "Commit failed");
      setStatus("Plan approved and saved.");
      setDraft(null);
      router.push("/");
      router.refresh();
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Commit failed.");
    } finally {
      setApproving(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">AI Planner</h1>
        <p className="mt-1 text-sm" style={{ color: "var(--text-muted)" }}>
          Describe a goal. You&apos;ll get an editable draft — nothing is saved until you approve it.
        </p>
      </div>

      <div className="glass space-y-3 p-5">
        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          rows={3}
          placeholder="e.g. Plan my week to ship the project proposal, exercise 3 times, and call mom."
          className="w-full resize-none rounded-lg border px-3 py-2 text-sm outline-none"
          style={{ borderColor: "var(--glass-border)", background: "rgba(0,0,0,.15)", color: "var(--text)" }}
          maxLength={2000}
        />
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => generate(false)}
            disabled={busy || prompt.trim().length < 3}
            className="rounded-lg px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
            style={{ background: "var(--accent)" }}
          >
            {busy ? "Working…" : draft ? "Redraft" : "Draft plan"}
          </button>
          {draft && (
            <button
              onClick={() => generate(true)}
              disabled={busy}
              className="rounded-lg border px-4 py-2 text-sm disabled:opacity-60"
              style={{ borderColor: "var(--glass-border)" }}
            >
              Regenerate
            </button>
          )}
          {draft && (
            <button
              onClick={() => {
                setDraft(null);
                setStatus("Discarded.");
              }}
              disabled={busy || approving}
              className="rounded-lg px-3 py-2 text-sm disabled:opacity-60"
              style={{ color: "var(--text-muted)" }}
            >
              Discard
            </button>
          )}
          {draft && (
            <button
              onClick={approve}
              disabled={approving || busy}
              className="ml-auto rounded-lg px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
              style={{ background: "#22c55e" }}
            >
              {approving ? "Saving…" : "Approve all"}
            </button>
          )}
        </div>
        {status && (
          <p className="text-xs" style={{ color: "var(--text-muted)" }}>
            {status}
          </p>
        )}
      </div>

      {draft && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wide" style={{ color: "var(--text-muted)" }}>
              Preview — {draft.projectTitle}
            </h2>
            {conflicts.size > 0 && (
              <span className="text-xs text-amber-400">{conflicts.size} busy-slot conflict(s)</span>
            )}
          </div>
          <PlanPreview draft={draft} tz={tz} busy={busySlots} onChange={(nodes) => setDraft({ ...draft, nodes })} />
        </section>
      )}
    </div>
  );
}
