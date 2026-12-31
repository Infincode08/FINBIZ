// What the screens ask for, worked out from the store.
import { sumOf } from '../../../backend/src/analysis'
import { monthSheet } from '../../../backend/src/attendance'
import { billNo, calcTotals } from '../../../backend/src/bill'
import { ApiError } from '../lib/api'
import { ctx } from './context'
import { costRows, dayRows, owed, salesRows, soldLines } from './more'
import { type Any, db, notFound, sum, T, ymd } from './store'

// ---- derived views ----
export const shopRow = (): Any => ({
  ...T('/shop').shop,
  owner_name: 'Demo Owner',
  email: 'demo@infincode.app',
  whatsapp: null,
  name: db.shopName,
  ...db.shop,
  next_bill_seq: db.bills.length + 1,
})
export const nextNo = () => {
  const s = shopRow()
  return billNo(s.bill_prefix ?? '', s.next_bill_seq)
}
export const label = (i: Any) => ({
  itemId: i.id,
  name: i.name,
  sku: i.sku,
  pricePaise: i.price_paise,
  payload: `INFQ1|${i.qr_code}|${i.name.replace(/\|/g, ' ').slice(0, 40)}|${i.sku ?? ''}|${Math.round(i.price_paise / 100)}`,
})
export const poView = (p: Any): Any => {
  const s = db.suppliers.find(x => x.id === p.supplier_id)
  return { ...p, supplier_name: s?.name ?? null, supplier_mobile: s?.mobile ?? null }
}
export const supplierView = (s: Any) => {
  const ps = db.purchases.filter(p => p.supplier_id === s.id)
  return {
    ...s,
    owed: owed(db, s.id),
    last_purchase:
      ps
        .map(p => p.bill_date)
        .sort()
        .at(-1) ?? null,
  }
}
export const itemView = (i: Any): Any => ({ ...i, supplier_name: db.suppliers.find(s => s.id === i.supplier_id)?.name ?? null })
export const itemSummary = () => {
  const l = db.items.filter(i => i.active)
  return {
    count: l.length,
    stock_value: sum(l, i => i.stock * i.cost_paise),
    low: l.filter(i => i.stock > 0 && i.stock <= i.low_stock_at).length,
    out: l.filter(i => i.stock <= 0).length,
  }
}
const balance = (cid: number) =>
  sum(
    db.ledger.filter(l => l.customer_id === cid),
    l => l.amount,
  )
export const custView = (c: Any): Any => {
  const bs = db.bills.filter(b => b.bill.customer_id === c.id && b.bill.status === 'active'),
    due = db.ledger
      .filter(l => l.customer_id === c.id && l.mode === 'bill' && l.due_date)
      .map(l => l.due_date)
      .sort()[0]
  return {
    ...c,
    visits: bs.length,
    spent: sum(bs, b => b.bill.total),
    last_visit: bs.length ? bs[bs.length - 1].bill.created_at : null,
    balance: balance(c.id),
    oldest_due: balance(c.id) > 0 ? (due ?? null) : null,
  }
}
export const inRange = (iso: string, from?: string | null, to?: string | null) => {
  const d = ymd(iso)
  return (!from || d >= from) && (!to || d <= to)
}

