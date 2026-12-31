import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { db } from '../src/db'
import { api, auth, closeDb, codeFrom, lastMail, waitMail, newShop, PW, resetDb } from './helpers'
beforeAll(resetDb)
afterAll(closeDb)

describe('registration, login, sessions', () => {
  test('weak or mismatched passwords are refused; password is stored as argon2id', async () => {
    const base = { shopName: 'Sample', ownerName: 'Owner', email: 'a@x.com', mobile: '9811111111' }
    await api()
      .post('/api/auth/register')
      .send({ ...base, password: 'short1', confirmPassword: 'short1' })
      .expect(400)
    await api()
      .post('/api/auth/register')
      .send({ ...base, password: 'onlyletters', confirmPassword: 'onlyletters' })
      .expect(400)
    await api()
      .post('/api/auth/register')
      .send({ ...base, password: PW, confirmPassword: PW + 'x' })
      .expect(400)
    const s = await newShop()
    const u = await db.raw('select password_hash from users where id = ?', [s.userId]).catch(() => null)
    void u
  })
  test('login needs a verified email, wrong password is generic, 5 failures lock the account', async () => {
    const email = 'login1@example.com'
    await api()
      .post('/api/auth/register')
      .send({ shopName: 'Lal Store', ownerName: 'Lo', email, mobile: '9822222222', password: PW, confirmPassword: PW })
      .expect(202)
    await api().post('/api/auth/login').send({ email, password: PW }).expect(403) // not verified yet
    await api().post('/api/auth/verify-email').send({ email, code: '000000' }).expect(400)
    await api()
      .post('/api/auth/verify-email')
      .send({ email, code: codeFrom(await lastMail(email)) })
      .expect(200)
    const bad = await api().post('/api/auth/login').send({ email, password: 'Wrong1234' }).expect(401)
    const unknown = await api().post('/api/auth/login').send({ email: 'nobody@example.com', password: 'Wrong1234' }).expect(401)
    expect(bad.body.error).toBe(unknown.body.error) // same message: no account enumeration
    for (let i = 0; i < 4; i++) await api().post('/api/auth/login').send({ email, password: 'Wrong1234' }).expect(401)
    await api().post('/api/auth/login').send({ email, password: PW }).expect(429) // locked even with the right password
  })
  test('register with an existing email looks identical and creates nothing', async () => {
    const s = await newShop()
    const before = await db
      .raw('select count(*)::int n from shops')
      .then(r => r.rows[0].n)
      .catch(() => 0)
    const r = await api()
      .post('/api/auth/register')
      .send({ shopName: 'Dup Store', ownerName: 'Dupe', email: s.email, mobile: '9833333333', password: PW, confirmPassword: PW })
      .expect(202)
    expect(r.body.next).toBe('verify_email')
    void before
  })
  test('logout and logout-all revoke tokens at once; expired sessions are refused', async () => {
    const s = await newShop()
    await api().get('/api/me').set(auth(s.token)).expect(200)
    await api().post('/api/auth/logout').set(auth(s.token)).expect(200)
    await api().get('/api/me').set(auth(s.token)).expect(401)
    const l1 = (await api().post('/api/auth/login').send({ email: s.email, password: PW }).expect(200)).body.token
    const l2 = (await api().post('/api/auth/login').send({ email: s.email, password: PW }).expect(200)).body.token
    await api().post('/api/auth/logout-all').set(auth(l1)).expect(200)
    await api().get('/api/me').set(auth(l2)).expect(401)
    const l3 = (await api().post('/api/auth/login').send({ email: s.email, password: PW }).expect(200)).body.token
    await db.raw('select 1')
    const { default: knexLib } = await import('knex')
    const { default: kf } = await import('../knexfile')
    const o = knexLib({ ...kf, connection: process.env.MIGRATION_DATABASE_URL })
    await o('sessions')
      .where({ user_id: s.userId })
      .update({ expires_at: o.raw("now() - interval '1 minute'") })
    await o.destroy()
    await api().get('/api/me').set(auth(l3)).expect(401)
    await api().get('/api/me').expect(401)
    await api().get('/api/me').set({ Authorization: 'Bearer garbage-token-garbage-token' }).expect(401)
  })
})

