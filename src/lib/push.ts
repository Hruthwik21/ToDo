import { deviceLabel, getDeviceId } from "@/lib/device";

const b64ToU8 = (s: string) => {
  const p = "=".repeat((4 - (s.length % 4)) % 4);
  const raw = atob((s + p).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

export async function enablePush(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) return false;
  if ((await Notification.requestPermission()) !== "granted") return false; // call from a button click
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: b64ToU8(process.env.NEXT_PUBLIC_VAPID_PUBLIC!),
  });
  await fetch("/api/push/subscribe", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...sub.toJSON(), deviceId: getDeviceId(), label: deviceLabel() }),
  });
  return true;
}

export async function ensurePushSynced() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  if (!("PushManager" in window) || Notification.permission !== "granted") return;
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  if (!sub) return;
  await fetch("/api/push/subscribe", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...sub.toJSON(), deviceId: getDeviceId(), label: deviceLabel() }),
  });
}

export async function sendTestNotification(): Promise<{ ok: boolean; delivered?: number; reason?: string }> {
  const res = await fetch("/api/push/test", { method: "POST" });
  return res.json();
}
