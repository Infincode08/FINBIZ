import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { randomUUID } from 'node:crypto'
import knexLib from 'knex'
import kf from '../knexfile'
import { indicators, overall, products, type DayRow } from '../src/analysis'
import { answer, type AdviceFacts } from '../src/advise'
import { calcTotals, netPrice } from '../src/bill'
import { addDays, monthEnd, periodBefore, quarterStart, yearStart } from '../src/days'
import { compositionTax, payMonths, setOff } from '../src/gst'
import { returnMath } from '../src/returns'
import { api, auth, closeDb, newShop, resetDb, type Shop } from './helpers'
beforeAll(resetDb)
afterAll(closeDb)

// Every profit and tax figure of the app, worked out by hand here and compared with what the screens get.
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())
const m0 = () => today().slice(0, 8) + '01'
const get = async (s: Shop, url: string) => (await api().get(url).set(auth(s.token)).expect(200)).body
const post = async (s: Shop, url: string, body: object, code = 201) =>
  (await api().post(url).set(auth(s.token)).send(body).expect(code)).body
const row = (p: { rows: { key: string; amount: number }[] }, key: string) => p.rows.find(r => r.key === key)?.amount ?? 0
const owner = async (f: (k: ReturnType<typeof knexLib>) => PromiseLike<unknown>) => {
  const k = knexLib({ ...kf, connection: process.env.MIGRATION_DATABASE_URL })
  try {
    await f(k)
  } finally {
    await k.destroy()
  }
}

