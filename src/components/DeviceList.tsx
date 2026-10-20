"use client";

import { createClient } from "@/lib/supabase/client";
import { deviceLabel, getDeviceId } from "@/lib/device";
import type { PushSub } from "@/lib/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

export function DeviceList() {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ["push_subs"],
    queryFn: async (): Promise<PushSub[]> => {
      const { data, error } = await createClient()
        .from("push_subs")
        .select("*")
        .order("last_seen_at", { ascending: false });
      if (error) throw error;
      return data as PushSub[];
    },
  });

  const setEnabled = useMutation({
    mutationFn: async ({ id, enabled }: { id: string; enabled: boolean }) => {
      const { error } = await createClient().from("push_subs").update({ enabled }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["push_subs"] }),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await createClient().from("push_subs").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["push_subs"] }),
  });

  const myId = getDeviceId();

  if (query.isPending) {
    return <p className="text-sm" style={{ color: "var(--text-muted)" }}>Loading devices…</p>;
  }
  if (query.isError) {
    return <p className="text-sm text-rose-400">Could not load devices.</p>;
  }
  if (query.data.length === 0) {
    return (
      <p className="text-sm" style={{ color: "var(--text-muted)" }}>
        No devices registered yet — enable reminders above.
      </p>
    );
  }

  return (
    <ul className="space-y-2">
      {query.data.map((d) => {
        const mine = d.device_id === myId;
        return (
          <li
            key={d.id}
            className="flex flex-wrap items-center gap-3 rounded-lg border p-3"
            style={{ borderColor: "var(--glass-border)" }}
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="truncate text-sm font-medium">{d.label ?? "Unknown device"}</span>
                {mine && (
                  <span className="rounded-full px-2 py-0.5 text-[10px]" style={{ background: "var(--glass-border)" }}>
                    this device
                  </span>
                )}
              </div>
              <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                last seen {new Date(d.last_seen_at).toLocaleString()} · id {d.device_id?.slice(0, 8) ?? "—"}
              </p>
            </div>
            <button
              onClick={() => setEnabled.mutate({ id: d.id, enabled: !d.enabled })}
              disabled={setEnabled.isPending}
              className="rounded-full px-3 py-1 text-xs font-medium disabled:opacity-60"
              style={{
                background: d.enabled ? "color-mix(in srgb, #22c55e 20%, transparent)" : "color-mix(in srgb, #f59e0b 20%, transparent)",
                color: d.enabled ? "#22c55e" : "#f59e0b",
              }}
              aria-label={`${d.enabled ? "Disable" : "Enable"} reminders on ${d.label ?? "this device"}`}
            >
              {d.enabled ? "on" : "off"}
            </button>
            <button
              onClick={() => remove.mutate(d.id)}
              disabled={remove.isPending}
              className="rounded-lg border px-3 py-1 text-xs disabled:opacity-60"
              style={{ borderColor: "var(--glass-border)", color: "var(--text-muted)" }}
              aria-label={`Remove ${d.label ?? "device"}`}
            >
              Remove
            </button>
          </li>
        );
      })}
      <li className="pt-1 text-xs" style={{ color: "var(--text-muted)" }}>
        This device: {deviceLabel()} · {myId.slice(0, 8)}
      </li>
    </ul>
  );
}
