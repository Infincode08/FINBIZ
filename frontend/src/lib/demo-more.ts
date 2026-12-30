// The demo's share of analysis, accounts, returns and supplier accounts. The arithmetic is the server's own pure modules;
// this file only gathers the demo's records for them. Bank matching, year closing, CA files and branches need the server.
import { advise, answer, QUESTIONS, type AdviceFacts, type Lang, type Topic } from '../../../backend/src/advise'
import { overall, products, type DayRow } from '../../../backend/src/analysis'
import { accountName, ADJUSTMENTS, adjustmentEntries, balances, balanceSheet, billEntry, cancelEntry, expenseEntry, isAccount, ledger, NEEDS, openingEntry, paymentEntry, profitAndLoss, purchaseEntry, purchaseReturnEntry, returnEntry, stockEntry, supplierPaymentEntry, trialBalance, type Adjustment, type Entry, type Head, type Opening } from '../../../backend/src/books'
import { addDays, addMonths, monthEnd, monthsIn, sameDay, yearName, yearStart, yearEnd } from '../../../backend/src/days'
import { gstTables, salesGst, setOff, type GstDoc } from '../../../backend/src/gst'
import { headKind } from '../../../backend/src/heads'
import { health, type HealthFacts } from '../../../backend/src/health'
import { lineMath, splitGst } from '../../../backend/src/purchase'
import { returnMath } from '../../../backend/src/returns'
import { unusual } from '../../../backend/src/unusual'

type Any = Record<string, any>
export type Ctx = {
  db: Any; q: URLSearchParams; today: string; ymd: (d: string) => string; nid: () => number; nowIso: () => string; shop: () => Any
  move: (item: Any, change: number, reason: string, ref?: number, note?: string, refType?: string, value?: number) => void
  bad: (m: string, field?: string) => Error; missing: (m?: string) => Error; refuse: (status: number, m: string, code: string) => Error; notInDemo: () => Error
}
const sum = <T,>(a: T[], f: (x: T) => number) => a.reduce((s, x) => s + f(x), 0)

/** Records saved by an older demo get the figures the new screens count with. */
export function upgrade(db: Any) {
  for (const b of db.bills) { b.bill.returned ??= 0; for (const l of b.lines) l.returned_qty ??= 0 }
  for (const m of db.moves) m.value ??= m.change * (db.items.find((i: Any) => i.id === m.item_id)?.cost_paise ?? 0)
  for (const p of db.purchases) {
    if (p.received_total !== undefined) continue
    const total = sum(p.lines as Any[], l => l.received * l.cost), day = p.bill_date
    Object.assign(p, { gst_type: 'none', inter_state: false, received_total: total, returned: 0, got: total ? [{ id: p.id * 1000, day, taxable: total, cgst: 0, sgst: 0, igst: 0, total, itc: false }] : [] })
    if (p.paid > 0) db.supplierPayments.push({ id: p.id * 1000 + 1, supplier_id: p.supplier_id, purchase_id: p.id, amount: p.paid, mode: 'cash', paid_on: day, reference: null })
  }
}

export const owed = (db: Any, supplierId: number) => sum(db.purchases.filter((p: Any) => p.supplier_id === supplierId), (p: Any) => p.received_total - p.returned) - sum(db.supplierPayments.filter((x: Any) => x.supplier_id === supplierId), (x: Any) => x.amount)

export function paySupplier(c: Ctx, supplierId: number | null, purchaseId: number | null, b: Any) {
  if (!(b.amountPaise > 0)) throw c.bad('Enter a valid amount', 'amountPaise')
  c.db.supplierPayments.push({ id: c.nid(), supplier_id: supplierId, purchase_id: purchaseId, amount: b.amountPaise, mode: b.mode ?? 'cash', paid_on: b.paidOn ?? c.today, reference: b.reference ?? null })
}

