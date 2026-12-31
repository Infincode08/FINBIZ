import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest'
import { config } from '../src/config'
import { randomUUID } from 'node:crypto'
import { change, indicators, overall, products, sumOf, type DayRow, type ProductRow } from '../src/analysis'
import { sameDay, yearName, yearStart } from '../src/days'
import { advise, answer, totalsOnly, type AdviceFacts } from '../src/advise'
import { health } from '../src/health'
import { api, auth, closeDb, newShop, resetDb } from './helpers'
beforeAll(resetDb)
afterAll(closeDb)

const row = (day: string, sales: number, x: Partial<DayRow> = {}): DayRow => ({
  day,
  branch: null,
  sales,
  revenue: sales,
  bills: 1,
  profit: sales / 4,
  expenses: 0,
  round: 0,
  ...x,
})

describe('overall', () => {
  test('dates: short months, leap years, the April to March year', () => {
    expect([sameDay('2026-03-31', -1), sameDay('2028-02-29', -12), sameDay('2026-01-15', -1)]).toEqual([
      '2026-02-28',
      '2027-02-28',
      '2025-12-15',
    ])
    expect([yearStart('2026-03-31'), yearStart('2026-04-01'), yearName('2027-01-01')]).toEqual(['2025-04-01', '2026-04-01', '2026-27'])
  })
  test('an unfinished month is compared with the same days of the last one; hand-typed months fill the gaps by their share of days', () => {
    const rows = [
      row('2026-06-02', 1000),
      row('2026-06-10', 500, { bills: 3, expenses: 100 }),
      row('2026-05-05', 900),
      row('2026-05-25', 7000),
    ]
    const hand = [
      { month: '2025-06', sales: 3000, expenses: 300 },
      { month: '2025-05', sales: 100, expenses: 0 },
      { month: '2026-05', sales: 999999, expenses: 0 },
    ]
    const o = overall({
      today: '2026-06-10',
      rows,
      hand,
      yesterday: { sales: 0, revenue: 0, bills: 0, profit: 0, expenses: 0, round: 0 },
      branches: [{ id: null, name: 'Main' }],
    })
    const [, month, year] = o.pairs
    expect(month.now.sales).toBe(1500)
    expect(month.then.sales).toBe(900) // the 25 May sale is not counted yet
    expect(change(1500, 900)).toBe(66.7)
    expect(change(5, 0)).toBeNull()
    expect(year).toMatchObject({ from: '2026-04-01', thenFrom: '2025-04-01', thenTo: '2025-06-10' })
    expect(year.now.sales).toBe(8400 + 1000)
    expect(year.then).toMatchObject({ sales: 100 + 1000, byHand: true }) // 10 of 30 June days
    expect(sumOf(rows, hand, '2026-05-01', '2026-05-31').sales).toBe(7900) // real records win over typed ones
    expect(indicators(month).now).toEqual({ sales: 1500, bills: 4, average: 375, margin: 25, expenseShare: 6.7, net: 275 })
    expect(o.months.find(m => m.month === '2026-05')!.sales).toBe(7900)
  })
})

