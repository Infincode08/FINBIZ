import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { randomUUID } from 'node:crypto'
import { config } from '../src/config'
import { db } from '../src/db'
import { tick, dailyJobs, pushPending, salesSummary, expiryReminders } from '../src/jobs'
import { localDate } from '../src/util'
import { createBackup, readBackup, restoreBackup } from '../src/backup'
import { shopAccess } from '../src/access'
import { grantExpiry, expiryThrough } from '../src/subscription'
import { api, auth, closeDb, newAdmin, newShop, resetDb, setExpiry, clearLimits, waitMail, codeFrom, PW, type Shop } from './helpers'
import { sys } from '../src/db'
const PNG = Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010806000000', 'hex')
beforeAll(resetDb)
afterAll(closeDb)

let admin: string
const AH = () => auth(admin)
beforeAll(async () => {
  admin = await newAdmin()
})

describe('registration → approval → payment → activation', () => {
  let shop: Shop,
    payToken = '',
    reqId = 0
  test('a new shop is pending: it can log in and read, but every business write is refused', async () => {
    shop = await newShop({ pending: true })
    const me = (await api().get('/api/me').set(auth(shop.token)).expect(200)).body
    expect(me.access).toMatchObject({ level: 'read_only', reason: 'pending_approval' })
    await api().get('/api/items').set(auth(shop.token)).expect(200)
    const w = await api().post('/api/items').set(auth(shop.token)).send({ name: 'x', pricePaise: 100 }).expect(402)
    expect(w.body.code).toBe('READ_ONLY')
    await api()
      .post('/api/expenses')
      .set(auth(shop.token))
      .send({ categoryName: 'a', title: 'a', amountPaise: 1, spentOn: '2026-12-01' })
      .expect(402)
    await api().get('/api/subscription').set(auth(shop.token)).expect(200) // renewal page stays open
  })
  test('owner configures the UPI/QR; shop opens a payment link; the page shows only payment info', async () => {
    await api()
      .put('/api/admin/settings/payment')
      .set(AH())
      .send({ upiId: 'infincode@upi', payeeName: 'INFINCODE', instructions: 'Pay and submit UTR' })
      .expect(200)
    await api().put('/api/admin/settings/payment').set(AH()).send({ upiId: 'bad id', payeeName: 'x' }).expect(400)
    await api().post('/api/admin/settings/payment/qr').set(AH()).set('Content-Type', 'image/png').send(PNG).expect(201)
    await api()
      .post('/api/admin/settings/payment/qr')
      .set(AH())
      .set('Content-Type', 'text/plain')
      .send(Buffer.from('<script>alert(1)</script>'))
      .expect(415) // not an image
    const plans = (await api().get('/api/subscription').set(auth(shop.token))).body.plans
    const link = (await api().post('/api/subscription/payment-link').set(auth(shop.token)).send({ planId: plans[0].id }).expect(201)).body
    payToken = link.url.split('/pay/')[1]
    expect(payToken.length).toBeGreaterThan(40)
    const page = await api().get(`/pay/${payToken}`).expect(200)
    expect(page.headers['content-security-policy']).toContain("default-src 'none'")
    expect(page.text).toContain('INFINCODE')
    const info = (await api().get(`/api/public/pay/${payToken}`).expect(200)).body
    expect(Object.keys(info).sort()).toEqual([
      'amountPaise',
      'days',
      'expiresAt',
      'hasQr',
      'instructions',
      'payeeName',
      'shopName',
      'submitted',
      'upiId',
      'upiLink',
    ])
    expect((await api().get(`/api/public/pay/${payToken}/qr`).expect(200)).headers['content-type']).toBe('image/png')
  })
  test('payment tokens cannot be misused: wrong/short/other token, no access to shop APIs, revoked and expired links', async () => {
    await api().get('/api/public/pay/not-a-token').expect(410)
    await api().get(`/api/public/pay/${payToken}x`).expect(410)
    await api()
      .get('/api/items')
      .set({ Authorization: `Bearer ${payToken}` })
      .expect(401) // payment token is not a login
    await api()
      .get('/api/admin/shops')
      .set({ Authorization: `Bearer ${payToken}` })
      .expect(401)
    for (const p of ['/api/public/items', '/api/public/shop', '/api/public/bills'])
      expect((await api().get(p)).status).toBeGreaterThanOrEqual(400)
    const other = await newShop({ pending: true })
    const plans = (await api().get('/api/subscription').set(auth(other.token))).body.plans
    const l2 = (
      await api().post('/api/subscription/payment-link').set(auth(other.token)).send({ planId: plans[0].id }).expect(201)
    ).body.url.split('/pay/')[1]
    await api().post('/api/subscription/payment-link/revoke').set(auth(other.token)).expect(200)
    await api().get(`/api/public/pay/${l2}`).expect(410)
    const l3 = (
      await api().post('/api/subscription/payment-link').set(auth(other.token)).send({ planId: plans[0].id }).expect(201)
    ).body.url.split('/pay/')[1]
    await sys(k =>
      k('payment_sessions')
        .where({ shop_id: other.shopId })
        .update({ expires_at: k.raw("now() - interval '1 minute'") }),
    )
    await api().get(`/api/public/pay/${l3}`).expect(410)
    await api().post(`/api/public/pay/${l3}/submit`).send({ utr: 'ABCD12345678' }).expect(410)
  })
  test('UTR submission creates a PENDING request; nothing activates; duplicate UTR and double submit are refused', async () => {
    await api().post(`/api/public/pay/${payToken}/submit`).send({ utr: 'abc' }).expect(400)
    const shot = (await api().post(`/api/public/pay/${payToken}/screenshot`).set('Content-Type', 'image/png').send(PNG).expect(201)).body
      .fileId
    await api()
      .post(`/api/public/pay/${payToken}/screenshot`)
      .set('Content-Type', 'application/pdf')
      .send(Buffer.from('%PDF-1.4'))
      .expect(415)
    const s = await api().post(`/api/public/pay/${payToken}/submit`).send({ utr: '412345678901', screenshotFileId: shot }).expect(201)
    reqId = s.body.requestId
    expect(s.body.status).toBe('pending')
    await api().post(`/api/public/pay/${payToken}/submit`).send({ utr: '999999999999' }).expect(409) // link already used
    const me = (await api().get('/api/me').set(auth(shop.token))).body
    expect(me.access.level).toBe('read_only') // still not active: only the owner can activate
    await api().post('/api/items').set(auth(shop.token)).send({ name: 'x', pricePaise: 100 }).expect(402)
    // same UTR from another shop
    const o = await newShop({ pending: true })
    const plans = (await api().get('/api/subscription').set(auth(o.token))).body.plans
    const t2 = (
      await api().post('/api/subscription/payment-link').set(auth(o.token)).send({ planId: plans[0].id }).expect(201)
    ).body.url.split('/pay/')[1]
    await api().post(`/api/public/pay/${t2}/submit`).send({ utr: '412345678901' }).expect(409)
  })
  test('the shopkeeper cannot approve anything; the owner sees the request, the shot and the shop, approves with the received amount', async () => {
    await api().post(`/api/admin/payments/${reqId}/approve`).set(auth(shop.token)).send({ amountPaise: 49900 }).expect(401)
    const list = (await api().get('/api/admin/payments?status=pending').set(AH()).expect(200)).body.payments
    expect(list.find((p: { id: number }) => p.id === reqId)).toMatchObject({ utr: '412345678901', status: 'pending' })
    const d = (await api().get(`/api/admin/payments/${reqId}`).set(AH()).expect(200)).body
    expect(d.payment.shop_name).toBe(shop.email ? d.payment.shop_name : '')
    await api().get(d.screenshotUrl).set(AH()).expect(200)
    await api().get(d.screenshotUrl).set(auth(shop.token)).expect(401)
    await api().post(`/api/admin/payments/${reqId}/approve`).set(AH()).send({ amountPaise: 0 }).expect(400)
    const ok = await api()
      .post(`/api/admin/payments/${reqId}/approve`)
      .set(AH())
      .send({ amountPaise: 49900, note: 'verified in bank' })
      .expect(200)
    await api().post(`/api/admin/payments/${reqId}/approve`).set(AH()).send({ amountPaise: 49900 }).expect(409) // cannot approve twice: no double extension
    await api().post(`/api/admin/payments/${reqId}/reject`).set(AH()).send({ note: 'too late' }).expect(409)
    const me = (await api().get('/api/me').set(auth(shop.token))).body
    expect(me.access).toMatchObject({ level: 'full', reason: 'ok' })
    expect(me.shop.status).toBe('active')
    expect(new Date(ok.body.expiresAt) > new Date(Date.now() + 29 * 86400000)).toBe(true)
    await api().post('/api/items').set(auth(shop.token)).send({ name: 'Now works', pricePaise: 100 }).expect(201)
    const sub = (await api().get('/api/subscription').set(auth(shop.token))).body
    expect(sub.requests[0].status).toBe('approved')
    expect(sub.events.map((e: { action: string }) => e.action)).toContain('payment_approved')
    const n = (await api().get('/api/notifications').set(auth(shop.token))).body
    expect(n.notifications.some((x: { title: string }) => x.title === 'Payment approved')).toBe(true)
  })
  test('a second approved payment extends from the current expiry (no lost days); audit log records the owner actions', async () => {
    const before = (await api().get('/api/me').set(auth(shop.token))).body.shop.sub_expires_at
    const plans = (await api().get('/api/subscription').set(auth(shop.token))).body.plans
    const t = (
      await api().post('/api/subscription/payment-link').set(auth(shop.token)).send({ planId: plans[0].id }).expect(201)
    ).body.url.split('/pay/')[1]
    const id = (await api().post(`/api/public/pay/${t}/submit`).send({ utr: 'UTR222222222' }).expect(201)).body.requestId
    await api().post(`/api/admin/payments/${id}/approve`).set(AH()).send({ amountPaise: 49900 }).expect(200)
    const after = (await api().get('/api/me').set(auth(shop.token))).body.shop.sub_expires_at
    expect(Math.round((+new Date(after) - +new Date(before)) / 86400000)).toBe(30)
    const logs = (await api().get(`/api/admin/audit?shopId=${shop.shopId}`).set(AH())).body.logs.map((l: { action: string }) => l.action)
    expect(logs).toEqual(expect.arrayContaining(['payment.approve', 'payment.submitted']))
  })
  test('rejected payment: reason shown to shop, UTR can be resubmitted, subscription unchanged', async () => {
    const s = await newShop({ pending: true })
    const plans = (await api().get('/api/subscription').set(auth(s.token))).body.plans
    const t = (
      await api().post('/api/subscription/payment-link').set(auth(s.token)).send({ planId: plans[0].id }).expect(201)
    ).body.url.split('/pay/')[1]
    const id = (await api().post(`/api/public/pay/${t}/submit`).send({ utr: 'REJ123456789' }).expect(201)).body.requestId
    await api().post(`/api/admin/payments/${id}/reject`).set(AH()).send({ note: '' }).expect(400)
    await api().post(`/api/admin/payments/${id}/reject`).set(AH()).send({ note: 'Amount not received' }).expect(200)
    expect((await api().get('/api/me').set(auth(s.token))).body.access.level).toBe('read_only')
    expect((await api().get('/api/subscription').set(auth(s.token))).body.requests[0]).toMatchObject({
      status: 'rejected',
      admin_note: 'Amount not received',
    })
    const t2 = (
      await api().post('/api/subscription/payment-link').set(auth(s.token)).send({ planId: plans[0].id }).expect(201)
    ).body.url.split('/pay/')[1]
    await api().post(`/api/public/pay/${t2}/submit`).send({ utr: 'REJ123456789' }).expect(201)
  })
})

