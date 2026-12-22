-- Question 1: How much did I spend on food this week?
select sum(amount) as food_total
from public.expenses
where category = 'food'
  and spent_on >= current_date - 6;  -- last 7 days

-- Question 2: What was my biggest expense?
select item, amount, spent_on
from public.expenses
order by amount desc
limit 1;
