import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { randomUUID } from 'node:crypto'
import knexLib from 'knex'
import kf from '../knexfile'
import { sys } from '../src/db'
import { createBackup, readBackup, restoreBackup } from '../src/backup'
import { adjustmentEntries, balances, profitAndLoss, tidy, type Adjustment } from '../src/books'
import { bankDate, parseBankCsv, suggest } from '../src/bank'
import { setOff } from '../src/gst'
import { health } from '../src/health'
import { api, auth, closeDb, newShop, resetDb, type Shop } from './helpers'
beforeAll(resetDb)
afterAll(closeDb)

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())
const get = async (s: Shop, url: string) => (await api().get(url).set(auth(s.token)).expect(200)).body
const post = async (s: Shop, url: string, body: object, code = 201) =>
  (await api().post(url).set(auth(s.token)).send(body).expect(code)).body
const row = (p: { rows: { key: string; amount: number }[] }, key: string) => p.rows.find(r => r.key === key)?.amount ?? 0

describe('arithmetic', () => {
  test('a journal entry must balance', () => {
    expect(() =>
      tidy([
        { account: '1000', amount: 1 },
        { account: '4000', amount: -2 },
      ]),
    ).toThrow(/not equal/)
    expect(
      tidy([
        { account: '1000', amount: 5 },
        { account: '4000', amount: -5 },
        { account: '4030', amount: 0 },
      ]),
    ).toHaveLength(2)
  })
  test('monthly parts add up exactly and appear only when their month comes; an unpaid expense is taken back next month', () => {
    const a = (x: Partial<Adjustment>): Adjustment => ({
      id: 1,
      kind: 'prepaid',
      day: '2026-01-15',
      amount: 100000,
      account: 'exp:1',
      mode: null,
      months: 3,
      note: '',
      lines: null,
      branch_id: null,
      ...x,
    })
    expect(adjustmentEntries(a({}), '2026-01-31')).toHaveLength(2)
    const all = adjustmentEntries(a({}), '2027-01-01')
    expect(all.slice(1).map(e => [e.day, e.lines[0].amount])).toEqual([
      ['2026-01-15', 33333],
      ['2026-02-01', 33333],
      ['2026-03-01', 33334],
    ])
    expect(balances(all, null, '2027-01-01')).toEqual({ 'exp:1': 0, '1300': 0 }) // the payment itself is the expense entry; this only spreads it
    const acc = adjustmentEntries(a({ kind: 'accrued', months: null }), '2026-02-01')
    expect(balances(acc, null, '2026-01-31')).toEqual({ 'exp:1': 100000, '2200': -100000 })
    expect(balances(acc, null, '2026-02-01')).toEqual({ 'exp:1': 0, '2200': 0 })
  })
  test('the profit and loss account, step by step', () => {
    const period = {
      '4000': -100000,
      '4010': 5000,
      '4020': 3000,
      '5000': 60000,
      '5010': -2000,
      '5100': -8000,
      '1200': 8000,
      'exp:1': 4000,
      'exp:2': 9000,
      '6100': 1000,
      'exp:3': 700,
      '4200': -300,
      '6900': 2000,
    }
    const p = profitAndLoss({ '1200': 12000 }, period, [
      { id: 1, name: 'Labour', kind: 'direct' },
      { id: 2, name: 'Rent', kind: 'operating' },
      { id: 3, name: 'Loan interest', kind: 'interest' },
    ])
    expect([p.revenue, p.cogs, p.gross, p.ebitda, p.ebit, p.pbt, p.pat]).toEqual([92000, 54000, 38000, 29000, 28000, 27600, 25600])
    expect([p.opening, p.closing]).toEqual([12000, 20000])
  })
  test('input tax credit is used in the lawful order', () => {
    expect(setOff({ cgst: 100, sgst: 100, igst: 0 }, { cgst: 30, sgst: 150, igst: 80 })).toMatchObject({
      pay: { cgst: 0, sgst: 0, igst: 0 },
      carry: { cgst: 10, sgst: 50, igst: 0 },
    })
    expect(setOff({ cgst: 500, sgst: 500, igst: 0 }, { cgst: 200, sgst: 0, igst: 0 })).toMatchObject({ payTotal: 800 })
    expect(setOff({ cgst: -50, sgst: -50, igst: 0 }, { cgst: 0, sgst: 0, igst: 0 })).toMatchObject({ payTotal: 0, carryTotal: 100 })
  })
  test('bank statements: Indian dates, separate or signed amounts, and matching', () => {
    expect([bankDate('05/04/2026'), bankDate('5-Apr-26'), bankDate('2026-04-05 10:30'), bankDate('31/02/2026'), bankDate('total')]).toEqual(
      ['2026-04-05', '2026-04-05', '2026-04-05', null, null],
    )
    const lines = parseBankCsv(
      'Statement of account\nTxn Date,Narration,Chq/Ref No,Withdrawal Amt,Deposit Amt,Balance\n05/04/2026,"NEFT ACME, JAIPUR",N1,"1,180.00",,5000\n06/04/2026,UPI SETTLEMENT,,,300.50,5300\n,Closing balance,,,,5300\n',
    )!
    expect(lines).toEqual([
      { day: '2026-04-05', description: 'NEFT ACME, JAIPUR', reference: 'N1', amount: -118000 },
      { day: '2026-04-06', description: 'UPI SETTLEMENT', reference: null, amount: 30050 },
    ])
    expect(parseBankCsv('a,b\n1,2')).toBeNull()
    const got = suggest(
      lines.map((l, i) => ({ id: i + 1, ...l })),
      [
        { id: 10, day: '2026-04-04', narration: 'Paid to Acme', amount: -118000 },
        { id: 11, day: '2026-04-06', narration: 'Received', amount: 10050 },
        { id: 12, day: '2026-04-06', narration: 'Received', amount: 20000 },
      ],
    )
    expect(got).toEqual({ 1: [10], 2: [11, 12] })
  })
  test('the health score leaves out what there are no records for', () => {
    const none = {
      sales: { now: 0, then: 0 },
      revenue: 0,
      profit: 0,
      expenses: 0,
      customers: { before: 0, back: 0 },
      money: { in: 0, out: 0 },
      udhaar: { open: 0, overdue: 0 },
      stock: { value: 0, idle: 0 },
      staff: { days: 0, present: 0 },
    }
    expect(health(none).score).toBeNull()
    const h = health({
      ...none,
      sales: { now: 100, then: 100 },
      revenue: 10000,
      profit: 3000,
      expenses: 2000,
      stock: { value: 100, idle: 20 },
      money: { in: 100, out: 50 },
    })
    expect(Object.fromEntries(h.parts.map(p => [p.key, p.score]))).toEqual({
      growth: 60,
      profit: 80,
      customers: null,
      cash: 100,
      udhaar: 100,
      stock: 70,
      expenses: 70,
      team: null,
    })
    expect(h.score).toBe(80)
  })
})

