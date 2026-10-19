-- Live sync: tell Realtime to publish changes. RLS still applies, so each user only receives their own rows.
alter publication supabase_realtime add table items, dependencies, projects, profiles;

-- Per-device notification control
alter table push_subs
  add column device_id    text,
  add column label        text,
  add column enabled      boolean     not null default true,
  add column last_seen_at timestamptz not null default now();
create unique index push_subs_user_device on push_subs (user_id, device_id) where device_id is not null;

-- Synced wallpaper
alter table profiles add column wallpaper_path text;

insert into storage.buckets (id, name, public) values ('wallpapers', 'wallpapers', false)
on conflict (id) do nothing;

-- Each user can touch only files under their own folder: wallpapers/<user_id>/...
create policy "wallpapers read"   on storage.objects for select to authenticated
  using (bucket_id = 'wallpapers' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "wallpapers insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'wallpapers' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "wallpapers update" on storage.objects for update to authenticated
  using (bucket_id = 'wallpapers' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "wallpapers delete" on storage.objects for delete to authenticated
  using (bucket_id = 'wallpapers' and (storage.foldername(name))[1] = auth.uid()::text);
