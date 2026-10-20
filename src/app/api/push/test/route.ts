import { serverClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
import webpush from "web-push";

export const runtime = "nodejs";

export async function POST() {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC;
  const privateKey = process.env.VAPID_PRIVATE;
  const subject = process.env.VAPID_SUBJECT ?? "mailto:you@example.com";

  if (!publicKey || !privateKey) {
    return NextResponse.json({ ok: false, reason: "vapid-not-configured" }, { status: 503 });
  }
  webpush.setVapidDetails(subject, publicKey, privateKey);

  const supabase = await serverClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new Response("unauthorized", { status: 401 });

  const { data: subs } = await supabase.from("push_subs").select("*");
  if (!subs?.length) return NextResponse.json({ ok: false, reason: "no-subscription" });

  let delivered = 0;
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify({ title: "Test reminder", body: "Notifications are working.", url: "/" }),
        );
        delivered++;
      } catch (e) {
        if (e instanceof Error && "statusCode" in e && ((e as { statusCode?: number }).statusCode === 404 || (e as { statusCode?: number }).statusCode === 410)) {
          await supabase.from("push_subs").delete().eq("id", s.id);
        }
      }
    }),
  );
  return NextResponse.json({ ok: delivered > 0, delivered });
}
