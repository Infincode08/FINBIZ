# FinBiz backend

Node 22, Express 5 and Postgres 16. Many shops share one database: every table carries `shop_id`, and Row Level Security keeps each shop to its own rows.

## Run
```bash
cp .env.example .env          # set DATABASE_URL and MIGRATION_DATABASE_URL
npm ci
npm run migrate               # create or update the tables
npm run dev                   # API on http://localhost:4000/api
npm test                      # needs Postgres, see test/helpers.ts
```
New table or column: `npm run migrate:make add_something`, then edit the file in `db/migrations/`. The tables are drawn in [docs/ER_DIAGRAM.md](../docs/ER_DIAGRAM.md).

## Where things are
| Folder | What |
|---|---|
| `src/routes/` | One file per feature. The big ones are folders: `bills/`, `books/`, `admin/`. A route checks who is asking and what they sent, then calls the code below. |
| `src/*.ts` | The rules, with no HTTP in them: `bill.ts` (GST and totals), `books.ts` and `journal.ts` (accounts), `stock.ts`, `ledger.ts` (udhaar), `attendance.ts`, `backup.ts` … |
| `src/ai/` | The assistant: `tools/` reads the shop, `act/` prepares work and saves it after a yes. |
| `src/sample/` | The sample data an owner can add to the shop and remove again. |
| `db/migrations/` | Every change to the tables, in order. Never edit one that has been released. |
| `test/` | Tests against a real Postgres. |

To add a feature: a migration if it needs one, the rule in `src/`, the route in `src/routes/` (mount it in `src/app.ts`), and a test.

All money is in whole **paise** (₹1 = 100), so totals are exact.

## Sample data
`POST /api/sample` (owner only) fills the shop with about four months of invented records, all marked "(sample)"; `DELETE /api/sample` takes them out by putting back the backup made just before. Records entered in between would go too, so it refuses with `OWN_RECORDS` until the owner agrees. Tests: `test/sample.test.ts`.

## AI assistant
Off until `GROQ_API_KEY` or `GEMINI_API_KEY` is set on the server; the other `AI_*` settings are in `.env.example`. Use a separate Groq project with Zero Data Retention on.

- The AI never sees shop data. Names and numbers in the question (and in the last three things said, sent along so that "and his bills?" makes sense) become labels such as `CUSTOMER_1`, and only words in `src/ai/words.ts` are sent. The AI returns which reads to run, which work to prepare, or a few words of general advice; the server fills the names back in, reads the data and writes every figure itself.
- Work (`src/ai/act/`): a bill or udhaar, a payment, an expense, a salary, attendance, a supplier payment, a WhatsApp message, a new customer or product, a price or stock change. (A phone call only opens the dialler.) The server writes a draft from the owner's own words, amounts included, and shows it. It runs only after a yes (spoken, typed or tapped), once per draft, through the normal routes with the owner's login. Without the WhatsApp API, or without the customer's consent to it, the phone opens WhatsApp with the message typed in and the owner presses send.
- "What should I buy?" is answered from the shop's last 30 days of sales and its stock (`advice` in `src/ai/tools/shop.ts`), without an AI.
- Everyday questions (`src/ai/quick.ts`) and orders use no AI. `test/ai-phrases.test.ts` lists what shopkeepers say and what each sentence must become: add a line there whenever one is misunderstood. The rest count towards `AI_TEXT_DAILY` for each shop and the daily total for each model. When Groq fails or runs out, Gemini answers.
- Voice agent: the phone turns speech into text and reads the answer aloud. The question is masked in the same way, goes to Gemini first (`AI_VOICE_PROVIDER`) and counts towards `AI_VOICE_DAILY`. On Android the mic stays open for the whole talk (`EarPlugin.java`): the agent stops when the person speaks, and `withoutEcho` in `frontend/src/lib/native.ts` keeps it from hearing itself.
- Talk before the real sentence ("अच्छा एक काम करो कि …") is cut off by `gist` in `src/ai/words.ts`, and a word nobody knows is left out when the rest makes sense (`strays` in `src/ai/quick.ts`). Only something that was clearly named, such as "3 pajama", is reported as not found.
- "Heard wrong? Say again" sends a recording of up to 15 seconds to Groq Whisper. A recording cannot be masked, so Groq hears any name in it. It never goes to Gemini and we do not keep it.
