import { addDays, daysBetween, daysIn, monthEnd, monthsIn, sameDay, yearStart } from './days'

// Overall Analysis and Product Analysis. Pure, so the offline demo shows what the server would.
// Money in paise. `sales` is what customers were billed, `revenue` the same without GST; profit and margins are counted on revenue.
// `profit` is gross: less goods sold, direct expenses and stock lost. `expenses` are the rest, with udhaar given up; `round` is the rounding of bills to whole rupees.
export type DayRow = {
  day: string
  branch: number | null
  sales: number
  revenue: number
  bills: number
  profit: number
  expenses: number
  round: number
}
export type Sum = { sales: number; revenue: number; bills: number; profit: number; expenses: number; round: number; byHand: boolean }
export type History = { month: string; sales: number; expenses: number }

const zero = (): Sum => ({ sales: 0, revenue: 0, bills: 0, profit: 0, expenses: 0, round: 0, byHand: false })
const plus = (a: Sum, b: Omit<Sum, 'byHand'>) => {
  a.sales += b.sales
  a.revenue += b.revenue
  a.bills += b.bills
  a.profit += b.profit
  a.expenses += b.expenses
  a.round += b.round
}
/** Net profit, before what an accountant adds in the books. Not known when part of it is a typed-in month: nobody typed what those goods cost. */
export const netOf = (s: Sum) => (s.byHand ? null : s.profit - s.expenses + s.round)

/** What each period added up to. A month the app has no records for uses the figures the owner typed in, by the share of its days. */
export function sumOf(rows: DayRow[], hand: History[], from: string, to: string): Sum {
  const s = zero(),
    known = new Set(rows.map(r => r.day.slice(0, 7)))
  for (const r of rows) if (r.day >= from && r.day <= to) plus(s, r)
  for (const h of hand) {
    if (known.has(h.month)) continue
    const a = from > `${h.month}-01` ? from : `${h.month}-01`,
      z = to < monthEnd(h.month) ? to : monthEnd(h.month)
    if (a > z) continue
    const part = (daysBetween(a, z) + 1) / daysIn(h.month)
    s.sales += Math.round(h.sales * part)
    s.expenses += Math.round(h.expenses * part)
    s.byHand = true
  }
  return s
}
export type Pair = { key: 'day' | 'month' | 'year'; from: string; to: string; thenFrom: string; thenTo: string; now: Sum; then: Sum }

/** Every unfinished period is compared with the same stretch of the one before it. `yesterday`: yesterday up to this time of day. */
export function overall(o: {
  today: string
  rows: DayRow[]
  hand: History[]
  yesterday: Omit<Sum, 'byHand'>
  branches: { id: number | null; name: string }[]
}) {
  const { today, rows, hand } = o,
    y = addDays(today, -1),
    m0 = today.slice(0, 8) + '01',
    mThen = sameDay(today, -1),
    y0 = yearStart(today),
    yThen = sameDay(today, -12),
    y0Then = yearStart(yThen)
  const pair = (key: Pair['key'], from: string, to: string, thenFrom: string, thenTo: string): Pair => ({
    key,
    from,
    to,
    thenFrom,
    thenTo,
    now: sumOf(rows, hand, from, to),
    then: sumOf(rows, hand, thenFrom, thenTo),
  })
  const pairs = [
    { ...pair('day', today, today, y, y), then: { ...o.yesterday, byHand: false } },
    pair('month', m0, today, mThen.slice(0, 8) + '01', mThen),
    pair('year', y0, today, y0Then, yThen),
  ]
  const months = monthsIn(y0Then, today).map(month => ({ month, ...sumOf(rows, hand, `${month}-01`, monthEnd(month)) }))
  const branches =
    o.branches.length < 2
      ? []
      : o.branches.map(b => {
          const mine = rows.filter(r => r.branch === b.id)
          return { ...b, now: sumOf(mine, [], m0, today), then: sumOf(mine, [], mThen.slice(0, 8) + '01', mThen) }
        })
  return { today, pairs, months, branches }
}
/** Change in percent, or null when there is nothing to compare with. */
export const change = (now: number, then: number) => (then > 0 ? Math.round(((now - then) * 1000) / then) / 10 : null)
const share = (part: number, whole: number) => (whole > 0 ? Math.round((part * 1000) / whole) / 10 : null)
/** The indicator cards for one pair of periods. */
export function indicators(p: Pair) {
  const of = (s: Sum) => ({
    sales: s.sales,
    bills: s.byHand ? null : s.bills,
    average: s.byHand ? null : s.bills ? Math.round(s.sales / s.bills) : 0,
    margin: share(s.profit, s.revenue),
    expenseShare: s.byHand ? null : share(s.expenses, s.revenue),
    net: netOf(s),
  })
  return { now: of(p.now), then: of(p.then) }
}

