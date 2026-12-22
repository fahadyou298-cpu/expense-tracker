-- Part 11: awaiting_payment -> expired after 24 hours with no webhook.
-- Runs every hour inside the database with pg_cron.
create extension if not exists pg_cron;

create or replace function public.expire_stale_bookings()
returns integer language sql security definer set search_path = '' as $$
  with moved as (
    update public.bookings
    set payment_status = 'expired', payment_updated_at = now()
    where payment_status = 'awaiting_payment'
      and payment_started_at < now() - interval '24 hours'
    returning id
  )
  select count(*)::int from moved;
$$;
-- Only the database itself (and the service role) may run it.
revoke all on function public.expire_stale_bookings() from public, anon, authenticated;

select cron.unschedule('expire-stale-bookings')
where exists (select 1 from cron.job where jobname = 'expire-stale-bookings');
select cron.schedule('expire-stale-bookings', '0 * * * *', 'select public.expire_stale_bookings()');
