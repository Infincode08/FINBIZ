import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { randomUUID } from 'node:crypto'
import { localDate } from '../src/util'
import { api, auth, closeDb, newShop, resetDb, type Shop } from './helpers'
beforeAll(resetDb)
afterAll(closeDb)

let S: Shop, H: { Authorization: string }
const item = (b: object) =>
  api()
    .post('/api/items')
    .set(H)
    .send({ pricePaise: 10000, costPaise: 6000, ...b })
const bill = (b: object, key = randomUUID()) =>
  api()
    .post('/api/bills')
    .set(H)
    .send({ idempotencyKey: key, payMode: 'cash', ...b })
const stock = async (id: number) => (await api().get(`/api/items/${id}`).set(H)).body.item.stock as number

beforeAll(async () => {
  S = await newShop()
  H = auth(S.token)
})

describe('inventory', () => {
  test('profit and margin are computed from cost and price; duplicate SKU/barcode refused; initial stock is a movement', async () => {
    const r = await item({ name: 'Rice 5kg', sku: 'RICE5', barcode: '8901', initialStock: 20, costPaise: 25000, pricePaise: 30000 }).expect(
      201,
    )
    expect(r.body.item.profit_paise).toBe(5000)
    expect(r.body.item.margin_pct).toBe(16.7)
    await item({ name: 'Other', sku: 'rice5' }).expect(409)
    await item({ name: 'Other', barcode: '8901' }).expect(409)
    await item({ name: 'bad', pricePaise: 0 }).expect(400)
    const d = await api().get(`/api/items/${r.body.item.id}`).set(H)
    expect(d.body.movements[0]).toMatchObject({ change: 20, reason: 'initial', stock_after: 20 })
    // client-supplied profit/margin are ignored
    const x = await item({ name: 'Fake', pricePaise: 10000, costPaise: 9000, profit_paise: 99999, margin_pct: 99 }).expect(201)
    expect(x.body.item.profit_paise).toBe(1000)
  })
  test('stock adjust needs a reason, never goes negative; delete with stock needs confirmation; search + low-stock filter', async () => {
    const it = (await item({ name: 'Adjustable', initialStock: 3, lowStockAt: 5 }).expect(201)).body.item
    await api().post(`/api/items/${it.id}/adjust`).set(H).send({ change: -5, note: 'oops' }).expect(409)
    await api().post(`/api/items/${it.id}/adjust`).set(H).send({ change: -1, note: '' }).expect(400)
    await api().post(`/api/items/${it.id}/adjust`).set(H).send({ change: -1, note: 'damaged' }).expect(200)
    expect((await api().get('/api/items?filter=low').set(H)).body.items.map((i: { id: number }) => i.id)).toContain(it.id)
    expect((await api().get('/api/items?q=adjust').set(H)).body.total).toBe(1)
    expect((await api().get('/api/items?q=%25').set(H)).body.total).toBe(0) // % is literal, not a wildcard
    await api().delete(`/api/items/${it.id}`).set(H).expect(409)
    await api().delete(`/api/items/${it.id}?confirm=with-stock`).set(H).expect(204)
  })
  test('QR lookup finds the product by QR payload, barcode or SKU; unknown and damaged codes get clear errors', async () => {
    const it = (await item({ name: 'Scanner item', sku: 'SCAN1', barcode: '5551234', initialStock: 2 }).expect(201)).body.item
    const q = (await api().get(`/api/qr/items/${it.id}`).set(H).expect(200)).body
    expect(q.payload).toMatch(/^INFQ1\|P[A-Z0-9]+\|Scanner item\|SCAN1\|100$/)
    expect(q.svg).toContain('<svg')
    expect(q.payload.split('|')).toHaveLength(5) // reference + label info only
    for (const code of [q.payload, it.qr_code, '5551234', 'scan1'])
      expect(
        (
          await api()
            .get(`/api/items/lookup/${encodeURIComponent(code)}`)
            .set(H)
            .expect(200)
        ).body.item.id,
      ).toBe(it.id)
    expect((await api().get('/api/items/lookup/NOPE-999').set(H).expect(404)).body.code).toBe('PRODUCT_NOT_FOUND')
    await api().get('/api/items/lookup/INFQ-broken').set(H).expect(400)
    const labels = await api()
      .post('/api/qr/labels')
      .set(H)
      .send({ itemIds: [it.id] })
      .expect(200)
    expect(labels.body.labels).toHaveLength(1)
  })
  test('CSV import: preview reports errors/duplicates, commit creates products + movements, re-import does not duplicate', async () => {
    const rows = [
      {
        name: 'CSV Pen',
        sku: 'PEN1',
        barcode: '1111',
        pricePaise: 1000,
        costPaise: 600,
        initialStock: 50,
        category: 'Stationery',
        supplierName: 'Acme',
      },
      { name: 'CSV Book', sku: 'BOOK1', pricePaise: 5000, costPaise: 3000, initialStock: 10 },
      { name: '', sku: 'BAD', pricePaise: 100 }, // missing name
      { name: 'No price', sku: 'NP', pricePaise: 0 },
      { name: 'Dup in file', sku: 'pen1', pricePaise: 100 },
    ]
    const prev = (await api().post('/api/items/import').set(H).send({ rows }).expect(200)).body
    expect(prev.summary).toMatchObject({ total: 5, new: 2, error: 3 })
    expect((await api().get('/api/items?q=CSV').set(H)).body.total).toBe(0) // preview saves nothing
    const done = (
      await api()
        .post('/api/items/import')
        .set(H)
        .send({ rows: rows.slice(0, 2), commit: true })
        .expect(201)
    ).body
    expect(done.summary.created).toBe(2)
    const pen = (await api().get('/api/items?q=PEN1').set(H)).body.items[0]
    expect(pen.stock).toBe(50)
    expect(pen.supplier_name).toBe('Acme')
    const again = (
      await api()
        .post('/api/items/import')
        .set(H)
        .send({ rows: rows.slice(0, 2), commit: true })
        .expect(201)
    ).body
    expect(again.summary.created).toBe(0)
    expect(again.summary.duplicate).toBe(2)
    expect((await api().get('/api/items?q=CSV').set(H)).body.total).toBe(2)
    expect((await api().get(`/api/items/${pen.id}`).set(H)).body.movements[0].reason).toBe('import')
    // imported items are immediately billable
    await bill({ lines: [{ itemId: pen.id, qty: 2 }] }).expect(201)
    expect(await stock(pen.id)).toBe(48)
  })
})

