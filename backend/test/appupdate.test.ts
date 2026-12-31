import { createHash } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest'
import { appUpdates } from '../src/jobs'
import { api, auth, closeDb, newShop, resetDb } from './helpers'

beforeAll(resetDb)
afterAll(closeDb)

// The phone downloads new screens from our server, which fetches them from the release.
describe('app update', () => {
  test('a zip that does not match the published checksum is not handed on', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (u: string) =>
        u.endsWith('latest.json') ? new Response(JSON.stringify({ version: 'old', native: 5, checksum: '00' })) : new Response('new zip'),
      ),
    )
    await api().get('/api/app-update/web.zip').expect(502)
    vi.unstubAllGlobals()
  })
  test('/api/app-update/web.zip hands on the release zip', async () => {
    const zip = Buffer.from('PK-fake-zip')
    vi.stubGlobal(
      'fetch',
      vi.fn(async (u: string) =>
        u.endsWith('latest.json')
          ? new Response(JSON.stringify({ version: 'abc', native: 5, checksum: createHash('sha256').update(zip).digest('hex') }))
          : new Response(zip),
      ),
    )
    const r = await api()
      .get('/api/app-update/web.zip')
      .buffer(true)
      .parse((res, cb) => {
        const c: Buffer[] = []
        res.on('data', d => c.push(d))
        res.on('end', () => cb(null, Buffer.concat(c)))
      })
      .expect(200)
    expect(r.headers['content-type']).toContain('application/zip')
    expect(r.body.equals(zip)).toBe(true)
    vi.unstubAllGlobals()
  })
})

describe('app update alert', () => {
  const day = new Date('2026-12-28T06:30:00Z'),
    night = new Date('2026-12-28T20:30:00Z') // noon and 2 am in India
  test('each new release is told once to every shop that was there before it, and never at night', async () => {
    const shop = await newShop()
    const told = async (t: string) =>
      (await api().get('/api/notifications').set(auth(t)).expect(200)).body.notifications.filter((n: any) => n.kind === 'app_update')
    expect(await appUpdates(day, null)).toBe(0) // GitHub did not answer
    expect(await appUpdates(day, { version: 'v1' })).toBe(0) // already out when the job first runs
    expect(await appUpdates(day, { version: 'v1' })).toBe(0)
    expect(await appUpdates(night, { version: 'v2' })).toBe(0)
    const later = await newShop()
    expect(await appUpdates(day, { version: 'v2' })).toBe(1)
    expect(await appUpdates(day, { version: 'v2' })).toBe(0)
    expect(await told(shop.token)).toMatchObject([{ title: 'FinBiz update available', push_status: 'pending' }])
    expect(await told(later.token)).toEqual([])
    expect(await appUpdates(night, { version: 'v3' })).toBe(0)
    expect(await appUpdates(day, { version: 'v4' })).toBe(2) // v3 was replaced before morning: one alert, not two
    expect(await told(shop.token)).toHaveLength(2)
  })
})
