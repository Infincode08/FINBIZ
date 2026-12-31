// Offline demo: a small working "server" that lives on the phone. It starts EMPTY; everything the user creates (products,
// customers, bills, expenses...) is stored in this browser's localStorage and survives closing the app until "Reset demo data".
// Response shapes follow the real API (templates in templates.json). No network is used. What needs a server (team invites,
// email, payments) answers "Not available in the demo" instead of pretending to work.
import { billNo, calcTotals } from '../../../backend/src/bill' // the server's own arithmetic, so demo totals and GST cannot drift from it
import { csv, rupees } from '../../../backend/src/csv'
import { monthSheet, offDay, type Rules } from '../../../backend/src/attendance'
import { SECTIONS, stacked, table } from '../../../backend/src/exports'
import { headKind } from '../../../backend/src/heads'
import tpl from './templates.json'
import { ApiError } from '../lib/api'
import { costRows, dayRows, moreApi, owed, paySupplier, receiveValue, salesRows, soldLines, upgrade, type Ctx } from './more'
import { sumOf } from '../../../backend/src/analysis'
import { averageCost } from '../../../backend/src/purchase'
import { today } from '../lib/money'

const FLAG = 'inf.demo',
  STORE = 'inf.demo.db'
export const isDemo = () => localStorage.getItem(FLAG) === '1'
export const setDemo = (on: boolean) => (on ? localStorage.setItem(FLAG, '1') : localStorage.removeItem(FLAG))

type Any = Record<string, any>
type DB = {
  seq: number
  shopName: string
  shop: Any
  prefs: Any
  rules: Record<string, boolean>
  perms: Record<string, boolean>
  purchases: Any[]
  returns: Any[]
  supplierPayments: Any[]
  adjustments: Any[]
  books: Any | null
  history: Any[]
  limits: Any
  budgets: Any
  salaries: Any[]
  attendance: Any[]
  attRules: Rules & { reminderHour: number | null }
  attLog: Any[]
  backup: Any | null
  items: Any[]
  customers: Any[]
  bills: Any[]
  ledger: Any[]
  expenses: Any[]
  categories: Any[]
  employees: Any[]
  offers: Any[]
  suppliers: Any[]
  moves: Any[]
}
const fresh = (): DB => ({
  seq: 0,
  shopName: 'My Shop',
  shop: {},
  prefs: {},
  rules: {},
  perms: {},
  purchases: [],
  returns: [],
  supplierPayments: [],
  adjustments: [],
  books: null,
  history: [],
  limits: {},
  budgets: {},
  salaries: [],
  attendance: [],
  attRules: { weeklyOff: null, paidLeaves: 0, holidays: [], reminderHour: 11 },
  attLog: [],
  backup: null,
  items: [],
  customers: [],
  bills: [],
  ledger: [],
  expenses: [],
  categories: [],
  employees: [],
  offers: [],
  suppliers: [],
  moves: [],
})
let db: DB = (() => {
  try {
    return { ...fresh(), ...JSON.parse(localStorage.getItem(STORE) ?? '{}') }
  } catch {
    return fresh()
  }
})()
upgrade(db)
const save = () => {
  try {
    localStorage.setItem(STORE, JSON.stringify(db))
  } catch {
    throw new ApiError(507, 'The demo is full. Erase demo data in More to start again.', 'DEMO_FULL')
  }
}
export const resetDemo = () => {
  db = fresh()
  save()
}
const nid = () => ++db.seq
const nowIso = () => new Date().toISOString()
const ymd = (d: Date | string) => {
  const x = new Date(d)
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
}
const T = (k: string): Any => structuredClone((tpl as Any)[k])
const notFound = (m = 'Not found') => new ApiError(404, m, 'NOT_FOUND')
const notInDemo = () => new ApiError(501, 'Not available in the demo', 'DEMO')
const bad = (m: string, field?: string) => new ApiError(400, m, 'VALIDATION', field ? { fields: [{ path: field, message: m }] } : {})
const sum = (a: Any[], f: (x: Any) => number) => a.reduce((s, x) => s + f(x), 0)

