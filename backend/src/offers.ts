import type { Line } from './bill'

export type Offer = {
  id: number; type: 'pct' | 'flat' | 'bxgy' | 'combo' | 'loyalty'; value: number; buy_qty: number | null; get_qty: number | null
  min_bill_paise: number; max_discount_paise: number | null; applies_to: 'all' | 'category' | 'items'; category: string | null; item_ids: number[] | null
  starts_at: Date | null; ends_at: Date | null; active: boolean
}

/** Discount in paise that an offer gives on these lines, or an error message why it can't be used. */
export function offerDiscount(o: Offer, lines: (Line & { category?: string | null })[], now = new Date()): { discount: number } | { error: string } {
  if (!o.active || (o.starts_at && now < o.starts_at) || (o.ends_at && now > o.ends_at)) return { error: 'This offer is not active' }
  const sub = lines.reduce((s, l) => s + l.price * l.qty, 0)
  if (sub < o.min_bill_paise) return { error: `Offer needs a bill of at least ₹${o.min_bill_paise / 100}` }
  const eligible = lines.filter(l => o.applies_to === 'all' || (o.applies_to === 'category' ? l.category === o.category : o.item_ids?.includes(l.itemId ?? -1)))
  if (!eligible.length) return { error: 'No item in this bill is part of the offer' }
  const base = eligible.reduce((s, l) => s + l.price * l.qty, 0)
  let d = 0
  if (o.type === 'pct') d = Math.round(base * o.value / 100)
  else if (o.type === 'flat') d = Math.round(o.value * 100)
  else if (o.type === 'bxgy') {
    // free units are the cheapest eligible pieces
    const units = eligible.flatMap(l => Array(l.qty).fill(l.price) as number[]).sort((a, b) => a - b)
    const free = Math.floor(units.length / ((o.buy_qty ?? 1) + (o.get_qty ?? 1))) * (o.get_qty ?? 1)
    d = units.slice(0, free).reduce((s, p) => s + p, 0)
  } else return { error: 'This offer type is applied by the shop manually' }
  if (o.max_discount_paise) d = Math.min(d, o.max_discount_paise)
  return { discount: Math.min(d, base) }
}
