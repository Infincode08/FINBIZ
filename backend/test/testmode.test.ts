import { afterAll, beforeAll, expect, test } from 'vitest'
import { config } from '../src/config'
import { api, auth, closeDb, PW, resetDb } from './helpers'
beforeAll(resetDb)
afterAll(() => {
  config.testMode = false
  return closeDb()
})

test('TEST_MODE: code is readable through /api/test/code and the new shop is active right after verifying; off by default', async () => {
  const email = 'tm@example.com',
    body = { shopName: 'Test Store', ownerName: 'Test Owner', email, mobile: '9833333333', password: PW, confirmPassword: PW }
  await api().get('/api/test/code').query({ email }).expect(404) // off unless TEST_MODE is set
  config.testMode = true
  await api().post('/api/auth/register').send(body).expect(202)
  const code = (await api().get('/api/test/code').query({ email }).expect(200)).body.code as string
  expect(code).toMatch(/^\d{6}$/)
  const v = await api().post('/api/auth/verify-email').send({ email, code }).expect(200)
  await api().post('/api/items').set(auth(v.body.token)).send({ name: 'X', pricePaise: 100 }).expect(201) // writes allowed = not read-only
})
