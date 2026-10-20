import { expandRecurrence } from "@/lib/recurrence";
import { serverClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
import { z } from "zod";

const Body = z.object({ action: z.enum(["done", "snooze"]) });

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const supabase = await serverClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new Response("unauthorized", { status: 401 });

  const { id } = await params;
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "Invalid action" }, { status: 400 });

  const { data: item } = await supabase.from("items").select("*").eq("id", id).single();
  if (!item) return new Response("not found", { status: 404 });

  if (parsed.data.action === "snooze") {
    const { error } = await supabase
      .from("reminders")
      .insert({ item_id: id, fire_at: new Date(Date.now() + 10 * 60_000).toISOString(), is_default: false });
    return error ? NextResponse.json({ error: error.message }, { status: 400 }) : NextResponse.json({ ok: true });
  }

  // done: for a recurring task, spawn the next occurrence first so a retry never duplicates
  if (item.rrule && item.status === "TODO") {
    const { data: profile } = await supabase.from("profiles").select("timezone").single();
    const tz = profile?.timezone ?? "UTC";
    const anchor = item.start_at ?? item.due_at;
    if (anchor) {
      try {
        const next = expandRecurrence(item.rrule, new Date(anchor), tz, new Date(), new Date(Date.now() + 365 * 86_400_000))[0];
        if (next) {
          const nextStart = item.start_at ? next.toISOString() : null;
          const nextEnd =
            item.start_at && item.end_at
              ? new Date(next.getTime() + (new Date(item.end_at).getTime() - new Date(item.start_at).getTime())).toISOString()
              : null;
          const nextDue = item.due_at ? next.toISOString() : null;
          await supabase.from("items").insert({
            project_id: item.project_id,
            kind: item.kind,
            title: item.title,
            notes: item.notes,
            start_at: nextStart,
            end_at: nextEnd,
            due_at: nextDue,
            all_day: item.all_day,
            rrule: item.rrule,
          });
        }
      } catch {
        // invalid rrule: fall through and just complete
      }
    }
  }

  const { error } = await supabase.from("items").update({ status: "DONE" }).eq("id", id);
  return error ? NextResponse.json({ error: error.message }, { status: 400 }) : NextResponse.json({ ok: true });
}