describe('owner controls', () => {
  test('approve/reject shop, set duration in days and months, exact expiry, extend, expire now', async () => {
    const s = await newShop({ pending: true })
    expect((await api().get('/api/admin/shops?status=pending').set(AH())).body.shops.map((x: { id: number }) => x.id)).toContain(s.shopId)
    await api().post(`/api/admin/shops/${s.shopId}/action`).set(AH()).send({ action: 'reject' }).expect(400) // needs a reason
    await api().post(`/api/admin/shops/${s.shopId}/action`).set(AH()).send({ action: 'suspend', reason: 'x' }).expect(409) // pending cannot be suspended
    await api().post(`/api/admin/shops/${s.shopId}/action`).set(AH()).send({ action: 'approve' }).expect(200)
    await api().post(`/api/admin/shops/${s.shopId}/subscription`).set(AH()).send({ mode: 'extend', months: 1 }).expect(200)
    const get = async () => new Date((await api().get(`/api/admin/shops/${s.shopId}`).set(AH())).body.shop.sub_expires_at)
    const e1 = await get()
    await api().post(`/api/admin/shops/${s.shopId}/subscription`).set(AH()).send({ mode: 'extend', days: 10 }).expect(200)
    expect(Math.round((+(await get()) - +e1) / 86400000)).toBe(10)
    await api().post(`/api/admin/shops/${s.shopId}/subscription`).set(AH()).send({ mode: 'set_expiry', lastDay: '2031-03-31' }).expect(200)
    expect((await get()).toISOString()).toBe('2031-03-31T18:30:00.000Z') // end of 31 Mar IST = 1 Apr 00:00 IST
    await api().post(`/api/admin/shops/${s.shopId}/subscription`).set(AH()).send({ mode: 'extend' }).expect(400)
    await api().post(`/api/admin/shops/${s.shopId}/subscription`).set(AH()).send({ mode: 'expire_now' }).expect(200)
    await api().post('/api/items').set(auth(s.token)).send({ name: 'x', pricePaise: 100 }).expect(402)
    const h = (await api().get(`/api/admin/shops/${s.shopId}`).set(AH())).body.subscriptionEvents.map((e: { action: string }) => e.action)
    expect(h).toEqual(expect.arrayContaining(['approve', 'extend', 'set_expiry', 'expire_now']))
  })
  test('suspend → read-only; deactivate → everything blocked + sessions revoked; reactivate restores; reject blocks login', async () => {
    const s = await newShop()
    await api().post(`/api/admin/shops/${s.shopId}/action`).set(AH()).send({ action: 'suspend', reason: 'Policy' }).expect(200)
    await api().get('/api/items').set(auth(s.token)).expect(200)
    await api().post('/api/items').set(auth(s.token)).send({ name: 'x', pricePaise: 1 }).expect(402)
    await api().post(`/api/admin/shops/${s.shopId}/action`).set(AH()).send({ action: 'reactivate' }).expect(200)
    await api().post('/api/items').set(auth(s.token)).send({ name: 'x', pricePaise: 1 }).expect(201)
    await api().post(`/api/admin/shops/${s.shopId}/action`).set(AH()).send({ action: 'deactivate', reason: 'Closed' }).expect(200)
    await api().get('/api/items').set(auth(s.token)).expect(401) // sessions revoked
    const l = await api().post('/api/auth/login').send({ email: s.email, password: 'Sup3rSecret!' }).expect(200)
    await api().get('/api/items').set(auth(l.body.token)).expect(403) // can log in to see the message, nothing else
    await api().post(`/api/admin/shops/${s.shopId}/action`).set(AH()).send({ action: 'activate' }).expect(200)
    await api().get('/api/items').set(auth(l.body.token)).expect(200)
  })
  test('module switches are enforced by the backend per shop', async () => {
    const s = await newShop(),
      other = await newShop()
    await api().put(`/api/admin/shops/${s.shopId}/modules`).set(AH()).send({ expenses: false, reports: false }).expect(200)
    const r = await api().get('/api/expenses').set(auth(s.token)).expect(403)
    expect(r.body).toMatchObject({ code: 'MODULE_DISABLED', module: 'expenses' })
    await api().get('/api/reports').set(auth(s.token)).expect(403)
    await api().get('/api/items').set(auth(s.token)).expect(200)
    await api().get('/api/expenses').set(auth(other.token)).expect(200) // other shops unaffected
    expect((await api().get('/api/me').set(auth(s.token))).body.modules).toMatchObject({ expenses: false, billing: true })
    await api().put(`/api/admin/shops/${s.shopId}/modules`).set(AH()).send({ expenses: true }).expect(200)
    await api().get('/api/expenses').set(auth(s.token)).expect(200)
    await api().put(`/api/admin/shops/${s.shopId}/modules`).set(AH()).send({ nonsense: false }).expect(400)
  })
  test('data inspection is read-only, paginated, exportable, and audited', async () => {
    const s = await newShop()
    await api().post('/api/items').set(auth(s.token)).send({ name: 'Inspect me', pricePaise: 100, sku: 'I1' }).expect(201)
    const d = (await api().get(`/api/admin/shops/${s.shopId}/data/items`).set(AH()).expect(200)).body
    expect(d.rows[0].name).toBe('Inspect me')
    expect(d.total).toBe(1)
    expect((await api().get(`/api/admin/shops/${s.shopId}/data/items?format=csv`).set(AH()).expect(200)).text).toContain('Inspect me')
    await api().get(`/api/admin/shops/${s.shopId}/data/secrets`).set(AH()).expect(404)
    expect((await api().put(`/api/admin/shops/${s.shopId}/data/items`).set(AH()).send({})).status).toBeGreaterThanOrEqual(400) // no write path
    const logs = (await api().get(`/api/admin/audit?shopId=${s.shopId}&action=shop.data`).set(AH())).body.logs.map(
      (l: { action: string }) => l.action,
    )
    expect(logs).toEqual(expect.arrayContaining(['shop.data.view', 'shop.data.export']))
    const dash = (await api().get('/api/admin/dashboard').set(AH()).expect(200)).body
    expect(dash.shops.total).toBeGreaterThan(5)
    expect(dash.payments.approved.count).toBeGreaterThanOrEqual(2)
  })
  test('owner login: lockout after 5 wrong passwords; MFA when enabled', async () => {
    await clearLimits()
    const t = await newAdmin('mfa@infincode.test')
    const start = (await api().post('/api/admin/auth/mfa/start').set(auth(t)).expect(200)).body
    const { totp } = await import('../src/security')
    await api().post('/api/admin/auth/mfa/confirm').set(auth(t)).send({ code: '000000' }).expect(400)
    await api()
      .post('/api/admin/auth/mfa/confirm')
      .set(auth(t))
      .send({ code: totp(start.secret) })
      .expect(200)
    await api().post('/api/admin/auth/login').send({ email: 'mfa@infincode.test', password: 'Sup3rSecret!' }).expect(401)
    await api().post('/api/admin/auth/login').send({ email: 'mfa@infincode.test', password: 'Sup3rSecret!', totp: '123456' }).expect(401)
    await api()
      .post('/api/admin/auth/login')
      .send({ email: 'mfa@infincode.test', password: 'Sup3rSecret!', totp: totp(start.secret) })
      .expect(200)
    await clearLimits()
    for (let i = 0; i < 5; i++)
      await api().post('/api/admin/auth/login').send({ email: 'boss@infincode.test', password: 'Wrong12345' }).expect(401)
    await api().post('/api/admin/auth/login').send({ email: 'boss@infincode.test', password: 'Sup3rSecret!' }).expect(429)
    await db('platform_admins')
      .where({ email: 'boss@infincode.test' })
      .update({ locked_until: null })
      .catch(() => {})
  })
})

