import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { randomUUID } from 'node:crypto'
import { BACKUP_TABLES } from '../src/backup'
import { sys } from '../src/db'
import { addSample } from '../src/sample'
import { buildSample, moment, type Plan } from '../src/sample/build'
import { api, auth, closeDb, newShop, resetDb, type Shop } from './helpers'
beforeAll(resetDb)
afterAll(closeDb)

const get = async (s: Shop, url: string) => (await api().get(`/api${url}`).set(auth(s.token)).expect(200)).body
const post = async (s: Shop, url: string, body: object = {}, code = 201) =>
  (await api().post(`/api${url}`).set(auth(s.token)).send(body).expect(code)).body
const remove = (s: Shop, own = '') => api().delete(`/api/sample${own}`).set(auth(s.token))
/** Everything the shop has, as saved. */
const everything = (shopId: number): Promise<Record<string, any[]>> =>
  sys(async k =>
    Object.fromEntries(await Promise.all(BACKUP_TABLES.map(async t => [t, await k(t).where({ shop_id: shopId }).orderBy('id')]))),
  )
const settings = async (shopId: number) => {
  const { updated_at: _, ...s } = await sys(k => k('shops').where({ id: shopId }).first())
  return s
}
const booksRight = async (s: Shop) => {
  const sheet = await get(s, '/books/balance-sheet')
  expect(sheet).toMatchObject({ equal: true, checks: { stock: 0, customers: 0, suppliers: 0 } })
}

describe('in a new shop', () => {
  let s: Shop, before: Record<string, unknown>, empty: Record<string, any[]>
  beforeAll(async () => {
    s = await newShop()
    before = await settings(s.shopId)
    empty = await everything(s.shopId)
    await post(s, '/sample')
  })

  test('every part of the app has something to show', async () => {
    const urls: [string, (b: any) => unknown][] = [
      ['/dashboard', b => b.recent.length && b.udhaarDue && b.lowStock],
      ['/items', b => b.items.length === 16],
      ['/customers', b => b.customers.length === 8],
      ['/bills?limit=200', b => b.bills.length === 200],
      ['/purchases', b => b.open.length],
      ['/suppliers', b => b.suppliers.length === 3],
      ['/expenses', b => b.entries.length],
      ['/employees', b => b.employees.length === 4],
      ['/offers', b => b.offers.length === 3],
      ['/branches', b => b.branches.length === 1],
      ['/books/adjustments', b => b.rows.length],
      ['/books/bank', b => b.open.length > Object.keys(b.suggested).length && Object.keys(b.suggested).length > 3],
      ['/books/unusual', b => b.rows.length],
    ]
    for (const [url, has] of urls) expect(has(await get(s, url)), url).toBeTruthy()
  })
  test('stock, udhaar, supplier dues and the accounts agree with each other', async () => {
    const all = await everything(s.shopId)
    for (const i of all.items) {
      const moves = all.stock_movements.filter(m => m.item_id === i.id)
      expect(moves.reduce((n, m) => n + m.change, 0)).toBe(i.stock)
      expect(moves.reduce((n, m) => n + m.value, 0)).toBe(i.stock * i.cost_paise)
      expect(i.stock).toBeGreaterThanOrEqual(0)
    }
    for (const b of all.branch_stock) expect(b.qty).toBeGreaterThanOrEqual(0)
    for (const b of all.bills) {
      const paid = all.payments.filter(p => p.bill_id === b.id).reduce((n, p) => n + p.amount, 0),
        khata = all.khata_entries.filter(e => e.bill_id === b.id).reduce((n, e) => n + e.amount, 0)
      if (b.status === 'active') expect([paid, khata]).toEqual([b.amount_paid, b.customer_id ? b.total - b.returned - b.amount_paid : 0])
      else expect([paid, khata]).toEqual([0, 0])
    }
    await booksRight(s)
    for (const sup of all.suppliers) expect((await get(s, `/suppliers/${sup.id}/account`)).owed).toBeGreaterThanOrEqual(0)
  })
  test('nothing is dated in the future, and it is all marked as sample', async () => {
    const all = await everything(s.shopId)
    for (const b of all.bills) {
      expect(+b.created_at).toBeLessThanOrEqual(Date.now())
      expect(b.notes).toMatch(/^Sample/)
    }
    for (const t of ['customers', 'suppliers', 'employees', 'branches', 'offers'])
      for (const r of all[t]) expect(r.name).toMatch(/\(sample\)$/)
    for (const i of all.items) expect(i.brand).toBe('Sample')
    expect(all.customers.some(c => c.whatsapp_opt_in)).toBe(false) // nobody is written to by itself
  })
  test('it can be worked with like real records: sell, take back, pay, buy', async () => {
    const { items } = await get(s, '/items'),
      item = items.find((i: any) => i.sku === 'SAMPLE-001'),
      { customers } = await get(s, '/customers')
    const { bill } = await post(s, '/bills', {
      idempotencyKey: randomUUID(),
      customerId: customers[0].id,
      lines: [{ itemId: item.id, qty: 2 }],
      amountPaidPaise: 0,
    })
    await post(s, `/bills/${bill.id}/payments`, { amountPaise: bill.total, mode: 'upi' })
    const { lines } = await get(s, `/bills/${bill.id}`)
    await post(s, `/bills/${bill.id}/return`, { lines: [{ lineId: lines[0].id, qty: 1 }], reason: 'Damaged' })
    const { open } = await get(s, '/purchases')
    const p = open.find((x: any) => x.status === 'partial')
    await post(
      s,
      `/purchases/${p.id}/receive`,
      { idempotencyKey: randomUUID(), lines: p.lines.map((l: any) => ({ lineId: l.id, qty: l.qty - l.received })) },
      200,
    )
    await booksRight(s)
  })
  test('adding it twice is refused; taking it out asks about own records first, then puts the shop back', async () => {
    expect((await post(s, '/sample', {}, 409)).code).toBe('SAMPLE_ON')
    expect(await get(s, '/sample')).toMatchObject({ on: true, own: { bills: 1 } })
    expect((await remove(s).expect(409)).body).toMatchObject({ code: 'OWN_RECORDS', own: { bills: 1 } })
    await remove(s, '?own=yes').expect(204)
    expect(await everything(s.shopId)).toEqual(empty)
    expect(await settings(s.shopId)).toEqual(before)
    expect((await remove(s).expect(409)).body.code).toBe('SAMPLE_OFF')
    await post(s, '/sample') // and it can come back
  })
})

