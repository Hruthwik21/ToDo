export type PushReadiness = "ready" | "ios-needs-install" | "unsupported" | "denied";

export function pushReadiness(): PushReadiness {
  if (typeof window === "undefined") return "unsupported";
  const ua = navigator.userAgent;
  const isIOS =
    /iphone|ipad|ipod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const installed =
    (navigator as unknown as { standalone?: boolean }).standalone === true ||
    window.matchMedia("(display-mode: standalone)").matches;
  if (isIOS && !installed) return "ios-needs-install";
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  return "ready";
}