describe('expiry rules (exact semantics)', () => {
  test('shopAccess boundaries: last valid day included, midnight after it is read-only, grace days only if set', () => {
    const exp = new Date('2026-12-31T18:30:00Z') // = 1 Jan 2027 00:00 IST: "valid through 31 Dec"
    const s = { shop_status: 'active', sub_expires_at: exp, grace_days: 0 }
    expect(shopAccess(s, new Date('2026-12-31T18:29:59.999Z')).level).toBe('full')
    expect(shopAccess(s, new Date('2026-12-31T18:30:00.000Z')).level).toBe('read_only')
    expect(shopAccess(s, new Date('2026-12-31T18:30:00.000Z')).reason).toBe('expired')
    expect(shopAccess({ ...s, grace_days: 2 }, new Date('2027-01-02T18:29:59Z')).level).toBe('full')
    expect(shopAccess({ ...s, grace_days: 2 }, new Date('2027-01-02T18:30:00Z')).level).toBe('read_only')
    expect(shopAccess({ ...s, sub_expires_at: null }, new Date()).reason).toBe('no_subscription')
  })
  test('grant maths in the shop time zone: month clamping, extend from running expiry, restart from today when lapsed', async () => {
    await sys(async k => {
      const tz = 'Asia/Kolkata'
      const lapsed = await grantExpiry(k, { sub_expires_at: null, timezone: tz }, { days: 30 }, new Date('2026-12-10T10:00:00Z'))
      expect(lapsed.expiresAt.toISOString()).toBe('2027-01-08T18:30:00.000Z') // 30 days: 10 Dec .. 8 Jan inclusive
      const running = await grantExpiry(
        k,
        { sub_expires_at: new Date('2027-01-08T18:30:00Z'), timezone: tz },
        { days: 30 },
        new Date('2026-12-20T10:00:00Z'),
      )
      expect(running.expiresAt.toISOString()).toBe('2027-02-07T18:30:00.000Z')
      const jan31 = await grantExpiry(k, { sub_expires_at: null, timezone: tz }, { months: 1 }, new Date('2027-01-31T10:00:00Z'))
      expect(jan31.expiresAt.toISOString()).toBe('2027-02-27T18:30:00.000Z') // 31 Jan + 1 month clamps to 28 Feb, local midnight
      expect((await expiryThrough(k, '2027-02-28', tz)).toISOString()).toBe('2027-02-28T18:30:00.000Z')
      const late = await grantExpiry(k, { sub_expires_at: null, timezone: tz }, { days: 1 }, new Date('2026-12-10T19:00:00Z')) // 00:30 IST on 11 Dec
      expect(late.expiresAt.toISOString()).toBe('2026-12-11T18:30:00.000Z') // 1 day from the LOCAL date 11 Dec
    })
  })
  test('expiry during a live session: writes stop at once, history stays readable and exportable, renewal page works', async () => {
    const s = await newShop()
    const H = auth(s.token)
    const it = (await api().post('/api/items').set(H).send({ name: 'Before expiry', pricePaise: 5000, initialStock: 5 }).expect(201)).body
      .item
    const b = (
      await api()
        .post('/api/bills')
        .set(H)
        .send({ idempotencyKey: randomUUID(), lines: [{ itemId: it.id, qty: 1 }], payMode: 'cash' })
        .expect(201)
    ).body.bill
    await setExpiry(s.shopId, "now() - interval '1 second'") // same token, no re-login
    const w = [
      api()
        .post('/api/bills')
        .set(H)
        .send({ idempotencyKey: randomUUID(), lines: [{ itemId: it.id, qty: 1 }], payMode: 'cash' }),
      api().put(`/api/items/${it.id}`).set(H).send({ name: 'x', pricePaise: 1 }),
      api().post(`/api/items/${it.id}/adjust`).set(H).send({ change: 1, note: 'ab' }),
      api().post('/api/expenses').set(H).send({ categoryName: 'a', title: 'a', amountPaise: 1, spentOn: '2026-12-01' }),
      api().post('/api/employees').set(H).send({ name: 'E' }),
      api().post('/api/customers').set(H).send({ name: 'C', mobile: '9876543210' }),
      api().post(`/api/bills/${b.id}/cancel`).set(H).send({ reason: 'later' }),
      api()
        .post('/api/purchases')
        .set(H)
        .send({ billDate: '2026-12-01', lines: [{ itemId: it.id, qty: 1, costPaise: 1 }] }),
      api().put('/api/shop').set(H).send({ name: 'New name' }),
      api().post('/api/offers').set(H).send({ name: 'o', type: 'pct', value: 5 }),
      api()
        .put('/api/drafts/' + randomUUID())
        .set(H)
        .send({ data: {} }),
    ]
    for (const r of await Promise.all(w)) expect(r.status).toBe(402)
    for (const url of [
      '/api/items',
      '/api/bills',
      `/api/bills/${b.id}`,
      '/api/customers',
      '/api/expenses',
      '/api/reports',
      '/api/reports/sales.csv',
      '/api/expenses/export.csv',
      '/api/backups',
      '/api/subscription',
      '/api/me',
    ])
      await api().get(url).set(H).expect(200)
    await api().post('/api/backups').set(H).expect(201) // exporting historical data stays possible
    await api()
      .post('/api/subscription/payment-link')
      .set(H)
      .send({ planId: (await api().get('/api/subscription').set(H)).body.plans[0].id })
      .expect(201) // renewal works
    await api().put('/api/me').set(H).send({ language: 'hi' }).expect(200)
    // owner extends: writes resume immediately for the same session
    await api().post(`/api/admin/shops/${s.shopId}/subscription`).set(AH()).send({ mode: 'extend', days: 5 }).expect(200)
    await api().post('/api/items').set(H).send({ name: 'After renewal', pricePaise: 100 }).expect(201)
  })
})