describe('arithmetic', () => {
  test('quarters and the period before', () => {
    expect(['2027-01-05', '2026-12-31', '2026-04-01', '2026-09-30'].map(quarterStart)).toEqual([
      '2027-01-01',
      '2026-10-01',
      '2026-04-01',
      '2026-07-01',
    ])
    expect(periodBefore('2026-11-01', '2026-11-30')).toEqual(['2026-10-01', '2026-10-31']) // a whole month against a whole month
    expect(periodBefore('2026-11-01', '2026-11-12')).toEqual(['2026-10-01', '2026-10-12'])
    expect(periodBefore('2026-04-01', '2027-03-31')).toEqual(['2025-04-01', '2026-03-31'])
    expect(periodBefore('2026-11-10', '2026-11-12')).toEqual(['2026-11-07', '2026-11-09'])
  })
  test('CGST and SGST are always the same, on a bill and on what comes back', () => {
    for (const inclusive of [true, false])
      for (const gst of [5, 12, 18, 28])
        for (let price = 9990; price < 10030; price++) {
          const t = calcTotals([{ name: 'a', gst, qty: 3, price, cost: 0 }], 0, 'regular', inclusive)
          expect(t.cgst).toBe(t.sgst)
          expect(t.taxable + t.cgst + t.sgst + t.roundOff).toBe(t.total)
          if (inclusive) expect(t.taxable + t.cgst + t.sgst).toBe(3 * price)
          expect(Math.abs(t.cgst - (t.taxable * gst) / 200)).toBeLessThanOrEqual(1)
          const line = { id: 1, qty: 3, returned_qty: 0, taxable_paise: t.lineTaxable[0], cost_paise: 0, gst_rate: gst },
            bill = { ...t, inter_state: false, returned: 0, amount_paid: t.total }
          const a = returnMath(bill, [line], [{ lineId: 1, qty: 1 }]),
            b = returnMath({ ...bill, returned: a.total }, [{ ...line, returned_qty: 1 }], [{ lineId: 1, qty: 2 }])
          expect(a.cgst).toBe(a.sgst)
          expect([a.cgst + b.cgst, a.sgst + b.sgst, a.taxable + b.taxable, a.total + b.total]).toEqual([t.cgst, t.sgst, t.taxable, t.total])
        }
    expect(netPrice(11800, 18, true)).toBe(10000)
    expect(netPrice(11800, 18, false)).toBe(11800)
  })
  test('input credit: the CBIC circular 98 example, no credit stranded, and months carry forward but never back', () => {
    expect(setOff({ igst: 1000, cgst: 300, sgst: 300 }, { igst: 1300, cgst: 200, sgst: 200 })).toMatchObject({
      payTotal: 0,
      carryTotal: 100,
    })
    // IGST credit of 100 must go to SGST, which has none of its own; CGST has enough
    expect(setOff({ igst: 0, cgst: 100, sgst: 100 }, { igst: 100, cgst: 100, sgst: 0 })).toMatchObject({ payTotal: 0, carryTotal: 0 })
    const t = (n: number) => ({ cgst: n, sgst: n, igst: 0 })
    expect(
      payMonths(
        [
          { output: t(50), input: t(80) },
          { output: t(100), input: t(0) },
        ],
        t(10),
      ),
    ).toMatchObject({ payTotal: 120, carryTotal: 0 })
    expect(
      payMonths(
        [
          { output: t(100), input: t(0) },
          { output: t(0), input: t(100) },
        ],
        t(0),
      ),
    ).toMatchObject({ payTotal: 200, carryTotal: 200 })
    expect(compositionTax(1000000)).toBe(10000)
  })
  test('a month typed in by hand has no known profit, bills or average', () => {
    const now: DayRow = { day: '2026-06-02', branch: null, sales: 1000, revenue: 1000, bills: 2, profit: 400, expenses: 100, round: 5 }
    const o = overall({
      today: '2026-06-10',
      rows: [now],
      hand: [{ month: '2026-05', sales: 3100, expenses: 310 }],
      yesterday: { sales: 0, revenue: 0, bills: 0, profit: 0, expenses: 0, round: 0 },
      branches: [],
    })
    const i = indicators(o.pairs[1])
    expect(i.now).toMatchObject({ net: 305, bills: 2, average: 500 })
    expect(i.then).toMatchObject({ sales: 1000, net: null, bills: null, average: null, expenseShare: null })
    const f = {
      now: o.pairs[1].now,
      then: o.pairs[1].then,
      categories: [],
      heads: [],
      belowCost: { count: 0, loss: 0 },
      dead: { count: 0, stuck: 0 },
      slow: { count: 0, stuck: 0 },
      overdue: { customers: 0, amount: 0 },
      noCost: { count: 0, sales: 0 },
      running: { count: 0, name: '', monthly: 0 },
    } as AdviceFacts
    expect(answer({ ...f, now: { ...f.now, sales: 1500 } }, 'why_sales', 'en').say).toBe(
      'Sales are ₹5 higher than in the same days last month.',
    )
  })
  test('a product that only came back in these dates still counts in the totals', () => {
    const p = {
      category: 'A',
      stock: 1,
      cost: 60,
      price: 100,
      gst: 0,
      created: '2026-01-01',
      active: true,
      last30: 0,
      before30: 0,
      lastSold: null,
    }
    expect(
      products(
        [
          { ...p, id: 1, name: 'a', qty: 2, sales: 200, costOf: 120 },
          { ...p, id: 2, name: 'b', qty: -1, sales: -100, costOf: -60 },
        ],
        { today: '2026-06-30', priceHasGst: false, branches: [] },
      ).total,
    ).toMatchObject({ sales: 100, profit: 40, qty: 1, products: 1 })
  })
})

