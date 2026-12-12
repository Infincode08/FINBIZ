import { afterAll, beforeAll, expect, test } from 'vitest'
import { api, closeDb, newShop, resetDb, auth } from './helpers'
beforeAll(resetDb); afterAll(closeDb)
test('migrations run, a shop registers, verifies and loads /me', async () => {
  const s = await newShop()
  const me = await api().get('/api/me').set(auth(s.token)).expect(200)
  expect(me.body.role).toBe('owner'); expect(me.body.access.level).toBe('full')
})