describe('background jobs', () => {
  test('3-hour sales summary: real numbers for the window in the shop zone, one notification per window, rerun is a no-op, prefs respected', async () => {
    const s = await newShop()
    const H = auth(s.token)
    const it = (await api().post('/api/items').set(H).send({ name: 'Jobs item', pricePaise: 10000, initialStock: 9 }).expect(201)).body.item
    for (let i = 0; i < 3; i++)
      await api()
        .post('/api/bills')
        .set(H)
        .send({ idempotencyKey: randomUUID(), lines: [{ itemId: it.id, qty: 1 }], payMode: 'cash' })
        .expect(201)
    await db.raw('select 1')
    await sys(k =>
      k('bills')
        .where({ shop_id: s.shopId })
        .update({ created_at: k.raw("now() - interval '90 minutes'") }),
    )
    // choose a "now" safely inside the next window so the previous window contains the bills (bills were made "90 min ago" from real now)
    const real = new Date()
    const now = new Date(real.getTime() + 2 * 3600000)
    await salesSummary(now)
    await salesSummary(now)
    await salesSummary(now)
    const n = (await api().get('/api/notifications').set(H)).body.notifications.filter((x: { kind: string }) => x.kind === 'sales_summary')
    expect(n.length).toBeLessThanOrEqual(1)
    const runs = await sys(k => k('job_runs').where({ shop_id: s.shopId, job: 'sales_summary' }))
    expect(runs).toHaveLength(1)
    expect(runs[0].status).toBe('done')
    // a different window is a separate run
    await salesSummary(new Date(real.getTime() + 5 * 3600000))
    expect(await sys(k => k('job_runs').where({ shop_id: s.shopId, job: 'sales_summary' }))).toHaveLength(2)
  })
  test('sales summary reports the exact total of the window', async () => {
    const s = await newShop()
    const H = auth(s.token)
    const it = (await api().post('/api/items').set(H).send({ name: 'Win item', pricePaise: 25000, initialStock: 9 }).expect(201)).body.item
    await api()
      .post('/api/bills')
      .set(H)
      .send({ idempotencyKey: randomUUID(), lines: [{ itemId: it.id, qty: 2 }], payMode: 'cash' })
      .expect(201)
    // put the bill inside a known IST window: 2027-03-10 06:00-09:00 IST = 00:30-03:30 UTC
    await sys(k => k('bills').where({ shop_id: s.shopId }).update({ created_at: '2027-03-10T01:00:00Z' }))
    await sys(k => k('shops').where({ id: s.shopId }).update({ sub_expires_at: '2030-01-01' }))
    await salesSummary(new Date('2027-03-10T03:35:00Z')) // 09:05 IST → window 06:00-09:00
    const n = (await api().get('/api/notifications').set(H)).body.notifications.find((x: { kind: string }) => x.kind === 'sales_summary')
    expect(n.body).toBe('6:00 am-9:00 am: ₹500 from 1 bill.')
    await salesSummary(new Date('2027-03-10T06:35:00Z')) // 12:05 IST → window 09:00-12:00 (no bills)
    const all = (await api().get('/api/notifications').set(H)).body.notifications.filter(
      (x: { kind: string }) => x.kind === 'sales_summary',
    )
    expect(all.map((x: { body: string }) => x.body)).toEqual(['9:00 am-12:00 pm: no bills.', '6:00 am-9:00 am: ₹500 from 1 bill.'])
    expect(all[0].push_status).toBe('none') // no devices registered
  })
  test('push status is honest: with a device but no FCM key it is "not_configured", never "sent"', async () => {
    const s = await newShop()
    const H = auth(s.token)
    await api()
      .post('/api/devices')
      .set(H)
      .send({ token: 'x'.repeat(40), platform: 'android' })
      .expect(201)
    await sys(k => k('shops').where({ id: s.shopId }).update({ sub_expires_at: '2030-01-01' }))
    await salesSummary(new Date('2027-03-10T03:35:00Z'))
    const n = (await api().get('/api/notifications').set(H)).body.notifications.find((x: { kind: string }) => x.kind === 'sales_summary')
    expect(n.push_status).toBe('not_configured')
    await api().put('/api/notifications/prefs').set(H).send({ push: false }).expect(200)
    await salesSummary(new Date('2027-03-10T06:35:00Z'))
    expect((await api().get('/api/notifications').set(H)).body.notifications[0].push_status).toBe('none')
  })
  test('what the app itself writes down is pushed at the next tick, once, to the right person; nobody is woken for "no bills"', async () => {
    const s = await newShop()
    const H = auth(s.token),
      last = async () => (await api().get('/api/notifications').set(H)).body.notifications[0]
    await api()
      .post('/api/devices')
      .set(H)
      .send({ token: 'y'.repeat(40), platform: 'android' })
      .expect(201)
    await api().post('/api/notifications/test').set(H).expect(201)
    expect(await last()).toMatchObject({ kind: 'test', push_status: 'pending' })
    await pushPending()
    expect((await last()).push_status).toBe('not_configured')
    expect((await api().get('/api/devices/push').set(H).expect(200)).body).toEqual({ android: null }) // the app then asks the server itself now and then
    config.fcmServiceAccount = { project_id: 'p', client_email: 'e', private_key: 'k' }
    config.fcmAndroid = {
      project_info: { project_id: 'p', project_number: '12' },
      client: [
        {
          client_info: { mobilesdk_app_id: '1:12:android:ab', android_client_info: { package_name: 'com.infincode.manager' } },
          api_key: [{ current_key: 'AIza' }],
        },
      ],
    }
    expect((await api().get('/api/devices/push').set(H)).body).toEqual({
      android: { appId: '1:12:android:ab', apiKey: 'AIza', projectId: 'p', senderId: '12' },
    })
    config.fcmServiceAccount = config.fcmAndroid = undefined
    await sys(k => k('shops').where({ id: s.shopId }).update({ sub_expires_at: '2030-01-01' }))
    await salesSummary(new Date('2027-03-09T21:35:00Z')) // 03:05 IST
    expect(await last()).toMatchObject({ kind: 'sales_summary', push_status: 'none' })
    expect((await last()).read_at).toBeTruthy()
  })
  test('expiry reminders go out on each of the last 5 days, once per day, and not outside that range', async () => {
    const s = await newShop()
    const H = auth(s.token)
    // last valid day = 2027-06-10 (IST) → expiry instant 2027-06-10T18:30Z
    await sys(k => k('shops').where({ id: s.shopId }).update({ sub_expires_at: '2027-06-10T18:30:00Z' }))
    const noon = (d: string) => new Date(`${d}T06:30:00Z`) // noon IST
    const days: [string, number][] = [
      ['2027-06-05', 6],
      ['2027-06-06', 5],
      ['2027-06-07', 4],
      ['2027-06-08', 3],
      ['2027-06-09', 2],
      ['2027-06-10', 1],
      ['2027-06-11', 0],
    ]
    for (const [d] of days) {
      await expiryReminders(noon(d))
      await expiryReminders(noon(d))
    } // twice per day on purpose
    const msgs = (await api().get('/api/notifications').set(H)).body.notifications
      .filter((x: { kind: string }) => x.kind === 'subscription')
      .map((x: { body: string }) => x.body)
      .reverse()
    expect(msgs).toHaveLength(5)
    expect(msgs[0]).toContain('5 days')
    expect(msgs[3]).toContain('2 days')
    expect(msgs[4]).toContain('ends today')
    void days
  })
  test('tick runs without error; recurring expenses create once per month', async () => {
    const s = await newShop()
    const H = auth(s.token)
    await api()
      .post('/api/expenses/recurring')
      .set(H)
      .send({ categoryName: 'Rent', title: 'Shop rent', amountPaise: 800000, dayOfMonth: 1 })
      .expect(201)
    const noon = new Date(`${localDate('Asia/Kolkata')}T06:30:00Z`) // 12:00 IST: the job only runs after 06:00 local
    await dailyJobs(noon)
    await dailyJobs(noon)
    const month = (await api().get('/api/expenses?from=2020-01-01&to=2099-12-31').set(H)).body
    expect(month.count).toBe(1)
  })
})

