-- Part 7: show the owner's email next to each expense (easier to read than user_id)

alter table public.expenses add column if not exists user_email text;

-- Fill it in for the rows that already exist
update public.expenses e
set user_email = u.email
from auth.users u
where u.id = e.user_id;

-- From now on, fill it in automatically from the user's account,
-- so nobody can type someone else's email into it.
create or replace function public.set_expense_user_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.user_email := (select email from auth.users where id = new.user_id);
  return new;
end;
$$;

drop trigger if exists expenses_set_user_email on public.expenses;
create trigger expenses_set_user_email
  before insert or update of user_id on public.expenses
  for each row execute function public.set_expense_user_email();
