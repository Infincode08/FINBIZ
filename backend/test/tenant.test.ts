import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import knexLib from 'knex'
import kf from '../knexfile'
import { randomUUID } from 'node:crypto'
import { db } from '../src/db'
import { api, auth, closeDb, codeFrom, newAdmin, newShop, resetDb, waitMail, type Shop } from './helpers'
beforeAll(resetDb)
afterAll(closeDb)

let A: Shop, B: Shop
const mk = (s: Shop, name: string, extra = {}) =>
  api()
    .post('/api/items')
    .set(auth(s.token))
    .send({ name, pricePaise: 10000, costPaise: 6000, initialStock: 10, ...extra })
    .expect(201)
    .then(r => r.body.item)

describe('cross-tenant isolation (shop B attacks shop A)', () => {
  let itemA: { id: number; qr_code: string }, custA: number, billA: number, expA: number, empA: number, poA: number
  beforeAll(async () => {
    A = await newShop()
    B = await newShop()
    itemA = await mk(A, 'A-secret-item', { sku: 'SKU-A' })
    custA = (await api().post('/api/customers').set(auth(A.token)).send({ name: 'A Customer', mobile: '9812345678' }).expect(201)).body
      .customer.id
    billA = (
      await api()
        .post('/api/bills')
        .set(auth(A.token))
        .send({ idempotencyKey: randomUUID(), lines: [{ itemId: itemA.id, qty: 1 }], payMode: 'cash' })
        .expect(201)
    ).body.bill.id
    expA = (
      await api()
        .post('/api/expenses')
        .set(auth(A.token))
        .send({ categoryName: 'Rent', title: 'rent', amountPaise: 5000, spentOn: '2026-12-01' })
        .expect(201)
    ).body.expense.id
    empA = (await api().post('/api/employees').set(auth(A.token)).send({ name: 'Emp A', salaryPaise: 100000 }).expect(201)).body.employee.id
    poA = (
      await api()
        .post('/api/purchases')
        .set(auth(A.token))
        .send({ billDate: '2026-12-01', lines: [{ itemId: itemA.id, qty: 2, costPaise: 5000 }] })
        .expect(201)
    ).body.purchase.id
  })
  test("B cannot read or change A's records by guessing ids (404, never 200/403 leaks)", async () => {
    const H = auth(B.token)
    for (const url of [`/api/items/${itemA.id}`, `/api/customers/${custA}`, `/api/bills/${billA}`, `/api/employees/${empA}`])
      await api().get(url).set(H).expect(404)
    await api().put(`/api/items/${itemA.id}`).set(H).send({ name: 'hacked', pricePaise: 1 }).expect(404)
    await api().delete(`/api/items/${itemA.id}`).set(H).expect(404)
    await api().post(`/api/items/${itemA.id}/adjust`).set(H).send({ change: 5, note: 'steal' }).expect(404)
    await api()
      .put(`/api/expenses/${expA}`)
      .set(H)
      .send({ categoryName: 'x', title: 'x', amountPaise: 1, spentOn: '2026-12-01' })
      .expect(404)
    await api().delete(`/api/expenses/${expA}`).set(H).expect(404)
    await api().post(`/api/bills/${billA}/cancel`).set(H).send({ reason: 'hack attempt' }).expect(404)
    await api().post(`/api/bills/${billA}/payments`).set(H).send({ amountPaise: 100, mode: 'cash' }).expect(404)
    await api().post(`/api/customers/${custA}/payments`).set(H).send({ amountPaise: 100, mode: 'cash' }).expect(404)
    await api()
      .post(`/api/purchases/${poA}/receive`)
      .set(H)
      .send({ idempotencyKey: randomUUID(), lines: [{ lineId: 1, qty: 1 }] })
      .expect(404)
    await api().get(`/api/items/lookup/${itemA.qr_code}`).set(H).expect(404) // A's QR code is useless to B
    expect((await mk(A, 'x2')).id).toBeGreaterThan(0)
  })
  test("lists only ever contain the caller's data", async () => {
    const H = auth(B.token)
    expect((await api().get('/api/items').set(H).expect(200)).body.items).toEqual([])
    expect((await api().get('/api/customers').set(H).expect(200)).body.customers).toEqual([])
    expect((await api().get('/api/bills').set(H).expect(200)).body.bills).toEqual([])
    expect((await api().get('/api/purchases').set(H).expect(200)).body.purchases).toEqual([])
    expect((await api().get('/api/employees').set(H).expect(200)).body.employees).toEqual([])
  })
  test('a shop_id in the body or query is ignored: B cannot create records inside A', async () => {
    const r = await api()
      .post('/api/items?shop_id=' + A.shopId)
      .set(auth(B.token))
      .send({ name: 'planted', pricePaise: 100, shop_id: A.shopId, shopId: A.shopId })
      .expect(201)
    expect(r.body.item.shop_id).toBe(B.shopId)
    expect(
      (await api().get('/api/items').set(auth(A.token))).body.items.find((i: { name: string }) => i.name === 'planted'),
    ).toBeUndefined()
  })
  test("B cannot sell A's item or use A's customer/offer in a bill", async () => {
    await api()
      .post('/api/bills')
      .set(auth(B.token))
      .send({ idempotencyKey: randomUUID(), lines: [{ itemId: itemA.id, qty: 1 }], payMode: 'cash' })
      .expect(400)
    await api()
      .post('/api/bills')
      .set(auth(B.token))
      .send({ idempotencyKey: randomUUID(), lines: [{ name: 'custom', pricePaise: 100, qty: 1 }], payMode: 'cash', customerId: custA })
      .expect(400)
  })
  test("another shop's uploaded file is not served", async () => {
    const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex')
    const up = await api().post('/api/shop/logo').set(auth(A.token)).set('Content-Type', 'application/octet-stream').send(png).expect(201)
    await api().get(up.body.url).set(auth(A.token)).expect(200)
    await api().get(up.body.url).set(auth(B.token)).expect(404)
    await api().get(up.body.url).expect(401)
  })
  test("database RLS itself: with B's tenant set, even raw SQL for A's rows returns nothing (and cannot write them)", async () => {
    const rows = await db.transaction(async t => {
      await t.raw("select set_config('app.shop_id', ?, true)", [String(B.shopId)])
      return {
        sel: await t('items').where({ shop_id: A.shopId }),
        all: await t('items').select('shop_id'),
        shops: await t('shops').select('id'),
      }
    })
    expect(rows.sel).toEqual([])
    expect(new Set(rows.all.map(r => r.shop_id))).toEqual(new Set([B.shopId]))
    expect(rows.shops.map(s => s.id)).toEqual([B.shopId])
    await expect(
      db.transaction(async t => {
        await t.raw("select set_config('app.shop_id', ?, true)", [String(B.shopId)])
        await t('items').insert({ shop_id: A.shopId, name: 'x', price_paise: 1, qr_code: 'PHACK123456' })
      }),
    ).rejects.toThrow(/row-level security/)
    // no tenant set at all: sees nothing
    expect(await db('items').select('id')).toEqual([])
    const u = await db.raw('select rolsuper, rolbypassrls from pg_roles where rolname = current_user')
    expect(u.rows[0]).toEqual({ rolsuper: false, rolbypassrls: false })
  })
})

