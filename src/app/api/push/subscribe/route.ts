import { serverClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
import { z } from "zod";

const Body = z.object({
  endpoint: z.string().url(),
  keys: z.object({ p256dh: z.string(), auth: z.string() }),
  deviceId: z.string().uuid(),
  label: z.string().max(60),
});

export async function POST(req: Request) {
  const supabase = await serverClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new Response("unauthorized", { status: 401 });

  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  const b = parsed.data;

  // One row per device: browsers rotate endpoints, so remove this device's older subscription first.
  await supabase.from("push_subs").delete().eq("device_id", b.deviceId).neq("endpoint", b.endpoint);

  // `enabled` is left out so re-subscribing never flips the user's on/off choice.
  const { error } = await supabase.from("push_subs").upsert(
    {
      user_id: user.id,
      endpoint: b.endpoint,
      p256dh: b.keys.p256dh,
      auth: b.keys.auth,
      device_id: b.deviceId,
      label: b.label,
      last_seen_at: new Date().toISOString(),
    },
    { onConflict: "endpoint" },
  );
  return error ? NextResponse.json({ error: error.message }, { status: 400 }) : NextResponse.json({ ok: true });
}
