# ToDo — Daily-Use Todo App

A personal PWA built on a **100% free stack**: custom UI and wallpapers, unified calendar and tasks, reliable notifications, an AI planner with preview and approval, and visual progress (rings and a skill tree).

| Layer | Choice |
|---|---|
| Frontend + API | Next.js (App Router) + TypeScript on Vercel Hobby |
| Database + Auth + Storage | Supabase (Postgres, Auth, Storage) |
| Reminders / background jobs | Supabase `pg_cron` + Edge Function (no Redis — Postgres is the queue) |
| Push notifications | Web Push (VAPID) + PWA service worker (Serwist) |
| Live sync | Supabase Realtime (`postgres_changes`) + TanStack Query |
| AI planner | Google Gemini (primary) → Groq (fallback) → Ollama (optional, private) |
| Skill tree | React Flow + dagre |
| Monitoring / uptime / backups | Sentry, Healthchecks.io, GitHub Actions `pg_dump` |

## Setup (Phase 0)

1. **Scaffold + install** (already done):

   ```bash
   npm install
   ```

2. **Supabase:** create a free project at supabase.com. Under *Database → Extensions*, enable **pg_cron**, **pg_net**, and **supabase_vault**. Then:

   ```bash
   npx supabase login
   npx supabase link --project-ref <YOUR_REF>
   npx supabase db push          # applies supabase/migrations/0001..0003
   ```

3. **Auth:** enable **Google OAuth** in Supabase (*Authentication → Providers*). Prefer it over email magic links — Supabase's built-in email sender is heavily rate-limited on the free plan. Set the redirect URL to your app URL.

4. **Keys:**

   ```bash
   npx web-push generate-vapid-keys    # save public + private
   cp .env.example .env.local          # fill in every value
   ```

   - Gemini key: aistudio.google.com (check your live limits at aistudio.google.com/rate-limit; set `GEMINI_MODEL` to a current **Flash** model from the docs — old model IDs return 404).
   - Groq key: console.groq.com (fallback provider). Set `GROQ_MODEL=openai/gpt-oss-120b` (or another current model from console.groq.com/docs/models). If you ever add `reasoning_effort` to the API call, it must be `"low"`, `"medium"`, or `"high"` — `"none"` causes a validation error with gpt-oss-120b.

5. **Edge Function secrets + deploy** (reminders):

   ```bash
   npx supabase secrets set VAPID_PUBLIC=... VAPID_PRIVATE=... VAPID_SUBJECT=mailto:you@example.com \
     CRON_SECRET=<long-random-string> HEALTHCHECK_URL=<healthchecks.io ping url>
   npx supabase functions deploy send-reminders --no-verify-jwt
   ```

   Then run the `cron.schedule` snippet from the plan (section 6.3) once in the SQL editor.

6. **Vercel:** import the repo and add the variables from `.env.example`.

7. **Free-plan reliability (section 10):** enable the repo's GitHub Actions (`keepalive`, `backup`), add the secrets they need, and create a Healthchecks.io check (period 1 min, grace 5 min). The free Supabase project **pauses after about a week of inactivity**, which silently stops reminders — the keep-alive workflow plus the Healthchecks alert are the defense.

   - `keepalive` secrets: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`
   - `backup` secrets: `SUPABASE_DB_HOST` (`db.<ref>.supabase.co`), `SUPABASE_DB_PASSWORD` — dumps land on the `backup` branch weekly

8. **Health checks:** `GET /api/health/llm` reports which AI providers are configured (add `?ping=1` for a live one-token call that catches retired model names).

## Development

```bash
npm run dev    # http://localhost:3000
npm run build  # production build
npm run lint   # eslint
```

## Project structure

```
src/app/            (app) routes + api route handlers + sw.ts (Serwist)
src/components/     Ring, SkillTree, PlanPreview, GlassPanel, DeviceList, ...
src/lib/            llm, planner, recurrence, outbox, push, install, device,
                    realtime, wallpaper, wallpaperSync, supabase/{server,client}
supabase/
  migrations/       0001_init.sql  0002_claim.sql  0003_multidevice.sql
  functions/        send-reminders/index.ts
.github/workflows/  backup.yml  keepalive.yml
```

## Reliability rules baked into the database

- Dependency cycles are rejected by trigger (`prevent_cycle`).
- A locked item cannot be completed except by the API/UI-level rules — enforced by `guard_item_update`.
- Default reminders are resynced by trigger on every time/status change (`sync_default_reminder`), so a rescheduled task never fires an old reminder.
- `claim_due_reminders` uses `FOR UPDATE SKIP LOCKED` + a 5-minute lease: reminders are delivered **at-least-once**, never twice, never lost.

## Offline & multi-device

- Every authenticated view subscribes to Supabase Realtime and refetches (debounced) when a row changes anywhere — complete a task on your phone and the desktop updates.
- While offline, creates/edits/toggles queue in IndexedDB (`src/lib/outbox.ts`) with client-generated UUIDs; on reconnect they replay as upserts, so nothing is duplicated and last write wins. Permanent failures go to a dead-letter log instead of blocking the queue.