describe('owner (platform) API is closed to shopkeepers', () => {
  test('shopkeeper token, no token, and garbage all fail on every owner route', async () => {
    const s = await newShop()
    const routes: [string, string][] = [
      ['get', '/api/admin/dashboard'],
      ['get', '/api/admin/shops'],
      ['get', `/api/admin/shops/${s.shopId}`],
      ['post', `/api/admin/shops/${s.shopId}/action`],
      ['post', `/api/admin/shops/${s.shopId}/subscription`],
      ['get', '/api/admin/payments'],
      ['post', '/api/admin/payments/1/approve'],
      ['get', '/api/admin/settings'],
      ['put', '/api/admin/settings/payment'],
      ['get', '/api/admin/audit'],
      ['get', `/api/admin/shops/${s.shopId}/data/items`],
    ]
    for (const [m, url] of routes) {
      await (api() as unknown as Record<string, (u: string) => import('supertest').Test>)[m](url).set(auth(s.token)).send({}).expect(401)
      await (api() as unknown as Record<string, (u: string) => import('supertest').Test>)[m](url).send({}).expect(401)
    }
    await api().post('/api/admin/auth/login').send({ email: s.email, password: 'Sup3rSecret!' }).expect(401) // shop credentials are not owner credentials
  })
  test('an owner token does not work on shop routes', async () => {
    const t = await newAdmin('boss2@infincode.test')
    await api().get('/api/me').set(auth(t)).expect(401)
    await api().get('/api/items').set(auth(t)).expect(401)
  })
  test('browser origins: the shop app origin is not allowed on the owner API', async () => {
    const r = await api().options('/api/admin/shops').set('Origin', 'http://localhost:5173').set('Access-Control-Request-Method', 'GET')
    expect(r.headers['access-control-allow-origin']).toBeUndefined()
    const ok = await api().options('/api/admin/shops').set('Origin', 'http://localhost:5174').set('Access-Control-Request-Method', 'GET')
    expect(ok.headers['access-control-allow-origin']).toBe('http://localhost:5174')
  })
})

