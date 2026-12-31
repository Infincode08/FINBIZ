import { expect, test } from 'vitest'
import { actual, planned } from './pnl'

test('the one-page P&L adds up to the statement and to the plan', () => {
  const rows = Object.entries({
    revenue: 1000,
    cogs: -600,
    gross: 400,
    4100: 50,
    4030: 0,
    ebitda: 300,
    ebit: 280,
    4200: 10,
    pbt: 270,
    pat: 240,
  }).map(([key, amount]) => ({ key, amount }))
  expect(actual(rows)).toMatchObject({
    cos: 600,
    other: 50,
    opex: 150,
    da: 20,
    interest: 20,
    tax: 30,
    gross: 400,
    ebitda: 300,
    ebit: 280,
    pbt: 270,
    pat: 240,
    grossPct: 40,
  })
  expect(planned({ revenue: 500, cos: 300, opex: 50, tax: 20 }, 3)).toMatchObject({ gross: 600, ebitda: 450, pat: 390 })
  expect(planned({}, 1).grossPct).toBeNull()
})
