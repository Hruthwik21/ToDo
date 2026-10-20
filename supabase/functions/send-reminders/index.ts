import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
webpush.setVapidDetails(Deno.env.get("VAPID_SUBJECT")!, Deno.env.get("VAPID_PUBLIC")!, Deno.env.get("VAPID_PRIVATE")!);

const STALE_MS = 6 * 3600_000; // after a long outage, don't spam old alerts

Deno.serve(async (req) => {
  if (req.headers.get("x-cron-secret") !== Deno.env.get("CRON_SECRET"))
    return new Response("forbidden", { status: 403 });

  const { data: due, error } = await db.rpc("claim_due_reminders", { batch: 100 });
  if (error) return new Response(error.message, { status: 500 });

  let sent = 0;
  for (const r of due ?? []) {
    const markSent = () =>
      db.from("reminders").update({ sent_at: new Date().toISOString() }).eq("id", r.reminder_id);

    if (Date.now() - new Date(r.fire_at).getTime() > STALE_MS) {
      await markSent();
      continue;
    }

    const { data: subs } = await db.from("push_subs").select("*").eq("user_id", r.user_id).eq("enabled", true);
    if (!subs?.length) {
      await markSent();
      continue; // nowhere to deliver
    }

    let delivered = false;
    await Promise.all(
      subs.map(async (s) => {
        try {
          await webpush.sendNotification(
            { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
            JSON.stringify({ title: r.title, body: "Due soon", itemId: r.item_id, url: `/item/${r.item_id}` }),
            { TTL: 3600 },
          );
          delivered = true;
        } catch (e) {
          if (e?.statusCode === 404 || e?.statusCode === 410) {
            await db.from("push_subs").delete().eq("id", s.id); // dead subscription
          }
        }
      }),
    );
    if (delivered) {
      await markSent();
      sent++;
    } // else: lease expires, retried later
  }

  const hc = Deno.env.get("HEALTHCHECK_URL"); // heartbeat so you know it's alive
  if (hc) fetch(hc).catch(() => {});
  return Response.json({ sent });
});
