-- Stop the dispatcher feedback loop.
--
-- notification_outbox_kick ran FOR EACH STATEMENT, so it fired even when an
-- INSERT added no rows. The dispatcher's claim step runs
-- private.enqueue_due_reminders(), whose INSERT … ON CONFLICT DO NOTHING
-- inserts nothing once a reminder exists — but still fired the trigger, which
-- called the dispatcher again: an HTTP loop of ~5,000–6,000 calls an hour for
-- the 15 minutes before every kick-off.
--
-- The trigger now sees the inserted rows (transition table) and only kicks the
-- dispatcher when at least one row was really added. The once-a-minute cron
-- kick is unchanged.

create or replace function private.notification_outbox_kick()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from inserted_rows) then
    perform private.notification_kick();
  end if;
  return null;
end
$$;

drop trigger if exists notification_outbox_kick on public.notification_outbox;
create trigger notification_outbox_kick
  after insert on public.notification_outbox
  referencing new table as inserted_rows
  for each statement
  execute function private.notification_outbox_kick();