test('a shop with its own records keeps every one of them, and gets them back untouched', async () => {
  const s = await newShop(),
    other = await newShop()
  await api().put('/api/shop').set(auth(s.token)).send({ gstMode: 'composition', gstin: '27AAPFU0939F1ZV', billPrefix: 'RK/' }).expect(200)
  const { item } = await post(s, '/items', {
    name: 'Own rice',
    costPaise: 5000,
    pricePaise: 7000,
    initialStock: 20,
    barcode: '2000000000001',
  })
  await post(s, '/customers', { name: 'Own customer', mobile: '9000000203' })
  await post(s, '/bills', {
    idempotencyKey: randomUUID(),
    lines: [{ itemId: item.id, qty: 3 }],
    customerMobile: '9000000203',
    amountPaidPaise: 0,
  })
  await post(s, '/books/open', { startsOn: `${new Date().getFullYear()}-01-01`, cash: 100000 })
  await post(s, '/offers', { name: 'Own offer', code: 'FEST10', type: 'pct', value: 5 })
  const before = await everything(s.shopId),
    shop = await settings(s.shopId)

  const others = await everything(other.shopId)
  await post(s, '/sample')
  const after = await everything(s.shopId)
  for (const t of BACKUP_TABLES.filter(t => !t.startsWith('journal')))
    expect(
      after[t].filter((r: any) => before[t].some((b: any) => b.id === r.id)),
      t,
    ).toEqual(before[t])
  expect(after.customers).toHaveLength(9)
  const now = await settings(s.shopId)
  expect([now.gst_mode, now.gstin, now.bill_prefix]).toEqual(['composition', '27AAPFU0939F1ZV', 'RK/'])
  await booksRight(s)
  expect(await everything(other.shopId)).toEqual(others) // nobody else gets any of it

  await remove(s).expect(204)
  expect(await everything(s.shopId)).toEqual(before)
  expect(await settings(s.shopId)).toEqual(shop)
})

test('settings the owner typed after adding it stay when it goes', async () => {
  const s = await newShop()
  await post(s, '/sample')
  await api().put('/api/shop').set(auth(s.token)).send({ gstin: '27AAPFU0939F1ZV', name: 'New name' }).expect(200)
  await remove(s).expect(204)
  expect(await settings(s.shopId)).toMatchObject({ gst_mode: 'regular', gstin: '27AAPFU0939F1ZV', name: 'New name', weekly_off: null })
})

test('only the owner, and never over a closed year', async () => {
  const s = await newShop()
  await sys(k => k('shop_members').where({ shop_id: s.shopId }).update({ role: 'manager' }))
  await post(s, '/sample', {}, 403)
  await remove(s).expect(403)
  await sys(k => k('shop_members').where({ shop_id: s.shopId }).update({ role: 'owner' }))
  await sys(k => k('books').insert({ shop_id: s.shopId, starts_on: '2025-04-01', opening: '{}', locked_to: '2026-03-31' }))
  expect((await post(s, '/sample', {}, 409)).code).toBe('YEAR_CLOSED')
  expect((await everything(s.shopId)).items).toEqual([])
})

test('it works on any day of the year, in any time zone', async () => {
  expect(moment('2026-07-01', 9, 30, 'Asia/Kolkata').toISOString()).toBe('2026-07-01T04:00:00.000Z')
  expect(moment('2026-07-01', 9, 30, 'America/New_York').toISOString()).toBe('2026-07-01T13:30:00.000Z')
  const shop: Plan['shop'] = { id: 1, gst_mode: 'regular', prices_include_gst: true, bill_prefix: 'B/', next_bill_seq: 1, next_note_seq: 1 }
  for (let d = 0; d < 366; d += 5) {
    const now = new Date(Date.UTC(2027, 0, 1 + d, d % 24, 7))
    let id = 0
    const { rows } = buildSample({
      shop,
      userId: 1,
      id: () => ++id,
      heads: new Map(),
      now,
      tz: 'Asia/Kolkata',
      booksFrom: null,
      taken: new Set(),
    })
    expect(Math.min(...rows.items.map(i => i.stock)), String(now)).toBeGreaterThanOrEqual(0)
    expect(Math.min(...rows.branch_stock.map(b => b.qty)), String(now)).toBeGreaterThanOrEqual(0)
    expect(rows.bills.every(b => b.created_at <= now)).toBe(true)
    expect(rows.bill_lines.every(l => l.qty > 0)).toBe(true)
  }
})

test('two taps at the same time add it once', async () => {
  const s = await newShop(),
    who = { shopId: s.shopId, userId: s.userId, tz: 'Asia/Kolkata' }
  const r = await Promise.allSettled([addSample(who), addSample(who)])
  expect(r.map(x => x.status).sort()).toEqual(['fulfilled', 'rejected'])
  expect((await everything(s.shopId)).items).toHaveLength(16)
})