function offerDiscount(code: string | undefined, sub: number) {
  if (!code) return { disc: 0, offerId: null as number | null }
  const o = db.offers.find(x => x.active && x.code?.toUpperCase() === code.toUpperCase())
  if (!o) throw new ApiError(400, 'Coupon not found', 'COUPON_INVALID')
  if (sub < (o.min_bill_paise ?? 0)) throw new ApiError(400, 'Bill is below the minimum for this coupon', 'COUPON_INVALID')
  let d = o.type === 'pct' ? Math.round((sub * o.value) / 100) : o.value
  if (o.max_discount_paise) d = Math.min(d, o.max_discount_paise)
  return { disc: Math.min(d, sub), offerId: o.id as number }
}
export function price(body: Any) {
  const lines = (body.lines as Any[]).map(l => {
    const it = l.itemId ? db.items.find(i => i.id === l.itemId) : undefined
    if (l.itemId && !it) throw notFound('Product not found')
    return {
      itemId: it?.id ?? null,
      it,
      name: (it?.name ?? l.name) as string,
      hsn: it?.hsn ?? null,
      gst: Number(it?.gst_rate ?? l.gstRate ?? 0),
      qty: l.qty as number,
      price: (l.pricePaise ?? it?.price_paise ?? 0) as number,
      cost: (it?.cost_paise ?? 0) as number,
      disc: (l.discountPaise ?? 0) as number,
    }
  })
  const sub = sum(lines, l => l.qty * l.price - l.disc),
    o = offerDiscount(body.couponCode, sub),
    shop = shopRow()
  return {
    lines,
    coupon: o.disc,
    offerId: o.offerId,
    totals: calcTotals(
      lines.map(l => ({ ...l, itemId: l.itemId ?? undefined })),
      o.disc + (body.discountPaise ?? 0),
      shop.gst_mode,
      shop.prices_include_gst,
      !!body.interState,
    ),
  }
}

export function ledgerRows(cid: number) {
  let run = 0
  return db.ledger
    .filter(l => l.customer_id === cid)
    .map(l => ({ ...l, balance: (run += l.amount) }))
    .reverse()
}

export function dashboard() {
  const td = ymd(new Date()),
    today = db.bills.filter(b => b.bill.status === 'active' && ymd(b.bill.created_at) === td),
    pays = today.flatMap(b => b.payments)
  const by = (mode: string) =>
      sum(
        pays.filter(x => x.mode === mode),
        x => x.amount,
      ),
    modes = [...new Set(pays.map(x => x.mode))]
  const due = sum(db.customers, c => Math.max(0, balance(c.id))),
    low = itemSummary().low,
    ins: Any[] = []
  if (low) ins.push({ kind: 'low_stock', tone: 'warning', count: low, link: '/stock?filter=low' })
  if (due) ins.push({ kind: 'udhaar', tone: 'warning', amount: due, link: '/customers?segment=due' })
  return {
    today: (({ sales, profit, bills }) => ({ sales, profit, bills }))(sumOf(dayRows(ctx()), [], td, td)),
    received: modes.map(m => ({ mode: m, total: by(m) })),
    cashToday: by('cash'),
    udhaarDue: due,
    expensesToday: sum(
      db.expenses.filter(e => e.spent_on === td),
      e => e.amount,
    ),
    lowStock: low,
    insights: ins,
    access: T('/me').access,
    recent: [...db.bills]
      .reverse()
      .slice(0, 5)
      .map(b => ({
        id: b.bill.id,
        bill_no: b.bill.bill_no,
        customer_name: b.bill.customer_name,
        total: b.bill.total,
        pay_mode: b.bill.pay_mode,
        payment_status: b.bill.payment_status,
        status: b.bill.status,
        created_at: b.bill.created_at,
      })),
  }
}

