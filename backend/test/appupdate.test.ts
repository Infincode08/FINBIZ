import { createHash } from 'node:crypto'
import { describe, expect, test, vi } from 'vitest'
import { api } from './helpers'

// The phone downloads new screens from our server, which fetches them from the release.
describe('app update', () => {
  test('a zip that does not match the published checksum is not handed on', async () => {
    vi.stubGlobal('fetch', vi.fn(async (u: string) => u.endsWith('latest.json') ? new Response(JSON.stringify({ version: 'old', native: 5, checksum: '00' })) : new Response('new zip')))
    await api().get('/api/app-update/web.zip').expect(502)
    vi.unstubAllGlobals()
  })
  test('/api/app-update/web.zip hands on the release zip', async () => {
    const zip = Buffer.from('PK-fake-zip')
    vi.stubGlobal('fetch', vi.fn(async (u: string) => u.endsWith('latest.json') ? new Response(JSON.stringify({ version: 'abc', native: 5, checksum: createHash('sha256').update(zip).digest('hex') })) : new Response(zip)))
    const r = await api().get('/api/app-update/web.zip').buffer(true).parse((res, cb) => { const c: Buffer[] = []; res.on('data', d => c.push(d)); res.on('end', () => cb(null, Buffer.concat(c))) }).expect(200)
    expect(r.headers['content-type']).toContain('application/zip'); expect(r.body.equals(zip)).toBe(true)
    vi.unstubAllGlobals()
  })
})