describe('billing', () => {
  test('totals, stock deduction, payment row, and a repeated idempotency key returns the same bill without a second deduction', async () => {
    const it = (await item({ name: 'Bill item', initialStock: 10 }).expect(201)).body.item
    const key = randomUUID()
    const a = await bill({ lines: [{ itemId: it.id, qty: 3 }] }, key).expect(201)
    expect(a.body.bill).toMatchObject({ total: 30000, amount_paid: 30000, payment_status: 'paid' })
    const b = await bill({ lines: [{ itemId: it.id, qty: 3 }] }, key).expect(200)
    expect(b.body.duplicate).toBe(true)
    expect(b.body.bill.id).toBe(a.body.bill.id)
    expect(await stock(it.id)).toBe(7)
    const d = (await api().get(`/api/bills/${a.body.bill.id}`).set(H)).body
    expect(d.payments).toHaveLength(1)
    expect(d.lines[0]).toMatchObject({ qty: 3, price_paise: 10000, cost_paise: 6000 })
  })
  test('insufficient and zero stock are refused; nothing changes', async () => {
    const it = (await item({ name: 'Scarce', initialStock: 2 }).expect(201)).body.item
    const r = await bill({ lines: [{ itemId: it.id, qty: 3 }] }).expect(409)
    expect(r.body).toMatchObject({ code: 'INSUFFICIENT_STOCK', available: 2 })
    const z = (await item({ name: 'Zero', initialStock: 0 }).expect(201)).body.item
    expect((await bill({ lines: [{ itemId: z.id, qty: 1 }] }).expect(409)).body.error).toMatch(/out of stock/)
    expect(await stock(it.id)).toBe(2)
  })
  test('20 simultaneous bills for the last 5 units: exactly 5 succeed, stock ends at 0, never negative', async () => {
    const it = (await item({ name: 'Race item', initialStock: 5 }).expect(201)).body.item
    const res = await Promise.all(Array.from({ length: 20 }, () => bill({ lines: [{ itemId: it.id, qty: 1 }] })))
    expect(res.filter(r => r.status === 201)).toHaveLength(5)
    expect(res.filter(r => r.status === 409)).toHaveLength(15)
    expect(await stock(it.id)).toBe(0)
    const nos = (await api().get('/api/bills?limit=200').set(H)).body.bills.map((b: { bill_no: string }) => b.bill_no)
    expect(new Set(nos).size).toBe(nos.length) // bill numbers never repeat
  })
  test('the same idempotency key sent 10 times at once creates exactly one bill', async () => {
    const it = (await item({ name: 'Dup race', initialStock: 50 }).expect(201)).body.item
    const key = randomUUID()
    const res = await Promise.all(Array.from({ length: 10 }, () => bill({ lines: [{ itemId: it.id, qty: 1 }] }, key)))
    expect(new Set(res.map(r => r.body.bill.id)).size).toBe(1)
    expect(await stock(it.id)).toBe(49)
  })
  test('line discount, invoice discount and custom items flow into totals; preview matches saved bill', async () => {
    const it = (await item({ name: 'Disc item', initialStock: 10, pricePaise: 20000, gstRate: 0 }).expect(201)).body.item
    const body = {
      lines: [
        { itemId: it.id, qty: 2, discountPaise: 1000 },
        { name: 'Gift wrap', qty: 1, pricePaise: 5000 },
      ],
      discountPaise: 2000,
    }
    const prev = (await api().post('/api/bills/preview').set(H).send(body).expect(200)).body.totals
    const saved = (await bill(body).expect(201)).body.bill
    expect(prev.total).toBe(saved.total)
    expect(saved.total).toBe(2 * 20000 - 1000 + 5000 - 2000) // 42000
    expect(saved.discount).toBe(3000)
  })
  test('discount above 10% and price edits are owner-only for cashiers (checked in role tests); owner may', async () => {
    const it = (await item({ name: 'Big disc', initialStock: 5 }).expect(201)).body.item
    await bill({ lines: [{ itemId: it.id, qty: 1 }], discountPaise: 5000 }).expect(201)
  })
  test('udhaar: partial payment, balance, ledger, FIFO allocation, overpayment refused, nothing becomes paid without a payment row', async () => {
    const it = (await item({ name: 'Credit item', initialStock: 20 }).expect(201)).body.item
    await bill({ lines: [{ itemId: it.id, qty: 1 }], payMode: 'cash', amountPaidPaise: 0 }).expect(400) // credit needs a customer
    const b1 = (
      await bill({
        lines: [{ itemId: it.id, qty: 5 }],
        amountPaidPaise: 20000,
        customerName: 'Ramu',
        customerMobile: '9876500001',
        dueDate: '2020-01-01',
      }).expect(201)
    ).body.bill
    expect(b1).toMatchObject({ total: 50000, amount_paid: 20000, payment_status: 'partial' })
    const b2 = (await bill({ lines: [{ itemId: it.id, qty: 2 }], amountPaidPaise: 0, customerMobile: '9876500001' }).expect(201)).body.bill
    expect(b2).toMatchObject({ payment_status: 'unpaid', pay_mode: 'udhaar' })
    const cust = (await api().get('/api/customers?segment=due').set(H)).body.customers.find(
      (c: { mobile: string }) => c.mobile === '9876500001',
    )
    expect(cust.balance).toBe(50000)
    expect((await api().get('/api/customers?segment=overdue').set(H)).body.customers.map((c: { id: number }) => c.id)).toContain(cust.id)
    await api().post(`/api/bills/${b1.id}/payments`).set(H).send({ amountPaise: 30001, mode: 'upi' }).expect(409)
    const pay = (await api().post(`/api/customers/${cust.id}/payments`).set(H).send({ amountPaise: 40000, mode: 'upi' }).expect(201)).body
    expect(pay.applied).toEqual([
      { billId: b1.id, amount: 30000 },
      { billId: b2.id, amount: 10000 },
    ])
    const after = (await api().get(`/api/customers/${cust.id}`).set(H)).body
    expect(after.customer.balance).toBe(10000)
    expect(after.bills.find((x: { id: number }) => x.id === b1.id).payment_status).toBe('paid')
    expect(after.bills.find((x: { id: number }) => x.id === b2.id)).toMatchObject({ payment_status: 'partial', amount_paid: 10000 })
    expect(after.ledger[0].balance).toBe(10000)
  })
  test('cancel returns stock, reverses khata, records a refund; second cancel refused', async () => {
    const it = (await item({ name: 'Cancel item', initialStock: 4 }).expect(201)).body.item
    const b = (
      await bill({ lines: [{ itemId: it.id, qty: 4 }], amountPaidPaise: 10000, customerName: 'Sita', customerMobile: '9876500002' }).expect(
        201,
      )
    ).body.bill
    expect(await stock(it.id)).toBe(0)
    await api().post(`/api/bills/${b.id}/payments`).set(H).send({ amountPaise: 5000, mode: 'upi' }).expect(201)
    await api().post(`/api/bills/${b.id}/cancel`).set(H).send({ reason: 'wrong' }).expect(200)
    await api().post(`/api/bills/${b.id}/cancel`).set(H).send({ reason: 'again' }).expect(409)
    expect(await stock(it.id)).toBe(4)
    const c = (await api().get('/api/customers?q=9876500002').set(H)).body.customers[0]
    expect(c.balance).toBe(0)
    const d = (await api().get(`/api/bills/${b.id}`).set(H)).body
    const net: Record<string, number> = {}
    for (const p of d.payments) net[p.mode] = (net[p.mode] ?? 0) + p.amount
    expect(net).toEqual({ cash: 0, upi: 0 }) // refunded the way it was paid
  })
  test('drafts survive: saved on the server, listed, updated in place, deleted only on request', async () => {
    const id = randomUUID()
    await api()
      .put(`/api/drafts/${id}`)
      .set(H)
      .send({ label: 'Ramesh', data: { customer: 'Ramesh', cart: [{ itemId: 1, qty: 2 }], coupon: 'X' } })
      .expect(200)
    await api()
      .put(`/api/drafts/${id}`)
      .set(H)
      .send({ label: 'Ramesh', data: { customer: 'Ramesh', cart: [{ itemId: 1, qty: 3 }] } })
      .expect(200)
    const l = (await api().get('/api/drafts').set(H)).body.drafts
    expect(l).toHaveLength(1)
    expect(l[0].data.cart[0].qty).toBe(3)
    const other = await newShop()
    await api()
      .put(`/api/drafts/${id}`)
      .set(auth(other.token))
      .send({ data: { hijack: true } })
      .expect(404) // cannot overwrite another shop's draft
    await api().delete(`/api/drafts/${id}`).set(H).expect(204)
    expect((await api().get('/api/drafts').set(H)).body.drafts).toHaveLength(0)
  })
})