// ---------- sales and returns ----------
function returnBill(c: Ctx, id: number, body: Any) {
  const b = c.db.bills.find((x: Any) => x.bill.id === id); if (!b) throw c.missing('Bill not found')
  if (b.bill.status !== 'active') throw c.refuse(409, 'This bill is cancelled', 'BILL_CANCELLED')
  for (const x of body.lines) { const l = b.lines.find((l: Any) => l.id === x.lineId); if (!l || x.qty > l.qty - l.returned_qty) throw c.bad('Check the quantities') }
  const r = returnMath(b.bill, b.lines, body.lines), no = `CN/${String((c.db.returns.length + 1)).padStart(4, '0')}`, rid = c.nid()
  const restocked = body.restock !== false
  for (const x of r.lines) { const line = x.line as Any; line.returned_qty += x.qty; const it = c.db.items.find((i: Any) => i.id === line.item_id); if (it && restocked) c.move(it, x.qty, 'sale_return', rid, undefined, 'return', x.qty * line.cost_paise) }
  b.bill.returned += r.total
  b.bill.payment_status = b.bill.amount_paid >= b.bill.total - b.bill.returned ? 'paid' : b.bill.amount_paid > 0 ? 'partial' : 'unpaid'
  if (r.offUdhaar > 0 && b.bill.customer_id) c.db.ledger.push({ id: c.nid(), shop_id: 1, customer_id: b.bill.customer_id, amount: -r.offUdhaar, bill_id: id, mode: 'bill', note: `Return ${no}`, created_at: c.nowIso(), due_date: null, payment_id: null })
  if (r.refund > 0) { b.payments.push({ id: c.nid(), shop_id: 1, customer_id: b.bill.customer_id, bill_id: id, amount: -r.refund, mode: body.mode, kind: 'refund', reference: null, note: `Refund: ${no}`, created_by: 1, received_at: c.nowIso() }); b.bill.amount_paid -= r.refund }
  const row = { id: rid, bill_id: id, note_no: no, reason: body.reason, mode: body.mode, total: r.total, taxable: r.taxable, cgst: r.cgst, sgst: r.sgst, igst: r.igst, round_off: r.roundOff, cost: restocked ? r.cost : 0, off_udhaar: r.offUdhaar, refund: r.refund, created_at: c.nowIso(),
    lines: r.lines.map(x => { const line = x.line as Any; return { name: line.name, qty: x.qty, restocked, hsn: line.hsn, gst_rate: line.gst_rate, taxable_paise: x.taxable, item_id: line.item_id, cost: restocked ? line.cost_paise * x.qty : 0 } }) }
  c.db.returns.push(row)
  return { return: row, bill: b.bill }
}

/** Every line sold, and every line returned as a minus, on the day it happened. */
function soldLines(c: Ctx) {
  const active = c.db.bills.filter((b: Any) => b.bill.status === 'active')
  return [
    ...active.flatMap((b: Any) => b.lines.map((l: Any) => ({ day: c.ymd(b.bill.created_at), item: l.item_id, name: l.name, qty: l.qty, sales: l.taxable_paise, cost: l.qty * l.cost_paise }))),
    ...c.db.returns.flatMap((r: Any) => r.lines.map((l: Any) => ({ day: c.ymd(r.created_at), item: l.item_id, name: l.name, qty: -l.qty, sales: -l.taxable_paise, cost: -l.cost }))),
  ] as { day: string; item: number | null; name: string; qty: number; sales: number; cost: number }[]
}
function dayRows(c: Ctx): DayRow[] {
  const zero = { branch: null, sales: 0, revenue: 0, bills: 0, profit: 0, expenses: 0 }
  return [
    ...c.db.bills.filter((b: Any) => b.bill.status === 'active').map((b: Any) => ({ ...zero, day: c.ymd(b.bill.created_at), sales: b.bill.total, revenue: b.bill.taxable, bills: 1, profit: b.bill.profit })),
    ...c.db.returns.map((r: Any) => ({ ...zero, day: c.ymd(r.created_at), sales: -r.total, revenue: -r.taxable, profit: r.cost - r.taxable })),
    ...c.db.expenses.map((e: Any) => ({ ...zero, day: e.spent_on, expenses: e.amount })),
  ]
}
function overallOf(c: Ctx) {
  const m0 = c.today.slice(0, 8) + '01', y = addDays(c.today, -1), now = new Date(Date.now() - 864e5).toISOString()
  const early = c.db.bills.filter((b: Any) => b.bill.status === 'active' && c.ymd(b.bill.created_at) === y && b.bill.created_at <= now)
  const data = overall({ today: c.today, rows: dayRows(c), hand: c.db.history, branches: [], yesterday: { sales: sum(early, (b: Any) => b.bill.total), revenue: sum(early, (b: Any) => b.bill.taxable), bills: early.length, profit: sum(early, (b: Any) => b.bill.profit), expenses: sum(c.db.expenses.filter((e: Any) => e.spent_on === y), (e: Any) => e.amount) } })
  const khata = (before?: string) => sum(c.db.ledger.filter((l: Any) => !before || c.ymd(l.created_at) < before), (l: Any) => l.amount)
  const stock = sum(c.db.items.filter((i: Any) => i.active), (i: Any) => Math.max(0, i.stock) * i.cost_paise)
  return { ...data, hand: c.db.history, udhaar: { now: khata(), start: khata(m0) }, stock: { now: stock, start: stock - sum(c.db.moves.filter((m: Any) => c.ymd(m.created_at) >= m0), (m: Any) => m.value) } }
}
function productsOf(c: Ctx, from: string, to: string) {
  const lines = soldLines(c), cut = addDays(c.today, -29), before = addDays(c.today, -59), shop = c.shop()
  const of = (l: typeof lines) => ({ qty: sum(l, x => x.qty), sales: sum(l, x => x.sales), costOf: sum(l, x => x.cost) })
  const rows = c.db.items.filter((i: Any) => i.active || lines.some(l => l.item === i.id)).map((i: Any) => {
    const mine = lines.filter(l => l.item === i.id), sold = mine.filter(l => l.qty > 0).map(l => l.day).sort()
    return { id: i.id, name: i.name, category: i.category || 'Other', stock: i.stock, cost: i.cost_paise, price: i.price_paise, gst: Number(i.gst_rate), created: c.ymd(i.created_at), active: i.active, ...of(mine.filter(l => l.day >= from && l.day <= to)), last30: of(mine.filter(l => l.day >= cut)).qty, before30: of(mine.filter(l => l.day >= before && l.day < cut)).qty, lastSold: sold.at(-1) ?? null }
  })
  const loose = lines.filter(l => !l.item && l.day >= from && l.day <= to)
  for (const name of new Set(loose.map(l => l.name))) rows.push({ id: null, name, category: 'Other', stock: 0, cost: 0, price: 0, gst: 0, created: from, active: false, ...of(loose.filter(l => l.name === name)), last30: 0, before30: 0, lastSold: null })
  return { from, to, ...products(rows, { today: c.today, limits: c.db.limits, priceHasGst: shop.gst_mode === 'regular' && shop.prices_include_gst, branches: [] }) }
}