describe('products', () => {
  const p = (x: Partial<ProductRow>): ProductRow => ({
    id: 1,
    name: 'x',
    category: 'A',
    stock: 10,
    cost: 6000,
    price: 10000,
    gst: 0,
    created: '2026-01-01',
    active: true,
    qty: 0,
    sales: 0,
    costOf: 0,
    last30: 0,
    before30: 0,
    lastSold: null,
    ...x,
  })
  const run = (rows: ProductRow[], priceHasGst = false) => products(rows, { today: '2026-06-30', priceHasGst, branches: [] })
  test('dead, slow and fine stock; suggested discount never goes below cost', () => {
    const r = run([
      p({ name: 'dead' }),
      p({ name: 'slow', last30: 2, before30: 2, lastSold: '2026-06-20' }),
      p({ name: 'fine', last30: 30, before30: 30, lastSold: '2026-06-29' }),
      p({ name: 'new', created: '2026-06-20' }),
      p({ name: 'thin', cost: 9300 }),
      p({ name: 'sold out', stock: 0 }),
    ])
    expect(r.dead.rows.map(x => [x.name, x.off])).toEqual([
      ['thin', 5],
      ['dead', 30],
    ])
    expect(r.dead.stuck).toBe(153000)
    expect(r.slow.rows.map(x => [x.name, x.off, x.cover])).toEqual([['slow', 15, 150]])
    // price 105 with 5% GST inside is 100 for the shop: cost 88 leaves room for 10%, not 15%
    expect(run([p({ price: 10500, gst: 5, cost: 8800 })], true).dead.rows[0].off).toBe(10)
    expect(run([p({ cost: 0 })]).dead.rows[0].off).toBe(0)
  })
  test('trend, ranking and products without a cost', () => {
    const r = run([
      p({ name: 'up', last30: 12, before30: 5, qty: 12, sales: 1200, costOf: 600 }),
      p({ name: 'down', last30: 1, before30: 9, qty: 1, sales: 100, costOf: 90 }),
      p({ name: 'same', last30: 5, before30: 6, qty: 5, sales: 5000, costOf: 4900 }),
      p({ name: 'free', cost: 0, qty: 1, sales: 9000 }),
    ])
    expect(r.rising.map(x => x.name)).toEqual(['up'])
    expect(r.falling.map(x => x.name)).toEqual(['down'])
    expect(r.bySales.best[0].name).toBe('free')
    expect(r.byProfit.best.map(x => x.name)).toEqual(['up', 'same', 'down'])
    expect(r.byProfit.worst[0].name).toBe('down')
    expect(r.noCost).toMatchObject({ count: 1, sales: 9000 })
    expect(r.bySales.best[0].margin).toBeNull()
  })
})

test('through the server: real figures, owner limits, typed history, another shop sees none of it', async () => {
  const s = await newShop(),
    t = await newShop(),
    H = auth(s.token)
  const it = (
    await api()
      .post('/api/items')
      .set(H)
      .send({ name: 'Pen', category: 'Stationery', pricePaise: 10000, costPaise: 6000, initialStock: 10 })
      .expect(201)
  ).body.item
  await api()
    .post('/api/bills')
    .set(H)
    .send({ idempotencyKey: randomUUID(), payMode: 'cash', lines: [{ itemId: it.id, qty: 3 }] })
    .expect(201)
  await api()
    .put('/api/analysis/history')
    .set(H)
    .send({
      months: [
        { month: '2020-05', sales: 100, expenses: 5 },
        { month: '2020-06', sales: 0, expenses: 0 },
      ],
    })
    .expect(200)
  const o = (await api().get('/api/analysis/overall').set(H).expect(200)).body
  expect(o.pairs.map((p: { now: object }) => p.now)).toEqual(
    Array(3).fill({ sales: 30000, revenue: 30000, bills: 1, profit: 12000, expenses: 0, round: 0, byHand: false }),
  )
  expect(o.stock).toEqual({ now: 42000, start: 0 })
  expect(o.hand).toHaveLength(1)
  await api().put('/api/analysis/settings').set(H).send({ deadDays: 45, slowDays: 60 }).expect(200)
  const p = (await api().get('/api/analysis/products').set(H).expect(200)).body
  expect(p).toMatchObject({
    limits: { deadDays: 45 },
    total: { sales: 30000, profit: 12000, qty: 3 },
    categories: [{ category: 'Stationery', qty: 3 }],
  })
  const other = (await api().get('/api/analysis/products').set(auth(t.token)).expect(200)).body
  expect(other.total.products).toBe(0)
  expect((await api().get('/api/analysis/overall').set(auth(t.token))).body.hand).toEqual([])
})

