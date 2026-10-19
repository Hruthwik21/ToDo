create or replace function claim_due_reminders(batch int default 100)
returns table (reminder_id uuid, item_id uuid, user_id uuid, title text, fire_at timestamptz)
language sql security definer set search_path = public as $$
  with due as (
    select r.id
    from reminders r join items i on i.id = r.item_id
    where r.sent_at is null
      and r.fire_at <= now()
      and i.status = 'TODO'
      and (r.claimed_at is null or r.claimed_at < now() - interval '5 minutes')  -- lease expired = retry
    order by r.fire_at
    limit batch
    for update of r skip locked          -- overlapping runs never grab the same row
  )
  update reminders r set claimed_at = now()
  from due, items i
  where r.id = due.id and i.id = r.item_id
  returning r.id, r.item_id, r.user_id, i.title, r.fire_at;
$$;
revoke execute on function claim_due_reminders from public, anon, authenticated;
