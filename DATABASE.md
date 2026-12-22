# DATABASE.md — Expense Tracker

My app remembers **one expense**: something I paid for. Everything lives in one Supabase table.

- **Supabase project:** `expense-tracker`
- **Table name:** `expenses`

## The table's columns

| Column | Type | Why it's there |
|---|---|---|
| `id` | number (auto) | Gives every expense its own number so I can find it. Filled in automatically. |
| `created_at` | date + time (auto) | When I added the row. Filled in automatically. |
| `item` | text | What I bought, e.g. "Car fuel". |
| `amount` | number | How much it cost, in Kuwaiti dinar (KWD). A number so I can add it up. |
| `category` | text | The kind of expense (food, transport...). Its own column so I can filter by it. |
| `paid_with_card` | true/false | `true` if I paid by card, `false` if cash. |
| `spent_on` | date | The day I spent the money. A date so I can ask "this week". |
| `user_id` | id of a user | Who the expense belongs to. Filled in automatically with the logged-in user. |
| `user_email` | text | The owner's email, so it's easy to read in the Table Editor. Filled in automatically from the user's account ([`sql/07_user_email.sql`](sql/07_user_email.sql)). |

The table has Row Level Security turned on: each logged-in user can only see, add, change and delete **their own** expenses. People who are not logged in see nothing.

The SQL that made it is in [`sql/01_create_table.sql`](sql/01_create_table.sql) (it uses `CREATE TABLE`).

## My 3 rows (this week)

| id | item | amount | category | paid_with_card | spent_on |
|---|---|---|---|---|---|
| 1 | Shawarma lunch | 2.25 | food | false | 2026-12-20 |
| 2 | Coffee | 1.75 | food | true | 2026-12-21 |
| 3 | Car fuel | 5.00 | transport | true | 2026-12-22 |

The SQL that added them is in [`sql/02_insert_rows.sql`](sql/02_insert_rows.sql) (it uses `INSERT`).

## My 2 questions and the answers

The SQL is in [`sql/03_questions.sql`](sql/03_questions.sql) (it uses `SELECT`).

**1. How much did I spend on food this week (the last 7 days)?**

Answer: **4.00 KWD** (Shawarma lunch 2.25 + Coffee 1.75), as of 2026-12-22.

**2. What was my biggest expense?**

Answer: **Car fuel, 5.00 KWD, on 2026-12-22.**

## The SQL in simple words

- `CREATE TABLE` builds the empty table and says what type each column is.
- `INSERT` adds my 3 expenses as rows.
- `SELECT` reads rows back: `sum(amount)` adds up the food, and `order by amount desc limit 1` sorts biggest first and keeps only the top one.

## Users and login

The app at https://expense-tracker-zeta-nine-89.vercel.app has a login page. People sign up with an email and a password, and Supabase Auth keeps the users (Supabase → Authentication → Users). Email confirmation is turned off, so a new user can log in right away.

- [`sql/05_users.sql`](sql/05_users.sql) adds the `user_id` column and the rules that keep each user's expenses private.
- [`sql/06_dummy_data.sql`](sql/06_dummy_data.sql) makes a demo user (`demo@expense-tracker.test`) the owner of the 3 rows above and adds 50 random dummy expenses from the last 2 months, so the demo account has 53 expenses. The demo password is kept in `.env` on my computer, not on GitHub.
