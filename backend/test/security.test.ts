import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { db } from '../src/db'
import { api, auth, clearLimits, closeDb, codeFrom, waitMail, newAdmin, newShop, PW, resetDb, type Shop } from './helpers'
beforeAll(resetDb)
afterAll(closeDb)

/** Invites someone to the shop in this role and logs them in. */
async function join(o: Shop, role: 'manager' | 'cashier') {
  await clearLimits()
  const email = `${role}-${o.email}`
  await api().post('/api/team').set(auth(o.token)).send({ name: role, email, role }).expect(201)
  const v = await api()
    .post('/api/auth/forgot/verify')
    .send({ email, code: codeFrom(await waitMail(email)) })
    .expect(200)
  await api().post('/api/auth/reset').send({ resetToken: v.body.resetToken, password: PW, confirmPassword: PW }).expect(200)
  return auth((await api().post('/api/auth/login').send({ email, password: PW }).expect(200)).body.token)
}
const allow = (o: Shop, role: string, permission: string, allowed = true) =>
  api()
    .put('/api/permissions')
    .set(auth(o.token))
    .send({ permissions: [{ role, permission, allowed }] })
    .expect(200)

describe('what each role can read', () => {
  let o: Shop, H: { Authorization: string }, item: { id: number }
  beforeAll(async () => {
    o = await newShop()
    H = auth(o.token)
    item = (
      await api()
        .post('/api/items')
        .set(H)
        .send({
          name: 'Rice',
          pricePaise: 10000,
          costPaise: 7000,
          initialStock: 50,
          sku: 'R1',
          gstRate: 5,
          barcode: '890',
          productCode: 'PC1',
        })
        .expect(201)
    ).body.item
  })
  test('a cashier never gets cost or profit from any bill answer', async () => {
    const C = await join(o, 'cashier'),
      key = randomUUID(),
      line = { lines: [{ itemId: item.id, qty: 1 }] }
    const cust = (await api().post('/api/customers').set(H).send({ name: 'Asha', mobile: '9876500001' }).expect(201)).body.customer
    const preview = await api().post('/api/bills/preview').set(C).send(line).expect(200)
    const bill = await api()
      .post('/api/bills')
      .set(C)
      .send({ ...line, idempotencyKey: key, customerId: cust.id })
      .expect(201)
    const again = await api()
      .post('/api/bills')
      .set(C)
      .send({ ...line, idempotencyKey: key, customerId: cust.id })
      .expect(200)
    const answers = [
      preview,
      bill,
      again,
      await api().get(`/api/bills/${bill.body.bill.id}`).set(C).expect(200),
      await api().get('/api/bills').set(C).expect(200),
      await api().get(`/api/customers/${cust.id}`).set(C).expect(200),
      await api().get('/api/dashboard').set(C).expect(200),
    ]
    for (const a of answers) expect(JSON.stringify(a.body)).not.toMatch(/"(cost|profit|cost_paise)":/)
    expect(bill.body.bill.total).toBe(10000)
    expect((await api().get(`/api/customers/${cust.id}`).set(H).expect(200)).body.bills[0].profit).toBe(3000) // the owner still sees it
    // spending and suppliers' prices are not a cashier's business either
    for (const p of ['/api/expenses', '/api/expenses/recurring', '/api/purchases']) await api().get(p).set(C).expect(403)
    expect((await api().get('/api/dashboard').set(C)).body.expensesToday).toBeUndefined()
  })
  test('salaries need view_salary: a manager runs attendance without seeing or changing pay', async () => {
    const M = await join(o, 'manager')
    const e = (await api().post('/api/employees').set(H).send({ name: 'Ravi', salaryPaise: 1200000 }).expect(201)).body.employee
    const pay = { amountPaise: 1200000, period: '2026-12', paidOn: '2026-12-10' }
    await api().post(`/api/employees/${e.id}/salary`).set(H).send(pay).expect(201)
    await api()
      .post('/api/expenses')
      .set(H)
      .send({ categoryName: 'Tea', title: 'Tea', amountPaise: 5000, spentOn: '2026-12-10' })
      .expect(201)
    const q = '?from=2026-12-01&to=2026-12-31'
    for (const p of ['/api/employees', `/api/employees/${e.id}`, `/api/expenses${q}`])
      expect(JSON.stringify((await api().get(p).set(M).expect(200)).body)).not.toContain('1200000')
    expect((await api().get(`/api/expenses/export.csv${q}`).set(M).expect(200)).text).not.toContain('Salary')
    await api().put(`/api/employees/${e.id}/attendance`).set(M).send({ day: '2026-12-10', status: 'present' }).expect(200)
    await api().post(`/api/employees/${e.id}/salary`).set(M).send(pay).expect(403)
    await api().put(`/api/employees/${e.id}`).set(M).send({ name: 'Ravi K' }).expect(200)
    expect((await api().get(`/api/employees/${e.id}`).set(H)).body.employee).toMatchObject({ name: 'Ravi K', salary_paise: 1200000 })
    expect((await api().get(`/api/expenses${q}`).set(H)).body.total).toBe(1205000)
    await allow(o, 'manager', 'view_salary')
    expect((await api().get(`/api/employees/${e.id}`).set(M)).body.payments).toHaveLength(1)
  })
  test('editing a product without see_profit keeps its cost; a price-only CSV keeps everything else', async () => {
    await allow(o, 'cashier', 'edit_stock')
    const K = auth(
      (
        await api()
          .post('/api/auth/login')
          .send({ email: `cashier-${o.email}`, password: PW })
          .expect(200)
      ).body.token,
    )
    const r = await api()
      .put(`/api/items/${item.id}`)
      .set(K)
      .send({ name: 'Rice 1kg', pricePaise: 11000, sku: 'R1', gstRate: 5, barcode: '890' })
      .expect(200)
    expect(r.body.item.cost_paise).toBeUndefined()
    const stored = async () => (await api().get(`/api/items/${item.id}`).set(H)).body.item
    expect(await stored()).toMatchObject({ name: 'Rice 1kg', cost_paise: 7000, product_code: 'PC1' })
    await api()
      .post('/api/items/import')
      .set(H)
      .send({ rows: [{ name: 'Rice 1kg', sku: 'R1', pricePaise: 12000 }], commit: true, onDuplicate: 'update' })
      .expect(201)
    const it = await stored()
    expect(it).toMatchObject({ price_paise: 12000, cost_paise: 7000, barcode: '890', product_code: 'PC1' })
    expect(Number(it.gst_rate)).toBe(5)
  })
})

