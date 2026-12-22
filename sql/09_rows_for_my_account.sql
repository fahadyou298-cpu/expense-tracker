-- Part 9: add 3 rows as if m@gmail.com were logged in.
-- We act as that user, so user_id (and user_email) are filled in automatically,
-- and the RLS insert rule checks it exactly like it does on the website.
begin;
select set_config('request.jwt.claims',
  json_build_object('sub', (select id from auth.users where email = 'm@gmail.com'), 'role', 'authenticated')::text,
  true);
set local role authenticated;

insert into public.expenses (item, amount, category, paid_with_card, spent_on) values
  ('Lunch with family',  6.50, 'food',      true,  '2026-12-21'),
  ('Uber to work',       2.75, 'transport', true,  '2026-12-22'),
  ('Phone bill',         9.00, 'bills',     false, '2026-12-22');
commit;
