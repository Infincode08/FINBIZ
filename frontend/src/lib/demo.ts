// Offline demo: the phone app runs against REAL responses recorded from the real API (demo-data.json), kept in memory.
// Reads come from the recording; the common writes (items, bills, customers, expenses, payments) change the in-memory copy
// so a full sale can be tried. Everything resets when the app restarts. Nothing is sent anywhere.
import raw from './demo-data.json'
import { ApiError } from './api'

const KEY = 'inf.demo'
export const isDemo = () => localStorage.getItem(KEY) === '1'
export const setDemo = (on: boolean) => (on ? localStorage.setItem(KEY, '1') : localStorage.removeItem(KEY))

type Any = Record<string, any>
let D: Any = structuredClone(raw)
export const resetDemo = () => { D = structuredClone(raw) }
let nextId = 9000
const nowIso = () => new Date().toISOString()
const ok = <T,>(v: T) => structuredClone(v)
const notFound = () => new ApiError(404, 'Not found in the demo', 'NOT_FOUND')
const items = (): Any[] => D['/items'].items
const refreshItems = () => { const l = items(); D['/items'].total = l.length; D['/items'].summary = { count: l.length, stock_value: l.reduce((a, i) => a + i.stock * i.cost_paise, 0), low: l.filter(i => i.stock > 0 && i.stock <= i.low_stock_at).length, out: l.filter(i => i.stock <= 0).length } }
const customers = (): Any[] => D['/customers'].customers

function totals(lines: Any[], discountPaise = 0) {
  const sub = lines.reduce((a, l) => a + l.qty * l.price - (l.discountPaise ?? 0), 0), disc = Math.min(discountPaise, sub)
  return { sub, disc, taxable: sub - disc, cgst: 0, sgst: 0, igst: 0, roundOff: 0, total: sub - disc }
}
const priced = (body: Any): Any[] => (body.lines as Any[]).map(l => {
  const it = l.itemId ? items().find(i => i.id === l.itemId) : undefined
  return { ...l, item: it, name: it?.name ?? l.name, price: l.pricePaise ?? it?.price_paise ?? 0, cost: it?.cost_paise ?? 0 }
})

function createBill(body: Any) {
  const ls = priced(body), t = totals(ls, body.discountPaise)
  const paid = body.amountPaidPaise ?? t.total, id = ++nextId, n = Object.keys(D).filter(k => /^\/bills\/\d+$/.test(k)).length + 1
  const cust = body.customerId ? customers().find(c => c.id === body.customerId) : undefined
  const cost = ls.reduce((a, l) => a + l.qty * l.cost, 0)
  const bill = { id, shop_id: 1, bill_no: `B/26-27/${String(n).padStart(4, '0')}`, customer_id: cust?.id ?? null, customer_name: cust?.name ?? body.customerName ?? null, customer_mobile: cust?.mobile ?? body.customerMobile ?? null,
    pay_mode: body.payMode ?? 'cash', status: 'active', inter_state: false, token_no: null, offer_id: null, subtotal: t.sub, discount: t.disc, taxable: t.taxable, cgst: 0, sgst: 0, igst: 0, round_off: 0, total: t.total, cost, profit: t.total - cost,
    created_by: 1, cancel_reason: null, cancelled_at: null, created_at: nowIso(), updated_at: nowIso(), idempotency_key: body.idempotencyKey, customer_whatsapp: null, amount_paid: Math.min(paid, t.total),
    payment_status: paid >= t.total ? 'paid' : paid > 0 ? 'partial' : 'unpaid', due_date: body.dueDate ?? null, notes: body.notes ?? null }
  const lines = ls.map((l, i) => ({ id: id * 10 + i, bill_id: id, item_id: l.itemId ?? null, name: l.name, hsn: null, gst_rate: 0, qty: l.qty, price_paise: l.price, cost_paise: l.cost, shop_id: 1, discount_paise: l.discountPaise ?? 0, taxable_paise: l.qty * l.price - (l.discountPaise ?? 0) }))
  D[`/bills/${id}`] = { bill, lines, shop: D[`/bills/${D['/bills'].bills[0].id}`].shop, payments: paid > 0 ? [{ id: id + 1, shop_id: 1, customer_id: bill.customer_id, bill_id: id, amount: bill.amount_paid, mode: bill.pay_mode, kind: 'bill', reference: null, note: null, created_by: 1, received_at: nowIso() }] : [] }
  D['/bills'].bills.unshift({ ...bill, item_count: lines.length })
  const s = D['/bills'].summary; s.count += 1; s.total += t.total; s.profit += bill.profit; s.outstanding += t.total - bill.amount_paid
  ls.forEach(l => { if (l.item) l.item.stock -= l.qty }); refreshItems()
  const d = D['/dashboard']; d.today.sales += t.total; d.today.profit += bill.profit; d.today.bills += 1; d.cashToday += bill.pay_mode === 'cash' ? bill.amount_paid : 0
  d.udhaarDue += t.total - bill.amount_paid; d.lowStock = D['/items'].summary.low
  d.recent.unshift({ id, bill_no: bill.bill_no, customer_name: bill.customer_name, total: bill.total, pay_mode: bill.pay_mode, payment_status: bill.payment_status, status: 'active', created_at: bill.created_at }); d.recent = d.recent.slice(0, 5)
  if (cust) { cust.balance += t.total - bill.amount_paid; cust.spent += t.total; cust.visits += 1; D['/customers'].totals.udhaar += t.total - bill.amount_paid }
  return { bill, lines }
}

