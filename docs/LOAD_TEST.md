# Load test (measured, not projected)

Script: `backend/scripts/load/load.mjs`. It registers 100 shops through the real API (email OTP read from the DB),
activates them, then for 60 s each shop acts like a counter: 35% create a bill, 20% list bills, 20% list items, 15% reports, 10% `/me`,
with 0.3–1.0 s think time.

Run it: `PGURL=postgres://<owner>@host/db API_URL=https://api... SHOPS=100 DURATION=60 node scripts/load/load.mjs`

## Result (2026-12-12)

| Endpoint | requests | p50 | p95 | p99 | max |
|---|---|---|---|---|---|
| POST /bills | 3194 | 4 ms | 7 ms | 37 ms | 176 ms |
| GET /bills | 1861 | 3 ms | 8 ms | 104 ms | 144 ms |
| GET /items | 1786 | 3 ms | 5 ms | 27 ms | 134 ms |
| GET /reports | 1384 | 10 ms | 45 ms | 78 ms | 148 ms |
| GET /me | 972 | 2 ms | 4 ms | 31 ms | 152 ms |

100 shops, 9,197 requests, ~153 req/s, **0 errors** (6003×200, 3194×201). 3,194 bills were stored, matching the bills created.

## What this does and does not show
- Ran on the same small container as the API and Postgres, one Node process, no network latency. Real phones add 50–300 ms of network time.
- Tables were nearly empty. For a shop with a year of bills, see the next section.
- It proves the API holds 100 concurrent shops with Row Level Security on. It does not test spikes, large CSV imports, backups under load or the WhatsApp/FCM paths.

## One year of data (2026-12-24)

Script: `backend/scripts/load/year.ts`. It fills an empty, migrated database with 3 shops and a year of trade (109,500 bills, 328,500 bill lines),
then opens each screen as the shop owner. Same caveats: one small machine, one user at a time, no network.

| Screen | median | slowest |
|---|---|---|
| Home | 18 ms | 38 ms |
| New bill | 17 ms | 28 ms |
| Bills, today | 10 ms | 11 ms |
| Open one bill | 8 ms | 10 ms |
| Bills, all | 36 ms | 48 ms |
| Bills, search by name | 111 ms | 137 ms |
| Stock | 18 ms | 19 ms |
| Customers | 53 ms | 59 ms |
| Reports, 7 days | 39 ms | 43 ms |
| Reports, one year | 295 ms | 311 ms |
| Sales CSV, one year | 376 ms | 416 ms |

Before the fix in this round, "Bills, today" took 178 ms (2.1 s the first time) and "Bills, all" 383 ms. The per-row subqueries matched on `bill_id` only,
and every index starts with `shop_id`; Row Level Security filters rows but does not let Postgres use the index. **Name `shop_id` in every join and subquery.**
Not measured: backups of a shop this size, many shops of this size at the same time.
