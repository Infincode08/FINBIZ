import { expect, test } from 'vitest'
import { spoken } from './native'

test('amounts are read as words and lines as sentences', () => {
  expect(spoken('ABC ने 2 बार में ₹1,23,456 की ख़रीदारी की है। उधार -₹50.50 है।', 'hi')).toBe('ABC ने 2 बार में 123456 रुपये की ख़रीदारी की है। उधार माइनस 50.50 रुपये है।')
  expect(spoken('Sales ₹2,000.\nNo udhaar.', 'en')).toBe('Sales 2000 rupees. No udhaar.')
})