// ---- derived views ----
const shopRow = (): Any => ({
  ...T('/shop').shop,
  owner_name: 'Demo Owner',
  email: 'demo@infincode.app',
  whatsapp: null,
  name: db.shopName,
  ...db.shop,
  next_bill_seq: db.bills.length + 1,
})
const nextNo = () => {
  const s = shopRow()
  return billNo(s.bill_prefix ?? '', s.next_bill_seq)
}
const label = (i: Any) => ({
  itemId: i.id,
  name: i.name,
  sku: i.sku,
  pricePaise: i.price_paise,
  payload: `INFQ1|${i.qr_code}|${i.name.replace(/\|/g, ' ').slice(0, 40)}|${i.sku ?? ''}|${Math.round(i.price_paise / 100)}`,
})
const poView = (p: Any): Any => {
  const s = db.suppliers.find(x => x.id === p.supplier_id)
  return { ...p, supplier_name: s?.name ?? null, supplier_mobile: s?.mobile ?? null }
}
const supplierView = (s: Any) => {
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
const itemView = (i: Any): Any => ({ ...i, supplier_name: db.suppliers.find(s => s.id === i.supplier_id)?.name ?? null })
const itemSummary = () => {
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
const custView = (c: Any): Any => {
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
const inRange = (iso: string, from?: string | null, to?: string | null) => {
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
function price(body: Any) {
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

function ledgerRows(cid: number) {
  let run = 0
  return db.ledger
    .filter(l => l.customer_id === cid)
    .map(l => ({ ...l, balance: (run += l.amount) }))
    .reverse()
}
function customerPayment(cid: number, amount: number, mode: string, note = 'Payment received') {
  db.ledger.push({
    id: nid(),
    shop_id: 1,
    customer_id: cid,
    amount: -amount,
    bill_id: null,
    mode,
    note,
    created_at: nowIso(),
    due_date: null,
    payment_id: null,
  })
  let left = amount // pay the oldest unpaid bills first
  for (const b of db.bills.filter(x => x.bill.customer_id === cid && x.bill.status === 'active' && x.bill.payment_status !== 'paid')) {
    if (left <= 0) break
    const pay = Math.min(left, b.bill.total - b.bill.returned - b.bill.amount_paid)
    left -= pay
    b.bill.amount_paid += pay
    b.bill.payment_status = b.bill.amount_paid >= b.bill.total - b.bill.returned ? 'paid' : 'partial'
    b.payments.push({
      id: nid(),
      shop_id: 1,
      customer_id: cid,
      bill_id: b.bill.id,
      amount: pay,
      mode,
      kind: 'udhaar',
      reference: null,
      note: null,
      created_by: 1,
      received_at: nowIso(),
    })
  }
}
function stockMove(it: Any, change: number, reason: string, ref?: number, note?: string, refType = 'bill', value = change * it.cost_paise) {
  it.stock += change
  it.updated_at = nowIso()
  db.moves.push({
    id: nid(),
    shop_id: 1,
    item_id: it.id,
    change,
    stock_after: it.stock,
    value,
    reason,
    ref_type: ref ? refType : null,
    ref_id: ref ?? null,
    note: note ?? null,
    created_by: 1,
    created_at: nowIso(),
  })
}
/** Goods coming in at a cost of their own: bought, or taken back from a customer (the server's moveStock). */
function stockIn(it: Any, qty: number, unit: number, reason: string, ref: number, refType: string) {
  if (!unit || (it.stock < 0 && reason !== 'purchase')) return stockMove(it, qty, reason, ref, undefined, refType)
  if (!it.cost_paise && it.stock > 0) {
    stockMove(it, 0, 'revalue', undefined, 'Cost price now known', undefined, it.stock * unit)
    it.cost_paise = unit
  }
  const was = it.stock * it.cost_paise
  it.cost_paise = averageCost(it.stock, it.cost_paise, qty, unit)
  stockMove(it, qty, reason, ref, undefined, refType, (it.stock + qty) * it.cost_paise - was)
}

function createBill(body: Any) {
  const p = price(body),
    x = p.totals
  if (!shopRow().allow_negative_stock && p.lines.some(l => l.it && l.it.stock < l.qty))
    throw new ApiError(409, `Not enough stock for ${p.lines.find(l => l.it && l.it.stock < l.qty)!.name}`, 'OUT_OF_STOCK')
  const paid = Math.min(body.amountPaidPaise ?? x.total, x.total),
    due = x.total - paid
  let cust = body.customerId
    ? db.customers.find(c => c.id === body.customerId)
    : db.customers.find(c => body.customerMobile && c.mobile === body.customerMobile)
  if (!cust && (body.customerName || body.customerMobile)) {
    cust = {
      id: nid(),
      shop_id: 1,
      name: body.customerName || body.customerMobile,
      mobile: body.customerMobile ?? '',
      whatsapp: null,
      email: null,
      address: null,
      birthday: null,
      anniversary: null,
      loyalty_points: 0,
      udhaar_reminders: true,
      whatsapp_opt_in: false,
      created_at: nowIso(),
      updated_at: nowIso(),
    }
    db.customers.push(cust)
  }
  if (due > 0 && !cust) throw bad('Udhaar needs a customer. Enter a name and mobile number.', 'customerMobile')
  const id = nid(),
    no = nextNo()
  const bill = {
    id,
    shop_id: 1,
    bill_no: no,
    customer_id: cust?.id ?? null,
    customer_name: cust?.name ?? null,
    customer_mobile: cust?.mobile ?? null,
    pay_mode: body.payMode ?? 'cash',
    status: 'active',
    inter_state: !!body.interState,
    token_no: null,
    offer_id: p.offerId,
    subtotal: x.sub,
    discount: x.disc,
    taxable: x.taxable,
    cgst: x.cgst,
    sgst: x.sgst,
    igst: x.igst,
    round_off: x.roundOff,
    total: x.total,
    cost: x.cost,
    profit: x.profit,
    created_by: 1,
    cancel_reason: null,
    cancelled_at: null,
    created_at: nowIso(),
    updated_at: nowIso(),
    idempotency_key: body.idempotencyKey,
    customer_whatsapp: null,
    amount_paid: paid,
    returned: 0,
    payment_status: due === 0 ? 'paid' : paid > 0 ? 'partial' : 'unpaid',
    due_date: body.dueDate ?? null,
    notes: body.notes ?? null,
  }
  const lines = p.lines.map((l, i) => ({
    id: id * 100 + i,
    bill_id: id,
    item_id: l.itemId,
    name: l.name,
    hsn: l.hsn,
    gst_rate: l.gst,
    qty: l.qty,
    price_paise: l.price,
    cost_paise: l.cost,
    returned_qty: 0,
    shop_id: 1,
    discount_paise: l.disc,
    taxable_paise: x.lineTaxable[i],
  }))
  const payments =
    paid > 0
      ? [
          {
            id: nid(),
            shop_id: 1,
            customer_id: cust?.id ?? null,
            bill_id: id,
            amount: paid,
            mode: bill.pay_mode,
            kind: 'bill',
            reference: null,
            note: null,
            created_by: 1,
            received_at: nowIso(),
          },
        ]
      : []
  db.bills.push({ bill, lines, payments })
  p.lines.forEach(l => l.it && stockMove(l.it, -l.qty, 'sale', id))
  if (due > 0 && cust)
    db.ledger.push({
      id: nid(),
      shop_id: 1,
      customer_id: cust.id,
      amount: due,
      bill_id: id,
      mode: 'bill',
      note: `Bill ${no}`,
      created_at: nowIso(),
      due_date: bill.due_date,
      payment_id: null,
    })
  save()
  return { bill, lines }
}

function dashboard() {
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

function report(from: string, to: string) {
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

function expenses(q: URLSearchParams) {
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

function itemFrom(b: Any, old?: Any): Any {
  if (!b.name?.trim()) throw bad('Enter the product name', 'name')
  if (!(b.pricePaise > 0)) throw bad('Selling price must be more than ₹0', 'pricePaise')
  return {
    ...(old ?? {
      id: nid(),
      shop_id: 1,
      photo_url: null,
      active: true,
      created_at: nowIso(),
      qr_code: Array.from({ length: 12 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join(''),
      stock: 0,
    }),
    name: b.name.trim(),
    category: b.category ?? null,
    brand: b.brand ?? null,
    barcode: b.barcode ?? null,
    hsn: b.hsn ?? null,
    size: b.size ?? null,
    color: b.color ?? null,
    gst_rate: b.gstRate ?? 0,
    cost_paise: b.costPaise ?? 0,
    mrp_paise: b.mrpPaise ?? b.pricePaise,
    price_paise: b.pricePaise,
    low_stock_at: b.lowStockAt ?? 5,
    supplier_id: b.supplierId ?? null,
    sku: b.sku ?? null,
    product_code: b.productCode ?? null,
    description: b.description ?? null,
    updated_at: nowIso(),
  }
}

// ---- CSV import: same answers as the server's /items/import, with the demo's simpler checks ----
function importItems(body: Any) {
  const seen = new Set<string>(),
    summary = { total: body.rows.length, new: 0, update: 0, duplicate: 0, error: 0, created: 0, updated: 0 },
    results: Any[] = []
  ;(body.rows as Any[]).forEach((r, i) => {
    const row = i + 1,
      keys = [r.sku && 's:' + String(r.sku).toLowerCase(), r.barcode && 'b:' + r.barcode].filter(Boolean) as string[]
    const errors = [
      !r.name?.trim() && 'name: Enter the product name',
      !(Number.isInteger(r.pricePaise) && r.pricePaise > 0) && 'pricePaise: must be a number',
      ...['costPaise', 'mrpPaise', 'initialStock', 'lowStockAt'].map(
        k => r[k] !== undefined && !(Number.isInteger(r[k]) && r[k] >= 0) && `${k}: must be a number`,
      ),
      r.gstRate !== undefined && ![0, 3, 5, 12, 18, 28, 40].includes(r.gstRate) && 'gstRate: not a GST rate',
      keys.some(k => seen.has(k)) && 'Same SKU or barcode appears twice in this file',
    ].filter(Boolean)
    if (errors.length) {
      summary.error++
      results.push({ row, status: 'error', name: r.name, errors })
      return
    }
    keys.forEach(k => seen.add(k))
    const old = db.items.find(
      x => x.active && ((r.sku && x.sku?.toLowerCase() === String(r.sku).toLowerCase()) || (r.barcode && x.barcode === r.barcode)),
    )
    const status = !old ? 'new' : body.onDuplicate === 'update' ? 'update' : 'duplicate'
    summary[status]++
    results.push({ row, status, name: r.name })
    if (!body.commit || status === 'duplicate') return
    let sup = r.supplierName ? db.suppliers.find(x => x.name.toLowerCase() === r.supplierName.toLowerCase()) : undefined
    if (r.supplierName && !sup) {
      sup = { id: nid(), shop_id: 1, name: r.supplierName, mobile: null, address: null, created_at: nowIso() }
      db.suppliers.push(sup)
    }
    const it = itemFrom(
      {
        ...(old && Object.fromEntries(Object.entries(old).map(([c, v]) => [c.replace(/_(\w)/g, (_, x) => x.toUpperCase()), v]))),
        ...r,
        ...(sup && { supplierId: sup.id }),
      },
      old,
    )
    if (old) {
      Object.assign(old, it)
      summary.updated++
    } else {
      db.items.push(it)
      if (r.initialStock > 0) stockMove(it, r.initialStock, 'import')
      summary.created++
    }
  })
  return { summary, results: body.commit ? results.filter(r => r.status === 'error' || r.status === 'duplicate') : results }
}

// ---- purchase orders ----
const OPEN = ['draft', 'ordered', 'partial']
function makeOrder(b: Any) {
  const id = nid(),
    lines = (b.lines as Any[]).map(l => {
      const it = db.items.find(i => i.id === l.itemId)
      if (!it) throw bad('Some products were not found')
      return { id: nid(), itemId: l.itemId, name: it.name, qty: l.qty, received: 0, returned: 0, cost: l.costPaise, gst: l.gstRate ?? 0 }
    })
  const p = {
    id,
    shop_id: 1,
    supplier_id: b.supplierId ?? null,
    status: b.status ?? 'ordered',
    bill_date: b.billDate,
    total: sum(lines, l => l.qty * l.cost),
    paid: 0,
    gst_type: b.gstType ?? 'none',
    inter_state: !!b.interState,
    received_total: 0,
    returned: 0,
    got: [] as Any[],
    po_no: `PO-${String(id).padStart(5, '0')}`,
    created_at: nowIso(),
    lines,
    receipts: [] as string[],
  }
  db.purchases.push(p)
  return p
}
function receive(p: Any, b: Any) {
  if (p.receipts.includes(b.idempotencyKey)) return { purchase: p, duplicate: true }
  if (!OPEN.includes(p.status))
    throw new ApiError(409, p.status === 'received' ? 'This order is already fully received' : 'This order is cancelled', 'BAD_STATUS')
  const got = (b.lines as Any[]).map(r => {
    const l = p.lines.find((x: Any) => x.id === r.lineId)
    if (!l) throw bad('Line does not belong to this order')
    if (l.received + r.qty > l.qty) throw new ApiError(409, `${l.name}: only ${l.qty - l.received} left to receive`, 'OVER_RECEIVE')
    return { l, qty: r.qty }
  })
  for (const { l, qty, m } of receiveValue(ctx(), p, got, b.receivedOn ?? today())) {
    l.received += qty
    const it = db.items.find(i => i.id === l.itemId)
    if (!it) continue
    stockIn(it, qty, m.unit, 'purchase', p.id, 'purchase')
  }
  p.receipts.push(b.idempotencyKey)
  p.status = p.lines.every((l: Any) => l.received >= l.qty) ? 'received' : 'partial'
  if (b.paidPaise > 0) {
    paySupplier(ctx(), p.supplier_id, p.id, { amountPaise: b.paidPaise, mode: b.mode, paidOn: b.receivedOn })
    p.paid += b.paidPaise
  }
  return { purchase: p }
}

// ---- attendance ----
function markDay(day: string, marks: Any[]) {
  if (day > today()) throw bad('This day has not come yet')
  for (const m of marks) {
    const was = db.attendance.find(x => x.employee_id === m.employeeId && x.day === day),
      works = ['present', 'half_day'].includes(m.status)
    const row = {
      status: m.status,
      in_time: works ? (m.inTime === undefined ? (was?.in_time ?? null) : m.inTime) : null,
      out_time: works ? (m.outTime === undefined ? (was?.out_time ?? null) : m.outTime) : null,
    }
    if (was && (was.status !== row.status || was.in_time !== row.in_time || was.out_time !== row.out_time))
      db.attLog.push({
        employee_id: m.employeeId,
        day,
        from: { status: was.status, in: was.in_time, out: was.out_time },
        to: { status: row.status, in: row.in_time, out: row.out_time },
        by: 'Demo Owner',
        at: nowIso(),
      })
    if (was) Object.assign(was, row)
    else db.attendance.push({ employee_id: m.employeeId, day, ...row })
  }
  return { ok: true }
}
const sheetOf = (e: Any, month: string) => ({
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

/** The rows behind each export file, in the server's shape. */
function exportRows(key: string, from: string, to: string): Any[] {
  const at = (iso: string) => ({ at: `${ymd(iso)} ${new Date(iso).toTimeString().slice(0, 5)}` }),
    on = (d: string) => d >= from && d <= to,
    bills = db.bills.filter(b => inRange(b.bill.created_at, from, to)),
    pos = db.purchases.map(poView).filter(p => on(p.bill_date))
  const cust = (id: number | null) => db.customers.find(c => c.id === id),
    emp = (id: number) => db.employees.find(e => e.id === id)?.name
  switch (key) {
    case 'bills':
      return bills.map(b => ({ ...b.bill, ...at(b.bill.created_at) }))
    case 'bill_items':
      return bills.flatMap(b =>
        b.lines.map((l: Any) => ({ ...l, bill_no: b.bill.bill_no, status: b.bill.status, ...at(b.bill.created_at) })),
      )
    case 'payments':
      return db.bills
        .flatMap(b =>
          b.payments.map((p: Any) => ({ ...p, bill_no: b.bill.bill_no, customer_name: b.bill.customer_name, ...at(p.received_at) })),
        )
        .filter(p => inRange(p.received_at, from, to))
    case 'stock':
      return db.items.filter(i => i.active).map(itemView)
    case 'stock_history':
      return db.moves
        .filter(m => inRange(m.created_at, from, to))
        .map(m => ({ ...m, name: db.items.find(i => i.id === m.item_id)?.name, ...at(m.created_at) }))
    case 'customers':
      return db.customers.map(c => ({ ...custView(c), ...at(c.created_at) }))
    case 'udhaar':
      return db.ledger
        .filter(l => inRange(l.created_at, from, to))
        .map(l => ({ ...l, customer_name: cust(l.customer_id)?.name, customer_mobile: cust(l.customer_id)?.mobile, ...at(l.created_at) }))
    case 'purchases':
      return pos
    case 'purchase_items':
      return pos.flatMap(p =>
        p.lines.map((l: Any) => ({
          ...l,
          received_qty: l.received,
          cost_paise: l.cost,
          po_no: p.po_no,
          bill_date: p.bill_date,
          supplier_name: p.supplier_name,
        })),
      )
    case 'suppliers':
      return db.suppliers.map(supplierView)
    case 'expenses':
      return db.expenses.filter(e => on(e.spent_on))
    case 'employees':
      return db.employees
    case 'salaries':
      return db.salaries.filter(p => on(p.paid_on)).map(p => ({ ...p, name: emp(p.employee_id) }))
    case 'attendance':
      return db.attendance
        .filter(a => on(a.day))
        .sort((a, b) => a.day.localeCompare(b.day))
        .map(a => ({ ...a, name: emp(a.employee_id) }))
    case 'offers':
      return db.offers
  }
  return []
}

/** What the demo gives for a download: the same CSV columns as the server, or the saved backup. */
export function demoFile(path: string): Blob {
  const [p, qs = ''] = path.split('?'),
    q = new URLSearchParams(qs),
    today = ymd(new Date()),
    text = (rows: Parameters<typeof csv>[0]) => new Blob([csv(rows)], { type: 'text/csv' })
  if (p === '/reports/sales.csv')
    return text([
      [
        'Bill no',
        'Date',
        'Customer',
        'Mobile',
        'Status',
        'Payment',
        'Subtotal',
        'Discount',
        'Taxable',
        'CGST',
        'SGST',
        'IGST',
        'Total',
        'Paid',
        'Due',
      ],
      ...db.bills
        .map(b => b.bill)
        .filter(b => inRange(b.created_at, q.get('from') ?? today, q.get('to') ?? today))
        .map(b => [
          b.bill_no,
          b.created_at,
          b.customer_name,
          b.customer_mobile,
          b.status,
          b.payment_status,
          ...[b.subtotal, b.discount, b.taxable, b.cgst, b.sgst, b.igst, b.total, b.amount_paid, b.total - b.amount_paid].map(rupees),
        ]),
    ])
  if (p === '/expenses/export.csv')
    return text([
      ['Date', 'Category', 'Description', 'Amount (INR)', 'Payment method', 'Notes'],
      ...expenses(q)
        .entries.reverse()
        .map(e => [e.spent_on, e.category_name, e.title, rupees(e.amount), e.mode, e.notes]),
    ])
  const what = p.match(/^\/export\/(\w+)\.csv$/)?.[1]
  if (what) {
    const from = q.get('from') ?? today,
      to = q.get('to') ?? today,
      tables = SECTIONS.filter(x => what === 'all' || x.key === what).map(x => table(x, exportRows(x.key, from, to), () => true))
    return text(what === 'all' ? stacked(tables, [[db.shopName], ['From', from, 'To', to]]) : stacked(tables))
  }
  if (/^\/backups\/\d+\/download$/.test(p) && db.backup) return new Blob([db.backup.data], { type: 'application/json' })
  throw notInDemo()
}

const ctx = (q = new URLSearchParams()): Ctx => ({
  db,
  q,
  today: today(),
  ymd,
  nid,
  nowIso,
  shop: shopRow,
  move: stockMove,
  moveIn: stockIn,
  bad,
  missing: notFound,
  notInDemo,
  refuse: (s, m, code) => new ApiError(s, m, code),
})

export async function demoApi(method: string, path: string, body: Any = {}): Promise<any> {
  await new Promise(r => setTimeout(r, 80))
  const [p, qs = ''] = path.split('?'),
    q = new URLSearchParams(qs),
    seg = p.split('/').filter(Boolean),
    id = Number(seg[1]),
    find = (l: Any[]) => l.find(x => x.id === id)
  const out = async () => {
    const more = moreApi(ctx(q), method, seg, body)
    if (more !== undefined) return more
    if (method === 'GET') {
      switch (true) {
        case p === '/app-config':
          return { testMode: false }
        case p === '/health':
          return { ok: true }
        case p === '/me': {
          const m = T('/me')
          m.shop = shopRow()
          const exp = new Date(Date.now() + 30 * 864e5).toISOString()
          m.shop.sub_expires_at = exp
          m.access = { level: 'full', reason: 'ok', expiresAt: exp, daysLeft: 30 }
          return m
        }
        case p === '/shop':
          return { shop: shopRow(), nextBillNo: nextNo() }
        case p === '/subscription': {
          const s = T('/subscription')
          const exp = new Date(Date.now() + 30 * 864e5).toISOString()
          s.shop.sub_expires_at = exp
          s.access = { level: 'full', reason: 'ok', expiresAt: exp, daysLeft: 30 }
          return s
        }
        case p === '/dashboard':
          return dashboard()
        case p === '/reports':
          return report(q.get('from') ?? ymd(new Date()), q.get('to') ?? ymd(new Date()))
        case p === '/items': {
          let l = db.items.filter(i => i.active)
          const s = q.get('q')?.toLowerCase(),
            f = q.get('filter')
          if (s) l = l.filter(i => [i.name, i.sku, i.barcode, i.product_code, i.qr_code].some(v => v?.toLowerCase().includes(s)))
          if (f === 'low') l = l.filter(i => i.stock > 0 && i.stock <= i.low_stock_at)
          if (f === 'out') l = l.filter(i => i.stock <= 0)
          if (f === 'in') l = l.filter(i => i.stock > 0)
          const cat = q.get('category')
          if (cat) l = l.filter(i => i.category === cat)
          return {
            items: l.map(itemView),
            total: l.length,
            summary: itemSummary(),
            categories: [...new Set(db.items.filter(i => i.category).map(i => i.category))],
          }
        }
        case seg[0] === 'items' && seg[1] === 'lookup': {
          const c = decodeURIComponent(seg[2])
            .trim()
            .replace(/^INFQ1\|([^|]+).*$/i, '$1')
            .toLowerCase()
          const it = db.items.find(i => [i.qr_code, i.barcode, i.sku, i.product_code].some(v => v?.toLowerCase() === c))
          if (!it) throw notFound('No product with this code')
          return { item: itemView(it) }
        }
        case seg[0] === 'items' && !!id: {
          const it = find(db.items)
          if (!it) throw notFound()
          return { item: itemView(it), movements: db.moves.filter(m => m.item_id === id).reverse() }
        }
        case seg[0] === 'qr' && !!Number(seg[2]): {
          const it = db.items.find(i => i.id === Number(seg[2]))
          if (!it) throw notFound()
          const l = label(it),
            QR = (await import('qrcode')).default
          return { ...l, svg: await QR.toString(l.payload, { type: 'svg', margin: 1 }) }
        }
        case p === '/customers': {
          const s = q.get('q')?.toLowerCase(),
            seg2 = q.get('segment')
          let l = db.customers.map(custView)
          if (s) l = l.filter(c => c.name.toLowerCase().includes(s) || c.mobile.includes(s))
          if (seg2 === 'due' || seg2 === 'overdue') l = l.filter(c => c.balance > 0)
          if (seg2 === 'new') l = l.filter(c => c.visits <= 1)
          return {
            customers: l,
            totals: { customers: db.customers.length, udhaar: sum(db.customers.map(custView), c => Math.max(0, c.balance)) },
            total: l.length,
          }
        }
        case seg[0] === 'customers' && !!id: {
          const c = find(db.customers)
          if (!c) throw notFound()
          return {
            customer: custView(c),
            ledger: ledgerRows(id),
            bills: db.bills
              .filter(b => b.bill.customer_id === id)
              .map(b => ({ ...b.bill, item_count: b.lines.length }))
              .reverse(),
          }
        }
        case p === '/bills': {
          const from = q.get('from'),
            to = q.get('to'),
            s = q.get('q')?.toLowerCase(),
            ps = q.get('payStatus')
          const l = db.bills
            .filter(
              b =>
                inRange(b.bill.created_at, from, to) &&
                (!ps || b.bill.payment_status === ps) &&
                (!s || [b.bill.bill_no, b.bill.customer_name, b.bill.customer_mobile].some(v => v?.toLowerCase().includes(s))),
            )
            .map(b => ({ ...b.bill, item_count: b.lines.length }))
            .reverse()
          const a = l.filter(b => b.status === 'active')
          return {
            bills: l,
            summary: {
              count: a.length,
              total: sum(a, b => b.total),
              profit: sum(a, b => b.profit),
              outstanding: sum(a, b => b.total - b.amount_paid),
            },
          }
        }
        case seg[0] === 'bills' && !!id: {
          const b = find(db.bills.map(x => x.bill))
          if (!b) throw notFound()
          const x = db.bills.find(y => y.bill.id === id)!
          return { bill: x.bill, lines: x.lines, payments: x.payments, returns: db.returns.filter(r => r.bill_id === id), shop: shopRow() }
        }
        case p === '/expenses':
          return expenses(q)
        case p === '/expense-categories':
          return { categories: db.categories }
        case p === '/employees':
          return { employees: db.employees, active: db.employees.filter(e => e.status === 'active').length }
        case seg[0] === 'employees' && !!id: {
          const e = find(db.employees)
          if (!e) throw notFound()
          const month = q.get('month') ?? ymd(new Date()).slice(0, 7)
          return {
            employee: e,
            payments: db.salaries.filter(x => x.employee_id === id).reverse(),
            attendance: db.attendance.filter(x => x.employee_id === id && x.day.startsWith(month)),
            month,
            rules: db.attRules,
            sheet: sheetOf(e, month),
            changes: db.attLog
              .filter(x => x.employee_id === id)
              .slice(-20)
              .reverse(),
          }
        }
        case p === '/attendance': {
          const day = q.get('day') ?? ymd(new Date())
          return {
            day,
            today: ymd(new Date()),
            off: offDay(day, db.attRules),
            employees: db.employees
              .map(e => {
                const a = db.attendance.find(x => x.employee_id === e.id && x.day === day)
                return {
                  id: e.id,
                  name: e.name,
                  role: e.role,
                  left: e.status !== 'active',
                  joining: e.joining_date,
                  status: a?.status ?? null,
                  in_time: a?.in_time ?? null,
                  out_time: a?.out_time ?? null,
                }
              })
              .filter(e => e.status || (!e.left && (!e.joining || e.joining <= day))),
          }
        }
        case p === '/attendance/month': {
          const month = q.get('month') ?? ymd(new Date()).slice(0, 7)
          return {
            month,
            employees: db.employees
              .filter(e => e.status === 'active' || db.attendance.some(x => x.employee_id === e.id && x.day.startsWith(month)))
              .map(e => ({ id: e.id, name: e.name, role: e.role, ...sheetOf(e, month) })),
          }
        }
        case p === '/attendance/rules':
          return structuredClone(db.attRules)
        case p === '/offers':
          return { offers: db.offers, suggestion: null }
        case p === '/suppliers':
          return { suppliers: db.suppliers.map(supplierView) }
        case p === '/drafts':
          return { drafts: [] }
        case p === '/notifications':
          return { notifications: [], unread: 0 }
        case p === '/purchases': {
          const l = db.purchases.map(poView).reverse()
          return { purchases: l, open: l.filter(x => OPEN.includes(x.status)) }
        }
        case p === '/backups':
          return { backups: db.backup ? [{ ...db.backup, data: undefined }] : [] }
        case p === '/notifications/prefs':
          return { prefs: { ...T(p).prefs, ...db.prefs } }
        case p === '/automation': {
          const a = T(p)
          a.rules.forEach((x: Any) => {
            x.enabled = db.rules[x.key] ?? x.enabled
          })
          return a
        }
        case p === '/permissions': {
          const x = T(p)
          x.permissions.forEach((y: Any) => {
            y.allowed = db.perms[`${y.role}:${y.permission}`] ?? y.allowed
          })
          return x
        }
        default: {
          const v = (tpl as Any)[p]
          if (v) return structuredClone(v)
          throw notInDemo()
        }
      }
    }
    if (p === '/bills/preview') {
      const x = price(body)
      return { totals: x.totals, couponDiscount: x.coupon, offerId: x.offerId }
    }
    if (p === '/bills') return createBill(body)
    if (seg[0] === 'bills' && seg[2] === 'payments') {
      const b = db.bills.find(x => x.bill.id === id)
      if (!b) throw notFound()
      const a = Math.min(body.amountPaise, b.bill.total - b.bill.returned - b.bill.amount_paid)
      if (a <= 0) throw bad('Nothing is due on this bill')
      b.bill.amount_paid += a
      b.bill.payment_status = b.bill.amount_paid >= b.bill.total ? 'paid' : 'partial'
      b.payments.push({
        id: nid(),
        shop_id: 1,
        customer_id: b.bill.customer_id,
        bill_id: id,
        amount: a,
        mode: body.mode,
        kind: 'udhaar',
        reference: body.reference ?? null,
        note: null,
        created_by: 1,
        received_at: nowIso(),
      })
      if (b.bill.customer_id)
        db.ledger.push({
          id: nid(),
          shop_id: 1,
          customer_id: b.bill.customer_id,
          amount: -a,
          bill_id: id,
          mode: body.mode,
          note: 'Payment received',
          created_at: nowIso(),
          due_date: null,
          payment_id: null,
        })
      return { ok: true }
    }
    if (seg[0] === 'bills' && seg[2] === 'cancel') {
      const b = db.bills.find(x => x.bill.id === id)
      if (!b) throw notFound()
      if (b.bill.status === 'cancelled') return { ok: true }
      if (b.bill.returned)
        throw new ApiError(
          409,
          'Some items of this bill were already returned. Return the other items instead of cancelling.',
          'HAS_RETURNS',
        )
      b.bill.status = 'cancelled'
      b.bill.cancel_reason = body.reason
      b.bill.cancelled_at = nowIso()
      b.lines.forEach((l: Any) => {
        const it = db.items.find(i => i.id === l.item_id)
        if (it) stockIn(it, l.qty, l.cost_paise, 'cancel', id, 'bill')
      })
      const owed = b.bill.total - b.bill.amount_paid
      if (owed > 0 && b.bill.customer_id)
        db.ledger.push({
          id: nid(),
          shop_id: 1,
          customer_id: b.bill.customer_id,
          amount: -owed,
          bill_id: id,
          mode: 'bill',
          note: `Bill ${b.bill.bill_no} cancelled`,
          created_at: nowIso(),
          due_date: null,
          payment_id: null,
        })
      if (b.bill.amount_paid > 0)
        b.payments.push({
          id: nid(),
          shop_id: 1,
          customer_id: b.bill.customer_id,
          bill_id: id,
          amount: -b.bill.amount_paid,
          mode: 'other',
          kind: 'refund',
          reference: null,
          note: null,
          created_by: 1,
          received_at: nowIso(),
        })
      return { ok: true }
    }
    if (p === '/items' && method === 'POST') {
      const it = itemFrom(body)
      it.stock = 0
      db.items.push(it)
      if (body.initialStock > 0) stockMove(it, body.initialStock, 'initial')
      return { item: itemView(it) }
    }
    if (p === '/items/import') return importItems(body)
    if (p === '/qr/labels') return { labels: db.items.filter(i => i.active && body.itemIds.includes(i.id)).map(label) }
    if (seg[0] === 'items' && id && method === 'PUT') {
      const it = find(db.items)
      if (!it) throw notFound()
      const was = it.cost_paise
      Object.assign(it, itemFrom(body, it))
      if (it.stock && it.cost_paise !== was)
        stockMove(it, 0, 'revalue', undefined, 'Cost price changed', undefined, it.stock * (it.cost_paise - was))
      return { item: itemView(it) }
    }
    if (seg[0] === 'items' && id && seg[2] === 'adjust') {
      const it = find(db.items)
      if (!it) throw notFound()
      if (it.stock + body.change < 0) throw bad('Stock cannot go below zero', 'change')
      stockMove(it, body.change, body.kind ?? 'adjust', undefined, body.note)
      return { item: itemView(it) }
    }
    if (seg[0] === 'items' && id && method === 'DELETE') {
      const it = find(db.items)
      if (it) it.active = false
      return undefined
    }
    if (p === '/customers' && method === 'POST') {
      if (!body.name?.trim()) throw bad('Enter the name', 'name')
      const c = {
        id: nid(),
        shop_id: 1,
        name: body.name.trim(),
        mobile: body.mobile ?? '',
        whatsapp: body.whatsapp || null,
        email: body.email || null,
        address: body.address || null,
        birthday: body.birthday ?? null,
        anniversary: body.anniversary ?? null,
        loyalty_points: 0,
        udhaar_reminders: true,
        whatsapp_opt_in: false,
        created_at: nowIso(),
        updated_at: nowIso(),
      }
      db.customers.push(c)
      return { customer: custView(c) }
    }
    if (seg[0] === 'customers' && id && method === 'PUT') {
      const c = find(db.customers)
      if (!c) throw notFound()
      Object.assign(c, { name: body.name ?? c.name, mobile: body.mobile ?? c.mobile, address: body.address ?? c.address })
      return { customer: custView(c) }
    }
    if (seg[0] === 'customers' && id && seg[2] === 'payments') {
      if (!find(db.customers)) throw notFound()
      customerPayment(id, body.amountPaise, body.mode)
      return { ok: true }
    }
    if (seg[0] === 'customers' && id && method === 'DELETE') {
      db.customers = db.customers.filter(c => c.id !== id)
      return undefined
    }
    if (p === '/expenses' && method === 'POST') {
      let cat = db.categories.find(c => c.id === body.categoryId || c.name.toLowerCase() === body.categoryName?.toLowerCase())
      if (!cat && body.categoryName) {
        cat = { id: nid(), shop_id: 1, name: body.categoryName, created_at: nowIso() }
        db.categories.push(cat)
      }
      const e = {
        id: nid(),
        shop_id: 1,
        category: 'custom',
        title: body.title,
        amount: body.amountPaise,
        mode: body.mode ?? 'cash',
        spent_on: body.spentOn,
        receipt_url: null,
        recurring_id: null,
        created_at: nowIso(),
        category_id: cat?.id ?? null,
        notes: body.notes ?? null,
        attachment_file_id: null,
        salary_payment_id: null,
        created_by: 1,
        category_name: cat?.name ?? 'General',
      }
      db.expenses.push(e)
      return { expense: e }
    }
    if (seg[0] === 'expenses' && id && method === 'DELETE') {
      db.expenses = db.expenses.filter(e => e.id !== id)
      return undefined
    }
    if (p === '/expense-categories' && method === 'POST') {
      let c = db.categories.find(x => x.name.toLowerCase() === body.name.toLowerCase())
      if (!c) {
        c = { id: nid(), shop_id: 1, name: body.name, kind: body.kind ?? headKind(body.name), created_at: nowIso() }
        db.categories.push(c)
      }
      return { category: c }
    }
    if (p === '/suppliers' && method === 'POST') {
      const s = { id: nid(), shop_id: 1, name: body.name, mobile: body.mobile ?? null, address: body.address ?? null, created_at: nowIso() }
      db.suppliers.push(s)
      return { supplier: s }
    }
    if (p === '/purchases') return { purchase: makeOrder(body) }
    if (p === '/purchases/drafts') {
      const busy = new Set(db.purchases.filter(x => OPEN.includes(x.status)).flatMap(x => x.lines.map((l: Any) => l.itemId))),
        low = db.items.filter(i => i.active && i.stock <= i.low_stock_at && !busy.has(i.id))
      return {
        drafts: [...new Set(low.map(i => i.supplier_id))].map(sup =>
          makeOrder({
            supplierId: sup,
            status: 'draft',
            billDate: ymd(new Date()),
            lines: low
              .filter(i => i.supplier_id === sup)
              .map(i => ({ itemId: i.id, qty: Math.max(i.low_stock_at * 3 - i.stock, 1), costPaise: i.cost_paise })),
          }),
        ),
      }
    }
    if (seg[0] === 'purchases' && id) {
      const x = find(db.purchases)
      if (!x) throw notFound()
      if (seg[2] === 'receive') return receive(x, body)
      if (seg[2] === 'cancel') {
        if (!['draft', 'ordered'].includes(x.status))
          throw new ApiError(409, 'Only orders with nothing received can be cancelled', 'BAD_STATUS')
        x.status = 'cancelled'
        return { ok: true }
      }
    }
    if (seg[0] === 'employees' && id && seg[2] === 'attendance') return markDay(body.day, [{ ...body, employeeId: id }])
    if (p === '/attendance') return markDay(body.day, body.marks)
    if (p === '/attendance/rules') {
      db.attRules = { weeklyOff: body.weeklyOff, paidLeaves: body.paidLeaves, reminderHour: body.reminderHour, holidays: body.holidays }
      return { ok: true }
    }
    if (seg[0] === 'employees' && id && method === 'PUT') {
      const e = find(db.employees)
      if (!e) throw notFound()
      if (!body.name?.trim()) throw bad('Enter the name', 'name')
      Object.assign(e, {
        name: body.name.trim(),
        mobile: body.mobile ?? null,
        role: body.role,
        joining_date: body.joiningDate ?? null,
        salary_paise: body.salaryPaise ?? 0,
        salary_type: body.salaryType ?? 'monthly',
        updated_at: nowIso(),
      })
      return { employee: e }
    }
    if (p === '/employees' && method === 'POST') {
      const e = {
        id: nid(),
        shop_id: 1,
        name: body.name,
        mobile: body.mobile ?? null,
        address: body.address ?? null,
        role: body.role ?? 'staff',
        joining_date: body.joiningDate ?? null,
        salary_paise: body.salaryPaise ?? 0,
        salary_type: body.salaryType ?? 'monthly',
        status: 'active',
        user_id: null,
        notes: null,
        created_at: nowIso(),
        updated_at: nowIso(),
        total_paid: 0,
      }
      db.employees.push(e)
      return { employee: e }
    }
    if (seg[0] === 'employees' && id && seg[2] === 'salary') {
      const e = find(db.employees)
      if (!e) throw notFound()
      e.total_paid += body.amountPaise
      const pay = {
        id: nid(),
        shop_id: 1,
        employee_id: id,
        amount: body.amountPaise,
        period: body.period,
        paid_on: body.paidOn,
        mode: body.mode ?? 'cash',
        note: null,
        created_at: nowIso(),
      }
      db.salaries.push(pay)
      let cat = db.categories.find(c => c.name === 'Salary')
      if (!cat) {
        cat = { id: nid(), shop_id: 1, name: 'Salary', created_at: nowIso() }
        db.categories.push(cat)
      }
      db.expenses.push({
        id: nid(),
        shop_id: 1,
        category: 'salary',
        title: `Salary: ${e.name}`,
        amount: body.amountPaise,
        mode: body.mode ?? 'cash',
        spent_on: body.paidOn,
        receipt_url: null,
        recurring_id: null,
        created_at: nowIso(),
        category_id: cat.id,
        notes: null,
        attachment_file_id: null,
        salary_payment_id: pay.id,
        created_by: 1,
        category_name: 'Salary',
      })
      return { ok: true }
    }
    if (seg[0] === 'employees' && id && seg[2] === 'deactivate') {
      const e = find(db.employees)
      if (e) e.status = 'inactive'
      return { ok: true }
    }
    if (p === '/offers' && method === 'POST') {
      const o = {
        id: nid(),
        shop_id: 1,
        name: body.name,
        code: body.code?.toUpperCase() ?? null,
        type: body.type,
        value: body.value,
        buy_qty: null,
        get_qty: null,
        min_bill_paise: body.minBillPaise ?? 0,
        max_discount_paise: body.maxDiscountPaise ?? null,
        applies_to: 'all',
        category: null,
        item_ids: null,
        segment: 'all',
        limit_per_customer: null,
        starts_at: null,
        ends_at: null,
        active: true,
        created_at: nowIso(),
        usage_limit: null,
        description: null,
        used: 0,
        earned: 0,
        state: 'active',
      }
      db.offers.push(o)
      return { offer: o }
    }
    if (seg[0] === 'offers' && id && seg[2] === 'toggle') {
      const o = find(db.offers)
      if (o) {
        o.active = !o.active
        o.state = o.active ? 'active' : 'off'
      }
      return { offer: o }
    }
    if (p === '/shop' && method === 'PUT') {
      const gstin = (body.gstin ?? shopRow().gstin ?? '').trim()
      if ((body.gstMode ?? shopRow().gst_mode) !== 'none' && !/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gstin))
        throw bad(
          gstin ? 'GSTIN format looks wrong (15 characters, e.g. 08AABCS1429B1Z5)' : 'GSTIN is needed for a GST-registered shop',
          'gstin',
        )
      for (const [k, v] of Object.entries(body)) db.shop[k.replace(/[A-Z]/g, c => '_' + c.toLowerCase())] = v === '' ? null : v
      return { shop: shopRow() }
    }
    if (p === '/backups') {
      db.backup = null
      const data = JSON.stringify(db)
      db.backup = { id: nid(), kind: 'manual', status: 'done', size_bytes: data.length, created_at: nowIso(), data }
      return { backup: { id: db.backup.id } }
    } // shortcut: keeps only the newest copy, because phone storage for the demo is about 5 MB
    if (p === '/notifications/prefs') {
      Object.assign(db.prefs, body)
      return { ok: true }
    }
    if (seg[0] === 'automation') {
      db.rules[seg[1]] = body.enabled
      return { ok: true }
    }
    if (p === '/permissions') {
      for (const x of body.permissions) db.perms[`${x.role}:${x.permission}`] = x.allowed
      return { ok: true }
    }
    if (seg[0] === 'drafts')
      return method === 'PUT' ? { draft: { id: seg[1], label: body.label ?? null, data: body.data, updated_at: nowIso() } } : undefined
    if (['/me', '/notifications/read', '/auth/logout', '/devices'].includes(p)) return { ok: true } // nothing to keep: the phone holds the language, and there is no account
    throw notInDemo()
  }
  const r = await out()
  save()
  return r
}
