import type { Line } from './bill'

export type Offer = {
  id: number
  type: 'pct' | 'flat' | 'bxgy' | 'combo' | 'loyalty'
  value: number
  buy_qty: number | null
  get_qty: number | null
  min_bill_paise: number
  max_discount_paise: number | null
  applies_to: 'all' | 'category' | 'items'
  category: string | null
  item_ids: number[] | null
  starts_at: Date | null
  ends_at: Date | null
  active: boolean
  segment: string
  usage_limit: number | null
  limit_per_customer: number | null
}
export type OfferContext = {
  used: number
  usedByCustomer: number
  customer?: { visits: number; spent: number; lastVisit: Date | null; createdAt: Date } | null
}

/** Discount in paise that an offer gives on these lines, or an error message why it can't be used. Pure: all inputs are passed in. */
export function offerDiscount(
  o: Offer,
  lines: (Line & { category?: string | null })[],
  now = new Date(),
  ctx?: OfferContext,
): { discount: number } | { error: string } {
  if (!o.active) return { error: 'This offer is switched off' }
  if (o.starts_at && now < o.starts_at) return { error: 'This offer has not started yet' }
  if (o.ends_at && now > o.ends_at) return { error: 'This offer has expired' }
  if (ctx) {
    if (o.usage_limit && ctx.used >= o.usage_limit) return { error: 'This offer has reached its usage limit' }
    if (o.limit_per_customer && ctx.usedByCustomer >= o.limit_per_customer) return { error: 'This customer already used this offer' }
    if (o.segment !== 'all') {
      const c = ctx.customer
      if (!c) return { error: 'Add the customer to use this offer' }
      const ok =
        o.segment === 'vip'
          ? c.spent >= 2500000
          : o.segment === 'regular'
            ? c.visits >= 5
            : o.segment === 'new'
              ? now.getTime() - +c.createdAt < 30 * 86400000
              : o.segment === 'inactive'
                ? !c.lastVisit || now.getTime() - +c.lastVisit > 60 * 86400000
                : true
      if (!ok) return { error: `This offer is only for ${o.segment} customers` }
    }
  }
  const lineNet = (l: Line) => l.price * l.qty - Math.min(l.disc ?? 0, l.price * l.qty)
  const sub = lines.reduce((s, l) => s + lineNet(l), 0)
  if (sub < o.min_bill_paise) return { error: `Offer needs a bill of at least ₹${o.min_bill_paise / 100}` }
  const eligible = lines.filter(
    l => o.applies_to === 'all' || (o.applies_to === 'category' ? l.category === o.category : o.item_ids?.includes(l.itemId ?? -1)),
  )
  if (!eligible.length) return { error: 'No item in this bill is part of the offer' }
  const base = eligible.reduce((s, l) => s + lineNet(l), 0)
  let d = 0
  if (o.type === 'pct') d = Math.round((base * o.value) / 100)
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