// ---------- products ----------
export type Limits = { deadDays: number; slowDays: number }
const LIMITS: Limits = { deadDays: 60, slowDays: 90 }
export type ProductRow = {
  id: number | null
  name: string
  category: string
  stock: number
  cost: number
  price: number
  gst: number
  created: string
  active: boolean
  qty: number
  sales: number
  costOf: number // in the chosen dates, less returns
  last30: number
  before30: number
  lastSold: string | null
}
export type Product = ReturnType<typeof product>

function product(r: ProductRow, o: { today: string; limits: Limits; priceHasGst: boolean }) {
  const profit = r.sales - r.costOf,
    age = daysBetween(r.created, o.today),
    quiet = daysBetween(r.lastSold ?? r.created, o.today),
    stock = Math.max(0, r.stock)
  // Two pieces more or less is chance, not a trend.
  const diff = r.last30 - r.before30,
    trend =
      !r.last30 && !r.before30
        ? null
        : age < 60 && !r.before30
          ? 'new'
          : Math.abs(diff) >= 2 && Math.abs(diff) >= r.before30 * 0.2
            ? diff > 0
              ? 'rising'
              : 'falling'
            : 'steady'
  const cover = r.last30 > 0 ? Math.round((stock * 30) / r.last30) : null // days the stock lasts at this month's speed
  const state =
    !stock || !r.active || age < 30
      ? null
      : quiet >= o.limits.deadDays
        ? 'dead'
        : cover === null || cover > o.limits.slowDays
          ? 'slow'
          : null
  const net = o.priceHasGst ? (r.price * 100) / (100 + r.gst) : r.price // the shop's part of the price
  const room = r.cost > 0 && net > r.cost ? ((net - r.cost) * 100) / net : 0
  const off = state && r.cost > 0 ? Math.floor(Math.min(room, state === 'dead' ? 30 : 15) / 5) * 5 : 0 // never below cost
  return { ...r, profit, margin: r.costOf > 0 ? share(profit, r.sales) : null, trend, cover, quiet, state, stuck: stock * r.cost, off }
}

export function products(
  rows: ProductRow[],
  o: {
    today: string
    limits?: Partial<Limits>
    priceHasGst: boolean
    branches: { name: string; sales: number; profit: number; qty: number }[]
  },
) {
  const all = rows.map(r => product(r, { ...o, limits: { ...LIMITS, ...o.limits } })),
    moved = all.filter(p => p.qty || p.sales || p.costOf),
    sold = moved.filter(p => p.qty > 0 || p.sales > 0),
    N = 20
  const rank = (f: (p: Product) => number, of = sold) => {
    const s = [...of].sort((a, b) => f(b) - f(a))
    return { best: s.slice(0, N), worst: (s.length > N ? s.slice(N) : s).slice(-N).reverse() }
  }
  const cats = new Map<string, { category: string; sales: number; profit: number; qty: number }>()
  for (const p of moved) {
    const c = cats.get(p.category) ?? { category: p.category, sales: 0, profit: 0, qty: 0 }
    c.sales += p.sales
    c.profit += p.profit
    c.qty += p.qty
    cats.set(p.category, c)
  }
  const list = (s: 'dead' | 'slow') => {
    const l = all.filter(p => p.state === s).sort((a, b) => b.stuck - a.stuck)
    return { count: l.length, stuck: l.reduce((t, p) => t + p.stuck, 0), rows: l.slice(0, 200) }
  }
  // A product with no cost price would look like pure profit, so it is not ranked by profit.
  const costless = all.filter(p => p.active && p.id && !p.cost).sort((a, b) => b.sales - a.sales)
  const move = (t: string) =>
    sold
      .concat(all.filter(p => !p.qty))
      .filter(p => p.trend === t)
      .sort((a, b) => Math.abs(b.last30 - b.before30) - Math.abs(a.last30 - a.before30))
      .slice(0, N)
  return {
    limits: { ...LIMITS, ...o.limits },
    total: {
      sales: moved.reduce((t, p) => t + p.sales, 0),
      profit: moved.reduce((t, p) => t + p.profit, 0),
      qty: moved.reduce((t, p) => t + p.qty, 0),
      products: sold.length,
    },
    categories: [...cats.values()].sort((a, b) => b.sales - a.sales),
    branches: o.branches,
    bySales: rank(p => p.sales),
    byQty: rank(p => p.qty),
    byProfit: rank(
      p => p.profit,
      sold.filter(p => p.costOf > 0),
    ),
    rising: move('rising'),
    falling: move('falling'),
    dead: list('dead'),
    slow: list('slow'),
    noCost: { count: costless.length, sales: costless.reduce((t, p) => t + p.sales, 0), rows: costless.slice(0, 100) },
  }
}