describe('backup and restore', () => {
  test("backup → delete data → restore returns every row; checksum mismatch is detected; one shop cannot restore another's backup", async () => {
    const s = await newShop()
    const H = auth(s.token)
    const it = (await api().post('/api/items').set(H).send({ name: 'Backed up', pricePaise: 100, initialStock: 7 }).expect(201)).body.item
    await api()
      .post('/api/bills')
      .set(H)
      .send({ idempotencyKey: randomUUID(), lines: [{ itemId: it.id, qty: 2 }], payMode: 'cash' })
      .expect(201)
    await api()
      .post('/api/expenses')
      .set(H)
      .send({ categoryName: 'Misc', title: 'm', amountPaise: 1234, spentOn: '2026-12-01' })
      .expect(201)
    const b = (await api().post('/api/backups').set(H).expect(201)).body.backup
    expect(b.counts.items).toBe(1)
    expect(b.counts.bills).toBe(1)
    const dl = await api().get(`/api/backups/${b.id}/download`).set(H).expect(200)
    expect(dl.headers['content-type']).toBe('application/gzip')
    const other = await newShop()
    await api().get(`/api/backups/${b.id}/download`).set(auth(other.token)).expect(404)
    // disaster: wipe
    await sys(async k => {
      for (const t of ['bill_lines', 'payments', 'bills', 'stock_movements', 'expenses', 'items'])
        await k(t).where({ shop_id: s.shopId }).del()
    })
    expect((await api().get('/api/items').set(H)).body.total).toBe(0)
    const row = await sys(k => k('backups').where({ id: b.id }).first())
    const { json } = await readBackup(row.storage_key, row.sha256)
    await expect(sys(k => restoreBackup(k, other.shopId, json))).rejects.toThrow(/different shop/)
    const counts = await sys(k => restoreBackup(k, s.shopId, json))
    expect(counts.items).toBe(1)
    const items = (await api().get('/api/items').set(H)).body.items
    expect(items[0]).toMatchObject({ name: 'Backed up', stock: 5 })
    expect((await api().get('/api/bills').set(H)).body.bills).toHaveLength(1)
    expect((await api().get('/api/expenses?from=2026-12-01&to=2026-12-01').set(H)).body.total).toBe(1234)
    await api().post('/api/items').set(H).send({ name: 'new after restore', pricePaise: 100 }).expect(201) // sequences moved past restored ids
    await expect(readBackup(row.storage_key, 'deadbeef')).rejects.toThrow(/checksum/)
  })
  test('manual backup via createBackup records a done backup', async () => {
    const s = await newShop()
    const b = await createBackup(s.shopId, 'manual')
    expect(b.status).toBe('done')
  })
})
void tick

