import { afterAll, beforeAll, expect, test, vi } from 'vitest'
import knexLib from 'knex'
import kf from '../knexfile'
import { api, auth, closeDb, newShop, PW, resetDb } from './helpers'
beforeAll(resetDb)
afterAll(closeDb)

test('a kept sign-in lasts 7 days from the last time the app was opened', async () => {
  const s = await newShop()
  const token = (await api().post('/api/auth/login').send({ email: s.email, password: PW, remember: true }).expect(200)).body.token
  const o = knexLib({ ...kf, connection: process.env.MIGRATION_DATABASE_URL })
  await o('sessions')
    .where({ user_id: s.userId, remember: true })
    .update({ last_seen_at: o.raw("now() - interval '1 hour'"), expires_at: o.raw("now() + interval '1 day'") })
  await api().get('/api/me').set(auth(token)).expect(200)
  await vi.waitFor(async () => {
    const r = await o('sessions')
      .where({ user_id: s.userId, remember: true })
      .first(o.raw('extract(epoch from expires_at - now()) / 86400 as days'))
    expect(Number(r.days)).toBeGreaterThan(6.9)
  })
  await o.destroy()
})
