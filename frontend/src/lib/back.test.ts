import { expect, test } from 'vitest'
import { backStep } from './back'

test('Back leaves the app from home, closes a sheet first, and never loops a blocked shop', () => {
  expect(backStep('/', 7, false, false)).toBe('leave')
  expect(backStep('/', 7, true, false)).toBe('close')
  expect(backStep('/login', 0, false, false)).toBe('leave')
  expect(backStep('/pnl', 2, false, false)).toBe('back')
  expect(backStep('/pnl', 0, false, false)).toBe('home')
  expect(backStep('/subscription', 3, false, true)).toBe('leave')
  expect(backStep('/subscription', 3, false, false)).toBe('back')
})
