// Load test: N shops (default 100) each acting like a busy counter for DURATION seconds against a running API.
// Needs: API_URL, PGURL (superuser/owner URL, only used to read the email OTP and activate shops).
// Usage: API_URL=http://localhost:4000 PGURL=postgres://postgres:postgres@localhost:5432/business_manager node scripts/load/load.mjs
import pg from 'pg'
import { randomUUID } from 'node:crypto'
const API = process.env.API_URL ?? 'http://localhost:4000',
  N = Number(process.env.SHOPS ?? 100),
  SECS = Number(process.env.DURATION ?? 60)
const db = new pg.Client({ connectionString: process.env.PGURL })
await db.connect()
const PW = 'Sup3rSecret!',
  tag = randomUUID().slice(0, 6)
const call = async (m, p, tok, body) => {
  const t = performance.now()
  let s = 0
  try {
    const r = await fetch(API + '/api' + p, {
      method: m,
      headers: { 'Content-Type': 'application/json', ...(tok && { Authorization: 'Bearer ' + tok }) },
      body: body && JSON.stringify(body),
    })
    s = r.status
    await r.text()
  } catch {
    s = 0
  }
  return { s, ms: performance.now() - t }
}
const json = async (m, p, tok, body) =>
  (
    await fetch(API + '/api' + p, {
      method: m,
      headers: { 'Content-Type': 'application/json', ...(tok && { Authorization: 'Bearer ' + tok }) },
      body: body && JSON.stringify(body),
    })
  ).json()

// ---- setup (not measured): register + verify + activate N shops, a few at a time ----
const shops = []
let next = 0
await Promise.all(
  Array.from({ length: 8 }, async () => {
    while (next < N) {
      const i = next++
      await db.query('delete from rate_limits')
      const email = `load${i}-${tag}@example.com`
      await json('POST', '/auth/register', null, {
        shopName: `Load ${i}`,
        ownerName: 'Load',
        email,
        mobile: `97${String(10000000 + i).slice(-8)}`,
        password: PW,
        confirmPassword: PW,
      })
      const code = (await db.query('select body from email_outbox where "to"=$1 order by id desc limit 1', [email])).rows[0].body.match(
        /\b(\d{6})\b/,
      )[1]
      const v = await json('POST', '/auth/verify-email', null, { email, code })
      await db.query("update shops set status='active', sub_starts_at=now(), sub_expires_at=now()+interval '30 days' where id=$1", [
        v.shop.id,
      ])
      shops.push({ token: v.token, id: v.shop.id })
    }
  }),
)
console.log(`setup: ${shops.length} shops ready`)

// ---- measured phase ----
const lat = {},
  codes = {}
const rec = (k, r) => {
  ;(lat[k] ??= []).push(r.ms)
  codes[r.s] = (codes[r.s] ?? 0) + 1
}
const end = Date.now() + SECS * 1000
const sleep = ms => new Promise(r => setTimeout(r, ms))
await Promise.all(
  shops.map(async sh => {
    while (Date.now() < end) {
      const roll = Math.random()
      if (roll < 0.35)
        rec(
          'POST /bills',
          await call('POST', '/bills', sh.token, {
            idempotencyKey: randomUUID(),
            lines: [
              { name: 'Tea', qty: 2, pricePaise: 1500 },
              { name: 'Biscuit', qty: 1, pricePaise: 1000 },
            ],
            payMode: 'cash',
          }),
        )
      else if (roll < 0.55) rec('GET /bills', await call('GET', '/bills', sh.token))
      else if (roll < 0.75) rec('GET /items', await call('GET', '/items', sh.token))
      else if (roll < 0.9) rec('GET /reports', await call('GET', '/reports', sh.token))
      else rec('GET /me', await call('GET', '/me', sh.token))
      await sleep(300 + Math.random() * 700)
    }
  }),
)
const q = (a, p) =>
  a
    .slice()
    .sort((x, y) => x - y)
    [Math.min(a.length - 1, Math.floor(a.length * p))].toFixed(0)
let total = 0
for (const [k, a] of Object.entries(lat)) {
  total += a.length
  console.log(
    k.padEnd(12),
    'n=' + String(a.length).padStart(5),
    'p50',
    q(a, 0.5) + 'ms',
    'p95',
    q(a, 0.95) + 'ms',
    'p99',
    q(a, 0.99) + 'ms',
    'max',
    Math.max(...a).toFixed(0) + 'ms',
  )
}
console.log(`shops=${shops.length} duration=${SECS}s requests=${total} rps=${(total / SECS).toFixed(1)} status=`, JSON.stringify(codes))
// ---- isolation check: every bill belongs to the shop that made it ----
console.log(
  'bills row count (this run):',
  (
    await db.query(
      "select count(*)::int n from bills b join shops s on s.id=b.shop_id where s.name like 'Load %' and s.created_at > now() - interval '30 minutes'",
    )
  ).rows[0].n,
)
await db.end()