describe('business assistant', () => {
  const x = { sales: 0, bills: 0, expenses: 0, revenue: 0, profit: 0 }
  const facts: AdviceFacts = {
    now: { ...x, sales: 80000, bills: 8, expenses: 30000 },
    then: { ...x, sales: 100000, bills: 10, expenses: 10000 },
    categories: [{ name: 'Pens', now: 1000, then: 21000 }],
    heads: [{ name: 'Rent', now: 25000, then: 5000 }],
    belowCost: { count: 0, loss: 0 },
    dead: { count: 2, stuck: 90000 },
    slow: { count: 0, stuck: 0 },
    overdue: { customers: 1, amount: 50000 },
    noCost: { count: 0, sales: 0 },
    running: { count: 1, name: 'Pen', monthly: 5000 },
  }
  test('ranked by money, with the reason found and the top three to do', () => {
    expect(advise(facts, 'en').map(a => a.id)).toEqual(['dead', 'udhaar', 'expense_up', 'category_down', 'reorder'])
    expect(answer(facts, 'why_sales', 'en').say).toContain('number of bills fell, from 10 to 8')
    expect(answer(facts, 'why_costs', 'en').say).toContain('Rent ₹200')
    expect(answer(facts, 'focus', 'hinglish').actions).toHaveLength(3)
    expect(advise(facts, 'en').find(a => a.id === 'reorder')!.text).toBe('Pen runs out within 15 days. It earns about ₹50 a month.')
    expect(JSON.stringify(totalsOnly(facts))).not.toMatch(/Pen|Rent/)
  })
  test('through the server, and only the owner lets totals go outside', async () => {
    const s = await newShop(),
      H = auth(s.token)
    const r = (await api().get('/api/advice?topic=focus&lang=hi').set(H).expect(200)).body
    expect(r).toMatchObject({ share: false, canExplain: false, health: { score: null } })
    expect(r.answer.say).toBeTruthy()
    await api().post('/api/advice/explain').set(H).send({ topic: 'focus' }).expect(403)
    await api().put('/api/advice/share').set(H).send({ share: true }).expect(200)
  })
  test('a question in any language is answered; mobile numbers do not leave', async () => {
    const s = await newShop(),
      H = auth(s.token),
      ask = () => api().post('/api/advice/ask').set(H).send({ question: 'என் விற்பனை? 98765 43210, ९८७६५४३२१०' })
    await ask().expect(403)
    await api().put('/api/advice/share').set(H).send({ share: true }).expect(200)
    const key = config.ai.groqKey,
      sent: string[] = []
    try {
      config.ai.groqKey = 'k'
      vi.stubGlobal('fetch', async (_: string, init: { body: string }) => {
        sent.push(init.body)
        return new Response(JSON.stringify({ choices: [{ message: { content: '{"say":"பதில்"}' } }] }))
      })
      expect((await ask().expect(200)).body.text).toBe('பதில்')
    } finally {
      config.ai.groqKey = key
      vi.unstubAllGlobals()
    }
    expect(sent[0]).toContain('same language')
    expect(sent[0]).toContain('[number], [number]')
    expect(sent[0]).not.toMatch(/98765|९८७६५/)
  })
})

test('edge cases: impossible dates, repeated months and advances larger than late udhaar', async () => {
  const s = await newShop(),
    H = auth(s.token)
  await api().get('/api/export/bills.csv?from=2026-02-30&to=2026-03-01').set(H).expect(400)
  await api()
    .put('/api/analysis/history')
    .set(H)
    .send({
      months: [
        { month: '2026-01', sales: 100, expenses: 0 },
        { month: '2026-01', sales: 200, expenses: 0 },
      ],
    })
    .expect(400)
  const x = { now: 0, then: 0 },
    part = health({
      sales: x,
      revenue: 0,
      profit: 0,
      expenses: 0,
      customers: { before: 0, back: 0 },
      money: { in: 100, out: 0 },
      udhaar: { open: 0, overdue: 500 },
      stock: { value: 0, idle: 0 },
      staff: { days: 0, present: 0 },
    }).parts.find(p => p.key === 'udhaar')!
  expect(part).toMatchObject({ score: 0, why: '100% of pending udhaar is past its date' })
})