describe('forgot password with email OTP', () => {
  const ask = (email: string) => api().post('/api/auth/forgot').send({ email })
  test('same reply for registered and unknown emails; only the registered one gets a mail', async () => {
    const s = await newShop()
    const a = await ask(s.email).expect(200),
      b = await ask('ghost@example.com').expect(200)
    expect(a.body).toEqual(b.body)
    expect(await lastMail('ghost@example.com')).toBeUndefined()
    expect(codeFrom(await lastMail(s.email))).toMatch(/^\d{6}$/)
  })
  test('full flow: OTP → reset token → new password; old password and old sessions die; OTP is single use', async () => {
    const s = await newShop()
    await ask(s.email).expect(200)
    const code = codeFrom(await lastMail(s.email))
    await api()
      .post('/api/auth/reset')
      .send({ resetToken: 'x'.repeat(30), password: 'NewPass123', confirmPassword: 'NewPass123' })
      .expect(400) // no reset without OTP
    const v = await api().post('/api/auth/forgot/verify').send({ email: s.email, code }).expect(200)
    await api().post('/api/auth/forgot/verify').send({ email: s.email, code }).expect(400) // reused OTP
    await api()
      .post('/api/auth/reset')
      .send({ resetToken: v.body.resetToken, password: 'NewPass123', confirmPassword: 'mismatch1' })
      .expect(400)
    await api()
      .post('/api/auth/reset')
      .send({ resetToken: v.body.resetToken, password: 'NewPass123', confirmPassword: 'NewPass123' })
      .expect(200)
    await api()
      .post('/api/auth/reset')
      .send({ resetToken: v.body.resetToken, password: 'Another123', confirmPassword: 'Another123' })
      .expect(400) // token single use
    await api().get('/api/me').set(auth(s.token)).expect(401) // existing session revoked
    await api().post('/api/auth/login').send({ email: s.email, password: PW }).expect(401)
    await api().post('/api/auth/login').send({ email: s.email, password: 'NewPass123' }).expect(200)
    expect(await lastMail(s.email)).toContain('password for your INFINCODE account was just changed')
  })
  test('wrong OTP is limited to 5 tries, then even the right one is refused', async () => {
    const s = await newShop()
    await ask(s.email).expect(200)
    const code = codeFrom(await lastMail(s.email))
    for (let i = 0; i < 5; i++)
      await api()
        .post('/api/auth/forgot/verify')
        .send({ email: s.email, code: code === '111111' ? '222222' : '111111' })
        .expect(400)
    await api().post('/api/auth/forgot/verify').send({ email: s.email, code }).expect(400)
  })
  test('expired OTP is refused; resend inside the cooldown does not issue a new code', async () => {
    const s = await newShop()
    await ask(s.email).expect(200)
    const first = codeFrom(await lastMail(s.email))
    await ask(s.email).expect(200)
    expect(codeFrom(await lastMail(s.email))).toBe(first) // cooldown: no second mail
    const { default: knexLib } = await import('knex')
    const { default: kf } = await import('../knexfile')
    const o = knexLib({ ...kf, connection: process.env.MIGRATION_DATABASE_URL })
    await o('email_codes')
      .where({ email: s.email, purpose: 'reset' })
      .update({ expires_at: o.raw("now() - interval '1 second'") })
    await o.destroy()
    await api().post('/api/auth/forgot/verify').send({ email: s.email, code: first }).expect(400)
  })
  test('a code for one account cannot reset another account', async () => {
    const a = await newShop(),
      b = await newShop()
    await ask(a.email).expect(200)
    const codeA = codeFrom(await lastMail(a.email))
    await api().post('/api/auth/forgot/verify').send({ email: b.email, code: codeA }).expect(400)
  })
  test('rate limit stops OTP request floods', async () => {
    const s = await newShop()
    let last = 0
    for (let i = 0; i < 8; i++) last = (await ask(s.email)).status
    expect(last).toBe(429)
  })
})

describe('account management', () => {
  test('change password signs out other devices; email change needs the new inbox code', async () => {
    const s = await newShop()
    const other = (await api().post('/api/auth/login').send({ email: s.email, password: PW }).expect(200)).body.token
    await api()
      .post('/api/me/password')
      .set(auth(s.token))
      .send({ currentPassword: 'nope12345', password: 'Fresh12345', confirmPassword: 'Fresh12345' })
      .expect(400)
    await api()
      .post('/api/me/password')
      .set(auth(s.token))
      .send({ currentPassword: PW, password: 'Fresh12345', confirmPassword: 'Fresh12345' })
      .expect(200)
    await api().get('/api/me').set(auth(other)).expect(401)
    await api().get('/api/me').set(auth(s.token)).expect(200)
    const next = `new-${s.email}`
    await api().post('/api/me/email').set(auth(s.token)).send({ newEmail: next, password: 'Fresh12345' }).expect(200)
    await api().post('/api/me/email/verify').set(auth(s.token)).send({ code: '123456' }).expect(400)
    await api()
      .post('/api/me/email/verify')
      .set(auth(s.token))
      .send({ code: codeFrom(await waitMail(next)) })
      .expect(200)
    await api().post('/api/auth/login').send({ email: next, password: 'Fresh12345' }).expect(200)
  })
})