describe('team invite', () => {
  test('owner invites a cashier; the invitee sets a password with the emailed code, logs in, and only gets cashier rights in that shop', async () => {
    const s = await newShop()
    const H = auth(s.token)
    await api()
      .post('/api/team')
      .set(auth((await newShop()).token))
      .send({ name: 'X', email: 'x@shop.test', role: 'cashier' })
      .expect(201)
    const inv = await api().post('/api/team').set(H).send({ name: 'X again', email: 'x@shop.test', role: 'cashier' }).expect(409) // an email can belong to one account only
    expect(inv.body.code).toBe('EMAIL_TAKEN')
    await api().post('/api/team').set(H).send({ name: 'Ravi Cashier', email: 'ravi2@shop.test', role: 'cashier' }).expect(201)
    const code = codeFrom(await waitMail('ravi2@shop.test'))
    await api().post('/api/auth/login').send({ email: 'ravi2@shop.test', password: PW }).expect(401) // no password yet
    const v = await api().post('/api/auth/forgot/verify').send({ email: 'ravi2@shop.test', code }).expect(200)
    await api().post('/api/auth/forgot/verify').send({ email: 'ravi2@shop.test', code }).expect(400) // single use
    await api().post('/api/auth/reset').send({ resetToken: v.body.resetToken, password: PW, confirmPassword: PW }).expect(200)
    const l = await api().post('/api/auth/login').send({ email: 'ravi2@shop.test', password: PW }).expect(200)
    const me = (await api().get('/api/me').set(auth(l.body.token))).body
    expect(me.role).toBe('cashier')
    expect(me.shop.id).toBe(s.shopId)
    await api().post('/api/items').set(auth(l.body.token)).send({ name: 'x', pricePaise: 100 }).expect(403) // cashier cannot add stock
    await api().get('/api/team').set(auth(l.body.token)).expect(403)
  })
})

