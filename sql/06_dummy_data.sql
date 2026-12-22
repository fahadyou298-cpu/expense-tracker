-- Part 6: give the demo user the 3 real rows plus 50 random dummy expenses
-- Demo user: demo@expense-tracker.test (password is in .env, not on GitHub)

update public.expenses
set user_id = (select id from auth.users where email = 'demo@expense-tracker.test')
where user_id is null;

insert into public.expenses (user_id, item, amount, category, paid_with_card, spent_on)
select
  (select id from auth.users where email = 'demo@expense-tracker.test'),
  pick.item,
  round((pick.low + random() * (pick.high - pick.low))::numeric, 2),
  pick.category,
  random() < 0.7,                                   -- about 7 in 10 paid by card
  current_date - (random() * 60)::int               -- some day in the last 2 months
from generate_series(1, 50) as n
cross join lateral (
  select * from (values
    ('Shawarma lunch',      'food',          1.50,  3.50),
    ('Coffee',              'food',          1.00,  2.50),
    ('Burger meal',         'food',          2.50,  5.00),
    ('Groceries',           'food',          8.00, 35.00),
    ('Dinner out',          'food',          6.00, 20.00),
    ('Car fuel',            'transport',     3.00,  8.00),
    ('Taxi',                'transport',     1.50,  6.00),
    ('Car wash',            'transport',     2.00,  5.00),
    ('Cinema',              'fun',           3.50,  7.00),
    ('Gaming top-up',       'fun',           2.00, 15.00),
    ('Mobile recharge',     'bills',         2.00, 10.00),
    ('Internet bill',       'bills',        10.00, 20.00),
    ('Clothes',             'shopping',      5.00, 40.00),
    ('Pharmacy',            'health',        1.50, 12.00),
    ('Gym',                 'health',       15.00, 30.00)
  ) as t(item, category, low, high)
  where n > 0                                       -- ties the random pick to each row
  order by random()
  limit 1
) as pick;
