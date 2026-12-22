-- Part 1: the table
create table if not exists public.expenses (
  id              bigint generated always as identity primary key,
  created_at      timestamptz not null default now(),
  item            text        not null,
  amount          numeric(10,2) not null check (amount >= 0),
  category        text        not null,
  paid_with_card  boolean     not null default true,
  spent_on        date        not null
);

-- Keep the table private: only you (via the dashboard / owner) can read it.
alter table public.expenses enable row level security;