export function report(from: string, to: string) {
  const inR = (r: { day: string }) => r.day >= from && r.day <= to,
    c = ctx(),
    bs = salesRows(c).filter(inR),
    rows = dayRows(c),
    costs = costRows(c).filter(inR),
    all = sumOf(rows, [], from, to)
  const of = (k: 'total' | 'cost' | 'cgst' | 'sgst' | 'igst' | 'discount' | 'returned') => sum(bs, b => b[k]),
    kind = (k: string) =>
      sum(
        costs.filter(x => x.kind === k),
        x => x.amount,
      )
  const ls = soldLines(c)
    .filter(inR)
    .map(l => ({ ...l, cat: db.items.find(i => i.id === l.item)?.category ?? 'Other' }))
  const group = (key: (l: Any) => string) => {
    const m = new Map<string, Any>()
    ls.forEach(l => {
      const k = key(l),
        x = m.get(k) ?? { qty: 0, sales: 0, profit: 0 }
      x.qty += l.qty
      x.sales += l.sales
      x.profit += l.sales - l.cost
      m.set(k, x)
    })
    return m
  }
  const days = [...new Set([...bs, ...costs].map(r => r.day))].sort()
  const pm = new Map<string, number>()
  db.bills
    .flatMap(b => b.payments)
    .filter(x => inRange(x.received_at, from, to))
    .forEach(x => pm.set(x.mode, (pm.get(x.mode) ?? 0) + x.amount))
  const hours = new Map<number, number>()
  bs.filter(b => b.n).forEach(b => {
    const h = new Date(b.at).getHours()
    hours.set(h, (hours.get(h) ?? 0) + 1)
  })
  const ec = new Map<string, number>()
  costs.filter(e => e.kind !== 'lost').forEach(e => ec.set(e.head, (ec.get(e.head) ?? 0) + e.amount))
  return {
    from,
    to,
    timezone: 'Asia/Kolkata',
    bills: all.bills,
    revenue: all.revenue,
    billed: all.sales,
    costOfGoods: of('cost'),
    directExpenses: kind('direct'),
    stockLoss: kind('lost'),
    grossProfit: all.profit,
    expenses: all.expenses,
    badDebts: 0,
    roundOff: all.round,
    netProfit: all.profit - all.expenses + all.round,
    gst: { cgst: of('cgst'), sgst: of('sgst'), igst: of('igst'), taxable: all.revenue },
    discounts: of('discount'),
    returns: of('returned'),
    purchasesReceived: sum(
      db.purchases.filter(p => ['received', 'partial'].includes(p.status) && p.bill_date >= from && p.bill_date <= to),
      p => p.total,
    ),
    inventoryValue: {
      atCost: sum(
        db.items.filter(i => i.active),
        i => i.stock * i.cost_paise,
      ),
      atPrice: sum(
        db.items.filter(i => i.active),
        i => i.stock * i.price_paise,
      ),
    },
    creditOutstanding: sum(db.customers, c => Math.max(0, balance(c.id))),
    paymentsReceived: [...pm].map(([mode, total]) => ({ mode, kind: 'bill', total })),
    daily: days.map(d => {
      const { sales, profit, bills, expenses } = sumOf(rows, [], d, d)
      return { day: d, sales, profit, bills, expenses }
    }),
    byCategory: [...group(l => l.cat)].map(([category, v]) => ({ category, sales: v.sales, profit: v.profit })),
    hours: [...hours].map(([hour, n]) => ({ hour, bills: n })),
    topItems: [...group(l => l.name)]
      .map(([name, v]) => ({
        name,
        qty: v.qty,
        sales: v.sales,
        profit: v.profit,
        margin_pct: v.sales ? Math.round((v.profit / v.sales) * 1000) / 10 : 0,
      }))
      .sort((a, b) => b.profit - a.profit)
      .slice(0, 10),
    expensesByCategory: [...ec].map(([category, total]) => ({ category, total })),
  }
}

export function expenses(q: URLSearchParams) {
  const from = q.get('from') ?? '0000',
    to = q.get('to') ?? '9999',
    cat = q.get('categoryId'),
    l = db.expenses
      .filter(e => e.spent_on >= from && e.spent_on <= to && (!cat || e.category_id === Number(cat)))
      .sort((a, b) => b.spent_on.localeCompare(a.spent_on) || b.id - a.id)
  const g = (k: (e: Any) => string) => {
    const m = new Map<string, Any>()
    l.forEach(e => {
      const x = m.get(k(e)) ?? { total: 0, count: 0 }
      x.total += e.amount
      x.count++
      m.set(k(e), x)
    })
    return m
  }
  return {
    from,
    to,
    total: sum(l, e => e.amount),
    count: l.length,
    entries: l,
    byCategory: [...g(e => e.category_name)].map(([category, v]) => ({ category, ...v })),
    byDay: [...g(e => e.spent_on)].map(([day, v]) => ({ day, total: v.total })),
    byMonth: [...g(e => e.spent_on.slice(0, 7))].map(([month, v]) => ({ month, total: v.total })),
  }
}
export const sheetOf = (e: Any, month: string) => ({
  ...monthSheet(
    e as never,
    month,
    db.attendance.filter(x => x.employee_id === e.id && x.day.startsWith(month)) as never,
    db.attRules,
    ymd(new Date()),
  ),
  paid: sum(
    db.salaries.filter(x => x.employee_id === e.id && x.period === month),
    x => x.amount,
  ),
})
