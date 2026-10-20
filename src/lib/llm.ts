class LLMError extends Error {
  constructor(
    public status: number,
    msg: string,
  ) {
    super(msg);
  }
}

async function gemini(system: string, user: string): Promise<string> {
  const r = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${process.env.GEMINI_MODEL}:generateContent`,
    {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY! },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: user }] }],
        generationConfig: { responseMimeType: "application/json", temperature: 0.3 },
      }),
    },
  );
  if (!r.ok) throw new LLMError(r.status, await r.text());
  const j = await r.json();
  return (j.candidates?.[0]?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? "").join("");
}

async function groq(system: string, user: string): Promise<string> {
  const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${process.env.GROQ_API_KEY}` },
    body: JSON.stringify({
      model: process.env.GROQ_MODEL,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      response_format: { type: "json_object" },
      temperature: 0.3,
    }),
  });
  if (!r.ok) throw new LLMError(r.status, await r.text());
  return (await r.json()).choices?.[0]?.message?.content ?? "";
}

async function ollama(system: string, user: string): Promise<string> {
  const r = await fetch(`${process.env.OLLAMA_URL}/api/chat`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      model: process.env.OLLAMA_MODEL,
      stream: false,
      format: "json",
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
  });
  if (!r.ok) throw new LLMError(r.status, await r.text());
  return (await r.json()).message?.content ?? "";
}

export async function callLLM(system: string, user: string): Promise<string> {
  const providers: [string, (s: string, u: string) => Promise<string>][] = [];
  if (process.env.GEMINI_API_KEY) providers.push(["gemini", gemini]);
  if (process.env.GROQ_API_KEY) providers.push(["groq", groq]);
  if (process.env.OLLAMA_URL) providers.push(["ollama", ollama]);

  let lastErr: unknown;
  for (const [name, p] of providers) {
    try {
      return await p(system, user);
    } catch (e) {
      lastErr = e;
      // Never fail silently: a 404/400 usually means a retired model name.
      console.error(`[llm] provider "${name}" failed (${(e as { status?: number })?.status ?? "network"}):`, String((e as Error)?.message).slice(0, 300));
    } // 429 / 5xx / bad model name → try the next provider
  }
  throw lastErr ?? new Error("No LLM provider configured");
}
