import { findConflicts, generateDraft, resolve, sanityIssues } from "@/lib/planner";
import { serverClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
import { z } from "zod";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const supabase = await serverClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new Response("unauthorized", { status: 401 });

  // Daily cap protects your free quota
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const { count } = await supabase
    .from("ai_usage")
    .select("*", { count: "exact", head: true })
    .gte("created_at", since);
  if ((count ?? 0) >= Number(process.env.AI_DAILY_LIMIT ?? 10))
    return NextResponse.json({ error: "Daily AI limit reached" }, { status: 429 });

  const parsed = z.object({ prompt: z.string().min(3).max(2000) }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Prompt must be 3-2000 characters" }, { status: 400 });
  const { prompt } = parsed.data;

  const { data: profile } = await supabase.from("profiles").select("timezone").single();
  const tz = profile?.timezone ?? "UTC";

  const horizon = new Date(Date.now() + 14 * 86_400_000).toISOString();
  const { data: rows } = await supabase
    .from("items")
    .select("start_at,end_at")
    .not("start_at", "is", null)
    .not("end_at", "is", null)
    .gte("start_at", new Date().toISOString())
    .lte("start_at", horizon);
  const busy = (rows ?? []).map((r) => ({ start: new Date(r.start_at), end: new Date(r.end_at) }));

  await supabase.from("ai_usage").insert({});

  try {
    const draft = await generateDraft(prompt, tz, busy);
    const resolved = resolve(draft, tz);
    return NextResponse.json({
      draft,
      conflicts: findConflicts(resolved, busy),
      issues: sanityIssues(resolved, tz),
    });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
