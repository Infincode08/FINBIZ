import { expect, test } from 'vitest'
import { offerDiscount, type Offer } from '../src/offers'

const base: Offer = {
  id: 1,
  type: 'pct',
  value: 20,
  buy_qty: null,
  get_qty: null,
  min_bill_paise: 200000,
  max_discount_paise: null,
  applies_to: 'all',
  category: null,
  item_ids: null,
  starts_at: null,
  ends_at: null,
  active: true,
  segment: 'all',
  usage_limit: null,
  limit_per_customer: null,
}
const shirt = { itemId: 1, name: 'Shirt', gst: 5, qty: 3, price: 50000, cost: 30000, category: 'Shirts' }
const jeans = { itemId: 2, name: 'Jeans', gst: 5, qty: 1, price: 180000, cost: 100000, category: 'Jeans' }

test('percent off with minimum bill and cap', () => {
  expect(offerDiscount(base, [shirt])).toEqual({ error: 'Offer needs a bill of at least ₹2000' })
  expect(offerDiscount(base, [shirt, jeans])).toEqual({ discount: 66000 })
  expect(offerDiscount({ ...base, max_discount_paise: 50000 }, [shirt, jeans])).toEqual({ discount: 50000 })
})
test('buy 2 get 1 on a category gives the cheapest piece free', () => {
  const o = {
    ...base,
    type: 'bxgy' as const,
    buy_qty: 2,
    get_qty: 1,
    min_bill_paise: 0,
    applies_to: 'category' as const,
    category: 'Shirts',
  }
  expect(offerDiscount(o, [shirt, jeans])).toEqual({ discount: 50000 })
})
test('expired offer is refused', () => {
  expect(offerDiscount({ ...base, ends_at: new Date(2020, 0, 1) }, [shirt, jeans])).toEqual({ error: 'This offer has expired' })
})
