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
| `category` | text | The kind of expense: food, transport, fun, bills, shopping, health or other. Its own column so I can filter by it. The AI fills it in (see below). |
| `paid_with_card` | true/false | `true` if I paid by card, `false` if cash. |
| `spent_on` | date | The day I spent the money. A date so I can ask "this week". |
| `user_id` | id of a user | Who the expense belongs to. Filled in automatically with the logged-in user. |
| `receipt_url` | text (optional) | Link to a picture of the receipt in the `receipts` bucket. Empty when the expense has no picture. |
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

## Receipt pictures (Supabase Storage)

- **Bucket:** `receipts`, marked **PUBLIC**, so the website can show a picture from its link.
- **Column:** `receipt_url` keeps the picture's link. It's optional: an expense without a picture still saves.
- **Allowed:** images only, up to 5 MB. The website checks this first and says no politely, and Supabase refuses anything else too.
- **Where it shows:** a small picture in the "الإيصال" column of the list. Click it to open the full picture. While it uploads, the form says "جاري رفع الصورة… ⏳".
- **What's open for now:** anyone can add pictures to the bucket. Nobody can delete or replace them from the website (there is no delete rule).
- The SQL is in [`sql/08_receipts.sql`](sql/08_receipts.sql).

## AI category: the `categorize` edge function

- **What it does:** when I add an expense, the website sends its description (e.g. "Shawarma lunch") to my Supabase edge function `categorize`. The function asks a free AI model on OpenRouter and returns one category: Food, Transport, Bills, Entertainment, Health, Shopping or Other. The website puts it in the category field and saves the row. No extra button.
- **Instruction to the model:** "You sort personal expenses into categories. Reply with exactly one word from this list and nothing else: Food, Transport, Bills, Entertainment, Health, Shopping, Other. The description may be in English or Arabic. If you are not sure, reply Other."
- **Model:** `google/gemma-4-31b-it:free`, with `z-ai/glm-5.3:free` and `nvidia/nemotron-3.5-lightning:free` as backups if it's busy.
- **While it thinks:** the form shows "🤔 الذكاء الاصطناعي يفكر في النوع…".
- **If the AI fails** (no answer in 12 seconds, or an error): the row still saves with the category I picked myself.
- **The key:** stored only in Supabase → Edge Functions → Secrets, under the name `OPENROUTER_API_KEY`. The function reads it on the server. It is not in this repository, not in Vercel, and never reaches the browser. The browser only talks to `…supabase.co/functions/v1/categorize`.
- **Who can call it:** only logged-in users (Supabase checks their login token first).
- The code is in [`supabase/functions/categorize/index.ts`](supabase/functions/categorize/index.ts).

## What's open for now

- Anyone can sign up (no email confirmation).
- Anyone can add pictures to the `receipts` bucket, and the bucket is public, so anyone with a picture's link can see it. Nobody can delete pictures from the website.
- Each user can only see, add, change and delete their own expenses.

## Website settings on Vercel

The site reads its Supabase settings from **Vercel → Settings → Environment Variables**:

| Name | What it is | Safe in the browser? |
|---|---|---|
| `SUPABASE_URL` | The address of my Supabase project | Yes |
| `SUPABASE_PUBLISHABLE_KEY` | Supabase's publishable key, made for websites. Row Level Security decides what it can reach. | Yes |

[`build.mjs`](build.mjs) runs on Vercel before publishing and writes them into `config.js`. The OpenRouter key is **not** on Vercel: it lives only in Supabase Secrets.

## Day 3: login, signup and Row Level Security

**Auth:** email + password sign up, log in and log out on the website. Email confirmations are off for class.
Users in Supabase → Authentication → Users: `demo@expense-tracker.test` and `m@gmail.com`.

**`user_id` column:** stores the Supabase Auth id of whoever created the row. Its default is `auth.uid()`, so it's set automatically to the logged-in user.

**RLS is on, with 4 policies on `expenses`:**

| Policy | Action | Rule in simple words |
|---|---|---|
| Users read their own expenses | SELECT | You only see rows where `user_id` is you. |
| Users add their own expenses | INSERT | You can only add rows with your own `user_id`. |
| Users change their own expenses | UPDATE | You can only edit your own rows, and can't hand them to someone else. |
| Users delete their own expenses | DELETE | You can only delete your own rows. |

**3 rows for my account** ([`sql/09_rows_for_my_account.sql`](sql/09_rows_for_my_account.sql)): Lunch with family 6.50, Uber to work 2.75, Phone bill 9.00. Added as `m@gmail.com`, so `user_id` filled in by itself.

**"Show me all rows", asked as each user:**
- As `m@gmail.com`: 3 rows, all mine.
- As `demo@expense-tracker.test`: 53 rows, all demo's.
- The second user did **not** see the first user's data.

**Edge cases (Extension B):**
- Insert a row with someone else's `user_id`: refused, "new row violates row-level security policy".
- Delete another user's row: 0 rows deleted.
- Query the table while logged out: refused, "permission denied for table expenses".

## Profile page (Extension A)

Click **البروفايل** at the top of the app (or open `#profile`). It shows the logged-in user's email, display name and join date, and lets them change their display name.

The name is **not** in my table: it's saved in Supabase Auth's user metadata (`user_metadata.display_name`) with `supabase.auth.updateUser({ data: { display_name } })`. You can see it in Supabase → Authentication → Users → click a user → "Raw user meta data". The name also shows at the top of the app.
