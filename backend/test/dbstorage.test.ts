import { afterAll, beforeAll, expect, test, vi } from 'vitest'
vi.hoisted(() => {
  process.env.STORAGE_DRIVER = 'db'
})
import { deleteObject, getObject, putObject } from '../src/storage'
import { closeDb, resetDb } from './helpers'
beforeAll(resetDb)
afterAll(closeDb)

test('STORAGE_DRIVER=db keeps files in the database byte for byte', async () => {
  const body = Buffer.from([0, 255, 137, 80, 10, 13])
  await putObject('platform/qr/1', Buffer.from('old'), 'image/png')
  await putObject('platform/qr/1', body, 'image/png')
  expect((await getObject('platform/qr/1')).equals(body)).toBe(true)
  await deleteObject('platform/qr/1')
  await expect(getObject('platform/qr/1')).rejects.toThrow('File not found')
})