// ---------- the business assistant ----------
function advice(c: Ctx) {
  const lang = (c.q.get('lang') ?? 'en') as Lang, topic = c.q.get('topic') as Topic | null
  const today = c.today, m0 = today.slice(0, 8) + '01', thenTo = sameDay(today, -1), then0 = thenTo.slice(0, 8) + '01', d90 = addDays(today, -89), d30 = addDays(today, -29)
  const o = overallOf(c), p = productsOf(c, d30, today), lines = soldLines(c), month = o.pairs[1]
  const group = (rows: { name: string; n: number; now: boolean }[]) => [...new Set(rows.map(r => r.name))].map(name => ({ name, now: sum(rows.filter(r => r.name === name && r.now), r => r.n), then: sum(rows.filter(r => r.name === name && !r.now), r => r.n) }))
  const inMonths = (d: string) => (d >= m0 && d <= today) || (d >= then0 && d <= thenTo)
  const cats = group(lines.filter(l => inMonths(l.day)).map(l => ({ name: c.db.items.find((i: Any) => i.id === l.item)?.category || 'Other', n: l.sales, now: l.day >= m0 })))
  const heads = group(c.db.expenses.filter((e: Any) => inMonths(e.spent_on)).map((e: Any) => ({ name: e.category_name ?? 'Other', n: e.amount, now: e.spent_on >= m0 })))
  const active = c.db.bills.filter((b: Any) => b.bill.status === 'active').map((b: Any) => ({ ...b.bill, day: c.ymd(b.bill.created_at) }))
  const late = active.filter((b: Any) => b.total - b.returned > b.amount_paid && (b.due_date ?? addDays(b.day, 30)) < today)
  const loss = p.bySales.best.concat(p.byProfit.worst).filter((x, i, a) => x.profit < 0 && x.costOf > 0 && a.findIndex(y => y.id === x.id && y.name === x.name) === i)
  const running = p.byProfit.best.filter(x => x.id && x.profit > 0 && x.cover !== null && x.cover < 15)
  const overdue = sum(late, (b: Any) => b.total - b.returned - b.amount_paid)
  const facts: AdviceFacts = {
    now: month.now, then: month.then, categories: cats, heads,
    belowCost: { count: loss.length, loss: -sum(loss, x => x.profit) }, dead: { count: p.dead.count, stuck: p.dead.stuck }, slow: { count: p.slow.count, stuck: p.slow.stuck },
    overdue: { customers: new Set(late.map((b: Any) => b.customer_id)).size, amount: overdue }, noCost: { count: p.noCost.count, sales: p.noCost.sales }, running: { count: running.length, name: running[0]?.name ?? '', monthly: sum(running, x => x.profit) },
  }
  const recent = active.filter((b: Any) => b.day >= d90), earlier = new Set(active.filter((b: Any) => b.customer_id && b.day >= addDays(today, -119) && b.day < d30).map((b: Any) => b.customer_id)), came = new Set(active.filter((b: Any) => b.day >= d30).map((b: Any) => b.customer_id))
  const marked = c.db.attendance.filter((a: Any) => a.day >= d30)
  const hf: HealthFacts = {
    sales: { now: month.now.sales, then: month.then.sales }, revenue: sum(recent, (b: Any) => b.taxable), profit: sum(recent, (b: Any) => b.profit), expenses: sum(c.db.expenses.filter((e: Any) => e.spent_on >= d90), (e: Any) => e.amount),
    customers: { before: earlier.size, back: [...earlier].filter(x => came.has(x)).length },
    money: { in: sum(c.db.bills.flatMap((b: Any) => b.payments).filter((x: Any) => c.ymd(x.received_at) >= d90), (x: Any) => x.amount), out: sum(c.db.expenses.filter((e: Any) => e.spent_on >= d90), (e: Any) => e.amount) + sum(c.db.supplierPayments.filter((x: Any) => x.paid_on >= d90), (x: Any) => x.amount) },
    udhaar: { open: Math.max(0, o.udhaar.now), overdue }, stock: { value: o.stock.now, idle: p.dead.stuck + p.slow.stuck },
    staff: { days: marked.length, present: sum(marked, (a: Any) => (a.status === 'present' ? 1 : a.status === 'half_day' ? 0.5 : 0)) },
  }
  const all = advise(facts, lang)
  return { health: health(hf, lang), top: all.slice(0, 3), all, ...(topic && { answer: answer(facts, topic, lang) }), questions: QUESTIONS, share: false, canExplain: false }
}