describe("the books write themselves from the shop's records", () => {
  let s: Shop, item: { id: number }, sup: number, poId: number, billId: number
  const start = () => today().slice(0, 8) + '01'
  beforeAll(async () => {
    s = await newShop()
    const H = auth(s.token)
    await api().put('/api/shop').set(H).send({ gstMode: 'regular', gstin: '08AABCS1429B1Z5' }).expect(200)
    item = (await post(s, '/api/items', { name: 'Pen', pricePaise: 11800, costPaise: 6000, gstRate: 18, initialStock: 10 })).item
    sup = (await post(s, '/api/suppliers', { name: 'Acme' })).supplier.id
  })
  test('nothing before the accounts are set up; capital is what is left of what the shop has', async () => {
    await get(s, '/api/books')
    await api().get('/api/books/pnl').set(auth(s.token)).expect(409)
    await post(s, '/api/books/open', { startsOn: today().slice(0, 8) + '02' }, 400)
    // the stock made today is after the start date, so it counts as added in the period, not as opening stock
    await post(s, '/api/books/open', { startsOn: start(), cash: 500000, bank: 1000000, loans: 200000 })
    const bs = await get(s, `/api/books/balance-sheet`)
    expect(bs).toMatchObject({ equal: true, totalAssets: 1560000, totalOwed: 200000, checks: { stock: 0, customers: 0, suppliers: 0 } })
  })
  test('sale on udhaar, part return, purchase with GST, supplier payment, expense: every statement agrees', async () => {
    const po = (
      await post(s, '/api/purchases', {
        supplierId: sup,
        billDate: today(),
        gstType: 'extra',
        lines: [{ itemId: item.id, qty: 10, costPaise: 8000, gstRate: 18 }],
      })
    ).purchase
    poId = po.id
    const line = (await get(s, '/api/purchases')).purchases[0].lines[0]
    await post(
      s,
      `/api/purchases/${po.id}/receive`,
      { idempotencyKey: randomUUID(), lines: [{ lineId: line.id, qty: 10 }], paidPaise: 40000, mode: 'bank' },
      200,
    )
    // average cost is now (10×60 + 10×80) / 20 = ₹70
    const bill = (
      await post(s, '/api/bills', {
        idempotencyKey: randomUUID(),
        lines: [{ itemId: item.id, qty: 4 }],
        payMode: 'cash',
        amountPaidPaise: 20000,
        discountPaise: 1180,
        customerName: 'Ravi',
        customerMobile: '9812345670',
      })
    ).bill
    billId = bill.id
    const bl = (await get(s, `/api/bills/${bill.id}`)).lines[0]
    await post(s, `/api/bills/${bill.id}/return`, { lines: [{ lineId: bl.id, qty: 1 }], reason: 'faulty' })
    await post(s, '/api/expenses', { categoryName: 'Rent', title: 'Shop rent', amountPaise: 5000, spentOn: today(), mode: 'upi' })
    const p = await get(s, `/api/books/pnl?from=${start()}&to=${today()}`)
    // sales 4 × ₹100 = 400, discount 10, returned 1 of 4 ≈ 97.50
    expect(row(p, '4000')).toBe(40000)
    expect(row(p, '4020')).toBe(-1000)
    expect(row(p, '4010')).toBe(-9750)
    expect(p.revenue).toBe(29250)
    expect(p.cogs).toBe(3 * 7000) // three pens left the shop for good, at ₹70 each
    expect(p.gross).toBe(8250)
    expect(p.pat).toBe(p.gross - 5000 + row(p, '4030'))
    const tb = await get(s, '/api/books/trial-balance')
    expect(tb.equal).toBe(true)
    const bs = await get(s, '/api/books/balance-sheet')
    expect(bs.equal).toBe(true)
    expect(bs.checks).toEqual({ stock: 0, customers: 0, suppliers: 0 })
    const gst = await get(s, `/api/books/gst?from=${start()}&to=${today()}`)
    expect(gst.output).toEqual({ cgst: 2632, sgst: 2632, igst: 0 })
    expect(gst.itc).toEqual({ cgst: 7200, sgst: 7200, igst: 0 })
    expect(gst.result.payTotal).toBe(0)
    const led = await get(s, `/api/books/ledger/2000?from=${start()}&to=${today()}`)
    expect(led.closing).toBe(-54400) // ₹944 bought, ₹400 paid
    const j = await get(s, `/api/books/journal?from=${start()}&to=${today()}`)
    const sale = j.rows.find((x: { source: string }) => x.source === 'bill')
    const e = await get(s, `/api/books/entry/${sale.id}`)
    expect(e.billId).toBe(billId)
  })
  test('cancelling, editing and deleting are written as reversals; a written entry can never be altered', async () => {
    const b2 = (await post(s, '/api/bills', { idempotencyKey: randomUUID(), lines: [{ itemId: item.id, qty: 1 }], payMode: 'upi' })).bill
    const before = await get(s, `/api/books/pnl?from=${start()}&to=${today()}`)
    await post(s, `/api/bills/${b2.id}/cancel`, { reason: 'mistake' }, 200)
    const e = (await get(s, `/api/expenses?from=${start()}&to=${today()}`)).entries[0]
    await api()
      .put(`/api/expenses/${e.id}`)
      .set(auth(s.token))
      .send({ categoryName: 'Rent', title: 'Shop rent', amountPaise: 6000, spentOn: today() })
      .expect(200)
    let p = await get(s, `/api/books/pnl?from=${start()}&to=${today()}`)
    expect(p.revenue).toBe(before.revenue - 10000)
    expect(p.cogs).toBe(before.cogs - 7000)
    await api().delete(`/api/expenses/${e.id}`).set(auth(s.token)).expect(204)
    p = await get(s, `/api/books/pnl?from=${start()}&to=${today()}`)
    expect(p.rows.find((r: { label: string }) => r.label === 'Rent')).toBeUndefined()
    const pay = (await get(s, `/api/suppliers/${sup}/account`)).rows.find((r: { kind: string }) => r.kind === 'paid')
    await api().delete(`/api/suppliers/payments/${pay.id}`).set(auth(s.token)).expect(204)
    const bs = await get(s, '/api/books/balance-sheet')
    expect(bs.equal).toBe(true)
    expect(bs.checks).toEqual({ stock: 0, customers: 0, suppliers: 0 })
    const app = knexLib(kf)
    await app.transaction(async t => {
      await t.raw("select set_config('app.shop_id', ?, true)", [String(s.shopId)])
      await expect(t('journal_lines').update({ debit: 1 })).rejects.toThrow(/never changed/)
    })
    await app.transaction(async t => {
      await t.raw("select set_config('app.shop_id', ?, true)", [String(s.shopId)])
      await expect(t('journal_entries').del()).rejects.toThrow(/never changed/)
    })
    await app.destroy()
  })
  test('stock lost, stock moved, stock recounted: the books still agree with the stock', async () => {
    const br = (await post(s, '/api/branches', { name: 'Two' })).branch
    await post(s, '/api/branches/transfer', { from: null, to: br.id, lines: [{ itemId: item.id, qty: 3 }] })
    await post(s, `/api/items/${item.id}/adjust`, { change: -2, note: 'dropped', kind: 'damage' }, 200)
    await post(s, `/api/items/${item.id}/adjust`, { change: -1, note: 'taken home', kind: 'own_use' }, 200)
    await api()
      .put(`/api/items/${item.id}`)
      .set(auth(s.token))
      .send({ name: 'Pen', pricePaise: 11800, costPaise: 7500, gstRate: 18 })
      .expect(200)
    const bs = await get(s, '/api/books/balance-sheet')
    expect(bs.equal).toBe(true)
    expect(bs.checks.stock).toBe(0)
    const p = await get(s, `/api/books/pnl?from=${start()}&to=${today()}&by=branch`)
    expect(row(p, '5200')).toBe(-14000)
    expect(p.columns.map((c: { label: string }) => c.label)).toEqual(['Main shop', 'Two'])
    expect(p.columns.reduce((t: number, c: { pat: number }) => t + c.pat, 0)).toBe(p.pat)
  })
  test('adjustments, budgets, files and unusual spending', async () => {
    const rent = (await get(s, '/api/books')).heads.find((h: { name: string }) => h.name === 'Rent')
    await post(s, '/api/books/adjustments', { kind: 'accrued', day: today(), amountPaise: 3000, account: `exp:${rent.id}` })
    await post(
      s,
      '/api/books/adjustments',
      {
        kind: 'manual',
        day: today(),
        note: 'x',
        lines: [
          { account: '1000', amount: 5 },
          { account: '4200', amount: -4 },
        ],
      },
      400,
    )
    await post(
      s,
      '/api/books/adjustments',
      {
        kind: 'manual',
        day: today(),
        note: 'x',
        lines: [
          { account: '1200', amount: 5 },
          { account: '4200', amount: -5 },
        ],
      },
      400,
    )
    const a = (
      await post(s, '/api/books/adjustments', {
        kind: 'manual',
        day: today(),
        note: 'interest from bank',
        lines: [
          { account: '1010', amount: 700 },
          { account: '4200', amount: -700 },
        ],
      })
    ).adjustment
    expect(row(await get(s, `/api/books/pnl?from=${start()}&to=${today()}`), '4200')).toBe(700)
    await post(s, `/api/books/adjustments/${a.id}/cancel`, {}, 200)
    expect(row(await get(s, `/api/books/pnl?from=${start()}&to=${today()}`), '4200')).toBe(0)
    await api()
      .put('/api/books/budgets')
      .set(auth(s.token))
      .send({ budgets: [{ name: 'Rent', limit: 2000 }] })
      .expect(200)
    for (const title of ['Repair', 'Repair again'])
      await post(s, '/api/expenses', { categoryName: 'Maintenance', title, amountPaise: 90000, spentOn: today() })
    expect((await get(s, '/api/books/budgets')).rows.find((r: { name: string }) => r.name === 'Rent').limit).toBe(2000)
    await api()
      .put('/api/books/budgets')
      .set(auth(s.token))
      .send({ budgets: [{ name: 'plan:revenue', limit: 500000 }] })
      .expect(200)
    const withPlan = await get(s, '/api/books/budgets')
    expect(withPlan.plan).toEqual({ revenue: 500000 })
    expect(withPlan.rows.some((r: { name: string }) => r.name.startsWith('plan:'))).toBe(false)
    expect((await get(s, '/api/books/unusual')).rows.map((r: { kind: string }) => r.kind)).toContain('twice')
    const pack = await get(s, `/api/books/ca-pack?from=${start()}&to=${today()}`)
    expect(pack.tables.map((t: { key: string }) => t.key)).toEqual([
      'pnl',
      'balance',
      'trial',
      'gst_rate',
      'gst_hsn',
      'gst_buy',
      'gst_pay',
      'ledger',
      'journal',
    ])
    for (const url of [`/api/books/ca-pack.xlsx?from=${start()}&to=${today()}`, `/api/export/all.xlsx?from=${start()}&to=${today()}`]) {
      const r = await api()
        .get(url)
        .set(auth(s.token))
        .buffer(true)
        .parse((res, cb) => {
          const c: Buffer[] = []
          res.on('data', d => c.push(d))
          res.on('end', () => cb(null, Buffer.concat(c)))
        })
        .expect(200)
      expect((r.body as Buffer).subarray(0, 2).toString()).toBe('PK')
    }
  })
  test('the bank statement is matched only when the amounts agree', async () => {
    const d = today().split('-').reverse().join('/')
    const text = `Date,Narration,Debit,Credit\n${d},CHARGES,10.00,\n`
    expect(await post(s, '/api/books/bank/import', { text })).toEqual({ read: 1, added: 1 })
    expect(await post(s, '/api/books/bank/import', { text })).toEqual({ read: 1, added: 0 })
    const bank = await get(s, '/api/books/bank')
    expect(bank.open).toHaveLength(1)
    await post(s, '/api/books/bank/match', { matches: [{ lineId: bank.open[0].id, entryIds: [bank.book[0].id] }] }, 409)
    await post(s, `/api/books/bank/${bank.open[0].id}`, { status: 'ignored' }, 200)
  })
  test('another shop sees none of it', async () => {
    const t = await newShop()
    await api().get('/api/books/journal').set(auth(t.token)).expect(409)
    await post(t, '/api/books/open', { startsOn: start() })
    expect((await get(t, `/api/books/journal?from=${start()}&to=${today()}`)).rows).toEqual([])
    const mine = (await get(s, `/api/books/journal?from=${start()}&to=${today()}`)).rows[0]
    await api().get(`/api/books/entry/${mine.id}`).set(auth(t.token)).expect(404)
    expect((await get(t, '/api/books/bank')).open).toEqual([])
    expect((await get(t, '/api/books/budgets')).rows.every((r: { limit: number }) => r.limit === 0)).toBe(true)
  })
  test('a backup brings the books back as they were', async () => {
    const before = await get(s, '/api/books/trial-balance')
    const { json } = await readBackup((await createBackup(s.shopId, 'manual')).storage_key)
    await sys(k => restoreBackup(k, s.shopId, json))
    const after = await get(s, '/api/books/trial-balance')
    expect(after.rows).toEqual(before.rows)
    expect(after.equal).toBe(true)
    await post(s, '/api/bills', { idempotencyKey: randomUUID(), lines: [{ itemId: item.id, qty: 1 }], payMode: 'cash' })
    expect((await get(s, '/api/books/balance-sheet')).equal).toBe(true)
    void poId
  })
  test('closing a year: only when it is over, and nothing dated in it can change afterwards', async () => {
    const t = await newShop(),
      H = auth(t.token),
      y = Number(today().slice(0, 4)) - (today().slice(5, 7) < '04' ? 1 : 0)
    await post(t, '/api/books/open', { startsOn: `${y - 1}-04-01`, cash: 100000 })
    await post(t, '/api/books/close', { to: `${y + 1}-03-31` }, 409)
    await post(t, '/api/expenses', { categoryName: 'Rent', title: 'last year', amountPaise: 5000, spentOn: `${y}-03-01` })
    expect((await get(t, '/api/books/years')).years.map((x: { over: boolean }) => x.over)).toEqual([false, true])
    await post(t, '/api/books/close', { to: `${y}-03-31` })
    await post(t, '/api/expenses', { categoryName: 'Rent', title: 'too late', amountPaise: 1, spentOn: `${y}-03-02` }, 409)
    await api()
      .post('/api/books/open')
      .set(H)
      .send({ startsOn: `${y - 1}-04-01`, cash: 1 })
      .expect(409)
    expect((await get(t, '/api/books/years')).years[1]).toMatchObject({ closed: true, summary: { profit: -5000 } })
    await post(t, '/api/books/reopen', { to: `${y}-03-31` }, 200)
    await post(t, '/api/expenses', { categoryName: 'Rent', title: 'now fine', amountPaise: 1, spentOn: `${y}-03-02` })
  })
})
