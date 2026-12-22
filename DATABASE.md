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
| `amount` | number | How much it cost, in Saudi riyals. A number so I can add it up. |
| `category` | text | The kind of expense (food, transport...). Its own column so I can filter by it. |
| `paid_with_card` | true/false | `true` if I paid by card, `false` if cash. |
| `spent_on` | date | The day I spent the money. A date so I can ask "this week". |

The table has Row Level Security turned on, so it stays private: only I can see it from the Supabase dashboard.

The SQL that made it is in [`sql/01_create_table.sql`](sql/01_create_table.sql) (it uses `CREATE TABLE`).

## My 3 rows (this week)

| id | item | amount | category | paid_with_card | spent_on |
|---|---|---|---|---|---|
| 1 | Groceries at Panda | 186.50 | food | true | 2026-12-19 |
| 2 | Car fuel | 90.00 | transport | true | 2026-12-20 |
| 3 | Coffee with friends | 38.00 | food | false | 2026-12-21 |

The SQL that added them is in [`sql/02_insert_rows.sql`](sql/02_insert_rows.sql) (it uses `INSERT`).
