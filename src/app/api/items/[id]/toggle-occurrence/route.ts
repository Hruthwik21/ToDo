import { serverClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
import { z } from "zod";

const Body = z.object({ dayKey: z.string(), done: z.boolean() });

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const supabase = await serverClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new Response("unauthorized", { status: 401 });

  const { id } = await params;
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "Invalid body" }, { status: 400 });

  const { dayKey, done } = parsed.data;

  // Verify the item exists and belongs to the user
  const { data: item } = await supabase.from("items").select("id, rrule, status").eq("id", id).eq("user_id", user.id).single();
  if (!item) return new Response("not found", { status: 404 });

  if (done) {
    const { error } = await supabase.from("item_completions").insert({
      user_id: user.id,
      item_id: id,
      day_key: dayKey,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  } else {
    const { error } = await supabase.from("item_completions").delete().eq("item_id", id).eq("day_key", dayKey);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
