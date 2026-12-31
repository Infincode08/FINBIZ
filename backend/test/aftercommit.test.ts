import type { Response } from 'express'
import { expect, test } from 'vitest'
import { afterCommit } from '../src/util'

const fake = () => {
  const sent: unknown[] = []
  const res = {
    json: (b: unknown) => {
      sent.push(b)
      return res
    },
  } as unknown as Response
  return { res, sent }
}

test('the answer leaves only after the transaction has finished', async () => {
  const { res, sent } = fake()
  await afterCommit(res, async () => {
    res.json({ ok: true })
    await new Promise(r => setTimeout(r, 5))
    expect(sent).toEqual([])
  })
  expect(sent).toEqual([{ ok: true }])
})
test('nothing is answered when the transaction fails, and the error handler can still answer', async () => {
  const { res, sent } = fake()
  await expect(
    afterCommit(res, async () => {
      res.json({ ok: true })
      throw new Error('commit failed')
    }),
  ).rejects.toThrow('commit failed')
  expect(sent).toEqual([])
  res.json({ error: 'x' })
  expect(sent).toEqual([{ error: 'x' }])
})