test('Profit and loss, Reports, Analysis and Home give one and the same profit', async () => {
  const s = await newShop(),
    item = (await post(s, '/api/items', { name: 'Pen', pricePaise: 10040, costPaise: 6000, initialStock: 50 })).item
  await post(s, '/api/books/open', { startsOn: m0(), cash: 0, bank: 0 })
  const bill = (qty: number, more = {}) =>
    post(s, '/api/bills', { idempotencyKey: randomUUID(), payMode: 'cash', lines: [{ itemId: item.id, qty }], ...more })
  await bill(4) // ₹401.60, rounded up to ₹402
  const spend = (categoryName: string, amountPaise: number) =>
    post(s, '/api/expenses', { categoryName, title: categoryName, amountPaise, spentOn: today(), mode: 'cash' })
  await spend('Packaging', 1000)
  await spend('Rent', 3000)
  await post(s, `/api/items/${item.id}/adjust`, { change: -1, note: 'broken', kind: 'damage' }, 200)
  await post(s, `/api/items/${item.id}/adjust`, { change: -1, note: 'home', kind: 'own_use' }, 200) // the owner's drawing, not a cost
  const x = (await bill(1)).bill
  await post(s, `/api/bills/${x.id}/cancel`, { reason: 'mistake' }, 200)
  const p = await get(s, `/api/books/pnl?from=${m0()}&to=${today()}`),
    r = await get(s, `/api/reports?from=${m0()}&to=${today()}`),
    o = (await get(s, '/api/analysis/overall')).pairs[1].now,
    h = await get(s, '/api/dashboard')
  const gross = 40160 - 24000 - 1000 - 6000,
    net = gross - 3000 + 40
  expect([p.revenue, p.gross, p.pat]).toEqual([40160, gross, net])
  expect(r).toMatchObject({
    revenue: 40160,
    costOfGoods: 24000,
    directExpenses: 1000,
    stockLoss: 6000,
    grossProfit: gross,
    expenses: 3000,
    badDebts: 0,
    roundOff: 40,
    netProfit: net,
    bills: 1,
  })
  expect(o).toMatchObject({ revenue: 40160, profit: gross, expenses: 3000, round: 40, bills: 1 })
  expect(h.today.profit).toBe(gross)
  // udhaar given up is a cost of the day it is given up
  const due = (await bill(1, { amountPaidPaise: 0, customerName: 'Ravi', customerMobile: '9812345671' })).bill
  await owner(async k => {
    await k('payments').insert({
      shop_id: s.shopId,
      customer_id: due.customer_id,
      bill_id: due.id,
      amount: due.total,
      mode: 'other',
      kind: 'writeoff',
    })
  })
  const p2 = await get(s, `/api/books/pnl?from=${m0()}&to=${today()}`),
    r2 = await get(s, `/api/reports?from=${m0()}&to=${today()}`)
  expect(r2.badDebts).toBe(due.total)
  expect(r2.netProfit).toBe(p2.pat)
  expect(p2.pat).toBe(net + 4040 - 40 - due.total)
})

test('a bill cancelled on a later day is a minus on that day, in every screen', async () => {
  const s = await newShop(),
    item = (await post(s, '/api/items', { name: 'Pen', pricePaise: 10000, costPaise: 6000, initialStock: 5 })).item,
    y = addDays(today(), -1)
  const b = (await post(s, '/api/bills', { idempotencyKey: randomUUID(), payMode: 'cash', lines: [{ itemId: item.id, qty: 1 }] })).bill
  await owner(k =>
    k('bills')
      .where({ id: b.id })
      .update({ created_at: k.raw("created_at - interval '1 day'") }),
  )
  await post(s, `/api/bills/${b.id}/cancel`, { reason: 'mistake' }, 200)
  expect(await get(s, `/api/reports?from=${y}&to=${y}`)).toMatchObject({ revenue: 10000, grossProfit: 4000, bills: 0 })
  expect(await get(s, `/api/reports?from=${today()}&to=${today()}`)).toMatchObject({ revenue: -10000, grossProfit: -4000, bills: 0 })
  expect((await get(s, `/api/analysis/products?from=${y}&to=${today()}`)).total).toMatchObject({ sales: 0, profit: 0, qty: 0 })
})

test('the stock a shop starts with is not profit, and a stretch from before the accounts is not compared', async () => {
  const s = await newShop(),
    y0 = yearStart(today()),
    start = m0()
  const item = (await post(s, '/api/items', { name: 'Pen', pricePaise: 10000, costPaise: 6000, initialStock: 100 })).item
  await owner(k =>
    k('stock_movements')
      .where({ shop_id: s.shopId })
      .update({ created_at: k.raw("?::date - interval '2 days'", [start]) }),
  )
  await post(s, '/api/books/open', { startsOn: start, cash: 500000, bank: 0 })
  await post(s, '/api/bills', { idempotencyKey: randomUUID(), payMode: 'cash', lines: [{ itemId: item.id, qty: 1 }] })
  for (const from of [start, y0, '2020-04-01']) {
    const p = await get(s, `/api/books/pnl?from=${from}&to=${today()}&by=year`)
    expect([p.opening, p.closing, p.cogs, p.pat]).toEqual([600000, 594000, 6000, 4000])
    expect(p.columns.at(-1).pat).toBe(4000)
    expect(p.previous).toBeNull()
  }
})