describe('offers and coupons', () => {
  test('percent coupon is validated on the server; expired, inactive, below-minimum, usage limit and per-customer limit are refused', async () => {
    const it = (await item({ name: 'Offer item', initialStock: 50, pricePaise: 100000 }).expect(201)).body.item
    const mkOffer = (b: object) =>
      api()
        .post('/api/offers')
        .set(H)
        .send({ name: 'O', type: 'pct', value: 10, ...b })
    await mkOffer({ code: 'TEN', minBillPaise: 50000 }).expect(201)
    const p = (
      await api()
        .post('/api/bills/preview')
        .set(H)
        .send({ lines: [{ itemId: it.id, qty: 1 }], couponCode: 'ten' })
        .expect(200)
    ).body
    expect(p.couponDiscount).toBe(10000)
    expect(p.totals.total).toBe(90000)
    await api()
      .post('/api/bills/preview')
      .set(H)
      .send({ lines: [{ itemId: it.id, qty: 1 }], couponCode: 'NOPE' })
      .expect(400)
    await mkOffer({ code: 'OLD', endsAt: '2020-01-01T00:00:00Z' }).expect(201)
    expect(
      (
        await api()
          .post('/api/bills/preview')
          .set(H)
          .send({ lines: [{ itemId: it.id, qty: 1 }], couponCode: 'OLD' })
          .expect(400)
      ).body.error,
    ).toMatch(/expired/)
    await mkOffer({ code: 'BIG', minBillPaise: 9999999 }).expect(201)
    await api()
      .post('/api/bills/preview')
      .set(H)
      .send({ lines: [{ itemId: it.id, qty: 1 }], couponCode: 'BIG' })
      .expect(400)
    const lim = (await mkOffer({ code: 'ONCE', usageLimit: 1 }).expect(201)).body.offer
    await bill({ lines: [{ itemId: it.id, qty: 1 }], couponCode: 'ONCE' }).expect(201)
    expect((await bill({ lines: [{ itemId: it.id, qty: 1 }], couponCode: 'ONCE' }).expect(400)).body.error).toMatch(/usage limit/)
    await api().post(`/api/offers/${lim.id}/toggle`).set(H).expect(200)
    await mkOffer({ code: 'PERC', limitPerCustomer: 1 }).expect(201)
    await bill({ lines: [{ itemId: it.id, qty: 1 }], couponCode: 'PERC', customerName: 'Un', customerMobile: '9876500009' }).expect(201)
    await bill({ lines: [{ itemId: it.id, qty: 1 }], couponCode: 'PERC', customerName: 'Un', customerMobile: '9876500009' }).expect(400)
    await mkOffer({ code: 'BAD', value: 150 }).expect(400)
  })
})

