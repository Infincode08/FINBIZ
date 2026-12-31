import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { randomUUID } from 'node:crypto'
import { sys } from '../src/db'
import { createBackup, readBackup, restoreBackup } from '../src/backup'
import { lineTaxes, returnMath } from '../src/returns'
import { averageCost, lineMath } from '../src/purchase'
import { api, auth, closeDb, newShop, resetDb, type Shop } from './helpers'
beforeAll(resetDb)
afterAll(closeDb)

const GSTIN = '08AABCS1429B1Z5'
const mk = async (s: Shop, extra = {}) =>
  (
    await api()
      .post('/api/items')
      .set(auth(s.token))
      .send({ name: `Item ${randomUUID().slice(0, 5)}`, pricePaise: 10000, costPaise: 6000, initialStock: 10, ...extra })
      .expect(201)
  ).body.item
const stock = async (s: Shop, id: number, branch?: number) =>
  (
    await api()
      .get(`/api/items/${id}`)
      .set(auth(s.token))
      .set(branch ? { 'X-Branch': String(branch) } : {})
      .expect(200)
  ).body.item.stock
const bill = async (s: Shop, body: object, branch?: number) =>
  (
    await api()
      .post('/api/bills')
      .set(auth(s.token))
      .set(branch ? { 'X-Branch': String(branch) } : {})
      .send({ idempotencyKey: randomUUID(), payMode: 'cash', ...body })
      .expect(201)
  ).body.bill
const get = async (s: Shop, url: string) => (await api().get(url).set(auth(s.token)).expect(200)).body
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())

describe('arithmetic', () => {
  test('average cost: bought at two prices, missing cost, sold below zero', () => {
    expect(averageCost(4, 5500, 6, 6000)).toBe(5800)
    expect(averageCost(5, 0, 5, 700)).toBe(700)
    expect(averageCost(5, 700, 5, 0)).toBe(700)
    expect(averageCost(-3, 500, 5, 900)).toBe(900)
  })
  test('purchase GST: on top, inside the price, claimed back or part of the cost', () => {
    expect(lineMath(10, 10000, 18, 'extra', true)).toEqual({ taxable: 100000, tax: 18000, total: 118000, unit: 10000 })
    expect(lineMath(10, 11800, 18, 'included', true)).toEqual({ taxable: 100000, tax: 18000, total: 118000, unit: 10000 })
    expect(lineMath(10, 10000, 18, 'extra', false).unit).toBe(11800)
    expect(lineMath(3, 999, 18, 'none', true)).toEqual({ taxable: 2997, tax: 0, total: 2997, unit: 999 })
  })
  test('returning a bill piece by piece gives back exactly the bill, to the paisa', () => {
    const b = { total: 100000, taxable: 84700, cgst: 7623, sgst: 7624, igst: 0, inter_state: false, returned: 0, amount_paid: 100000 }
    const lines = [
      { id: 1, qty: 3, returned_qty: 0, taxable_paise: 50000, cost_paise: 9000, gst_rate: 18 },
      { id: 2, qty: 7, returned_qty: 0, taxable_paise: 34700, cost_paise: 2000, gst_rate: 18 },
    ]
    expect(lineTaxes(b, lines).reduce((x, y) => x + y)).toBe(15247)
    const sum = { taxable: 0, cgst: 0, sgst: 0, total: 0, refund: 0 }
    for (const id of [1, 2, 1, 2, 2, 1, 2, 2, 2, 2]) {
      const r = returnMath(b, lines, [{ lineId: id, qty: 1 }])
      lines.find(l => l.id === id)!.returned_qty++
      b.returned += r.total
      b.amount_paid -= r.refund
      for (const k of Object.keys(sum) as (keyof typeof sum)[]) sum[k] += r[k]
      expect(r.taxable + r.cgst + r.sgst + r.roundOff).toBe(r.total)
    }
    expect(sum).toEqual({ taxable: 84700, cgst: 7623, sgst: 7624, total: 100000, refund: 100000 })
  })
})

