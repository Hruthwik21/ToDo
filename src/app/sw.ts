import { defaultCache } from "@serwist/turbopack/worker";
import type { PrecacheEntry, SerwistGlobalConfig } from "serwist";
import { Serwist } from "serwist";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: defaultCache,
  fallbacks: {
    entries: [
      {
        url: "/~offline",
        matcher({ request }) {
          return request.destination === "document";
        },
      },
    ],
  },
});

serwist.addEventListeners();

self.addEventListener("push", (e) => {
  const d = e.data?.json() ?? {};
  e.waitUntil(
    self.registration.showNotification(d.title ?? "Reminder", {
      body: d.body,
      data: d,
      tag: d.itemId, // tag = item id: repeats replace each other
      ...({
        actions: [
          { action: "done", title: "Mark done" },
          { action: "snooze", title: "Snooze 10m" },
        ],
      } as NotificationOptions),
    }),
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const { itemId, url } = e.notification.data ?? {};
  if (e.action === "done" || e.action === "snooze") {
    // Same-origin request: the session cookie is sent automatically
    e.waitUntil(
      fetch(`/api/items/${itemId}/action`, {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: e.action }),
      }),
    );
  } else {
    e.waitUntil(self.clients.openWindow(url ?? "/"));
  }
});
