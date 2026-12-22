-- Part 12: audit log + keep the payment link so a double tap reuses it

-- The Tap payment page link, saved the first time. A second tap on Pay
-- gets this same link instead of creating a second charge.
alter table public.bookings add column if not exists payment_url text;

-- Every payment_status change: who, what, when.
create table if not exists public.payment_audit (
  id           bigint generated always as identity primary key,
  booking_id   bigint not null references public.bookings (id) on delete cascade,
  old_status   text,
  new_status   text not null,
  changed_by   text not null,      -- which part of the system: edge function, expiry job, ...
  db_role      text not null,      -- the database role that ran the change
  user_id      uuid,               -- the logged-in user, if there was one
  tap_charge_id text,
  changed_at   timestamptz not null default now()
);
create index if not exists payment_audit_booking_idx on public.payment_audit (booking_id);

create or replace function public.log_payment_status()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  r text := current_setting('role', true);
begin
  if tg_op = 'INSERT' or new.payment_status is distinct from old.payment_status then
    if r is null or r = 'none' or r = '' then r := current_user; end if;
    insert into public.payment_audit (booking_id, old_status, new_status, changed_by, db_role, user_id, tap_charge_id)
    values (
      new.id,
      case when tg_op = 'INSERT' then null else old.payment_status end,
      new.payment_status,
      case
        when tg_op = 'INSERT'      then 'customer created booking'
        when r = 'service_role'    then 'edge function'
        when r = 'postgres'        then 'database owner (expiry job or SQL editor)'
        else r
      end,
      r,
      auth.uid(),
      new.tap_charge_id
    );
  end if;
  return new;
end; $$;

drop trigger if exists bookings_log_payment_status on public.bookings;
create trigger bookings_log_payment_status
  after insert or update of payment_status on public.bookings
  for each row execute function public.log_payment_status();

-- Admins can read the audit log. Nobody can write to it except the trigger.
alter table public.payment_audit enable row level security;
drop policy if exists "Admins read the audit log" on public.payment_audit;
create policy "Admins read the audit log" on public.payment_audit
  for select to authenticated using ((select public.is_admin()));
revoke all on public.payment_audit from anon, authenticated;
grant select on public.payment_audit to authenticated;