describe('part returns of a bill', () => {
  test('stock comes back, the refund is recorded, reports and profit go down, the bill itself stays', async () => {
    const s = await newShop(),
      H = auth(s.token),
      it = await mk(s)
    const b = await bill(s, { lines: [{ itemId: it.id, qty: 3 }] })
    const line = (await get(s, `/api/bills/${b.id}`)).lines[0]
    await api()
      .post(`/api/bills/${b.id}/return`)
      .set(H)
      .send({ lines: [{ lineId: line.id, qty: 4 }], reason: 'damaged' })
      .expect(409)
    const r = (
      await api()
        .post(`/api/bills/${b.id}/return`)
        .set(H)
        .send({ lines: [{ lineId: line.id, qty: 1 }], reason: 'damaged', mode: 'upi' })
        .expect(201)
    ).body
    expect(r.return).toMatchObject({ note_no: expect.stringMatching(/^CN.*0001$/), total: 10000, refund: 10000, off_udhaar: 0 })
    expect(r.bill).toMatchObject({ total: 30000, returned: 10000, amount_paid: 20000, payment_status: 'paid' })
    expect(await stock(s, it.id)).toBe(8)
    expect(await get(s, `/api/reports?from=${today()}&to=${today()}`)).toMatchObject({ revenue: 20000, grossProfit: 8000, returns: 10000 })
    await api().post(`/api/bills/${b.id}/cancel`).set(H).send({ reason: 'mistake' }).expect(409)
  })
  test('an unpaid bill: the udhaar goes down first, only the rest is refunded', async () => {
    const s = await newShop(),
      H = auth(s.token),
      it = await mk(s)
    const b = await bill(s, {
      lines: [{ itemId: it.id, qty: 3 }],
      amountPaidPaise: 15000,
      customerMobile: '9812345670',
      customerName: 'Ravi',
    })
    const line = (await get(s, `/api/bills/${b.id}`)).lines[0]
    const r = (
      await api()
        .post(`/api/bills/${b.id}/return`)
        .set(H)
        .send({ lines: [{ lineId: line.id, qty: 2 }], reason: 'not needed', restock: false })
        .expect(201)
    ).body
    expect(r.return).toMatchObject({ off_udhaar: 15000, refund: 5000 })
    expect(r.bill).toMatchObject({ returned: 20000, amount_paid: 10000, payment_status: 'paid' })
    expect(await stock(s, it.id)).toBe(7) // thrown away, not put back
    expect((await get(s, '/api/customers')).customers[0].balance).toBe(0)
    expect(await get(s, `/api/reports?from=${today()}&to=${today()}`)).toMatchObject({ revenue: 10000, grossProfit: -8000 }) // the two thrown away are a loss
  })
})

describe('purchases', () => {
  test('GST on top is claimed by a GST shop: cost stays without it, the supplier is owed with it; returns and payments keep the balance right', async () => {
    const s = await newShop(),
      H = auth(s.token)
    await api().put('/api/shop').set(H).send({ gstMode: 'regular', gstin: GSTIN }).expect(200)
    const it = await mk(s, { initialStock: 0, costPaise: 0, gstRate: 18 })
    const sup = (await api().post('/api/suppliers').set(H).send({ name: 'Acme' }).expect(201)).body.supplier
    const po = (
      await api()
        .post('/api/purchases')
        .set(H)
        .send({
          supplierId: sup.id,
          billDate: today(),
          gstType: 'extra',
          lines: [{ itemId: it.id, qty: 10, costPaise: 10000, gstRate: 18 }],
        })
        .expect(201)
    ).body.purchase
    expect(po.total).toBe(118000)
    const line = (await get(s, '/api/purchases')).purchases[0].lines[0]
    await api()
      .post(`/api/purchases/${po.id}/receive`)
      .set(H)
      .send({ idempotencyKey: randomUUID(), lines: [{ lineId: line.id, qty: 10 }], paidPaise: 18000, mode: 'upi' })
      .expect(200)
    expect((await get(s, `/api/items/${it.id}`)).item).toMatchObject({ stock: 10, cost_paise: 10000 })
    expect((await get(s, '/api/suppliers')).suppliers[0].owed).toBe(100000)
    await api()
      .post(`/api/purchases/${po.id}/return`)
      .set(H)
      .send({ lines: [{ lineId: line.id, qty: 11 }] })
      .expect(409)
    await api()
      .post(`/api/purchases/${po.id}/return`)
      .set(H)
      .send({ lines: [{ lineId: line.id, qty: 1 }], note: 'broken' })
      .expect(201)
    expect(await stock(s, it.id)).toBe(9)
    expect((await get(s, '/api/suppliers')).suppliers[0].owed).toBe(88200)
    expect(
      (await api().post(`/api/suppliers/${sup.id}/pay`).set(H).send({ amountPaise: 90000, mode: 'bank', reference: 'NEFT1' }).expect(201))
        .body.advance,
    ).toBe(1800)
    const acc = await get(s, `/api/suppliers/${sup.id}/account`)
    expect(acc.owed).toBe(-1800)
    expect(acc.rows).toHaveLength(5)
    const last = acc.rows.find((r: { amount: number; kind: string }) => r.kind === 'paid' && r.amount === 88200)
    await api().delete(`/api/suppliers/payments/${last.id}`).set(H).expect(204)
    expect((await get(s, `/api/suppliers/${sup.id}/account`)).owed).toBe(86400)
    expect((await get(s, '/api/suppliers')).suppliers[0].owed).toBe(86400)
    expect((await get(s, '/api/history')).rows.map((r: { action: string }) => r.action)).toEqual(
      expect.arrayContaining(['purchase.return', 'supplier_payment.delete']),
    )
  })
})

