// Speed test on real-sized history: 3 shops with a year each (100 bills a day, 3 lines a bill, 3,000 products, 2,000 customers),
// then the screens a shopkeeper opens, timed through the real API as the restricted database role. Needs an EMPTY migrated database.
// Usage: npm run migrate && npx tsx scripts/load/year.ts
import { randomUUID } from 'node:crypto'
import { performance } from 'node:perf_hooks'
import knexLib from 'knex'
import request from 'supertest'
import knexfile from '../../knexfile'
import { app } from '../../src/app'
import { db } from '../../src/db'
import { hashPassword } from '../../src/security'

const SHOPS = 3,
  o = knexLib(knexfile)
if (Number((await o('shops').count('* as n').first())?.n)) throw new Error('This database already has shops. Use an empty one.')
const pw = await hashPassword('Sup3rSecret!')
await o.raw(
  `insert into users (name, email, mobile, password_hash, email_verified_at, status) select 'Owner', 'year'||g||'@example.com', '98000000'||lpad(g::text,2,'0'), ?, now(), 'active' from generate_series(1,?) g`,
  [pw, SHOPS],
)
await o.raw(
  `insert into shops (name, status, sub_starts_at, sub_expires_at) select 'Year '||g, 'active', now(), now() + interval '30 days' from generate_series(1,?) g`,
  [SHOPS],
)
await o.raw(
  `insert into shop_members (shop_id, user_id, role, active) select s.id, u.id, 'owner', true from shops s join users u on u.email = 'year'||split_part(s.name,' ',2)||'@example.com'`,
)
await o.raw(
  `insert into items (shop_id, name, sku, barcode, category, price_paise, cost_paise, stock, low_stock_at, qr_code) select s.id, 'Product '||g, 'S'||g, '89'||g, 'Cat '||(g%20), 5000+g, 3000+g, g%60, 5, 'Q'||s.id||'X'||g from shops s, generate_series(1,3000) g`,
)
await o.raw(
  `insert into customers (shop_id, name, mobile) select s.id, 'Customer '||g, '97'||lpad(g::text,8,'0') from shops s, generate_series(1,2000) g`,
)
await o.raw(`insert into bills (shop_id, bill_no, customer_id, customer_name, customer_mobile, pay_mode, subtotal, taxable, total, cost, profit, amount_paid, payment_status, created_at)
  select s.id, 'B/'||g, c.id, c.name, c.mobile, 'cash', 30000, 30000, 30000, 20000, 10000, case when g%20=0 then 0 else 30000 end, case when g%20=0 then 'unpaid' else 'paid' end, now() - (36500-g) * interval '14.4 minutes'
  from shops s cross join generate_series(1,36500) g join customers c on c.shop_id = s.id and c.mobile = '97'||lpad((g%2000+1)::text,8,'0')`)
await o.raw('analyze')
await o.raw(
  `insert into bill_lines (shop_id, bill_id, item_id, name, gst_rate, qty, price_paise, cost_paise, taxable_paise) select b.shop_id, b.id, i.id, i.name, 0, 1, 10000, 6667, 10000 from bills b cross join generate_series(0,2) n join items i on i.shop_id = b.shop_id and i.sku = 'S'||((b.id*7+n*991)%3000+1)`,
)
await o.raw(
  `insert into payments (shop_id, customer_id, bill_id, amount, mode, kind, received_at) select shop_id, customer_id, id, amount_paid, 'cash', 'bill', created_at from bills where amount_paid > 0`,
)
await o.raw(
  `insert into khata_entries (shop_id, customer_id, bill_id, amount, mode, created_at) select shop_id, customer_id, id, total, 'bill', created_at from bills where amount_paid = 0`,
)
await o.raw(
  `insert into stock_movements (shop_id, item_id, change, stock_after, reason, ref_type, ref_id, created_at) select l.shop_id, l.item_id, -1, 10, 'sale', 'bill', l.bill_id, b.created_at from bill_lines l join bills b on b.id = l.bill_id`,
)
await o.raw(
  `insert into expenses (shop_id, category, title, amount, spent_on) select s.id, 'custom', 'Expense '||g, 5000, current_date - (g%365) from shops s, generate_series(1,3000) g`,
)
await o.raw('vacuum analyze')
console.log('rows', (await o.raw('select (select count(*) from bills) bills, (select count(*) from bill_lines) lines')).rows[0])

const { token } = (await request(app).post('/api/auth/login').send({ email: 'year2@example.com', password: 'Sup3rSecret!' }).expect(200))
  .body
const H = { Authorization: `Bearer ${token}` },
  shop = await o('shops').where({ name: 'Year 2' }).first(),
  item = await o('items').where({ shop_id: shop.id, stock: 40 }).first(),
  cust = await o('customers').where({ shop_id: shop.id }).first()
const year = new Date(Date.now() - 364 * 864e5).toISOString().slice(0, 10),
  today = new Date().toISOString().slice(0, 10)
const time = async (name: string, call: () => request.Test) => {
  const ms: number[] = []
  for (let i = 0; i < 7; i++) {
    const t = performance.now(),
      r = await call()
    ms.push(performance.now() - t)
    if (r.status >= 400) throw new Error(`${name}: ${r.status} ${r.text}`)
  }
  ms.sort((a, b) => a - b)
  console.log(name.padEnd(28), `median ${ms[3].toFixed(0)} ms`.padEnd(16), `slowest ${ms[6].toFixed(0)} ms`)
}
const get = (p: string) => () =>
  request(app)
    .get('/api' + p)
    .set(H)
await time('Home', get('/dashboard'))
await time('New bill', () =>
  request(app)
    .post('/api/bills')
    .set(H)
    .send({ idempotencyKey: randomUUID(), lines: [{ itemId: item.id, qty: 1 }] }),
)
await time('Bills, today', get(`/bills?limit=100&from=${today}&to=${today}`))
await time('Open one bill', get(`/bills/${(await o('bills').where({ shop_id: shop.id }).first()).id}`))
await time('Bills, all', get('/bills?limit=100'))
await time('Bills, search name', get('/bills?limit=100&q=Customer%2017'))
await time('Bills, unpaid', get('/bills?limit=100&payStatus=unpaid'))
await time('Stock', get('/items?limit=200'))
await time('Stock, search', get('/items?limit=60&q=Product%2029'))
await time('One product', get(`/items/${item.id}`))
await time('Customers', get('/customers?limit=200'))
await time('Customers, overdue', get('/customers?limit=200&segment=overdue'))
await time('One customer', get(`/customers/${cust.id}`))
await time('Reports, 7 days', get(`/reports?from=${new Date(Date.now() - 6 * 864e5).toISOString().slice(0, 10)}&to=${today}`))
await time('Reports, one year', get(`/reports?from=${year}&to=${today}`))
await time('Sales CSV, one year', get(`/reports/sales.csv?from=${year}&to=${today}`))
await time('Expenses, one year', get(`/expenses?from=${year}&to=${today}`))
await o.destroy()
await db.destroy()
process.exit(0)