// ---------- accounts ----------
const headsOf = (c: Ctx): Head[] => c.db.categories.map((x: Any) => ({ id: x.id, name: x.name, kind: x.kind ?? headKind(x.name) }))
function known(c: Ctx, startsOn: string) {
  const before = (d: string) => d < startsOn
  return {
    stock: sum(c.db.moves.filter((m: Any) => before(c.ymd(m.created_at))), (m: Any) => m.value),
    customers: sum(c.db.ledger.filter((l: Any) => before(c.ymd(l.created_at))), (l: Any) => l.amount),
    suppliers: sum(c.db.purchases.flatMap((p: Any) => p.got).filter((g: Any) => before(g.day)), (g: Any) => g.total) - sum(c.db.supplierPayments.filter((x: Any) => before(x.paid_on)), (x: Any) => x.amount),
  }
}
type Written = Entry & { n: number }
/** The journal is worked out from the demo's records each time it is asked for. */
function journal(c: Ctx): Written[] {
  const { startsOn, opening } = c.db.books as { startsOn: string; opening: Opening }, out: Entry[] = [openingEntry(startsOn, opening, known(c, startsOn))]
  const from = (d: string) => d >= startsOn, who = (id: number) => c.db.suppliers.find((s: Any) => s.id === id)?.name ?? null
  for (const { bill: b, payments } of c.db.bills) {
    const row = { ...b, day: c.ymd(b.created_at), branch_id: null, stock: -b.cost }
    if (from(row.day)) out.push(billEntry(row))
    if (b.status === 'cancelled' && from(c.ymd(b.cancelled_at))) out.push(cancelEntry({ ...row, day: c.ymd(b.cancelled_at) }))
    for (const p of payments) if (from(c.ymd(p.received_at))) out.push(paymentEntry({ ...p, day: c.ymd(p.received_at), branch_id: null, who: b.customer_name, bill_no: b.bill_no }))
  }
  for (const r of c.db.returns) if (from(c.ymd(r.created_at))) out.push(returnEntry({ ...r, bill_no: c.db.bills.find((b: Any) => b.bill.id === r.bill_id)?.bill.bill_no ?? '', day: c.ymd(r.created_at), branch_id: null, stock: r.cost }))
  for (const p of c.db.purchases) {
    for (const g of p.got) if (from(g.day)) out.push(purchaseEntry({ ...g, branch_id: null, po_no: p.po_no, who: who(p.supplier_id) }))
    for (const g of p.sent ?? []) if (from(g.day)) out.push(purchaseReturnEntry({ ...g, branch_id: null, po_no: p.po_no, who: who(p.supplier_id) }))
  }
  for (const x of c.db.supplierPayments) if (from(x.paid_on)) out.push(supplierPaymentEntry({ ...x, day: x.paid_on, branch_id: null, who: who(x.supplier_id), po_no: c.db.purchases.find((p: Any) => p.id === x.purchase_id)?.po_no ?? null }))
  for (const e of c.db.expenses) if (from(e.spent_on)) out.push(expenseEntry({ ...e, day: e.spent_on, branch_id: null, salary: !!e.salary_payment_id }))
  for (const m of c.db.moves) { const day = c.ymd(m.created_at); if (from(day) && m.value && !['sale', 'cancel', 'sale_return'].includes(m.reason)) out.push(stockEntry({ id: m.id, day, reason: m.reason, value: m.value, branch_id: null, name: c.db.items.find((i: Any) => i.id === m.item_id)?.name })) }
  for (const a of c.db.adjustments) if (!a.cancelled_on) out.push(...adjustmentEntries(a as Adjustment, c.today))
  return out.filter(e => e.lines.length).sort((a, b) => a.day.localeCompare(b.day)).map((e, i) => ({ ...e, n: i + 1 }))
}

