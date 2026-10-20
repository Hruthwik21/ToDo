import { callLLM } from "@/lib/llm";
import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import { z } from "zod";

const Node = z.object({
  tempId: z.string().min(1),
  title: z.string().min(1).max(200),
  kind: z.enum(["TASK", "EVENT"]),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable(),
  time: z
    .string()
    .regex(/^\d{2}:\d{2}$/)
    .nullable(),
  durationMin: z.number().int().positive().max(1440).nullable(),
  dueDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable(),
  dependsOn: z.array(z.string()),
  notes: z.string().nullable(),
});

export const Draft = z.object({
  projectTitle: z.string().min(1),
  summary: z.string(),
  nodes: z.array(Node).min(1).max(40),
});
export type DraftT = z.infer<typeof Draft>;
export type DraftNode = z.infer<typeof Node>;

const SHAPE = `{"projectTitle":"...","summary":"...","nodes":[{"tempId":"n1","title":"...","kind":"TASK","date":"YYYY-MM-DD or null","time":"HH:mm or null","durationMin":60,"dueDate":"YYYY-MM-DD or null","dependsOn":["tempIds that must finish first"],"notes":null}]}`;

export function assertAcyclic(nodes: DraftT["nodes"]) {
  const ids = new Set(nodes.map((n) => n.tempId));
  if (ids.size !== nodes.length) throw new Error("Duplicate tempIds");
  const indeg = new Map(nodes.map((n) => [n.tempId, 0]));
  for (const n of nodes)
    for (const d of n.dependsOn) {
      if (!ids.has(d)) throw new Error(`Unknown dependency ${d}`);
      if (d === n.tempId) throw new Error("Self dependency");
      indeg.set(n.tempId, (indeg.get(n.tempId) ?? 0) + 1);
    }
  const q = [...indeg].filter(([, v]) => v === 0).map(([k]) => k);
  let seen = 0;
  while (q.length) {
    const cur = q.pop()!;
    seen++;
    for (const n of nodes)
      if (n.dependsOn.includes(cur)) {
        indeg.set(n.tempId, (indeg.get(n.tempId) ?? 0) - 1);
        if (indeg.get(n.tempId) === 0) q.push(n.tempId);
      }
  }
  if (seen !== nodes.length) throw new Error("Circular dependencies");
}

export async function generateDraft(prompt: string, tz: string, busy: { start: Date; end: Date }[]) {
  const now = new Date();
  const fmt = (d: Date) => formatInTimeZone(d, tz, "yyyy-MM-dd HH:mm");
  const system = `You are a planning engine. Output ONLY a JSON object, no prose, no markdown.
Shape: ${SHAPE}
Rules:
- The user's timezone is ${tz}. Current local time: ${fmt(now)} (${formatInTimeZone(now, tz, "EEEE")}).
- Use LOCAL dates and times only. Never include timezone offsets.
- 3 to 15 concrete steps with realistic durations. Prefer fewer, meaningful steps.
- Use dependsOn to order steps. Items with no fixed time get date/time null.
- Never schedule inside these busy slots (local time): ${JSON.stringify(busy.map((b) => [fmt(b.start), fmt(b.end)]))}
- Schedule only in the future, between 08:00 and 21:00 local time.`;

  let user = prompt;
  let lastErr = "";
  for (let attempt = 0; attempt < 3; attempt++) {
    const raw = await callLLM(system, user);
    try {
      const json = JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/g, "").trim());
      const draft = Draft.parse(json);
      assertAcyclic(draft.nodes);
      return draft;
    } catch (e) {
      lastErr = (e as Error)?.message ?? String(e);
      user = `${prompt}\n\nYour previous answer was invalid: ${lastErr.slice(0, 500)}\nReturn corrected JSON only.`;
    }
  }
  throw new Error(`Planner failed validation: ${lastErr}`);
}

export function resolve(draft: DraftT, tz: string) {
  return draft.nodes.map((n) => {
    const start = n.date && n.time ? fromZonedTime(`${n.date}T${n.time}:00`, tz) : null;
    const end = start && n.durationMin ? new Date(start.getTime() + n.durationMin * 60_000) : null;
    const due = n.dueDate ? fromZonedTime(`${n.dueDate}T23:59:00`, tz) : null;
    return { ...n, start, end, due };
  });
}

export type Issue = { tempId: string; code: "past" | "too_far" | "odd_hours"; blocking: boolean };

export function sanityIssues(resolved: ReturnType<typeof resolve>, tz: string): Issue[] {
  const now = Date.now();
  const maxAhead = now + 183 * 86_400_000; // about 6 months
  const issues: Issue[] = [];
  for (const n of resolved) {
    for (const t of [n.start, n.due]) {
      if (!t) continue;
      if (t.getTime() < now - 5 * 60_000) issues.push({ tempId: n.tempId, code: "past", blocking: true });
      if (t.getTime() > maxAhead) issues.push({ tempId: n.tempId, code: "too_far", blocking: true });
    }
    if (n.start) {
      const hour = Number(formatInTimeZone(n.start, tz, "H"));
      if (hour < 6 || hour >= 23) issues.push({ tempId: n.tempId, code: "odd_hours", blocking: false }); // warn only
    }
  }
  return issues;
}

export function findConflicts(resolved: ReturnType<typeof resolve>, busy: { start: Date; end: Date }[]) {
  return resolved
    .filter((n) => n.start && n.end && busy.some((b) => n.start! < b.end && n.end! > b.start))
    .map((n) => n.tempId);
}