describe('expenses', () => {
  test('user-defined categories, CRUD, filters, totals by category/day/month, CSV export', async () => {
    const mk = (b: object) =>
      api()
        .post('/api/expenses')
        .set(H)
        .send({ mode: 'cash', ...b })
    const food = (await mk({ categoryName: 'Food', title: 'Lunch', amountPaise: 15000, spentOn: '2026-11-03' }).expect(201)).body.expense
    await mk({ categoryName: 'food', title: 'Dinner', amountPaise: 5000, spentOn: '2026-11-04' }).expect(201) // same category, case-insensitive
    await mk({ categoryName: 'Electricity', title: 'Bill', amountPaise: 200000, spentOn: '2026-11-10', mode: 'upi' }).expect(201)
    await mk({ categoryName: 'Rent', title: 'Nov rent', amountPaise: 800000, spentOn: '2026-10-01' }).expect(201)
    await mk({ categoryName: 'Food', title: 'x', amountPaise: 0, spentOn: '2026-11-03' }).expect(400)
    expect((await api().get('/api/expense-categories').set(H)).body.categories.map((c: { name: string }) => c.name).sort()).toEqual([
      'Electricity',
      'Food',
      'Rent',
    ])
    const r = (await api().get('/api/expenses?from=2026-11-01&to=2026-11-30').set(H).expect(200)).body
    expect(r.total).toBe(220000)
    expect(r.byCategory[0]).toMatchObject({ category: 'Electricity', total: 200000 })
    expect(r.byDay.map((d: { day: string }) => d.day)).toEqual(['2026-11-03', '2026-11-04', '2026-11-10'])
    expect(r.byMonth.map((m: { month: string; total: number }) => [m.month, m.total])).toEqual([
      ['2026-10', 800000],
      ['2026-11', 220000],
    ])
    expect((await api().get('/api/expenses?from=2026-11-01&to=2026-11-30&q=lunch').set(H)).body.count).toBe(1)
    expect((await api().get('/api/expenses?from=2026-11-01&to=2026-11-30&mode=upi').set(H)).body.total).toBe(200000)
    await api()
      .put(`/api/expenses/${food.id}`)
      .set(H)
      .send({ categoryName: 'Food', title: 'Lunch edited', amountPaise: 16000, spentOn: '2026-11-03' })
      .expect(200)
    const csv = (await api().get('/api/expenses/export.csv?from=2026-11-01&to=2026-11-30').set(H).expect(200)).text
    expect(csv).toContain('Lunch edited,160.00')
    expect(csv.split('\r\n')[0]).toContain('Amount (INR)')
    await api().delete(`/api/expenses/${food.id}`).set(H).expect(204)
  })
})