function pnl(c: Ctx, all: Entry[]) {
  const heads = headsOf(c), start = c.db.books.startsOn, from = c.q.get('from') ?? c.today.slice(0, 8) + '01', to = c.q.get('to') ?? c.today, by = c.q.get('by') ?? 'none'
  const column = (label: string, from: string, to: string) => ({ label, from, to, ...profitAndLoss(balances(all, null, addDays(from, -1)), balances(all, from, to), heads) })
  const n = monthsIn(from, to).length, whole = from.endsWith('-01')
  const thenFrom = whole ? `${addMonths(from.slice(0, 7), -n)}-01` : addDays(from, -(Date.parse(to) - Date.parse(from)) / 864e5 - 1), thenTo = whole ? sameDay(to, -n) : addDays(from, -1)
  const then = thenTo >= start ? column('', thenFrom, thenTo) : null, columns: ReturnType<typeof column>[] = []
  const add = (label: string, a: string, z: string) => columns.push(column(label, a < from ? from : a, z > to ? to : z))
  if (by === 'month') for (const m of monthsIn(from, to).slice(-24)) add(m, `${m}-01`, monthEnd(m))
  if (by === 'quarter') for (let m = yearStart(from).slice(0, 7); `${m}-01` <= to; m = addMonths(m, 3)) { const z = monthEnd(addMonths(m, 2)); if (z >= from) add(`${m} – ${addMonths(m, 2)}`, `${m}-01`, z) }
  if (by === 'year') for (let y = yearStart(from); y <= to; y = addDays(yearEnd(y), 1)) add(yearName(y), y, yearEnd(y))
  const costless = c.db.bills.filter((b: Any) => b.bill.status === 'active' && c.ymd(b.bill.created_at) >= from && c.ymd(b.bill.created_at) <= to).flatMap((b: Any) => b.lines).filter((l: Any) => !l.cost_paise).length
  return { ...column('', from, to), previous: then && { from: then.from, to: then.to, rows: then.rows, revenue: then.revenue, pat: then.pat }, columns, salesWithoutCost: costless, startsOn: start, today: c.today, catchingUp: false }
}

function gst(c: Ctx) {
  const from = c.q.get('from') ?? c.today.slice(0, 8) + '01', to = c.q.get('to') ?? c.today, inR = (d: string) => d >= from && d <= to, shop = c.shop()
  const doc = (d: Any, lines: Any[], sign: 1 | -1) => ({ cgst: d.cgst, sgst: d.sgst, igst: d.igst, total: d.total, round_off: d.round_off, lines, sign }) as GstDoc
  const sales = salesGst([
    ...c.db.bills.filter((b: Any) => inR(c.ymd(b.bill.created_at))).map((b: Any) => doc(b.bill, b.lines, 1)),
    ...c.db.bills.filter((b: Any) => b.bill.status === 'cancelled' && inR(c.ymd(b.bill.cancelled_at))).map((b: Any) => doc(b.bill, b.lines, -1)),
    ...c.db.returns.filter((r: Any) => inR(c.ymd(r.created_at))).map((r: Any) => doc(r, r.lines, -1)),
  ])
  const total = (rows: Any[]) => { const r = rows.filter(g => inR(g.day)), t = (k: string) => sum(r, g => g[k]), itc = (k: string) => sum(r, g => (g.itc ? g[k] : 0)); return { taxable: t('taxable'), cgst: t('cgst'), sgst: t('sgst'), igst: t('igst'), total: t('total'), itc: true, itc_cgst: itc('cgst'), itc_sgst: itc('sgst'), itc_igst: itc('igst') } }
  const bought = total(c.db.purchases.flatMap((p: Any) => p.got)), returned = total(c.db.purchases.flatMap((p: Any) => p.sent ?? []))
  const output = { cgst: sales.total.cgst, sgst: sales.total.sgst, igst: sales.total.igst }, itc = { cgst: bought.itc_cgst - returned.itc_cgst, sgst: bought.itc_sgst - returned.itc_sgst, igst: bought.itc_igst - returned.itc_igst }
  const result = setOff(output, itc)
  return { from, to, mode: shop.gst_mode, gstin: shop.gstin, sales, bought, returned, output, itc, result, turnover: sales.total.taxable, tables: gstTables(sales, { bought, returned }, result, output, itc) }
}

