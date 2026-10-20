import { createClient } from "@/lib/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

const KEY: Record<string, string> = {
  items: "items",
  dependencies: "dependencies",
  projects: "projects",
  profiles: "profile",
};

async function closeNotification(itemId: string) {
  const reg = await navigator.serviceWorker?.ready;
  (await reg?.getNotifications({ tag: itemId }))?.forEach((n) => n.close());
}

export function useRealtimeSync(userId: string | undefined) {
  const qc = useQueryClient();

  useEffect(() => {
    if (!userId) return;
    const supabase = createClient();
    const timers = new Map<string, ReturnType<typeof setTimeout>>();

    // Debounce: committing a 15-item AI plan fires 15+ events but causes one refetch.
    const refresh = (key: string) => {
      clearTimeout(timers.get(key));
      timers.set(key, setTimeout(() => qc.invalidateQueries({ queryKey: [key] }), 300));
    };

    let wasDown = false;
    const channel = supabase.channel(`sync:${userId}`);
    for (const table of Object.keys(KEY)) {
      channel.on(
        "postgres_changes",
        { event: "*", schema: "public", table, filter: `user_id=eq.${userId}` },
        (payload: { eventType: string; new?: Record<string, unknown> }) => {
          refresh(KEY[table]);
          if (table === "items" && payload.eventType === "UPDATE" && payload.new?.status === "DONE")
            void closeNotification(String(payload.new.id));
        },
      );
    }
    channel.subscribe((status) => {
      if (status === "SUBSCRIBED") {
        if (wasDown) qc.invalidateQueries(); // events may have been missed: resync everything
        wasDown = false;
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        wasDown = true; // supabase-js reconnects automatically
      }
    });

    return () => {
      timers.forEach(clearTimeout);
      supabase.removeChannel(channel);
    };
  }, [userId, qc]);
}
