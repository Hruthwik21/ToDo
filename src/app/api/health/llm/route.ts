import { callLLM } from "@/lib/llm";
import { serverClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const supabase = await serverClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new Response("unauthorized", { status: 401 });

  const configured = {
    gemini: Boolean(process.env.GEMINI_API_KEY),
    groq: Boolean(process.env.GROQ_API_KEY),
    ollama: Boolean(process.env.OLLAMA_URL),
  };
  const base = {
    ok: Object.values(configured).some(Boolean),
    configured,
    models: {
      gemini: process.env.GEMINI_MODEL ?? null,
      groq: process.env.GROQ_MODEL ?? null,
      ollama: process.env.OLLAMA_MODEL ?? null,
    },
  };

  const ping = new URL(req.url).searchParams.get("ping");
  if (!ping) return NextResponse.json(base);
  if (!base.ok) return NextResponse.json({ ...base, ping: { ok: false, reason: "no provider configured" } });

  try {
    const started = Date.now();
    const reply = await callLLM("Reply with the single word: ok", "health check");
    return NextResponse.json({ ...base, ping: { ok: true, ms: Date.now() - started, reply: reply.slice(0, 40) } });
  } catch (e) {
    return NextResponse.json({ ...base, ping: { ok: false, reason: (e as Error).message.slice(0, 200) } });
  }
}