function books(c: Ctx, method: string, seg: string[], body: Any): unknown {
  const [, what, arg, more] = seg, heads = headsOf(c), open = c.db.books
  if (!what) return { open: !!open, startsOn: open?.startsOn, opening: open?.opening, lockedTo: null, catchingUp: false, heads, canEdit: true }
  if (what === 'known') return known(c, c.q.get('startsOn')!)
  if (what === 'open') { const { startsOn, ...opening } = body; if (startsOn > c.today) throw c.bad('The start date cannot be in the future'); c.db.books = { startsOn, opening }; return { ok: true } }
  if (!open) throw c.refuse(409, 'Set up the accounts first', 'BOOKS_NOT_OPEN')
  if (what === 'gst') return gst(c)
  if (what === 'budgets') {
    if (method === 'PUT') { for (const b of body.budgets) { const k = b.name.toLowerCase(); if (b.limit) c.db.budgets[k] = b.limit; else delete c.db.budgets[k] } return { ok: true } }
    const month = c.q.get('month') ?? c.today.slice(0, 7), names = [...new Set([...heads.filter(h => h.kind !== 'tax').map(h => h.name), ...c.db.expenses.map((e: Any) => e.category_name)])] as string[]
    return { month, plan: Object.fromEntries(Object.entries(c.db.budgets).filter(([k]) => k.startsWith('plan:')).map(([k, v]) => [k.slice(5), v])), rows: names.map(name => ({ name, limit: c.db.budgets[name.toLowerCase()] ?? 0, spent: sum(c.db.expenses.filter((e: Any) => e.category_name === name && e.spent_on.startsWith(month)), (e: Any) => e.amount) })).sort((a, b) => b.spent - a.spent) }
  }
  if (what === 'unusual') {
    const month = c.today.slice(0, 7), since = `${addMonths(month, -3)}-01`, ex = c.db.expenses.filter((e: Any) => e.spent_on >= since)
    const lines = soldLines(c).filter(l => l.day >= addDays(c.today, -29))
    return { rows: unusual({
      month: ex.filter((e: Any) => e.spent_on.startsWith(month)).reduce((a: Any[], e: Any) => { const x = a.find(y => y.head === e.category_name); if (x) x.amount += e.amount; else a.push({ head: e.category_name, amount: e.amount }); return a }, []),
      earlier: ex.filter((e: Any) => !e.spent_on.startsWith(month)).reduce((a: Any[], e: Any) => { const m = e.spent_on.slice(0, 7), x = a.find(y => y.head === e.category_name && y.month === m); if (x) x.amount += e.amount; else a.push({ head: e.category_name, month: m, amount: e.amount }); return a }, []),
      expenses: ex.filter((e: Any) => e.spent_on >= addDays(c.today, -44)).map((e: Any) => ({ id: e.id, day: e.spent_on, head: e.category_name, title: e.title, amount: e.amount, salary: !!e.salary_payment_id })).reverse(),
      buys: c.db.purchases.flatMap((p: Any) => p.lines.filter((l: Any) => l.received > 0).map((l: Any) => ({ item: l.itemId, name: l.name, day: p.bill_date, unit: l.cost }))).sort((a: Any, b: Any) => b.day.localeCompare(a.day)),
      loss: [...new Set(lines.filter(l => l.cost > l.sales && l.cost > 0).map(l => l.name))].map(name => { const l = lines.filter(x => x.name === name); return { item: l[0].item, name, sales: sum(l, x => x.sales), cost: sum(l, x => x.cost) } }),
    }) }
  }
  if (!['pnl', 'balance-sheet', 'trial-balance', 'journal', 'ledger', 'entry', 'adjustments'].includes(what)) throw c.notInDemo()
  if (what === 'adjustments') {
    if (method === 'GET') return { rows: [...c.db.adjustments].reverse() }
    if (more === 'cancel') { const a = c.db.adjustments.find((x: Any) => x.id === Number(arg)); if (!a) throw c.missing('Entry not found'); a.cancelled_on = c.today; return { ok: true } }
    const need = NEEDS[body.kind as keyof typeof ADJUSTMENTS]
    if (body.day > c.today || body.day < open.startsOn) throw c.bad('This day is before the accounts start')
    if (need.head && !heads.some(h => `exp:${h.id}` === body.account)) throw c.bad('Pick the expense head')
    if (body.kind === 'manual' && (sum(body.lines as Any[], l => l.amount) !== 0 || !body.note)) throw c.bad(body.note ? 'Debit and credit must be equal' : 'Write what this entry is for')
    const amount = body.kind === 'manual' ? sum(body.lines as Any[], l => Math.max(0, l.amount)) : body.amountPaise
    if (!(amount > 0)) throw c.bad('Amount must be more than ₹0')
    c.db.adjustments.push({ id: c.nid(), kind: body.kind, day: body.day, amount, account: need.head ? body.account : null, mode: need.mode ? body.mode : null, months: need.months ? body.months ?? null : null, note: body.note ?? '', lines: body.kind === 'manual' ? body.lines : null, branch_id: null })
    return { ok: true }
  }
  const all = journal(c), on = c.q.get('on') ?? c.today, from = c.q.get('from') ?? c.today.slice(0, 8) + '01', to = c.q.get('to') ?? c.today
  const row = (e: Written, l: { account: string; amount: number }) => ({ id: e.n, entry_no: e.n, day: e.day, narration: e.narration, source: e.source, source_id: e.id, account: l.account, name: accountName(l.account, heads), debit: Math.max(0, l.amount), credit: Math.max(0, -l.amount), reverses_id: null })
  if (what === 'pnl') return pnl(c, all)
  if (what === 'balance-sheet') return { on, ...balanceSheet(balances(all, null, on), balances(all, yearStart(on), on)), checks: { stock: 0, customers: 0, suppliers: 0 }, catchingUp: false }
  if (what === 'trial-balance') return { on, ...trialBalance(balances(all, null, on), heads), catchingUp: false }
  if (what === 'journal') { const offset = Number(c.q.get('offset')) || 0, rows = all.filter(e => e.day >= from && e.day <= to).reverse().flatMap(e => e.lines.map(l => row(e, l))); return { rows: rows.slice(offset, offset + 300), more: rows.length > offset + 300 } }
  if (what === 'entry') { const e = all.find(x => x.n === Number(arg)); if (!e) throw c.missing('Entry not found'); return { entry: { id: e.n, entry_no: e.n, day: e.day, narration: e.narration, by: 'Demo Owner' }, billId: ['bill', 'cancel'].includes(e.source) ? e.id : undefined, lines: e.lines.map(l => row(e, l)) } }
  if (!isAccount(arg, heads)) throw c.missing('No such account')
  const opening = balances(all, null, addDays(from, -1))[arg] ?? 0
  const lines = ledger(opening, all.filter(e => e.day >= from && e.day <= to).flatMap(e => e.lines.filter(l => l.account === arg).map(l => ({ ...row(e, l), amount: l.amount }))))
  return { account: arg, name: accountName(arg, heads), opening, lines, closing: lines.at(-1)?.balance ?? opening, more: false }
}

