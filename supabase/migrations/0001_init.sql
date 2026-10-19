create extension if not exists pg_cron;
create extension if not exists pg_net;

create type item_kind   as enum ('TASK', 'EVENT');
create type item_status as enum ('TODO', 'DONE');

create table profiles (
  user_id        uuid primary key references auth.users on delete cascade,
  timezone       text not null default 'UTC',          -- IANA, e.g. 'Asia/Kolkata'
  wallpaper_tone text check (wallpaper_tone in ('dark','light')),
  glass_strength numeric not null default 0.62 check (glass_strength between 0.55 and 0.95)
);

create table projects (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  title      text not null,
  created_at timestamptz not null default now()
);

-- ONE table for tasks and events. Anything with a time shows on the calendar.
create table items (
  id           uuid primary key default gen_random_uuid(),   -- clients may supply their own (offline-safe)
  user_id      uuid not null default auth.uid() references auth.users on delete cascade,
  project_id   uuid references projects on delete cascade,
  kind         item_kind   not null default 'TASK',
  title        text        not null check (length(title) between 1 and 300),
  notes        text,
  start_at     timestamptz,            -- scheduled block
  end_at       timestamptz,
  due_at       timestamptz,            -- deadline
  all_day      boolean     not null default false,
  rrule        text,                   -- 'FREQ=WEEKLY;BYDAY=MO,WE'
  status       item_status not null default 'TODO',
  completed_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check (end_at is null or start_at is null or end_at >= start_at)
);
create index on items (user_id, start_at);
create index on items (user_id, due_at);
create index on items (project_id);

create table dependencies (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users on delete cascade,
  dependent_id uuid not null references items on delete cascade,  -- must wait
  blocker_id   uuid not null references items on delete cascade,  -- must finish first
  unique (dependent_id, blocker_id)
);

create table reminders (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  item_id    uuid not null references items on delete cascade,
  fire_at    timestamptz not null,
  is_default boolean not null default false,
  claimed_at timestamptz,      -- lease: set while a run is sending
  sent_at    timestamptz       -- set only after successful delivery
);
create index on reminders (fire_at) where sent_at is null;

create table push_subs (
  id       uuid primary key default gen_random_uuid(),
  user_id  uuid not null default auth.uid() references auth.users on delete cascade,
  endpoint text not null unique,
  p256dh   text not null,
  auth     text not null
);

create table ai_usage (
  id         bigserial primary key,
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now()
);

-- ---------- Row Level Security: every table, same rule ----------
do $$
declare t text;
begin
  foreach t in array array['profiles','projects','items','dependencies','reminders','push_subs','ai_usage']
  loop
    execute format('alter table %I enable row level security', t);
    execute format(
      'create policy "own rows" on %I for all using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;

-- ---------- Rule 1: dependency cycles are impossible ----------
create function prevent_cycle() returns trigger language plpgsql as $$
begin
  if new.dependent_id = new.blocker_id then
    raise exception 'An item cannot depend on itself';
  end if;
  -- If the dependent is already an ancestor of the blocker, this edge closes a loop.
  if exists (
    with recursive ancestors as (
      select blocker_id from dependencies where dependent_id = new.blocker_id
      union
      select d.blocker_id from dependencies d join ancestors a on d.dependent_id = a.blocker_id
    )
    select 1 from ancestors where blocker_id = new.dependent_id
  ) then
    raise exception 'Circular dependency';
  end if;
  return new;
end $$;
create trigger trg_prevent_cycle before insert or update on dependencies
  for each row execute function prevent_cycle();

-- ---------- Rule 2: a locked item cannot be completed (enforced here, not just in the UI) ----------
create function guard_item_update() returns trigger language plpgsql as $$
begin
  if new.status = 'DONE' and old.status <> 'DONE' then
    if exists (
      select 1 from dependencies d join items b on b.id = d.blocker_id
      where d.dependent_id = new.id and b.status <> 'DONE'
    ) then
      raise exception 'Blocked by unfinished items';
    end if;
    new.completed_at := now();
  elsif new.status = 'TODO' then
    new.completed_at := null;
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger trg_guard_item before update on items
  for each row execute function guard_item_update();

-- ---------- Rule 3: default reminders can never go stale ----------
-- Changing a time, completing, or deleting an item keeps reminders in sync.
-- This removes the usual "cancel old job, schedule new job" bug class.
create function sync_default_reminder() returns trigger language plpgsql as $$
declare t timestamptz := coalesce(new.start_at, new.due_at);
begin
  delete from reminders where item_id = new.id and is_default and sent_at is null;
  if new.status = 'TODO' and not new.all_day and t is not null and t > now() then
    insert into reminders (user_id, item_id, fire_at, is_default)
    values (new.user_id, new.id, greatest(t - interval '10 minutes', now()), true);
  end if;
  return new;
end $$;
create trigger trg_sync_reminder
  after insert or update of start_at, due_at, status, all_day on items
  for each row execute function sync_default_reminder();
-- All-day items need "9am in the user's timezone": add a reminder at that time from the app.

-- ---------- Atomic AI-plan commit (all or nothing) ----------
create function commit_plan(p_title text, p_items jsonb, p_deps jsonb)
returns uuid language plpgsql security invoker as $$
declare pid uuid;
begin
  insert into projects (title) values (p_title) returning id into pid;

  insert into items (id, project_id, kind, title, notes, start_at, end_at, due_at)
  select (x->>'id')::uuid, pid, (x->>'kind')::item_kind, x->>'title', x->>'notes',
         (x->>'start_at')::timestamptz, (x->>'end_at')::timestamptz, (x->>'due_at')::timestamptz
  from jsonb_array_elements(p_items) x;

  insert into dependencies (dependent_id, blocker_id)
  select (d->>'dependent')::uuid, (d->>'blocker')::uuid from jsonb_array_elements(p_deps) d;

  return pid;
end $$;