describe('branches', () => {
  test('each branch sells its own stock; transfers, tied staff and totals', async () => {
    const s = await newShop(),
      H = auth(s.token),
      it = await mk(s)
    const br = (await api().post('/api/branches').set(H).send({ name: 'Mansarovar' }).expect(201)).body.branch
    await api().post('/api/branches').set(H).send({ name: 'mansarovar' }).expect(409)
    await api()
      .post('/api/bills')
      .set(H)
      .set('X-Branch', String(br.id))
      .send({ idempotencyKey: randomUUID(), payMode: 'cash', lines: [{ itemId: it.id, qty: 1 }] })
      .expect(409) // nothing there yet
    await api()
      .post('/api/branches/transfer')
      .set(H)
      .send({ from: null, to: br.id, lines: [{ itemId: it.id, qty: 11 }] })
      .expect(409)
    await api()
      .post('/api/branches/transfer')
      .set(H)
      .send({ from: null, to: br.id, lines: [{ itemId: it.id, qty: 4 }] })
      .expect(201)
    expect([await stock(s, it.id), await stock(s, it.id, br.id)]).toEqual([6, 4])
    await bill(s, { lines: [{ itemId: it.id, qty: 3 }] }, br.id)
    await bill(s, { lines: [{ itemId: it.id, qty: 1 }] })
    expect([await stock(s, it.id), await stock(s, it.id, br.id)]).toEqual([5, 1])
    expect((await get(s, `/api/bills?branch=${br.id}`)).summary.total).toBe(30000)
    expect((await get(s, '/api/bills?branch=main')).summary.total).toBe(10000)
    expect((await get(s, '/api/bills')).summary.total).toBe(40000)
    expect((await get(s, `/api/items/${it.id}`)).branches.map((b: { qty: number }) => b.qty)).toEqual([5, 1])
    await api().put(`/api/branches/${br.id}`).set(H).send({ active: false }).expect(409)
    // the count is for the branch the phone is set to
    await api()
      .post(`/api/items/${it.id}/adjust`)
      .set(H)
      .set('X-Branch', String(br.id))
      .send({ change: -2, note: 'broken', kind: 'damage' })
      .expect(409)
    await api()
      .post(`/api/items/${it.id}/adjust`)
      .set(H)
      .set('X-Branch', String(br.id))
      .send({ change: -1, note: 'broken', kind: 'damage' })
      .expect(200)
    expect([await stock(s, it.id), await stock(s, it.id, br.id)]).toEqual([5, 0])
    await api().put(`/api/branches/${br.id}`).set(H).send({ active: false }).expect(200)
  })
  test("another shop's branch means nothing here", async () => {
    const a = await newShop(),
      b = await newShop(),
      it = await mk(b)
    const br = (await api().post('/api/branches').set(auth(a.token)).send({ name: 'A2' }).expect(201)).body.branch
    expect((await get(b, '/api/branches')).branches).toEqual([])
    await api().put(`/api/branches/${br.id}`).set(auth(b.token)).send({ name: 'x' }).expect(404)
    await api()
      .post('/api/branches/transfer')
      .set(auth(b.token))
      .send({ from: null, to: br.id, lines: [{ itemId: it.id, qty: 1 }] })
      .expect(400)
    await bill(b, { lines: [{ itemId: it.id, qty: 1 }] }, br.id) // an unknown branch falls back to the main shop
    expect((await get(b, '/api/bills?branch=main')).summary.count).toBe(1)
  })
})

