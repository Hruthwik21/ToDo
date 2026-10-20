"use client";

import { pushReadiness, type PushReadiness } from "@/lib/install";
import { deviceLabel, getDeviceId } from "@/lib/device";
import { enablePush, sendTestNotification } from "@/lib/push";
import { useCallback, useState, useSyncExternalStore } from "react";

const subscribe = () => () => {};
const getServerSnapshot = () => false;

function useMounted() {
  return useSyncExternalStore(
    subscribe,
    () => true,
    getServerSnapshot,
  );
}

function useBrowserState() {
  const mounted = useMounted();
  const readiness: PushReadiness = mounted ? pushReadiness() : "unsupported";
  const permission: NotificationPermission = mounted ? Notification.permission : "default";
  const standalone = mounted ? window.matchMedia("(display-mode: standalone)").matches : false;
  return { mounted, readiness, permission, standalone };
}

export function NotificationSettings() {
  const { readiness, permission } = useBrowserState();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  const handleEnable = useCallback(async () => {
    setBusy(true);
    setResult(null);
    try {
      const ok = await enablePush();
      setResult(ok ? "Reminders enabled on this device." : "Could not enable reminders.");
    } finally {
      setBusy(false);
    }
  }, []);

  const handleTest = useCallback(async () => {
    setBusy(true);
    try {
      const r = await sendTestNotification();
      setResult(r.ok ? "Test notification sent — check your device." : `Test failed: ${r.reason ?? "unknown"}`);
    } finally {
      setBusy(false);
    }
  }, []);

  const active = readiness === "ready" && permission === "granted";

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium">Reminders</p>
          <p className="text-xs" style={{ color: "var(--text-muted)" }}>
            {active
              ? "Working on this device."
              : readiness === "ready"
                ? "Not enabled yet."
                : readiness === "ios-needs-install"
                  ? "Add to Home Screen to enable reminders."
                  : readiness === "denied"
                    ? "Notifications are blocked in your browser settings."
                    : "Push notifications are not supported in this browser."}
          </p>
        </div>
        <span
          className="rounded-full px-2.5 py-1 text-xs font-medium"
          style={{
            background: active ? "color-mix(in srgb, #22c55e 20%, transparent)" : "color-mix(in srgb, #f59e0b 20%, transparent)",
            color: active ? "#22c55e" : "#f59e0b",
          }}
        >
          {active ? "on" : "off"}
        </span>
      </div>

      {readiness === "ios-needs-install" && (
        <div className="rounded-lg border p-3 text-sm" style={{ borderColor: "var(--glass-border)" }}>
          <p className="mb-1 font-medium">On iPhone/iPad, reminders need the Home Screen app.</p>
          <ol className="list-decimal space-y-0.5 pl-4 text-xs" style={{ color: "var(--text-muted)" }}>
            <li>Tap the Share button in Safari.</li>
            <li>Choose &ldquo;Add to Home Screen&rdquo;.</li>
            <li>Open ToDo from your Home Screen.</li>
          </ol>
        </div>
      )}

      {readiness === "denied" && (
        <p className="rounded-lg border border-amber-400/40 bg-amber-500/10 p-3 text-xs text-amber-500">
          Notifications are blocked. Re-enable them in your browser&rsquo;s site settings, then reload.
        </p>
      )}

      {result && (
        <p className="rounded-lg border p-2 text-xs" style={{ borderColor: "var(--glass-border)", color: "var(--text-muted)" }}>
          {result}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {readiness === "ready" && permission !== "granted" && (
          <button
            onClick={handleEnable}
            disabled={busy}
            className="rounded-lg px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
            style={{ background: "var(--accent)" }}
          >
            Enable reminders
          </button>
        )}
        {active && (
          <button
            onClick={handleTest}
            disabled={busy}
            className="rounded-lg border px-4 py-2 text-sm disabled:opacity-60"
            style={{ borderColor: "var(--glass-border)" }}
          >
            Send test notification
          </button>
        )}
        <span className="text-xs" style={{ color: "var(--text-muted)" }}>
          {deviceLabel()} · {getDeviceId().slice(0, 8)}
        </span>
      </div>
    </div>
  );
}
