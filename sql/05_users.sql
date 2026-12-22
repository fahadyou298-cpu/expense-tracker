-- Part 5: every expense belongs to one user, and each user only sees their own

-- Who owns the row. Filled in automatically with the logged-in user's id.
alter table public.expenses
  add column if not exists user_id uuid references auth.users (id) on delete cascade
  default auth.uid();
create index if not exists expenses_user_id_idx on public.expenses (user_id);

-- The page no longer shows data to people who are not logged in.
drop policy if exists "Anyone can read expenses" on public.expenses;
revoke all on public.expenses from anon;

-- Logged-in users can read, add, change and delete only their own rows.
grant select, insert, update, delete on public.expenses to authenticated;

create policy "Users read their own expenses" on public.expenses
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Users add their own expenses" on public.expenses
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Users change their own expenses" on public.expenses
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Users delete their own expenses" on public.expenses
  for delete to authenticated using (user_id = (select auth.uid()));
