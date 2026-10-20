import { Draft, assertAcyclic, resolve, sanityIssues } from "@/lib/planner";
import { serverClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const supabase = await serverClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new Response("unauthorized", { status: 401 });

  const body = await req.json().catch(() => null);
  const parsed = Draft.safeParse(body?.draft);
  if (!parsed.success) return NextResponse.json({ error: "Invalid draft" }, { status: 400 });
  const draft = parsed.data;

  try {
    assertAcyclic(draft.nodes);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 422 });
  }

  const { data: profile } = await supabase.from("profiles").select("timezone").single();
  const tz = profile?.timezone ?? "UTC";
  const resolved = resolve(draft, tz);

  const blocking = sanityIssues(resolved, tz).filter((i) => i.blocking);
  if (blocking.length)
    return NextResponse.json(
      { error: "Some times look wrong. Edit them and try again.", issues: blocking },
      { status: 422 },
    );

  const ids = new Map(resolved.map((n) => [n.tempId, crypto.randomUUID()]));
  const items = resolved.map((n) => ({
    id: ids.get(n.tempId),
    kind: n.kind,
    title: n.title,
    notes: n.notes,
    start_at: n.start?.toISOString() ?? null,
    end_at: n.end?.toISOString() ?? null,
    due_at: n.due?.toISOString() ?? null,
  }));
  const deps = resolved.flatMap((n) => n.dependsOn.map((d) => ({ dependent: ids.get(n.tempId), blocker: ids.get(d) })));

  const { data, error } = await supabase.rpc("commit_plan", {
    p_title: draft.projectTitle,
    p_items: items,
    p_deps: deps,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ projectId: data }); // atomic: all rows or none
}
