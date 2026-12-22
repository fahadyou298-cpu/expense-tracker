-- Part 2: three rows from this week
insert into public.expenses (item, amount, category, paid_with_card, spent_on) values
  ('Groceries at Panda',  186.50, 'food',      true,  '2026-12-19'),
  ('Car fuel',             90.00, 'transport', true,  '2026-12-20'),
  ('Coffee with friends',  38.00, 'food',      false, '2026-12-21');
