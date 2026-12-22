-- Part 10: bookings you pay for with Tap Payments
--
-- payment_status moves only like this:
--   pending          -> awaiting_payment   (customer clicks Pay; initiate-payment function)
--   awaiting_payment -> paid               (Tap webhook says CAPTURED)
--   awaiting_payment -> failed             (Tap webhook says anything else)
--   awaiting_payment -> expired            (24+ hours with no webhook; hourly job)
-- Only the edge functions (service role) and the expiry job can change it.

-- Things you can book, with a fixed price. The price comes from here,
-- never from the browser, so nobody can book something for 0.001 KWD.
create table if not exists public.services (
  id         text primary key,
  name       text not null,
  price_kwd  numeric(10,3) not null check (price_kwd > 0)
);
insert into public.services (id, name, price_kwd) values
  ('consult',  'Budget coaching session (1 hour)', 5.000),
  ('review',   'Monthly expenses review',          2.500),
  ('workshop', 'Saving money workshop',            10.000)
on conflict (id) do update set name = excluded.name, price_kwd = excluded.price_kwd;

alter table public.services enable row level security;
drop policy if exists "Anyone logged in can see services" on public.services;
create policy "Anyone logged in can see services" on public.services
  for select to authenticated using (true);
grant select on public.services to authenticated;

create table if not exists public.bookings (
  id                  bigint generated always as identity primary key,
  created_at          timestamptz not null default now(),
  user_id             uuid not null default auth.uid() references auth.users (id) on delete cascade,
  user_email          text,
  customer_name       text not null check (length(customer_name) between 1 and 80),
  service_id          text not null references public.services (id),
  booking_date        date not null,
  amount_kwd          numeric(10,3) not null default 0,
  payment_status      text not null default 'pending'
                      check (payment_status in ('pending', 'awaiting_payment', 'paid', 'failed', 'expired')),
  tap_charge_id       text unique,
  payment_started_at  timestamptz,
  payment_updated_at  timestamptz
);
create index if not exists bookings_user_id_idx on public.bookings (user_id);
create index if not exists bookings_status_idx on public.bookings (payment_status);

-- On every new booking: take the price from services, the email from the
-- user's account, and always start at 'pending' (whatever the browser sent).
create or replace function public.bookings_before_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.amount_kwd := (select price_kwd from public.services where id = new.service_id);
  new.user_email := (select email from auth.users where id = new.user_id);
  new.payment_status := 'pending';
  new.tap_charge_id := null;
  new.payment_started_at := null;
  new.payment_updated_at := null;
  return new;
end; $$;
drop trigger if exists bookings_before_insert on public.bookings;
create trigger bookings_before_insert before insert on public.bookings
  for each row execute function public.bookings_before_insert();

-- Admins: users whose app_metadata has role = admin. Users can't change
-- app_metadata themselves; only the project owner can.
create or replace function public.is_admin()
returns boolean language sql stable as $$
  select coalesce((select auth.jwt()) -> 'app_metadata' ->> 'role', '') = 'admin'
$$;

-- ---------- Row Level Security ----------
alter table public.bookings enable row level security;

drop policy if exists "Customers see their own bookings, admins see all" on public.bookings;
create policy "Customers see their own bookings, admins see all" on public.bookings
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

drop policy if exists "Customers create their own bookings" on public.bookings;
create policy "Customers create their own bookings" on public.bookings
  for insert to authenticated
  with check (user_id = (select auth.uid()));

-- No UPDATE or DELETE policy at all, and no UPDATE/DELETE privilege for
-- anon or authenticated: customers and admins in the browser can never
-- change payment_status. Only the service role (edge functions) can.
revoke all on public.bookings from anon, authenticated;
grant select on public.bookings to authenticated;
grant insert (customer_name, service_id, booking_date) on public.bookings to authenticated;

-- Live updates in the browser (Supabase Realtime respects the RLS above).
do $$ begin
  alter publication supabase_realtime add table public.bookings;
exception when duplicate_object then null; end $$;

-- My own account is the admin.
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role": "admin"}'::jsonb
where email = 'm@gmail.com';
