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

## Bookings and payments (Tap Payments)

Users can book a session from the **الحجوزات** page and pay for it with Tap (sandbox). The SQL is in [`sql/10_bookings.sql`](sql/10_bookings.sql) and [`sql/11_expire_bookings.sql`](sql/11_expire_bookings.sql).

### Tables

`services`: what you can book, with a fixed price in KWD (Budget coaching 5.000, Monthly review 2.500, Saving workshop 10.000). The price is copied from here when a booking is made, never taken from the browser.

`bookings`:

| Column | Type | Why |
|---|---|---|
| `id`, `created_at` | number, date+time (auto) | |
| `user_id`, `user_email` | user id, text (auto) | Who booked. |
| `customer_name` | text | Name typed in the form. |
| `service_id` | text → `services.id` | What was booked. |
| `booking_date` | date | Day of the session. |
| `amount_kwd` | number (auto) | Price, copied from `services`. |
| `payment_status` | text, default `pending` | One of `pending`, `awaiting_payment`, `paid`, `failed`, `expired`. |
| `tap_charge_id` | text | Tap's charge id, used to match the webhook to the booking. |
| `payment_url` | text | Tap's payment page link, saved the first time, so tapping Pay again reuses it. |
| `payment_started_at`, `payment_updated_at` | date+time | When paying started / last changed. |

### The state machine

```
pending           → awaiting_payment   (customer clicks Pay: initiate-payment)
awaiting_payment  → paid               (payment-webhook: Tap says CAPTURED)
awaiting_payment  → failed             (payment-webhook: Tap says anything else)
awaiting_payment  → expired            (24+ hours with no webhook: hourly pg_cron job)
```

Every change is written as "update … where payment_status = 'awaiting_payment'" (or 'pending'), so a booking can never jump backwards or skip a step, and a late or repeated webhook can't change a finished booking.

Badges: gray = pending, blue = awaiting_payment, green = paid, red = failed, orange = expired. They update live with Supabase Realtime, no refresh.

### Edge functions

- **`initiate-payment`** (needs login): loads the customer's own booking, creates a Tap charge (`POST https://api.tap.company/v2/charges`, KWD, `source: src_all`), passes the webhook address as `post.url` and the return page as `redirect.url`, sets the booking to `awaiting_payment`, and returns Tap's payment page link.
- **`payment-webhook`** (no login, Tap calls it): checks Tap's `hashstring` header (HMAC-SHA256 of `x_id…x_amount…x_currency…x_gateway_reference…x_payment_reference…x_status…x_created…`, signed with the Tap secret key), finds the booking by `tap_charge_id`, and sets `paid` (CAPTURED, right amount in KWD) or `failed`.
- **Webhook address:** `https://nxprjqbebmbtislfidhz.supabase.co/functions/v1/payment-webhook`. Tap takes it **with every charge** (the `post.url` field), so there's nothing to register in the Tap dashboard.
- **Secret:** `TAP_SECRET_KEY` in Supabase → Edge Functions → Secrets. Never in this repository, never on Vercel, never in the browser.

### Who can change `payment_status`

- RLS is on. Customers can **read** their own bookings and **create** bookings (only the name, service and date columns). Admins (`app_metadata.role = admin`, set for `m@gmail.com`) can **read** all bookings.
- There is **no UPDATE or DELETE policy and no UPDATE privilege** for `anon` or `authenticated`. Only the service role (the edge functions) and the database's own expiry job can change `payment_status`.
- The return page (`?booking=12`) only shows a message. It never writes anything: **the webhook is the only path to `paid`.**

### Tested (without a real Tap key, using a temporary test key, then removed)

| Test | Result |
|---|---|
| `anon`: `UPDATE bookings SET payment_status = 'paid'` | permission denied |
| Logged-in customer / admin: same UPDATE | permission denied |
| Customer inserts a booking already `paid` | permission denied |
| Another user reads bookings | sees 0 |
| Webhook with no signature | 401, status unchanged |
| Webhook signed with a guessed key | 401, status unchanged |
| Correctly signed CAPTURED | `awaiting_payment` → `paid` |
| Same charge sent again as FAILED | stays `paid` |
| Correctly signed DECLINED | `awaiting_payment` → `failed` |
| Booking waiting 25 hours, expiry job runs | `awaiting_payment` → `expired` |

### Payment checklist ([`sql/12_audit_and_idempotency.sql`](sql/12_audit_and_idempotency.sql))

**Core**

| | Item | How |
|---|---|---|
| ✅ | Pay button on the confirmation screen | After booking, a confirmation card shows the booking, the price and **ادفع الحين**. |
| ✅ | Pay sends only the booking id | `functions.invoke("initiate-payment", { body: { booking_id } })`. The amount comes from `services` in the database. Tested: sending `amount: 0.001` changes nothing. |
| ⏳ | Redirect to Tap's hosted page | `initiate-payment` returns `transaction.url`; the browser goes there. Needs `TAP_SECRET_KEY`. |
| ⏳ | Test card lands back on the success URL | `redirect.url` = `/?booking=<id>#bookings`. Needs `TAP_SECRET_KEY`. |
| ✅ | Admin badge flips to paid without refresh | Supabase Realtime on `bookings`. |
| ⏳ | Webhook shows in Supabase logs | Edge Functions → `payment-webhook` → Logs, after a real test payment. |
| ✅ | RLS blocks non-service-role updates | No UPDATE privilege or policy for `anon`/`authenticated`. Tested. |
| ✅ | `?status=success` does not flip the status | The page has no code that updates `bookings`. The return page only reads. |
| ✅ | All states | `pending`, `awaiting_payment`, `paid`, `failed`, `expired`. |
| ✅ | Badge colours | gray, blue, green, red, orange. |

**Next: all four done**

| | Failure | How |
|---|---|---|
| ✅ | Declined card → `failed` | Webhook with any status other than CAPTURED. Tested. |
| ✅ | Abandoned checkout → `expired` | `expire_stale_bookings()` runs every hour with pg_cron (inside the database rather than as an edge function, so no key is needed to trigger it). Tested. |
| ✅ | Double tap → one charge | `initiate-payment` claims the booking first: a second tap while the first is running is refused, and a tap after it gets the same `payment_url`. Tested. |
| ✅ | Duplicate webhook → idempotent | Updates only `where payment_status = 'awaiting_payment'`. Tested: the second webhook changed nothing and added no audit entry. |

**Stretch**

| | Item | How |
|---|---|---|
| ✅ | All four failure modes | See above. |
| ✅ | Audit log | Table `payment_audit`: every `payment_status` change with old → new status, who (`edge function`, `database owner`, customer), database role, user id, charge id and time. Written by a trigger; admins can read it, nobody can write to it. |
| ✅ | Customer live status | The confirmation card and "حجوزاتي" list update live, so the customer sees "paid" appear after Tap. |
