-- Part 2: three rows from this week (amounts in Kuwaiti dinar)
-- Start clean so the ids are 1, 2, 3
truncate table public.expenses restart identity;

insert into public.expenses (item, amount, category, paid_with_card, spent_on) values
  ('Shawarma lunch',  2.25, 'food',      false, '2026-12-20'),
  ('Coffee',          1.75, 'food',      true,  '2026-12-21'),
  ('Car fuel',        5.00, 'transport', true,  '2026-12-22');
