import { describe, expect, test, vi } from 'vitest'
import { api } from './helpers'

// The phone downloads new screens from our server, which fetches them from the release.
describe('app update', () => {
  test('/api/app-update/web.zip hands on the release zip', async () => {
    const zip = Buffer.from('PK-fake-zip')
    vi.stubGlobal('fetch', vi.fn(async (u: string) => u.endsWith('latest.json') ? new Response(JSON.stringify({ version: 'abc', native: 5 })) : new Response(zip)))
    const r = await api().get('/api/app-update/web.zip').buffer(true).parse((res, cb) => { const c: Buffer[] = []; res.on('data', d => c.push(d)); res.on('end', () => cb(null, Buffer.concat(c))) }).expect(200)
    expect(r.headers['content-type']).toContain('application/zip'); expect(r.body.equals(zip)).toBe(true)
    vi.unstubAllGlobals()
  })
})