describe('roles inside a shop', () => {
  test('a cashier can bill but cannot see profit, edit stock, manage employees or settings', async () => {
    const o = await newShop()
    const item = await mk(o, 'Soap')
    await api()
      .post('/api/team')
      .set(auth(o.token))
      .send({ name: 'Cash Ier', email: `cashier-${o.email}`, role: 'cashier' })
      .expect(201)
    const mail = codeFrom(await waitMail(`cashier-${o.email}`))
    const v = await api()
      .post('/api/auth/forgot/verify')
      .send({ email: `cashier-${o.email}`, code: mail })
      .expect(200)
    await api()
      .post('/api/auth/reset')
      .send({ resetToken: v.body.resetToken, password: 'Cashier123', confirmPassword: 'Cashier123' })
      .expect(200)
    const c = (
      await api()
        .post('/api/auth/login')
        .send({ email: `cashier-${o.email}`, password: 'Cashier123' })
        .expect(200)
    ).body
    expect(c.shop.role).toBe('cashier')
    const H = auth(c.token)
    await api()
      .post('/api/bills')
      .set(H)
      .send({ idempotencyKey: randomUUID(), lines: [{ itemId: item.id, qty: 1 }], payMode: 'cash' })
      .expect(201)
    await api()
      .post('/api/bills')
      .set(H)
      .send({ idempotencyKey: randomUUID(), lines: [{ itemId: item.id, qty: 1, pricePaise: 500 }], payMode: 'cash' })
      .expect(403) // price edit
    await api().get('/api/reports').set(H).expect(403)
    await api().post('/api/items').set(H).send({ name: 'x', pricePaise: 1 }).expect(403)
    await api().get('/api/employees').set(H).expect(403)
    await api().put('/api/shop').set(H).send({ name: 'Renamed' }).expect(403)
    await api().get('/api/team').set(H).expect(403)
    const items = (await api().get('/api/items').set(H).expect(200)).body.items
    expect(items[0].cost_paise).toBeUndefined() // cost price hidden from cashier
    await api()
      .put('/api/permissions')
      .set(auth(o.token))
      .send({
        permissions: [
          { role: 'cashier', permission: 'view_reports', allowed: true },
          { role: 'cashier', permission: 'see_profit', allowed: true },
        ],
      })
      .expect(200)
    await api().get('/api/reports').set(H).expect(200)
    // deactivating the cashier locks them out immediately
    await api().put(`/api/team/${c.user.id}`).set(auth(o.token)).send({ active: false }).expect(200)
    await api().get('/api/me').set(H).expect(401)
  })
})
void knexLib
void kf