test('GST is charged and reported once the shop is GST registered, and is zero before', async () => {
  const H = auth((await newShop()).token)
  const it = (
    await api()
      .post('/api/items')
      .set(H)
      .send({ name: 'Oil', pricePaise: 10500, costPaise: 5000, gstRate: 5, initialStock: 10 })
      .expect(201)
  ).body.item
  const sell = () =>
    api()
      .post('/api/bills')
      .set(H)
      .send({ idempotencyKey: randomUUID(), lines: [{ itemId: it.id, qty: 1 }] })
      .expect(201)
  const gst = async () => (await api().get('/api/reports').set(H).expect(200)).body.gst
  await sell()
  expect(await gst()).toMatchObject({ cgst: 0, sgst: 0 })
  await api().put('/api/shop').set(H).send({ gstMode: 'regular', gstin: '08AABCS1429B1Z5' }).expect(200)
  await sell()
  expect(await gst()).toMatchObject({ cgst: 250, sgst: 250, igst: 0 })
})

test('switching one notification off leaves the others as they were', async () => {
  const H = auth((await newShop()).token),
    put = (b: object) => api().put('/api/notifications/prefs').set(H).send(b).expect(200)
  await put({ low_stock: false })
  await put({ push: false })
  expect((await api().get('/api/notifications/prefs').set(H)).body.prefs).toMatchObject({ low_stock: false, push: false, udhaar: true })
})

test('owner MFA: starting setup without finishing never locks the owner out, and it can be started again', async () => {
  const t = await newAdmin('half@infincode.test'),
    start = () => api().post('/api/admin/auth/mfa/start').set(auth(t))
  await start().expect(200)
  expect((await api().get('/api/admin/me').set(auth(t)).expect(200)).body.admin.mfa).toBe(false)
  await api().post('/api/admin/auth/login').send({ email: 'half@infincode.test', password: PW }).expect(200)
  const { secret } = (await start().expect(200)).body,
    { totp } = await import('../src/security')
  await api()
    .post('/api/admin/auth/mfa/confirm')
    .set(auth(t))
    .send({ code: totp(secret) })
    .expect(200) // the newest secret is the one that counts
  await start().expect(409)
  expect((await db('platform_admins').where({ email: 'half@infincode.test' }).first()).totp_secret).toBe(secret)
})
