-- Per-occurrence completion tracking for recurring items.
-- A recurring item (rrule) appears on multiple calendar days as separate occurrences.
-- Marking one day's occurrence done should not mark all days done.
-- This table tracks completion at the (item_id, day_key) level.

create table item_completions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  item_id     uuid not null references items on delete cascade,
  day_key     text not null,                 -- 'YYYY-MM-DD' in the user's timezone
  created_at  timestamptz not null default now(),
  unique (item_id, day_key)
);

create index on item_completions (user_id, day_key);
create index on item_completions (item_id);

-- RLS: users only see their own completions
alter table item_completions enable row level security;
create policy "own rows" on item_completions for all using (user_id = auth.uid()) with check (user_id = auth.uid());