test('goods bought at a price after the first pieces had none: the old pieces are capital, not profit; a return comes back at its own cost', async () => {
  const s = await newShop(),
    item = (await post(s, '/api/items', { name: 'Pen', pricePaise: 20000, initialStock: 10 })).item,
    sup = (await post(s, '/api/suppliers', { name: 'Acme' })).supplier.id
  await post(s, '/api/books/open', { startsOn: m0(), cash: 0, bank: 0 })
  const buy = async (qty: number, costPaise: number) => {
    const po = (await post(s, '/api/purchases', { supplierId: sup, billDate: today(), lines: [{ itemId: item.id, qty, costPaise }] }))
        .purchase,
      l = (await get(s, '/api/purchases')).purchases.find((x: { id: number }) => x.id === po.id).lines[0]
    await post(s, `/api/purchases/${po.id}/receive`, { idempotencyKey: randomUUID(), lines: [{ lineId: l.id, qty }] }, 200)
  }
  await buy(10, 10000)
  const pnl = () => get(s, `/api/books/pnl?from=${m0()}&to=${today()}`)
  expect([(await pnl()).cogs, (await pnl()).closing]).toEqual([0, 200000])
  const b = (await post(s, '/api/bills', { idempotencyKey: randomUUID(), payMode: 'cash', lines: [{ itemId: item.id, qty: 5 }] })).bill
  await buy(15, 16000) // the average is now ₹130
  const line = (await get(s, `/api/bills/${b.id}`)).lines[0]
  await post(s, `/api/bills/${b.id}/return`, { lines: [{ lineId: line.id, qty: 5 }], reason: 'faulty' })
  expect(Math.abs((await pnl()).cogs)).toBeLessThan(35) // 35 pieces, each valued to the paisa
  expect((await get(s, `/api/reports?from=${m0()}&to=${today()}`)).costOfGoods).toBe(0)
  expect((await get(s, '/api/books/balance-sheet')).checks).toEqual({ stock: 0, customers: 0, suppliers: 0 })
})

test('GST: margin without the tax in the price, credit from earlier months, credit to give back, composition', async () => {
  const s = await newShop(),
    H = auth(s.token)
  await api().put('/api/shop').set(H).send({ gstMode: 'regular', gstin: '08AABCS1429B1Z5' }).expect(200)
  const item = (await post(s, '/api/items', { name: 'Pen', pricePaise: 11800, costPaise: 9000, gstRate: 18, initialStock: 10 })).item
  expect(item).toMatchObject({ profit_paise: 1000, margin_pct: 10 }) // ₹100 is the shop's part of ₹118
  await post(s, '/api/bills', { idempotencyKey: randomUUID(), payMode: 'cash', lines: [{ itemId: item.id, qty: 1 }] })
  const gst = () => get(s, `/api/books/gst?from=${m0()}&to=${today()}`)
  expect(await gst()).toMatchObject({ result: { payTotal: 1800 }, brought: { cgst: 0, sgst: 0, igst: 0 }, giveBack: 0, composition: 0 })
  await post(s, '/api/books/open', { startsOn: m0(), cash: 0, bank: 0, gstCredit: 1000 })
  await post(s, `/api/items/${item.id}/adjust`, { change: -1, note: 'stolen', kind: 'theft' }, 200)
  expect(await gst()).toMatchObject({
    result: { payTotal: 800, carryTotal: 0 },
    brought: { cgst: 500, sgst: 500, igst: 0 },
    giveBack: 1620,
  })
  const next = monthEnd(today().slice(0, 7)),
    later = await get(s, `/api/books/gst?from=${addDays(next, 1)}&to=${addDays(next, 2)}`)
  expect(later.brought).toEqual({ cgst: 0, sgst: 0, igst: 0 })
  await api().put('/api/shop').set(H).send({ gstMode: 'composition', gstin: '08AABCS1429B1Z5' }).expect(200)
  expect(await gst()).toMatchObject({ mode: 'composition', composition: 100, giveBack: 0 })
})