describe('history and older backups', () => {
  test('edits and deletions of expenses and prices keep what was there before', async () => {
    const s = await newShop(),
      H = auth(s.token),
      it = await mk(s)
    const e = (
      await api()
        .post('/api/expenses')
        .set(H)
        .send({ categoryName: 'Labour', title: 'loading', amountPaise: 5000, spentOn: today() })
        .expect(201)
    ).body.expense
    await api()
      .put(`/api/expenses/${e.id}`)
      .set(H)
      .send({ categoryName: 'Labour', title: 'loading', amountPaise: 7000, spentOn: today() })
      .expect(200)
    await api().delete(`/api/expenses/${e.id}`).set(H).expect(204)
    await api().put(`/api/items/${it.id}`).set(H).send({ name: it.name, pricePaise: 10000, costPaise: 6500 }).expect(200)
    const { rows } = await get(s, '/api/history')
    expect(rows.map((r: { action: string }) => r.action)).toEqual(['item.update', 'expense.delete', 'expense.update'])
    expect(rows[2].meta).toMatchObject({ from: { amount: 5000 }, to: { amount: 7000 } })
    expect(rows[0].meta).toMatchObject({ from: { cost_paise: 6000 }, to: { cost_paise: 6500 } })
    expect((await get(s, '/api/expense-categories')).categories.find((c: { name: string }) => c.name === 'Labour').kind).toBe('direct')
    expect((await get(s, '/api/history?kind=item')).rows).toHaveLength(1)
  })
  test('backup and restore with branches; and a backup from before these records existed', async () => {
    const s = await newShop(),
      H = auth(s.token),
      it = await mk(s)
    const sup = (await api().post('/api/suppliers').set(H).send({ name: 'Acme' }).expect(201)).body.supplier
    const br = (await api().post('/api/branches').set(H).send({ name: 'Two' }).expect(201)).body.branch
    await api()
      .post('/api/branches/transfer')
      .set(H)
      .send({ from: null, to: br.id, lines: [{ itemId: it.id, qty: 4 }] })
      .expect(201)
    const po = (
      await api()
        .post('/api/purchases')
        .set(H)
        .send({ supplierId: sup.id, billDate: today(), lines: [{ itemId: it.id, qty: 2, costPaise: 9000 }] })
        .expect(201)
    ).body.purchase
    const line = (await get(s, '/api/purchases')).purchases[0].lines[0]
    await api()
      .post(`/api/purchases/${po.id}/receive`)
      .set(H)
      .send({ idempotencyKey: randomUUID(), lines: [{ lineId: line.id, qty: 2 }], paidPaise: 5000 })
      .expect(200)
    const { json } = await readBackup((await createBackup(s.shopId, 'manual')).storage_key)
    await sys(k => restoreBackup(k, s.shopId, json))
    expect([await stock(s, it.id), await stock(s, it.id, br.id)]).toEqual([8, 4])
    expect((await get(s, '/api/suppliers')).suppliers[0].owed).toBe(13000)
    // the same shop as an app of last month would have saved it
    for (const t of [
      'branches',
      'branch_stock',
      'supplier_payments',
      'bill_returns',
      'bill_return_lines',
      'purchase_returns',
      'monthly_history',
      'books',
      'journal_entries',
      'journal_lines',
      'adjustments',
      'bank_lines',
      'year_closings',
    ])
      delete json.data[t]
    const drop = (t: string, cols: string[]) => {
      for (const r of json.data[t]) for (const c of [...cols, 'branch_id']) delete r[c]
    }
    drop('purchases', ['gst_type', 'inter_state', 'received_total', 'returned'])
    drop('purchase_receipts', ['received_on', 'taxable', 'cgst', 'sgst', 'igst', 'total', 'itc'])
    drop('stock_movements', ['value'])
    drop('purchase_lines', ['gst_rate', 'returned_qty'])
    await sys(k => restoreBackup(k, s.shopId, json))
    expect((await get(s, '/api/suppliers')).suppliers[0].owed).toBe(13000)
    expect((await get(s, `/api/suppliers/${sup.id}/account`)).rows).toHaveLength(2)
  })
})