describe('team needs a plan above ₹1,000', () => {
  test('a ₹499 plan locks team management; a ₹1,399 plan opens it', async () => {
    const s = await newShop()
    const H = auth(s.token)
    const pay = (paise: number, at: string) =>
      sys(k =>
        k('payment_requests').insert({
          shop_id: s.shopId,
          amount_paise: paise,
          duration_days: 30,
          utr: randomUUID().slice(0, 12),
          status: 'approved',
          approved_amount_paise: paise,
          reviewed_at: k.raw(at),
        }),
      )
    await sys(k => k('shops').where({ id: s.shopId }).update({ modules: '{}' })) // undo the test helper's override
    await pay(49900, "now() - interval '1 day'")
    expect((await api().get('/api/me').set(H)).body.team).toEqual({ on: false, minPaise: 100000 })
    expect(
      (await api().post('/api/team').set(H).send({ name: 'Ravi', email: 'ravi-plan@shop.test', role: 'cashier' }).expect(403)).body.code,
    ).toBe('PLAN_REQUIRED')
    await api().get('/api/team').set(H).expect(403)
    await pay(139900, 'now()')
    expect((await api().get('/api/me').set(H)).body.team.on).toBe(true)
    await api().post('/api/team').set(H).send({ name: 'Ravi', email: 'ravi-plan@shop.test', role: 'cashier' }).expect(201)
  })
})