// ---------- purchases ----------
export function receiveValue(c: Ctx, p: Any, got: { l: Any; qty: number }[], day: string) {
  const claim = c.shop().gst_mode === 'regular'
  const each = got.map(({ l, qty }) => ({ l, qty, m: lineMath(qty, l.cost, l.gst ?? 0, p.gst_type, claim) }))
  const taxable = sum(each, x => x.m.taxable), tax = sum(each, x => x.m.tax), total = sum(each, x => x.m.total)
  p.got.push({ id: c.nid(), day, taxable, ...splitGst(tax, p.inter_state), total, itc: claim && tax > 0 })
  p.received_total += total
  return each
}
function sendBack(c: Ctx, p: Any, body: Any) {
  const claim = c.shop().gst_mode === 'regular'
  const each = (body.lines as Any[]).map(x => { const l = p.lines.find((y: Any) => y.id === x.lineId); if (!l || x.qty > l.received - (l.returned ?? 0)) throw c.bad('Check the quantities'); return { l, qty: x.qty, m: lineMath(x.qty, l.cost, l.gst ?? 0, p.gst_type, claim) } })
  for (const { l, qty, m } of each) { const it = c.db.items.find((i: Any) => i.id === l.itemId); if (it) { if (it.stock < qty) throw c.bad(`Only ${it.stock} of ${it.name} in stock`); c.move(it, -qty, 'purchase_return', p.id, body.note, 'purchase', -qty * m.unit) } l.returned = (l.returned ?? 0) + qty }
  const taxable = sum(each, x => x.m.taxable), tax = sum(each, x => x.m.tax), total = sum(each, x => x.m.total)
  ;(p.sent ??= []).push({ id: c.nid(), day: body.day ?? c.today, taxable, ...splitGst(tax, p.inter_state), total, itc: claim && tax > 0 })
  p.returned += total
  if (body.refundPaise > 0) { c.db.supplierPayments.push({ id: c.nid(), supplier_id: p.supplier_id, purchase_id: p.id, amount: -body.refundPaise, mode: body.mode, paid_on: body.day ?? c.today, reference: null }); p.paid -= body.refundPaise }
  return { ok: true }
}
function account(c: Ctx, sid: number) {
  const supplier = c.db.suppliers.find((s: Any) => s.id === sid); if (!supplier) throw c.missing()
  const mine = c.db.purchases.filter((p: Any) => p.supplier_id === sid)
  let balance = 0
  const rows = [
    ...mine.flatMap((p: Any) => p.got.map((g: Any) => ({ day: g.day, kind: 'received', amount: g.total, change: g.total, po_no: p.po_no }))),
    ...mine.flatMap((p: Any) => (p.sent ?? []).map((g: Any) => ({ day: g.day, kind: 'returned', amount: g.total, change: -g.total, po_no: p.po_no }))),
    ...c.db.supplierPayments.filter((x: Any) => x.supplier_id === sid).map((x: Any) => ({ day: x.paid_on, kind: 'paid', amount: x.amount, change: -x.amount, po_no: mine.find((p: Any) => p.id === x.purchase_id)?.po_no, mode: x.mode, reference: x.reference, id: x.id })),
  ].sort((a, b) => a.day.localeCompare(b.day)).map(r => ({ ...r, balance: (balance += r.change) }))
  return { supplier, owed: balance, rows }
}

