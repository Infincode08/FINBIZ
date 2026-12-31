import { expect, test, vi } from 'vitest'

const download = vi.fn(async (o: { version: string }) => ({ id: 'b1', version: o.version }))
vi.mock('./native', () => ({ isNative: true, isAndroid: true }))
vi.mock('./api', () => ({ apiBase: () => 'https://x' }))
vi.mock('@capgo/capacitor-updater', () => ({ CapacitorUpdater: { current: async () => ({ bundle: { id: 'builtin' } }), list: async () => ({ bundles: [] }), download } }))

// The Android updater rejects a download without a checksum ("Failed to download from ..."), so no update ever installed.
test('the update download carries the checksum', async () => {
  vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ version: 'new', native: 1, checksum: 'c0ffee' })))
  const { checkUpdate } = await import('./update')
  expect(await checkUpdate()).toEqual({ kind: 'web', id: 'b1' })
  expect(download).toHaveBeenCalledWith({ url: 'https://x/api/app-update/web.zip', version: 'new', checksum: 'c0ffee' })
})
