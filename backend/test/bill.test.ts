import { expect, test } from 'vitest'
import { calcTotals, billNo, rs } from '../src/bill'

const shirt = { name: 'Shirt', gst: 5, qty: 2, price: 50000, cost: 30000 }
const jeans = { name: 'Jeans', gst: 5, qty: 1, price: 90000, cost: 60000 }

test('no GST: total is subtotal minus discount, profit is net minus cost', () => {
  const t = calcTotals([shirt, jeans], 15000, 'none')
  expect(t.sub).toBe(190000)
  expect(t.total).toBe(175000)
  expect(t.profit).toBe(175000 - 120000)
})

test('inclusive GST splits out tax and keeps the total', () => {
  const t = calcTotals([shirt, jeans], 0, 'regular')
  expect(t.total).toBe(190000)
  expect(t.taxable + t.cgst + t.sgst + t.roundOff).toBe(190000)
  expect(t.cgst + t.sgst).toBe(190000 - Math.round((190000 * 100) / 105))
})

test('exclusive GST adds tax on top, IGST for other state', () => {
  const t = calcTotals([jeans], 0, 'regular', false, true)
  expect(t.igst).toBe(4500)
  expect(t.cgst).toBe(0)
  expect(t.total).toBe(94500)
})

test('discount never exceeds subtotal', () => {
  expect(calcTotals([jeans], 999999, 'none').total).toBe(0)
})

test('bill number and rupee format', () => {
  expect(billNo('SG/', 12, new Date(2026, 11, 10))).toBe('SG/26-27/0012')
  expect(billNo('SG/', 1, new Date(2027, 1, 1))).toBe('SG/26-27/0001')
  expect(rs(12500000)).toBe('₹1,25,000')
  expect(rs(10690)).toBe('₹106.90')
  expect(rs(-5)).toBe('−₹0.05')
})
