import { afterAll, beforeAll, expect, test } from 'vitest'
import request from 'supertest'
import { app } from '../src/app'
import { db } from '../src/db'

const api = () => request(app)
let owner = '', cashier = ''

async function login(mobile: string) {
  const { body } = await api().post('/api/auth/otp').send({ mobile }).expect(200)
  const r = await api().post('/api/auth/verify').send({ mobile, code: body.devCode }).expect(200)
  return r.body.token as string
}

beforeAll(async () => {
  await db.migrate.latest()
  await db.raw('truncate shops, users, otp_codes restart identity cascade')
})
afterAll(() => db.destroy())

test('login with OTP, wrong code is refused', async () => {
  await api().post('/api/auth/otp').send({ mobile: '12345' }).expect(400)
  await api().post('/api/auth/otp').send({ mobile: '9876543210' }).expect(200)
  await api().post('/api/auth/verify').send({ mobile: '9876543210', code: '000000' }).expect(401)
  owner = await login('9876543210')
  await api().get('/api/dashboard').set('Authorization', `Bearer ${owner}`).expect(403) // no shop yet
})

test('shop setup, then items, an udhaar bill with a coupon, payment and cancel', async () => {
  const s = await api().post('/api/shop').set('Authorization', `Bearer ${owner}`).send({ name: 'Test Shop', gstMode: 'regular', gstin: '08AABCS1429B1Z5', billPrefix: 'TS/' }).expect(201)
  owner = s.body.token
  const A = { Authorization: `Bearer ${owner}` }
  const shirt = (await api().post('/api/items').set(A).send({ name: 'Shirt', category: 'Shirts', costPaise: 30000, pricePaise: 50000, stock: 10 }).expect(201)).body.item
  await api().post('/api/items').set(A).send({ name: '', pricePaise: 0 }).expect(400)
  await api().post('/api/offers').set(A).send({ name: '10% off', code: 'TEN10', type: 'pct', value: 10 }).expect(201)

  const b = (await api().post('/api/bills').set(A).send({ lines: [{ itemId: shirt.id, qty: 2 }], couponCode: 'ten10', payMode: 'udhaar', customerName: 'Rakesh', customerMobile: '98290 11234' }).expect(201)).body.bill
  expect(b.bill_no).toMatch(/^TS\/\d\d-\d\d\/0001$/)
  expect(b.discount).toBe(10000); expect(b.total).toBe(90000)
  expect(b.cgst + b.sgst + b.taxable).toBe(90000)
  expect((await api().get(`/api/items/${shirt.id}`).set(A)).body.item.stock).toBe(8)

  const cust = (await api().get('/api/customers?segment=due').set(A)).body.customers[0]
  expect(cust.balance).toBe(90000)
  await api().post(`/api/customers/${cust.id}/payments`).set(A).send({ amountPaise: 40000, mode: 'upi' }).expect(201)
  const detail = (await api().get(`/api/customers/${cust.id}`).set(A)).body
  expect(detail.customer.balance).toBe(50000); expect(detail.ledger[0].balance).toBe(50000)

  await api().post(`/api/bills/${b.id}/cancel`).set(A).send({ reason: 'Wrong size' }).expect(200)
  await api().post(`/api/bills/${b.id}/cancel`).set(A).send({ reason: 'again' }).expect(409)
  expect((await api().get(`/api/items/${shirt.id}`).set(A)).body.item.stock).toBe(10)
  expect((await api().get(`/api/customers/${cust.id}`).set(A)).body.customer.balance).toBe(-40000) // they paid ₹400 for a cancelled bill: shop owes it back

  await api().post('/api/bills').set(A).send({ lines: [{ itemId: shirt.id, qty: 1 }], payMode: 'udhaar' }).expect(400)
  const r = (await api().get('/api/reports').set(A).expect(200)).body
  expect(r.sales).toBe(0) // the only bill was cancelled
})

test('cashier cannot cancel bills or see profit until the owner allows it', async () => {
  const A = { Authorization: `Bearer ${owner}` }
  await api().post('/api/staff').set(A).send({ name: 'Amit', mobile: '9000000001', role: 'cashier' }).expect(201)
  cashier = await login('9000000001')
  const C = { Authorization: `Bearer ${cashier}` }
  const item = (await api().get('/api/items').set(C)).body.items[0]
  const b = (await api().post('/api/bills').set(C).send({ lines: [{ itemId: item.id, qty: 1 }], payMode: 'cash' }).expect(201)).body.bill
  await api().post(`/api/bills/${b.id}/cancel`).set(C).send({ reason: 'test' }).expect(403)
  await api().get('/api/reports').set(C).expect(403)
  await api().post('/api/bills').set(C).send({ lines: [{ itemId: item.id, qty: 1 }], payMode: 'cash', discountPaise: 20000 }).expect(403)
  await api().put('/api/permissions').set(A).send({ permissions: [{ role: 'cashier', permission: 'see_profit', allowed: true }] }).expect(200)
  await api().get('/api/reports').set(C).expect(200)
})

test('tokens are numbered per day and next moves the queue', async () => {
  const A = { Authorization: `Bearer ${owner}` }
  const t1 = (await api().post('/api/tokens').set(A).send({}).expect(201)).body.token
  const t2 = (await api().post('/api/tokens').set(A).send({ customerMobile: '9829011234', notify: true }).expect(201)).body.token
  expect(t2.number).toBe(t1.number + 1)
  expect((await api().post('/api/tokens/next').set(A)).body.serving.id).toBe(t1.id)
  expect((await api().post('/api/tokens/next').set(A)).body.serving.id).toBe(t2.id)
  expect((await api().get('/api/tokens').set(A)).body.servedToday).toBe(1)
})

test('purchase adds stock; expenses show in the month', async () => {
  const A = { Authorization: `Bearer ${owner}` }
  const item = (await api().get('/api/items').set(A)).body.items[0]
  const sup = (await api().post('/api/suppliers').set(A).send({ name: 'Oswal' }).expect(201)).body.supplier
  await api().post('/api/purchases').set(A).send({ supplierId: sup.id, billDate: '2026-12-10', lines: [{ itemId: item.id, qty: 5, costPaise: 32000 }] }).expect(201)
  const after = (await api().get(`/api/items/${item.id}`).set(A)).body.item
  expect(after.stock).toBe(item.stock + 5); expect(after.cost_paise).toBe(32000)
  expect((await api().get('/api/suppliers').set(A)).body.suppliers[0].owed).toBe(160000)
  await api().post('/api/expenses').set(A).send({ category: 'rent', title: 'Rent', amountPaise: 1500000, spentOn: '2026-12-01' }).expect(201)
  expect((await api().get('/api/expenses?month=2026-12').set(A)).body.total).toBe(1500000)
})