describe('employees, purchases, reports', () => {
  test('employees: add, edit, salary payment mirrors an expense, deactivate keeps history, no CSV import route', async () => {
    const e = (
      await api()
        .post('/api/employees')
        .set(H)
        .send({ name: 'Ravi', mobile: '9876511111', role: 'cashier', salaryPaise: 1200000, joiningDate: '2026-01-05' })
        .expect(201)
    ).body.employee
    const p = (
      await api()
        .post(`/api/employees/${e.id}/salary`)
        .set(H)
        .send({ amountPaise: 1200000, period: '2026-11', paidOn: '2026-11-30' })
        .expect(201)
    ).body.payment
    expect((await api().get('/api/expenses?from=2026-11-30&to=2026-11-30').set(H)).body.total).toBe(1200000)
    await api().post(`/api/employees/${e.id}/deactivate`).set(H).expect(200)
    expect((await api().get(`/api/employees/${e.id}`).set(H)).body.payments).toHaveLength(1)
    expect(
      (await api().get('/api/employees?status=active').set(H)).body.employees.find((x: { id: number }) => x.id === e.id),
    ).toBeUndefined()
    await api().delete(`/api/employees/${e.id}/salary/${p.id}`).set(H).expect(204)
    expect((await api().get('/api/expenses?from=2026-11-30&to=2026-11-30').set(H)).body.total).toBe(0)
    await api().post('/api/employees/import').set(H).send({}).expect(404)
  })
  test('purchase orders: partial then full receive adds stock exactly once, retries are no-ops, over-receive refused', async () => {
    const it = (await item({ name: 'PO item', initialStock: 0 }).expect(201)).body.item
    const sup = (await api().post('/api/suppliers').set(H).send({ name: 'Acme Co' }).expect(201)).body.supplier
    const po = (
      await api()
        .post('/api/purchases')
        .set(H)
        .send({
          supplierId: sup.id,
          billDate: '2026-12-01',
          expectedDate: '2026-12-10',
          lines: [{ itemId: it.id, qty: 10, costPaise: 5500 }],
        })
        .expect(201)
    ).body.purchase
    expect(po.po_no).toMatch(/^PO-\d{5}$/)
    expect(po.total).toBe(55000)
    const lineId = (await api().get('/api/purchases').set(H)).body.purchases.find((p: { id: number }) => p.id === po.id).lines[0].id
    const k1 = randomUUID()
    expect(
      (
        await api()
          .post(`/api/purchases/${po.id}/receive`)
          .set(H)
          .send({ idempotencyKey: k1, lines: [{ lineId, qty: 4 }] })
          .expect(200)
      ).body.purchase.status,
    ).toBe('partial')
    await api()
      .post(`/api/purchases/${po.id}/receive`)
      .set(H)
      .send({ idempotencyKey: k1, lines: [{ lineId, qty: 4 }] })
      .expect(200) // retry
    expect(await stock(it.id)).toBe(4)
    await api()
      .post(`/api/purchases/${po.id}/receive`)
      .set(H)
      .send({ idempotencyKey: randomUUID(), lines: [{ lineId, qty: 7 }] })
      .expect(409)
    expect(
      (
        await api()
          .post(`/api/purchases/${po.id}/receive`)
          .set(H)
          .send({ idempotencyKey: randomUUID(), lines: [{ lineId, qty: 6, costPaise: 6000 }] })
          .expect(200)
      ).body.purchase.status,
    ).toBe('received')
    expect(await stock(it.id)).toBe(10)
    expect((await api().get(`/api/items/${it.id}`).set(H)).body.item.cost_paise).toBe(5800)
    await api()
      .post(`/api/purchases/${po.id}/receive`)
      .set(H)
      .send({ idempotencyKey: randomUUID(), lines: [{ lineId, qty: 1 }] })
      .expect(409)
  })
  test('reports: revenue ≠ profit, COGS from sale-time cost, discounts counted, expenses and salary reduce net profit, empty range is zeros', async () => {
    const R = await newShop()
    const RH = auth(R.token)
    const it = (
      await api().post('/api/items').set(RH).send({ name: 'R item', pricePaise: 10000, costPaise: 6000, initialStock: 100 }).expect(201)
    ).body.item
    await api()
      .post('/api/bills')
      .set(RH)
      .send({ idempotencyKey: randomUUID(), lines: [{ itemId: it.id, qty: 10 }], discountPaise: 5000, payMode: 'cash' })
      .expect(201)
    await api().put(`/api/items/${it.id}`).set(RH).send({ name: 'R item', pricePaise: 10000, costPaise: 9000 }).expect(200) // later cost change must not rewrite history
    await api()
      .post('/api/expenses')
      .set(RH)
      .send({ categoryName: 'Misc', title: 'm', amountPaise: 10000, spentOn: localDate('Asia/Kolkata') })
      .expect(201)
    const r = (await api().get('/api/reports').set(RH).expect(200)).body
    expect(r.billed).toBe(95000)
    expect(r.revenue).toBe(95000) // GST not set: taxable = total
    expect(r.costOfGoods).toBe(60000)
    expect(r.grossProfit).toBe(35000)
    expect(r.expenses).toBe(10000)
    expect(r.netProfit).toBe(25000)
    expect(r.topItems[0]).toMatchObject({ name: 'R item', qty: 10, profit: 35000 })
    const e = (await api().get('/api/reports?from=2020-01-01&to=2020-01-31').set(RH).expect(200)).body
    expect(e).toMatchObject({ bills: 0, revenue: 0, grossProfit: 0, netProfit: 0, daily: [], topItems: [] })
  })
})