/** What this file answers; `undefined` leaves the request to the rest of the demo. */
export function moreApi(c: Ctx, method: string, seg: string[], body: Any): unknown {
  const [a, b, d] = seg, id = Number(b)
  if (a === 'analysis' && b === 'overall') return overallOf(c)
  if (a === 'analysis' && b === 'products') return productsOf(c, c.q.get('from') ?? c.today, c.q.get('to') ?? c.today)
  if (a === 'analysis' && b === 'settings') { c.db.limits = body; return body }
  if (a === 'analysis' && b === 'history') { c.db.history = (body.months as Any[]).filter(m => m.sales || m.expenses).sort((x, y) => x.month.localeCompare(y.month)); return { months: c.db.history } }
  if (a === 'advice' && !b) return advice(c)
  if (a === 'advice' || a === 'history') throw c.notInDemo()
  if (a === 'books') return books(c, method, seg, body)
  if (a === 'branches') { if (method !== 'GET') throw c.notInDemo(); return { main: c.db.shopName, here: null, pinned: false, branches: [] } }
  if (a === 'bills' && d === 'return') return returnBill(c, id, body)
  if (a === 'purchases' && (d === 'pay' || d === 'return')) {
    const p = c.db.purchases.find((x: Any) => x.id === id); if (!p) throw c.missing()
    if (d === 'return') return sendBack(c, p, body)
    paySupplier(c, p.supplier_id, p.id, body); p.paid += body.amountPaise; return { ok: true }
  }
  if (a === 'suppliers' && d === 'account') return account(c, id)
  if (a === 'suppliers' && d === 'pay') { paySupplier(c, id, null, body); return { advance: Math.max(0, -owed(c.db, id)) } }
  if (a === 'suppliers' && b === 'payments' && method === 'DELETE') { const x = c.db.supplierPayments.find((y: Any) => y.id === Number(d)); if (!x) throw c.missing(); const p = c.db.purchases.find((y: Any) => y.id === x.purchase_id); if (p) p.paid -= x.amount; c.db.supplierPayments = c.db.supplierPayments.filter((y: Any) => y !== x); return { ok: true } }
  if (a === 'expenses' && id && method === 'PUT') {
    const e = c.db.expenses.find((x: Any) => x.id === id && !x.salary_payment_id), cat = c.db.categories.find((x: Any) => x.id === body.categoryId); if (!e || !cat) throw c.missing('Expense not found')
    Object.assign(e, { title: body.title, amount: body.amountPaise, mode: body.mode, spent_on: body.spentOn, notes: body.notes ?? null, category_id: cat.id, category_name: cat.name }); return { expense: e }
  }
  return undefined
}
