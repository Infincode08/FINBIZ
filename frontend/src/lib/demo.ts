// Offline demo: a small working "server" that lives on the phone. It starts EMPTY; everything the user creates (products,
// customers, bills, expenses...) is stored in this browser's localStorage and survives closing the app until "Reset demo data".
// Response shapes follow the real API (templates in demo-data.json). No network is used. Not everything is simulated:
// purchase orders, printing, downloads, team and backups only show their screens.
import tpl from './demo-data.json'
import { ApiError } from './api'

const FLAG = 'inf.demo', STORE = 'inf.demo.db'
export const isDemo = () => localStorage.getItem(FLAG) === '1'
export const setDemo = (on: boolean) => (on ? localStorage.setItem(FLAG, '1') : localStorage.removeItem(FLAG))

type Any = Record<string, any>
type DB = { seq: number; shopName: string; items: Any[]; customers: Any[]; bills: Any[]; ledger: Any[]; expenses: Any[]; categories: Any[]; employees: Any[]; offers: Any[]; suppliers: Any[]; moves: Any[] }
const fresh = (): DB => ({ seq: 0, shopName: 'My Shop', items: [], customers: [], bills: [], ledger: [], expenses: [], categories: [], employees: [], offers: [], suppliers: [], moves: [] })
let db: DB = (() => { try { return { ...fresh(), ...JSON.parse(localStorage.getItem(STORE) ?? '{}') } } catch { return fresh() } })()
const save = () => localStorage.setItem(STORE, JSON.stringify(db))
export const resetDemo = () => { db = fresh(); save() }
const nid = () => ++db.seq
const nowIso = () => new Date().toISOString()
const ymd = (d: Date | string) => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}` }
const T = (k: string): Any => structuredClone((tpl as Any)[k])
const notFound = (m = 'Not found') => new ApiError(404, m, 'NOT_FOUND')
const bad = (m: string, field?: string) => new ApiError(400, m, 'VALIDATION', field ? { fields: [{ path: field, message: m }] } : {})
const sum = (a: Any[], f: (x: Any) => number) => a.reduce((s, x) => s + f(x), 0)

// ---- derived views ----
const itemView = (i: Any) => ({ ...i, supplier_name: db.suppliers.find(s => s.id === i.supplier_id)?.name ?? null })
const itemSummary = () => { const l = db.items.filter(i => i.active); return { count: l.length, stock_value: sum(l, i => i.stock * i.cost_paise), low: l.filter(i => i.stock > 0 && i.stock <= i.low_stock_at).length, out: l.filter(i => i.stock <= 0).length } }
const balance = (cid: number) => sum(db.ledger.filter(l => l.customer_id === cid), l => l.amount)
const custView = (c: Any): Any => {
  const bs = db.bills.filter(b => b.bill.customer_id === c.id && b.bill.status === 'active'), due = db.ledger.filter(l => l.customer_id === c.id && l.mode === 'bill' && l.due_date).map(l => l.due_date).sort()[0]
  return { ...c, visits: bs.length, spent: sum(bs, b => b.bill.total), last_visit: bs.length ? bs[bs.length - 1].bill.created_at : null, balance: balance(c.id), oldest_due: balance(c.id) > 0 ? due ?? null : null }
}
const inRange = (iso: string, from?: string | null, to?: string | null) => { const d = ymd(iso); return (!from || d >= from) && (!to || d <= to) }

function offerDiscount(code: string | undefined, sub: number) {
  if (!code) return { disc: 0, offerId: null as number | null }
  const o = db.offers.find(x => x.active && x.code?.toUpperCase() === code.toUpperCase())
  if (!o) throw new ApiError(400, 'Coupon not found', 'COUPON_INVALID')
  if (sub < (o.min_bill_paise ?? 0)) throw new ApiError(400, 'Bill is below the minimum for this coupon', 'COUPON_INVALID')
  let d = o.type === 'pct' ? Math.round(sub * o.value / 100) : o.value * 100
  if (o.max_discount_paise) d = Math.min(d, o.max_discount_paise)
  return { disc: Math.min(d, sub), offerId: o.id as number }
}
function price(body: Any) {
  const lines = (body.lines as Any[]).map(l => {
    const it = l.itemId ? db.items.find(i => i.id === l.itemId) : undefined
    if (l.itemId && !it) throw notFound('Product not found')
    return { itemId: it?.id ?? null, it, name: it?.name ?? l.name, qty: l.qty, price: l.pricePaise ?? it?.price_paise ?? 0, cost: it?.cost_paise ?? 0, discount: l.discountPaise ?? 0 }
  })
  const sub = sum(lines, l => l.qty * l.price - l.discount)
  const o = offerDiscount(body.couponCode, sub), extra = Math.min(body.discountPaise ?? 0, sub - o.disc), disc = o.disc + extra
  return { lines, sub, disc, coupon: o.disc, offerId: o.offerId, total: sub - disc }
}

function ledgerRows(cid: number) { let run = 0; return db.ledger.filter(l => l.customer_id === cid).map(l => ({ ...l, balance: (run += l.amount) })).reverse() }
function customerPayment(cid: number, amount: number, mode: string, note = 'Payment received') {
  db.ledger.push({ id: nid(), shop_id: 1, customer_id: cid, amount: -amount, bill_id: null, mode, note, created_at: nowIso(), due_date: null, payment_id: null })
  let left = amount // pay the oldest unpaid bills first
  for (const b of db.bills.filter(x => x.bill.customer_id === cid && x.bill.status === 'active' && x.bill.payment_status !== 'paid')) {
    if (left <= 0) break
    const pay = Math.min(left, b.bill.total - b.bill.amount_paid); left -= pay; b.bill.amount_paid += pay
    b.bill.payment_status = b.bill.amount_paid >= b.bill.total ? 'paid' : 'partial'
    b.payments.push({ id: nid(), shop_id: 1, customer_id: cid, bill_id: b.bill.id, amount: pay, mode, kind: 'udhaar', reference: null, note: null, created_by: 1, received_at: nowIso() })
  }
}
function stockMove(it: Any, change: number, reason: string, ref?: number, note?: string) {
  it.stock += change; it.updated_at = nowIso()
  db.moves.push({ id: nid(), shop_id: 1, item_id: it.id, change, stock_after: it.stock, reason, ref_type: ref ? 'bill' : null, ref_id: ref ?? null, note: note ?? null, created_by: 1, created_at: nowIso() })
}

function createBill(body: Any) {
  const p = price(body)
  if (p.lines.some(l => l.it && l.it.stock < l.qty)) throw new ApiError(409, `Not enough stock for ${p.lines.find(l => l.it && l.it.stock < l.qty)!.name}`, 'OUT_OF_STOCK')
  const paid = Math.min(body.amountPaidPaise ?? p.total, p.total), due = p.total - paid
  let cust = body.customerId ? db.customers.find(c => c.id === body.customerId) : db.customers.find(c => body.customerMobile && c.mobile === body.customerMobile)
  if (!cust && (body.customerName || body.customerMobile)) { cust = { id: nid(), shop_id: 1, name: body.customerName || body.customerMobile, mobile: body.customerMobile ?? '', whatsapp: null, email: null, address: null, birthday: null, anniversary: null, loyalty_points: 0, udhaar_reminders: true, whatsapp_opt_in: false, created_at: nowIso(), updated_at: nowIso() }; db.customers.push(cust) }
  if (due > 0 && !cust) throw bad('Udhaar needs a customer. Enter a name and mobile number.', 'customerMobile')
  const id = nid(), no = `B/26-27/${String(db.bills.length + 1).padStart(4, '0')}`, cost = sum(p.lines, l => l.qty * l.cost)
  const bill = { id, shop_id: 1, bill_no: no, customer_id: cust?.id ?? null, customer_name: cust?.name ?? null, customer_mobile: cust?.mobile ?? null, pay_mode: body.payMode ?? 'cash', status: 'active', inter_state: false, token_no: null,
    offer_id: p.offerId, subtotal: p.sub, discount: p.disc, taxable: p.total, cgst: 0, sgst: 0, igst: 0, round_off: 0, total: p.total, cost, profit: p.total - cost, created_by: 1, cancel_reason: null, cancelled_at: null,
    created_at: nowIso(), updated_at: nowIso(), idempotency_key: body.idempotencyKey, customer_whatsapp: null, amount_paid: paid, payment_status: due === 0 ? 'paid' : paid > 0 ? 'partial' : 'unpaid', due_date: body.dueDate ?? null, notes: body.notes ?? null }
  const lines = p.lines.map((l, i) => ({ id: id * 100 + i, bill_id: id, item_id: l.itemId, name: l.name, hsn: null, gst_rate: 0, qty: l.qty, price_paise: l.price, cost_paise: l.cost, shop_id: 1, discount_paise: l.discount, taxable_paise: l.qty * l.price - l.discount }))
  const payments = paid > 0 ? [{ id: nid(), shop_id: 1, customer_id: cust?.id ?? null, bill_id: id, amount: paid, mode: bill.pay_mode, kind: 'bill', reference: null, note: null, created_by: 1, received_at: nowIso() }] : []
  db.bills.push({ bill, lines, payments })
  p.lines.forEach(l => l.it && stockMove(l.it, -l.qty, 'sale', id))
  if (due > 0 && cust) db.ledger.push({ id: nid(), shop_id: 1, customer_id: cust.id, amount: due, bill_id: id, mode: 'bill', note: `Bill ${no}`, created_at: nowIso(), due_date: bill.due_date, payment_id: null })
  save(); return { bill, lines }
}

function dashboard() {
  const td = ymd(new Date()), today = db.bills.filter(b => b.bill.status === 'active' && ymd(b.bill.created_at) === td), pays = today.flatMap(b => b.payments)
  const by = (mode: string) => sum(pays.filter(x => x.mode === mode), x => x.amount), modes = [...new Set(pays.map(x => x.mode))]
  const due = sum(db.customers, c => Math.max(0, balance(c.id))), low = itemSummary().low, ins: Any[] = []
  if (low) ins.push({ kind: 'low_stock', tone: 'warning', count: low, link: '/stock?filter=low' }); if (due) ins.push({ kind: 'udhaar', tone: 'warning', amount: due, link: '/customers?segment=due' })
  return { today: { sales: sum(today, b => b.bill.total), profit: sum(today, b => b.bill.profit), bills: today.length }, received: modes.map(m => ({ mode: m, total: by(m) })), cashToday: by('cash'), udhaarDue: due,
    expensesToday: sum(db.expenses.filter(e => e.spent_on === td), e => e.amount), lowStock: low, insights: ins, access: T('/me').access,
    recent: [...db.bills].reverse().slice(0, 5).map(b => ({ id: b.bill.id, bill_no: b.bill.bill_no, customer_name: b.bill.customer_name, total: b.bill.total, pay_mode: b.bill.pay_mode, payment_status: b.bill.payment_status, status: b.bill.status, created_at: b.bill.created_at })) }
}

function report(from: string, to: string) {
  const bs = db.bills.filter(b => b.bill.status === 'active' && inRange(b.bill.created_at, from, to)), ex = db.expenses.filter(e => e.spent_on >= from && e.spent_on <= to)
  const revenue = sum(bs, b => b.bill.taxable), cogs = sum(bs, b => b.bill.cost), exp = sum(ex, e => e.amount)
  const ls = bs.flatMap(b => b.lines.map((l: Any) => ({ ...l, cat: db.items.find(i => i.id === l.item_id)?.category ?? 'Other', cost: l.qty * l.cost_paise, sales: l.taxable_paise })))
  const group = (key: (l: Any) => string) => { const m = new Map<string, Any>(); ls.forEach(l => { const k = key(l), x = m.get(k) ?? { qty: 0, sales: 0, profit: 0 }; x.qty += l.qty; x.sales += l.sales; x.profit += l.sales - l.cost; m.set(k, x) }); return m }
  const days = [...new Set([...bs.map(b => ymd(b.bill.created_at)), ...ex.map(e => e.spent_on)])].sort()
  const pm = new Map<string, number>(); bs.flatMap(b => b.payments).forEach(x => pm.set(x.mode, (pm.get(x.mode) ?? 0) + x.amount))
  const hours = new Map<number, number>(); bs.forEach(b => { const h = new Date(b.bill.created_at).getHours(); hours.set(h, (hours.get(h) ?? 0) + 1) })
  const ec = new Map<string, number>(); ex.forEach(e => ec.set(e.category_name, (ec.get(e.category_name) ?? 0) + e.amount))
  return { from, to, timezone: 'Asia/Kolkata', bills: bs.length, revenue, billed: sum(bs, b => b.bill.total), costOfGoods: cogs, grossProfit: revenue - cogs, expenses: exp, netProfit: revenue - cogs - exp, gst: { cgst: 0, sgst: 0, igst: 0, taxable: revenue }, discounts: sum(bs, b => b.bill.discount), purchasesReceived: 0,
    inventoryValue: { atCost: sum(db.items.filter(i => i.active), i => i.stock * i.cost_paise), atPrice: sum(db.items.filter(i => i.active), i => i.stock * i.price_paise) }, creditOutstanding: sum(db.customers, c => Math.max(0, balance(c.id))),
    paymentsReceived: [...pm].map(([mode, total]) => ({ mode, kind: 'bill', total })), daily: days.map(d => { const b = bs.filter(x => ymd(x.bill.created_at) === d); return { day: d, sales: sum(b, x => x.bill.taxable), profit: sum(b, x => x.bill.profit), bills: b.length, expenses: sum(ex.filter(e => e.spent_on === d), e => e.amount) } }),
    byCategory: [...group(l => l.cat)].map(([category, v]) => ({ category, sales: v.sales, profit: v.profit })), hours: [...hours].map(([hour, n]) => ({ hour, bills: n })),
    topItems: [...group(l => l.name)].map(([name, v]) => ({ name, qty: v.qty, sales: v.sales, profit: v.profit, margin_pct: v.sales ? Math.round(v.profit / v.sales * 1000) / 10 : 0 })).sort((a, b) => b.profit - a.profit).slice(0, 10),
    expensesByCategory: [...ec].map(([category, total]) => ({ category, total })) }
}

function expenses(q: URLSearchParams) {
  const from = q.get('from') ?? '0000', to = q.get('to') ?? '9999', cat = q.get('categoryId'), l = db.expenses.filter(e => e.spent_on >= from && e.spent_on <= to && (!cat || e.category_id === Number(cat))).sort((a, b) => b.spent_on.localeCompare(a.spent_on) || b.id - a.id)
  const g = (k: (e: Any) => string) => { const m = new Map<string, Any>(); l.forEach(e => { const x = m.get(k(e)) ?? { total: 0, count: 0 }; x.total += e.amount; x.count++; m.set(k(e), x) }); return m }
  return { from, to, total: sum(l, e => e.amount), count: l.length, entries: l, byCategory: [...g(e => e.category_name)].map(([category, v]) => ({ category, ...v })), byDay: [...g(e => e.spent_on)].map(([day, v]) => ({ day, total: v.total })), byMonth: [...g(e => e.spent_on.slice(0, 7))].map(([month, v]) => ({ month, total: v.total })) }
}

function itemFrom(b: Any, old?: Any): Any {
  if (!b.name?.trim()) throw bad('Enter the product name', 'name'); if (!(b.pricePaise > 0)) throw bad('Selling price must be more than ₹0', 'pricePaise')
  return { ...(old ?? { id: nid(), shop_id: 1, photo_url: null, active: true, created_at: nowIso(), qr_code: Array.from({ length: 12 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join(''), stock: 0 }),
    name: b.name.trim(), category: b.category ?? null, brand: b.brand ?? null, barcode: b.barcode ?? null, hsn: b.hsn ?? null, size: b.size ?? null, color: b.color ?? null, gst_rate: b.gstRate ?? 0, cost_paise: b.costPaise ?? 0, mrp_paise: b.mrpPaise ?? b.pricePaise,
    price_paise: b.pricePaise, low_stock_at: b.lowStockAt ?? 5, supplier_id: b.supplierId ?? null, sku: b.sku ?? null, product_code: b.productCode ?? null, description: b.description ?? null, updated_at: nowIso() }
}

export async function demoApi(method: string, path: string, body: Any = {}): Promise<any> {
  await new Promise(r => setTimeout(r, 80))
  const [p, qs = ''] = path.split('?'), q = new URLSearchParams(qs), seg = p.split('/').filter(Boolean), id = Number(seg[1]), find = (l: Any[]) => l.find(x => x.id === id)
  const out = async () => {
    if (method === 'GET') {
      switch (true) {
        case p === '/app-config': return { testMode: false }
        case p === '/health': return { ok: true }
        case p === '/me': { const m = T('/me'); m.shop.name = db.shopName; m.shop.next_bill_seq = db.bills.length + 1; const exp = new Date(Date.now() + 30 * 864e5).toISOString(); m.shop.sub_expires_at = exp; m.access = { level: 'full', reason: 'ok', expiresAt: exp, daysLeft: 30 }; return m }
        case p === '/shop': { const s = T('/shop'); s.shop.name = db.shopName; s.nextBillNo = `B/26-27/${String(db.bills.length + 1).padStart(4, '0')}`; return s }
        case p === '/subscription': { const s = T('/subscription'); const exp = new Date(Date.now() + 30 * 864e5).toISOString(); s.shop.sub_expires_at = exp; s.access = { level: 'full', reason: 'ok', expiresAt: exp, daysLeft: 30 }; return s }
        case p === '/dashboard': return dashboard()
        case p === '/reports': return report(q.get('from') ?? ymd(new Date()), q.get('to') ?? ymd(new Date()))
        case p === '/items': { let l = db.items.filter(i => i.active); const s = q.get('q')?.toLowerCase(), f = q.get('filter'); if (s) l = l.filter(i => [i.name, i.sku, i.barcode, i.product_code, i.qr_code].some(v => v?.toLowerCase().includes(s))); if (f === 'low') l = l.filter(i => i.stock > 0 && i.stock <= i.low_stock_at); if (f === 'out') l = l.filter(i => i.stock <= 0); if (f === 'in') l = l.filter(i => i.stock > 0); const cat = q.get('category'); if (cat) l = l.filter(i => i.category === cat); return { items: l.map(itemView), total: l.length, summary: itemSummary(), categories: [...new Set(db.items.filter(i => i.category).map(i => i.category))].map(c => ({ category: c })) } }
        case seg[0] === 'items' && seg[1] === 'lookup': { const c = decodeURIComponent(seg[2]).trim().replace(/^INFQ1\|([^|]+).*$/i, '$1').toLowerCase(); const it = db.items.find(i => [i.qr_code, i.barcode, i.sku, i.product_code].some(v => v?.toLowerCase() === c)); if (!it) throw notFound('No product with this code'); return { item: itemView(it) } }
        case seg[0] === 'items' && !!id: { const it = find(db.items); if (!it) throw notFound(); return { item: itemView(it), movements: db.moves.filter(m => m.item_id === id).reverse() } }
        case seg[0] === 'qr' && !!Number(seg[2]): { const it = db.items.find(i => i.id === Number(seg[2])); if (!it) throw notFound(); const payload = `INFQ1|${it.qr_code}|${it.name}|${it.sku ?? ''}|${it.price_paise}`; const QR = (await import('qrcode')).default; return { itemId: it.id, name: it.name, sku: it.sku, pricePaise: it.price_paise, payload, svg: await QR.toString(payload, { type: 'svg', margin: 1 }) } }
        case p === '/customers': { const s = q.get('q')?.toLowerCase(), seg2 = q.get('segment'); let l = db.customers.map(custView); if (s) l = l.filter(c => c.name.toLowerCase().includes(s) || c.mobile.includes(s)); if (seg2 === 'due' || seg2 === 'overdue') l = l.filter(c => c.balance > 0); if (seg2 === 'new') l = l.filter(c => c.visits <= 1); return { customers: l, totals: { customers: db.customers.length, udhaar: sum(db.customers.map(custView), c => Math.max(0, c.balance)) }, total: l.length } }
        case seg[0] === 'customers' && !!id: { const c = find(db.customers); if (!c) throw notFound(); return { customer: custView(c), ledger: ledgerRows(id), bills: db.bills.filter(b => b.bill.customer_id === id).map(b => ({ ...b.bill, item_count: b.lines.length })).reverse() } }
        case p === '/bills': { const from = q.get('from'), to = q.get('to'), s = q.get('q')?.toLowerCase(), ps = q.get('payStatus'); const l = db.bills.filter(b => inRange(b.bill.created_at, from, to) && (!ps || b.bill.payment_status === ps) && (!s || [b.bill.bill_no, b.bill.customer_name, b.bill.customer_mobile].some(v => v?.toLowerCase().includes(s)))).map(b => ({ ...b.bill, item_count: b.lines.length })).reverse(); const a = l.filter(b => b.status === 'active'); return { bills: l, summary: { count: a.length, total: sum(a, b => b.total), profit: sum(a, b => b.profit), outstanding: sum(a, b => b.total - b.amount_paid) } } }
        case seg[0] === 'bills' && !!id: { const b = find(db.bills.map(x => x.bill)); if (!b) throw notFound(); const x = db.bills.find(y => y.bill.id === id)!; return { bill: x.bill, lines: x.lines, payments: x.payments, shop: { ...T('/shop').shop, name: db.shopName, gst_mode: 'none', invoice_terms: null } } }
        case p === '/expenses': return expenses(q)
        case p === '/expense-categories': return { categories: db.categories }
        case p === '/employees': return { employees: db.employees, active: db.employees.filter(e => e.status === 'active').length }
        case seg[0] === 'employees' && !!id: { const e = find(db.employees); if (!e) throw notFound(); return { employee: e, payments: [], attendance: [], month: ymd(new Date()).slice(0, 7) } }
        case p === '/offers': return { offers: db.offers, suggestion: null }
        case p === '/suppliers': return { suppliers: db.suppliers }
        case p === '/drafts': return { drafts: [] }
        case p === '/notifications': return { notifications: [], unread: 0 }
        case p === '/purchases': return { purchases: [], open: [] }
        default: { const v = (tpl as Any)[p]; if (v) return structuredClone(v); throw notFound('Not available in the demo') }
      }
    }
    if (p === '/bills/preview') { const x = price(body); return { totals: { sub: x.sub, disc: x.disc, taxable: x.total, cgst: 0, sgst: 0, igst: 0, roundOff: 0, total: x.total }, couponDiscount: x.coupon, offerId: x.offerId } }
    if (p === '/bills') return createBill(body)
    if (seg[0] === 'bills' && seg[2] === 'payments') { const b = db.bills.find(x => x.bill.id === id); if (!b) throw notFound(); const a = Math.min(body.amountPaise, b.bill.total - b.bill.amount_paid); if (a <= 0) throw bad('Nothing is due on this bill'); b.bill.amount_paid += a; b.bill.payment_status = b.bill.amount_paid >= b.bill.total ? 'paid' : 'partial'; b.payments.push({ id: nid(), shop_id: 1, customer_id: b.bill.customer_id, bill_id: id, amount: a, mode: body.mode, kind: 'udhaar', reference: body.reference ?? null, note: null, created_by: 1, received_at: nowIso() }); if (b.bill.customer_id) db.ledger.push({ id: nid(), shop_id: 1, customer_id: b.bill.customer_id, amount: -a, bill_id: id, mode: body.mode, note: 'Payment received', created_at: nowIso(), due_date: null, payment_id: null }); return { ok: true } }
    if (seg[0] === 'bills' && seg[2] === 'cancel') { const b = db.bills.find(x => x.bill.id === id); if (!b) throw notFound(); if (b.bill.status === 'cancelled') return { ok: true }; b.bill.status = 'cancelled'; b.bill.cancel_reason = body.reason; b.bill.cancelled_at = nowIso(); b.lines.forEach((l: Any) => { const it = db.items.find(i => i.id === l.item_id); if (it) stockMove(it, l.qty, 'cancel', id) }); db.ledger = db.ledger.filter(l => l.bill_id !== id || l.amount < 0); return { ok: true } }
    if (p === '/items' && method === 'POST') { const it = itemFrom(body); it.stock = 0; db.items.push(it); if (body.initialStock > 0) stockMove(it, body.initialStock, 'initial'); return { item: itemView(it) } }
    if (seg[0] === 'items' && seg[1] === 'import') return { imported: 0 }
    if (seg[0] === 'items' && id && method === 'PUT') { const it = find(db.items); if (!it) throw notFound(); Object.assign(it, itemFrom(body, it)); return { item: itemView(it) } }
    if (seg[0] === 'items' && id && seg[2] === 'adjust') { const it = find(db.items); if (!it) throw notFound(); if (it.stock + body.change < 0) throw bad('Stock cannot go below zero', 'change'); stockMove(it, body.change, 'adjust', undefined, body.note); return { item: itemView(it) } }
    if (seg[0] === 'items' && id && method === 'DELETE') { const it = find(db.items); if (it) it.active = false; return undefined }
    if (p === '/customers' && method === 'POST') { if (!body.name?.trim()) throw bad('Enter the name', 'name'); const c = { id: nid(), shop_id: 1, name: body.name.trim(), mobile: body.mobile ?? '', whatsapp: body.whatsapp || null, email: body.email || null, address: body.address || null, birthday: body.birthday ?? null, anniversary: body.anniversary ?? null, loyalty_points: 0, udhaar_reminders: true, whatsapp_opt_in: false, created_at: nowIso(), updated_at: nowIso() }; db.customers.push(c); return { customer: custView(c) } }
    if (seg[0] === 'customers' && id && method === 'PUT') { const c = find(db.customers); if (!c) throw notFound(); Object.assign(c, { name: body.name ?? c.name, mobile: body.mobile ?? c.mobile, address: body.address ?? c.address }); return { customer: custView(c) } }
    if (seg[0] === 'customers' && id && seg[2] === 'payments') { if (!find(db.customers)) throw notFound(); customerPayment(id, body.amountPaise, body.mode); return { ok: true } }
    if (seg[0] === 'customers' && id && method === 'DELETE') { db.customers = db.customers.filter(c => c.id !== id); return undefined }
    if (p === '/expenses' && method === 'POST') { let cat = db.categories.find(c => c.id === body.categoryId || c.name.toLowerCase() === body.categoryName?.toLowerCase()); if (!cat && body.categoryName) { cat = { id: nid(), shop_id: 1, name: body.categoryName, created_at: nowIso() }; db.categories.push(cat) } const e = { id: nid(), shop_id: 1, category: 'custom', title: body.title, amount: body.amountPaise, mode: body.mode ?? 'cash', spent_on: body.spentOn, receipt_url: null, recurring_id: null, created_at: nowIso(), category_id: cat?.id ?? null, notes: body.notes ?? null, attachment_file_id: null, salary_payment_id: null, created_by: 1, category_name: cat?.name ?? 'General' }; db.expenses.push(e); return { expense: e } }
    if (seg[0] === 'expenses' && id && method === 'DELETE') { db.expenses = db.expenses.filter(e => e.id !== id); return undefined }
    if (p === '/expense-categories' && method === 'POST') { const c = { id: nid(), shop_id: 1, name: body.name, created_at: nowIso() }; db.categories.push(c); return { category: c } }
    if (p === '/suppliers' && method === 'POST') { const s = { id: nid(), shop_id: 1, name: body.name, mobile: body.mobile ?? null, address: body.address ?? null, created_at: nowIso() }; db.suppliers.push(s); return { supplier: s } }
    if (p === '/employees' && method === 'POST') { const e = { id: nid(), shop_id: 1, name: body.name, mobile: body.mobile ?? null, address: body.address ?? null, role: body.role ?? 'staff', joining_date: body.joiningDate ?? null, salary_paise: body.salaryPaise ?? 0, salary_type: body.salaryType ?? 'monthly', status: 'active', user_id: null, notes: null, created_at: nowIso(), updated_at: nowIso(), total_paid: 0 }; db.employees.push(e); return { employee: e } }
    if (seg[0] === 'employees' && id && seg[2] === 'salary') { const e = find(db.employees); if (!e) throw notFound(); e.total_paid += body.amountPaise; let cat = db.categories.find(c => c.name === 'Salary'); if (!cat) { cat = { id: nid(), shop_id: 1, name: 'Salary', created_at: nowIso() }; db.categories.push(cat) } db.expenses.push({ id: nid(), shop_id: 1, category: 'salary', title: `Salary: ${e.name}`, amount: body.amountPaise, mode: body.mode ?? 'cash', spent_on: body.paidOn, receipt_url: null, recurring_id: null, created_at: nowIso(), category_id: cat.id, notes: null, attachment_file_id: null, salary_payment_id: nid(), created_by: 1, category_name: 'Salary' }); return { ok: true } }
    if (seg[0] === 'employees' && id && seg[2] === 'deactivate') { const e = find(db.employees); if (e) e.status = 'inactive'; return { ok: true } }
    if (p === '/offers' && method === 'POST') { const o = { id: nid(), shop_id: 1, name: body.name, code: body.code?.toUpperCase() ?? null, type: body.type, value: body.value, buy_qty: null, get_qty: null, min_bill_paise: body.minBillPaise ?? 0, max_discount_paise: body.maxDiscountPaise ?? null, applies_to: 'all', category: null, item_ids: null, segment: 'all', limit_per_customer: null, starts_at: null, ends_at: null, active: true, created_at: nowIso(), usage_limit: null, description: null, used: 0, earned: 0, state: 'active' }; db.offers.push(o); return { offer: o } }
    if (seg[0] === 'offers' && id && seg[2] === 'toggle') { const o = find(db.offers); if (o) { o.active = !o.active; o.state = o.active ? 'active' : 'off' } return { offer: o } }
    if (p === '/shop' && method === 'PUT') { if (body.name) db.shopName = body.name; return { ok: true } }
    if (seg[0] === 'drafts') return method === 'PUT' ? { draft: { id: seg[1], label: body.label ?? null, data: body.data, updated_at: nowIso() } } : undefined
    return {} // anything else is accepted but not stored in the demo
  }
  const r = await out(); save(); return r
}