export async function demoApi(method: string, path: string, body: Any = {}): Promise<any> {
  await new Promise(r => setTimeout(r, 120))
  const [p, qs = ''] = path.split('?'); const q = new URLSearchParams(qs), seg = p.split('/').filter(Boolean)
  const id = Number(seg[1])
  if (method === 'GET') {
    if (p === '/app-config') return { testMode: false }
    if (p === '/health') return { ok: true }
    if (p === '/items') { let l = items(); const s = q.get('q')?.toLowerCase(); if (s) l = l.filter(i => i.name.toLowerCase().includes(s)); if (q.get('filter') === 'low') l = l.filter(i => i.stock <= i.low_stock_at); return { ...ok(D['/items']), items: ok(l) } }
    if (p === '/customers') { const s = q.get('q')?.toLowerCase(); const l = customers().filter(c => !s || c.name.toLowerCase().includes(s) || c.mobile.includes(s)); return { ...ok(D['/customers']), customers: ok(l) } }
    if (seg[0] === 'items' && seg[1] === 'lookup') { const c = decodeURIComponent(seg[2]).toLowerCase(); const it = items().find(i => i.qr_code?.toLowerCase() === c || i.name.toLowerCase() === c); if (!it) throw new ApiError(404, 'No product with this code', 'NOT_FOUND'); return { item: ok(it) } }
    if (seg[0] === 'items' && id) { const it = items().find(i => i.id === id); if (!it) throw notFound(); return { ...ok(D[p] ?? { movements: [] }), item: ok(it) } }
    if (seg[0] === 'notifications') return ok(D['/notifications'])
    if (D[p]) return ok(D[p])
    throw notFound()
  }
  if (p === '/bills/preview') { const ls = priced(body); return { totals: totals(ls, body.discountPaise), couponDiscount: 0, offerId: null } }
  if (p === '/bills' && method === 'POST') return createBill(body)
  if (seg[0] === 'bills' && seg[2] === 'payments') { const b = D[`/bills/${id}`]; const a = body.amountPaise ?? 0; b.bill.amount_paid += a; if (b.bill.amount_paid >= b.bill.total) b.bill.payment_status = 'paid'; b.payments.push({ id: ++nextId, bill_id: id, amount: a, mode: body.mode, kind: 'bill', received_at: nowIso() }); const row = D['/bills'].bills.find((x: Any) => x.id === id); if (row) Object.assign(row, { amount_paid: b.bill.amount_paid, payment_status: b.bill.payment_status }); return { ok: true } }
  if (seg[0] === 'bills' && seg[2] === 'cancel') { const b = D[`/bills/${id}`]; b.bill.status = 'cancelled'; const row = D['/bills'].bills.find((x: Any) => x.id === id); if (row) row.status = 'cancelled'; return { ok: true } }
  if (p === '/items' && method === 'POST') { const it = { id: ++nextId, shop_id: 1, name: body.name, category: body.category ?? null, brand: body.brand ?? null, barcode: body.barcode ?? null, hsn: null, photo_url: null, size: null, color: null, gst_rate: body.gstRate ?? 0, cost_paise: body.costPaise ?? 0, mrp_paise: body.mrpPaise ?? body.pricePaise, price_paise: body.pricePaise, stock: body.initialStock ?? 0, low_stock_at: body.lowStockAt ?? 5, supplier_id: null, active: true, created_at: nowIso(), updated_at: nowIso(), sku: body.sku ?? null, product_code: null, description: null, qr_code: Math.random().toString(36).slice(2, 14).toUpperCase(), supplier_name: null }; items().unshift(it); refreshItems(); D[`/items/${it.id}`] = { item: it, movements: [] }; D[`/qr/items/${it.id}`] = { ...D[`/qr/items/${items()[1].id}`], itemId: it.id, name: it.name, pricePaise: it.price_paise, sku: it.sku }; return { item: ok(it) } }
  if (seg[0] === 'items' && id && method === 'PUT') { const it = items().find(i => i.id === id); if (!it) throw notFound(); Object.assign(it, { name: body.name ?? it.name, price_paise: body.pricePaise ?? it.price_paise, cost_paise: body.costPaise ?? it.cost_paise, mrp_paise: body.mrpPaise ?? it.mrp_paise, category: body.category ?? it.category }); return { item: ok(it) } }
  if (seg[0] === 'items' && id && seg[2] === 'adjust') { const it = items().find(i => i.id === id); if (it) it.stock += Number(body.delta ?? body.qty ?? 0); refreshItems(); return { item: ok(it) } }
  if (seg[0] === 'items' && id && method === 'DELETE') { D['/items'].items = items().filter(i => i.id !== id); refreshItems(); return undefined }
  if (p === '/customers' && method === 'POST') { const c = { id: ++nextId, shop_id: 1, name: body.name, mobile: body.mobile, birthday: null, anniversary: null, loyalty_points: 0, udhaar_reminders: true, created_at: nowIso(), updated_at: nowIso(), whatsapp: null, email: null, address: null, whatsapp_opt_in: false, visits: 0, spent: 0, last_visit: null, balance: 0, oldest_due: null }; customers().unshift(c); D['/customers'].total += 1; D[`/customers/${c.id}`] = { customer: c, ledger: [], bills: [] }; return { customer: ok(c) } }
  if (p === '/expenses' && method === 'POST') { const e = { id: ++nextId, shop_id: 1, category: 'custom', title: body.title, amount: body.amountPaise, mode: body.mode ?? 'cash', spent_on: body.spentOn, receipt_url: null, recurring_id: null, created_at: nowIso(), updated_at: nowIso(), category_id: body.categoryId ?? null, notes: body.notes ?? null, attachment_file_id: null, salary_payment_id: null, created_by: 1, category_name: body.categoryName ?? 'General' }; const x = Object.keys(D).find(k => k.startsWith('/expenses'))!; D[x].entries.unshift(e); D[x].total += e.amount; D[x].count += 1; return { expense: e } }
  if (seg[0] === 'drafts') return method === 'PUT' ? { draft: { id: seg[1], label: body.label ?? null, data: body.data, updated_at: nowIso() } } : undefined
  if (p === '/auth/logout' || p === '/auth/logout-all') return {}
  return {} // anything else: accepted, but the demo does not store it
}
