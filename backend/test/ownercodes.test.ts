import { afterAll, beforeAll, expect, test } from 'vitest'
import { config } from '../src/config'
import { api, auth, closeDb, newAdmin, PW, resetDb } from './helpers'
beforeAll(resetDb)
afterAll(() => {
  config.ownerCodes = false
  return closeDb()
})

test('OWNER_CODES: only the signed-in owner can read a code, and the code signs the shop up without activating it', async () => {
  config.ownerCodes = true
  const email = 'oc@example.com',
    admin = await newAdmin()
  await api()
    .post('/api/auth/register')
    .send({ shopName: 'Code Store', ownerName: 'Code Owner', email, mobile: '9833333334', password: PW, confirmPassword: PW })
    .expect(202)
  await api().get('/api/test/code').query({ email }).expect(404)
  await api().get('/api/admin/codes').expect(401)
  const r = (await api().get('/api/admin/codes').set(auth(admin)).expect(200)).body
  expect(r.codes).toHaveLength(1)
  expect(r.codes[0]).toMatchObject({ email, reason: 'Verify your email' })
  const v = await api().post('/api/auth/verify-email').send({ email, code: r.codes[0].code }).expect(200)
  await api().get('/api/admin/codes').set(auth(v.body.token)).expect(401) // a shopkeeper's session is not the owner's
  await api().post('/api/items').set(auth(v.body.token)).send({ name: 'X', pricePaise: 100 }).expect(402) // still waits for the owner's approval
})
