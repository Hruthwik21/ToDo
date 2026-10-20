import { createClient } from "@/lib/supabase/client";
import { get, set } from "idb-keyval";

export type ItemOp =
  | { type: "upsert"; id: string; payload: Record<string, unknown> }
  | { type: "update"; id: string; patch: Record<string, unknown> }
  | { type: "delete"; id: string };

let flushing = false;
let onFlushed: (() => void) | null = null;

export function setOnFlushed(cb: (() => void) | null) {
  onFlushed = cb;
}

export async function enqueue(op: ItemOp) {
  const q = (await get<ItemOp[]>("outbox")) ?? [];
  await set("outbox", [...q, op]);
  void flush();
}

export function isOffline(): boolean {
  return typeof navigator !== "undefined" && !navigator.onLine;
}

export async function flush() {
  if (flushing || isOffline()) return;
  flushing = true;
  try {
    const supabase = createClient();
    let q = (await get<ItemOp[]>("outbox")) ?? [];
    const processed = q.length > 0;
    while (q.length) {
      const op = q[0];
      try {
        if (op.type === "upsert") {
          const { error } = await supabase.from("items").upsert(op.payload, { onConflict: "id" });
          if (error) throw error;
        } else if (op.type === "update") {
          const { error } = await supabase.from("items").update(op.patch).eq("id", op.id);
          if (error) throw error;
        } else {
          const { error } = await supabase.from("items").delete().eq("id", op.id);
          if (error) throw error;
        }
        q = q.slice(1);
        await set("outbox", q);
      } catch (e) {
        const status = (e as { status?: number })?.status;
        const permanent = typeof status === "number" && status >= 400 && status < 500 && status !== 408 && status !== 429;
        if (permanent) {
          // dead-letter permanent failures (validation, locked items) and keep going
          const dead = (await get("dead-letter")) ?? [];
          await set("dead-letter", [...dead, { op, status }]);
          q = q.slice(1);
          await set("outbox", q);
        } else {
          break; // network/server error: retry later
        }
      }
    }
    if (processed) onFlushed?.();
  } finally {
    flushing = false;
  }
}

if (typeof window !== "undefined") {
  window.addEventListener("online", () => void flush());
}
