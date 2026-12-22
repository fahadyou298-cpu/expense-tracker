-- Part 4: let the website read the table (read only, nobody can change it)
create policy "Anyone can read expenses"
  on public.expenses
  for select
  to anon
  using (true);
grant select on public.expenses to anon;
