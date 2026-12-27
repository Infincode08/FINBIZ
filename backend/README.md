# Business Manager – backend API

Node.js + Express + PostgreSQL. Multi-shop (SaaS): every table carries `shop_id`, and each logged-in user only sees their own shop's data.

## Run locally
```bash
cp .env.example .env          # set DATABASE_URL and JWT_SECRET
npm install
npm run migrate               # create the tables
npm run seed                  # demo shop "Sharma Garments" (login 9999900001, OTP is returned in dev)
npm run dev                   # API on http://localhost:4000/api
npm test                      # 13 checks: money/GST, offers, login, bills, khata, permissions, tokens, purchases
```
New table or column: `npm run migrate:make add_something`, then edit the file in `db/migrations/`.

## Tables (db/migrations)
shops, users, shop_members, role_permissions, otp_codes · suppliers, items, customers · offers, bills, bill_lines, khata_entries, tokens · purchases, purchase_lines, expenses, recurring_expenses, expense_budgets, attendance, automation_rules, automation_log

All money is in **paise** (₹1 = 100) so totals are exact.

## API by screen (all under /api, send `Authorization: Bearer <token>`)
| Screen | Endpoints |
|---|---|
| Login | `POST /auth/otp`, `POST /auth/verify` |
| Shop setup / Settings | `POST /shop`, `GET /shop`, `PUT /shop` |
| Home dashboard | `GET /dashboard` |
| Inventory / Add item / Import CSV | `GET /items?q=&filter=low\|out\|dead`, `GET/POST/PUT/DELETE /items/:id`, `POST /items/import` |
| Billing / Bill preview / Bills history | `POST /bills`, `GET /bills?from=&to=&q=&status=&payMode=`, `GET /bills/:id`, `POST /bills/:id/cancel` |
| Customers / Customer detail (khata) | `GET /customers?segment=due\|vip\|regular\|new\|inactive`, `GET/PUT /customers/:id`, `POST /customers/:id/payments` |
| Reports & P&L | `GET /reports?from=&to=` |
| Expenses | `GET /expenses?month=YYYY-MM`, `POST /expenses`, `PUT /expenses/budgets`, `POST /expenses/recurring` |
| Purchases & suppliers | `GET/POST /suppliers`, `GET/POST /purchases`, `POST /purchases/drafts` (auto reorder), `POST /purchases/:id/receive` |
| Offers / Create offer | `GET /offers`, `POST /offers`, `PUT /offers/:id`, `POST /offers/:id/toggle` |
| Tokens / TV display | `GET /tokens`, `POST /tokens`, `POST /tokens/next`, `POST /tokens/:id/skip` |
| Staff / Staff detail / Permissions | `GET/POST /staff`, `GET /staff/:id`, `PUT /staff/:id/attendance`, `GET/PUT /permissions` |
| Automation centre / Plans | `GET /automation`, `PUT /automation/:key`, `GET /plans` |
| Assistant (owner only, read only) | `GET /ai/status`, `POST /ai/ask`, `POST /ai/hear` |

## AI assistant
Off until `GROQ_API_KEY` or `GEMINI_API_KEY` is set on the server; the other `AI_*` settings are in `.env.example`. Use a separate Groq project with Zero Data Retention on.

- The AI never sees shop data. Names and numbers in the question become labels such as `CUSTOMER_1`, and only words in `src/ai/words.ts` are sent. The AI returns which read to run; the server fills the names back in, reads the data and writes the answer.
- Everyday questions (`src/ai/quick.ts`) use no AI. The rest count towards `AI_TEXT_DAILY` for each shop and the daily total for each model. When Groq fails or runs out, Gemini answers.
- Voice agent: the phone turns speech into text and reads the answer aloud. The question is masked in the same way, goes to Gemini first (`AI_VOICE_PROVIDER`) and counts towards `AI_VOICE_DAILY`.
- "Heard wrong? Say again" sends a recording of up to 15 seconds to Groq Whisper. A recording cannot be masked, so Groq hears any name in it. It never goes to Gemini and we do not keep it.

## Not built yet
SMS for OTP (dev returns the code), sending WhatsApp messages, the scheduler that runs automation rules, payments for plans, photo uploads, offline sync.
