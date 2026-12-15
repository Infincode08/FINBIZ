// Records the offline demo data for the phone app: seeds a demo shop through the REAL API (dev server on :4000, dev database),
// then saves the real responses to frontend/src/lib/demo-data.json. Dev only: activates the shop with SQL via the postgres OS user.
const { execFileSync } = require('child_process'); const { randomUUID } = require('crypto'); const fs = require('fs')
const A = 'http://localhost:4000/api'
const sql = q => execFileSync('runuser', ['-u', 'postgres', '--', 'psql', 'business_manager', '-Atc', q]).toString().trim()
const j = async (m, p, t, b) => { const r = await fetch(A + p, { method: m, headers: { 'Content-Type': 'application/json', ...(t && { Authorization: 'Bearer ' + t }) }, body: b && JSON.stringify(b) }); const x = r.status === 204 ? {} : await r.json().catch(() => ({})); if (!r.ok) console.log('WARN', m, p, r.status, JSON.stringify(x).slice(0, 160)); return x }
;(async () => {
  sql('delete from rate_limits'); const email = `demo${Date.now() % 100000}@example.com`, PW = 'Sup3rSecret!'
  await j('POST', '/auth/register', null, { shopName: 'Sharma General Store', ownerName: 'Ramesh Sharma', email, mobile: '9876501234', password: PW, confirmPassword: PW, city: 'Jaipur' })
  const code = sql(`select body from email_outbox where "to"='${email}' order by id desc limit 1`).match(/\b(\d{6})\b/)[1]
  const v = await j('POST', '/auth/verify-email', null, { email, code }); const T = v.token
  sql(`update shops set status='active', sub_starts_at=now(), sub_expires_at=now()+interval '23 days' where id=${v.shop.id}`)
  const sup = (await j('POST', '/suppliers', T, { name: 'Jaipur Wholesale Mart', mobile: '9811122233' }))
  const items = [['Basmati Rice 5kg', 42000, 36000, 40], ['Toor Dal 1kg', 15500, 13000, 60], ['Sunflower Oil 1L', 14000, 12200, 3], ['Tata Salt 1kg', 2800, 2300, 80], ['Parle-G Biscuit', 1000, 800, 120], ['Amul Butter 500g', 28500, 25500, 25], ['Surf Excel 1kg', 21000, 18000, 18], ['Maggi Noodles', 1400, 1100, 90]]
  const ids = []; for (const [name, p, c, s] of items) { const r = await j('POST', '/items', T, { name, pricePaise: p, costPaise: c, mrpPaise: p, initialStock: s, lowStockAt: 5, gstRate: 5, category: 'Grocery', supplierId: sup.supplier?.id }); ids.push((r.item ?? r).id) }
  const cu = []; for (const [n, m] of [['Sunita Devi', '9811100001'], ['Amit Verma', '9811100002'], ['Gupta Traders', '9811100003']]) cu.push(((await j('POST', '/customers', T, { name: n, mobile: m })).customer ?? {}).id)
  const today = new Date().toISOString().slice(0, 10)
  for (const [t, a, c] of [['Shop rent', 1200000, 'Rent'], ['Electricity bill', 245000, 'Utilities'], ['Tea and snacks', 38000, 'Staff'], ['Packaging bags', 64000, 'Supplies']]) await j('POST', '/expenses', T, { title: t, amountPaise: a, categoryName: c, spentOn: today, mode: 'cash' })
  await j('POST', '/employees', T, { name: 'Rohit Kumar', mobile: '9822200001', role: 'cashier', salaryPaise: 1200000, joiningDate: '2026-01-10' })
  await j('POST', '/offers', T, { name: 'Festival 10% off', type: 'pct', value: 10, code: 'FEST10' })
  const bill = (lines, extra = {}) => j('POST', '/bills', T, { idempotencyKey: randomUUID(), lines: lines.map(([i, q]) => ({ itemId: ids[i], qty: q })), ...extra })
  await bill([[0, 1], [1, 2]], { payMode: 'upi', customerId: cu[0] }); await bill([[3, 2], [4, 5]]); await bill([[5, 1], [6, 1]], { customerId: cu[1], amountPaidPaise: 20000 })
  await bill([[7, 6], [4, 4]], { payMode: 'card' }); await bill([[0, 2]], { customerId: cu[2], amountPaidPaise: 30000 }); await bill([[1, 3], [3, 1]], { payMode: 'upi' })

  const D = {}, g = async (key, p) => { D[key] = await j('GET', p, T) }
  for (const p of ['/me', '/dashboard', '/subscription', '/notifications', '/notifications/prefs', '/offers', '/purchases', '/suppliers', '/expense-categories', '/automation', '/backups', '/team', '/permissions', '/shop', '/employees', '/me/sessions', '/drafts', '/items?limit=200', '/customers?limit=200', '/bills?limit=100', `/expenses?from=2026-01-01&to=${today}`, '/reports']) await g(p.split('?')[0], p)
  for (const it of D['/items'].items) { await g(`/items/${it.id}`, `/items/${it.id}`); await g(`/qr/items/${it.id}`, `/qr/items/${it.id}`) }
  for (const c of D['/customers'].customers) await g(`/customers/${c.id}`, `/customers/${c.id}`)
  for (const b of D['/bills'].bills) await g(`/bills/${b.id}`, `/bills/${b.id}`)
  for (const e of D['/employees'].employees ?? []) await g(`/employees/${e.id}`, `/employees/${e.id}`)
  const line = [{ itemId: ids[0], qty: 1 }]
  D['POST /bills/preview'] = await j('POST', '/bills/preview', T, { lines: line }); D['POST /bills'] = await j('POST', '/bills', T, { idempotencyKey: randomUUID(), lines: line, payMode: 'cash' })
  fs.writeFileSync(process.argv[2], JSON.stringify(D)); console.log('saved', Object.keys(D).length, 'entries', JSON.stringify(D['POST /bills/preview']).slice(0, 200))
})().catch(e => { console.error('FAIL', e); process.exit(1) })
