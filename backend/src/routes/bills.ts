import { Router } from 'express'
import { z } from 'zod'
import { billNo, calcTotals, type Line } from '../bill'
import { offerDiscount, type Offer } from '../offers'
import { can, hideProfit, must } from '../perm'
import { moveStock } from '../stock'
import { payBill } from '../ledger'
import { audit } from '../guard'
import { h, httpError, id, inRange, like, mobile, page, paise, parse, ymd } from '../util'

export const bills = Router()
const MODES = ['cash', 'upi', 'card', 'bank', 'other'] as const

const billBody = z.object({
  idempotencyKey: z.uuid(),
  lines: z.array(z.object({
    itemId: z.number().int().positive().optional(), name: z.string().trim().min(1).max(120).optional(), qty: z.number().int().positive().max(100000),
    pricePaise: paise.optional(), discountPaise: paise.default(0), gstRate: z.union([z.literal(0), z.literal(3), z.literal(5), z.literal(12), z.literal(18), z.literal(28), z.literal(40)]).optional(),
  }).refine(l => l.itemId || (l.name && l.pricePaise), 'Custom items need a name and a price')).min(1, 'Add at least one item').max(200),
  discountPaise: paise.default(0), offerId: z.number().int().positive().optional(), couponCode: z.string().trim().max(30).optional(),
  payMode: z.enum(MODES).default('cash'), amountPaidPaise: paise.optional(), dueDate: ymd.optional(),
  customerId: z.number().int().positive().optional(), customerName: z.string().trim().max(80).optional(), customerMobile: mobile.optional(), customerWhatsapp: mobile.optional(),
  interState: z.boolean().default(false), tokenNo: z.number().int().optional(), notes: z.string().max(300).optional(),
})

async function loadOffer(req: Parameters<typeof must>[0], b: { offerId?: number; couponCode?: string }) {
  if (!b.offerId && !b.couponCode) return undefined
  const q = req.db('offers').where({ shop_id: req.auth.shopId }).where(x => b.offerId ? x.where({ id: b.offerId }) : x.whereRaw('upper(code) = ?', [b.couponCode!.toUpperCase()]))
  const o: Offer | undefined = await q.first()
  if (!o) throw httpError(400, 'Coupon not found', 'COUPON_INVALID')
  return o
}
async function offerContext(req: Parameters<typeof must>[0], o: Offer, customerId?: number) {
  const k = req.db, sid = req.auth.shopId
  const used = await k('bills').where({ shop_id: sid, offer_id: o.id, status: 'active' }).count<{ n: number }[]>('* as n').first()
  const byCustomer = customerId ? await k('bills').where({ shop_id: sid, offer_id: o.id, customer_id: customerId, status: 'active' }).count<{ n: number }[]>('* as n').first() : { n: 0 }
  const c = customerId ? await k('customers as c').where({ 'c.shop_id': sid, 'c.id': customerId }).first('c.created_at',
    k.raw("(select count(*)::int from bills b where b.customer_id = c.id and b.status = 'active') as visits"),
    k.raw("(select coalesce(sum(total),0)::bigint from bills b where b.customer_id = c.id and b.status = 'active') as spent"),
    k.raw('(select max(created_at) from bills b where b.customer_id = c.id) as last_visit')) : null
  return { used: Number(used?.n ?? 0), usedByCustomer: Number(byCustomer?.n ?? 0), customer: c ? { visits: c.visits, spent: c.spent, lastVisit: c.last_visit, createdAt: c.created_at } : null }
}

// Price a basket without saving: the app calls this to show totals and to check a coupon; the server is the only source of truth.
async function price(req: Parameters<typeof must>[0], b: z.infer<typeof billBody>, lock: boolean) {
  const k = req.db, sid = req.auth.shopId!
  const shop = await k('shops').where({ id: sid }).first()
  const ids = [...new Set(b.lines.map(l => l.itemId).filter(Boolean) as number[])].sort((x, y) => x - y)
  const q = k('items').where({ shop_id: sid, active: true }).whereIn('id', ids).orderBy('id')
  const items = ids.length ? await (lock ? q.forUpdate() : q) : []
  const needEdit = new Set<string>()
  const want = new Map<number, number>()
  const lines: (Line & { category?: string | null })[] = b.lines.map(l => {
    if (!l.itemId) return { name: l.name!, gst: l.gstRate ?? 0, qty: l.qty, price: l.pricePaise!, cost: 0, disc: l.discountPaise }
    const it = items.find(i => i.id === l.itemId)
    if (!it) throw httpError(400, 'A product in this bill was deleted or does not exist', 'ITEM_NOT_FOUND', { itemId: l.itemId })
    if (l.pricePaise !== undefined && l.pricePaise !== it.price_paise) needEdit.add(it.name)
    want.set(it.id, (want.get(it.id) ?? 0) + l.qty)
    return { itemId: it.id, name: it.name, hsn: it.hsn, gst: Number(it.gst_rate), qty: l.qty, price: l.pricePaise ?? it.price_paise, cost: it.cost_paise, category: it.category, disc: l.discountPaise }
  })
  if (needEdit.size || b.lines.some(l => !l.itemId)) await must(req, 'edit_price')
  for (const [itemId, qty] of want) {
    const it = items.find(i => i.id === itemId)!
    if (it.stock < qty && !shop.allow_negative_stock) throw httpError(409, it.stock <= 0 ? `${it.name} is out of stock` : `Only ${it.stock} of ${it.name} in stock`, 'INSUFFICIENT_STOCK', { itemId, available: it.stock, requested: qty })
  }
  let customerId = b.customerId
  if (!customerId && b.customerMobile) customerId = (await k('customers').where({ shop_id: sid, mobile: b.customerMobile }).first('id'))?.id
  let discount = b.discountPaise, offer: Offer | undefined
  const o = await loadOffer(req, b)
  if (o) {
    const r = offerDiscount(o, lines, new Date(), await offerContext(req, o, customerId))
    if ('error' in r) throw httpError(400, r.error, 'COUPON_INVALID')
    discount += r.discount; offer = o
  }
  const gross = lines.reduce((s, l) => s + l.price * l.qty, 0), lineDisc = lines.reduce((s, l) => s + (l.disc ?? 0), 0)
  if (discount + lineDisc > gross * 0.1 && !(await can(req, 'discount_above_10'))) throw httpError(403, 'Discount above 10% needs the owner or manager', 'FORBIDDEN', { permission: 'discount_above_10' })
  const totals = calcTotals(lines, discount, shop.gst_mode, shop.prices_include_gst, b.interState)
  return { shop, lines, totals, offer, customerId, couponDiscount: discount - b.discountPaise }
}

bills.post('/bills/preview', h(async (req, res) => {
  const b = parse(billBody.partial({ idempotencyKey: true }).transform(v => ({ idempotencyKey: '00000000-0000-4000-8000-000000000000', ...v }) as z.infer<typeof billBody>), req.body)
  const p = await price(req, b, false)
  res.json({ totals: await hideProfit(req, p.totals), couponDiscount: p.couponDiscount, offerId: p.offer?.id ?? null })
}))

bills.post('/bills', h(async (req, res) => {
  await must(req, 'create_bill')
  const b = parse(billBody, req.body), k = req.db, sid = req.auth.shopId!
  // Serialise bill creation per shop: unique numbers, and a repeated request (same key) returns the saved bill instead of a second one.
  await k('shops').where({ id: sid }).forUpdate().first('id')
  const dup = await k('bills').where({ shop_id: sid, idempotency_key: b.idempotencyKey }).first()
  if (dup) return res.status(200).json({ bill: await hideProfit(req, dup), duplicate: true })
  const p = await price(req, b, true)
  const total = p.totals.total
  const paid = b.amountPaidPaise ?? total
  if (paid > total) throw httpError(400, 'Amount paid is more than the bill total', 'OVERPAYMENT')
  const outstanding = total - paid
  if (outstanding > 0 && !(p.customerId || b.customerMobile)) throw httpError(400, 'Add the customer (name and mobile) to keep an udhaar balance', 'CUSTOMER_REQUIRED')
  let customerId = p.customerId
  if (!customerId && b.customerMobile) {
    const [c] = await k('customers').insert({ shop_id: sid, mobile: b.customerMobile, name: b.customerName || 'Customer', whatsapp: b.customerWhatsapp })
      .onConflict(['shop_id', 'mobile']).merge(['updated_at']).returning('id')
    customerId = c.id
  }
  const cust = customerId ? await k('customers').where({ shop_id: sid, id: customerId }).first() : null
  if (customerId && !cust) throw httpError(400, 'Customer not found', 'CUSTOMER_NOT_FOUND')
  const [bill] = await k('bills').insert({
    shop_id: sid, bill_no: billNo(p.shop.bill_prefix, p.shop.next_bill_seq), idempotency_key: b.idempotencyKey, customer_id: customerId, customer_name: cust?.name ?? b.customerName,
    customer_mobile: cust?.mobile ?? b.customerMobile, customer_whatsapp: b.customerWhatsapp ?? cust?.whatsapp, pay_mode: outstanding === total ? 'udhaar' : b.payMode, inter_state: b.interState,
    token_no: b.tokenNo, offer_id: p.offer?.id, created_by: req.auth.userId, notes: b.notes, due_date: outstanding ? b.dueDate : null, amount_paid: paid,
    payment_status: outstanding === 0 ? 'paid' : paid > 0 ? 'partial' : 'unpaid',
    subtotal: p.totals.sub, discount: p.totals.disc, taxable: p.totals.taxable, cgst: p.totals.cgst, sgst: p.totals.sgst, igst: p.totals.igst,
    round_off: p.totals.roundOff, total, cost: p.totals.cost, profit: p.totals.profit,
  }).returning('*')
  await k('bill_lines').insert(p.lines.map((l, i) => ({ taxable_paise: p.totals.lineTaxable[i], bill_id: bill.id, shop_id: sid, item_id: l.itemId, name: l.name, hsn: l.hsn, gst_rate: l.gst, qty: l.qty, price_paise: l.price, cost_paise: l.cost, discount_paise: l.disc ?? 0 })))
  await k('shops').where({ id: sid }).increment('next_bill_seq', 1)
  for (const l of p.lines) if (l.itemId) await moveStock(k, { shopId: sid, itemId: l.itemId, change: -l.qty, reason: 'sale', refType: 'bill', refId: bill.id, userId: req.auth.userId })
  if (paid > 0) await k('payments').insert({ shop_id: sid, customer_id: customerId, bill_id: bill.id, amount: paid, mode: b.payMode, kind: 'bill', created_by: req.auth.userId })
  if (outstanding > 0) await k('khata_entries').insert({ shop_id: sid, customer_id: customerId, amount: outstanding, bill_id: bill.id, mode: 'bill', due_date: b.dueDate, note: `Bill ${bill.bill_no}` })
  res.status(201).json({ bill: await hideProfit(req, bill) })
}))

bills.get('/bills', h(async (req, res) => {
  const k = req.db, sid = req.auth.shopId!, { limit, offset } = page(req.query)
  const q = k('bills').where({ shop_id: sid })
  if (req.query.from || req.query.to) {
    const from = String(req.query.from || req.query.to), to = String(req.query.to || req.query.from)
    q.where(inRange(k, 'created_at', { from, to, tz: req.auth.timezone }))
  }
  if (req.query.q) q.where(b => b.whereILike('bill_no', like(req.query.q)).orWhereILike('customer_name', like(req.query.q)).orWhere('customer_mobile', 'like', like(req.query.q)))
  if (req.query.status) q.where('status', String(req.query.status))
  if (req.query.payStatus) q.where('payment_status', String(req.query.payStatus))
  if (req.query.payMode) q.where('pay_mode', String(req.query.payMode))
  if (req.query.customerId) q.where('customer_id', Number(req.query.customerId))
  // Joins and subqueries name the shop too: the indexes start with shop_id, and RLS alone does not let Postgres use them.
  const [rows, agg] = await Promise.all([
    q.clone().select('bills.*', k.raw('(select count(*)::int from bill_lines l where l.shop_id = bills.shop_id and l.bill_id = bills.id) as item_count')).orderBy('created_at', 'desc').orderBy('id', 'desc').limit(limit).offset(offset),
    q.clone().where('status', 'active').first(k.raw('count(*)::int as count'), k.raw('coalesce(sum(total),0)::bigint as total'), k.raw('coalesce(sum(profit),0)::bigint as profit'), k.raw('coalesce(sum(total - amount_paid),0)::bigint as outstanding')),
  ])
  const showProfit = await can(req, 'see_profit')
  res.json({ bills: showProfit ? rows : rows.map(({ profit, cost, ...r }) => r), summary: { ...agg, profit: showProfit ? agg.profit : undefined } })
}))

bills.get('/bills/:id', h(async (req, res) => {
  const bill = await req.db('bills').where({ shop_id: req.auth.shopId, id: id(req) }).first()
  if (!bill) throw httpError(404, 'Bill not found', 'NOT_FOUND')
  const [lines, shop, payments] = await Promise.all([
    req.db('bill_lines').where({ shop_id: req.auth.shopId, bill_id: bill.id }).orderBy('id'),
    req.db('shops').where({ id: req.auth.shopId }).first('name', 'address', 'city', 'mobile', 'gstin', 'gst_mode', 'bill_footer', 'invoice_terms', 'invoice_size', 'logo_url', 'state_code'),
    req.db('payments').where({ shop_id: req.auth.shopId, bill_id: bill.id }).orderBy('id'),
  ])
  const showProfit = await can(req, 'see_profit')
  res.json({ bill: showProfit ? bill : { ...bill, profit: undefined, cost: undefined }, lines: showProfit ? lines : lines.map(l => ({ ...l, cost_paise: undefined })), shop, payments })
}))

// Money received later against one bill (udhaar). A bill only becomes "paid" through a payment row.
bills.post('/bills/:id/payments', h(async (req, res) => {
  await must(req, 'record_payment')
  const b = parse(z.object({ amountPaise: paise.refine(v => v > 0, 'Amount must be more than ₹0'), mode: z.enum(MODES), reference: z.string().max(60).optional() }), req.body)
  res.status(201).json(await payBill(req.db, { shopId: req.auth.shopId!, billId: id(req), amount: b.amountPaise, mode: b.mode, userId: req.auth.userId, reference: b.reference }))
}))

// Cancel: stock returns, khata is reversed, money already received is recorded as a refund. The bill stays in history.
bills.post('/bills/:id/cancel', h(async (req, res) => {
  await must(req, 'cancel_bill')
  const { reason } = parse(z.object({ reason: z.string().trim().min(3, 'Write a reason') }), req.body)
  const k = req.db, sid = req.auth.shopId!
  const b = await k('bills').where({ shop_id: sid, id: id(req) }).forUpdate().first()
  if (!b) throw httpError(404, 'Bill not found', 'NOT_FOUND')
  if (b.status !== 'active') throw httpError(409, 'Bill is already cancelled', 'ALREADY_CANCELLED')
  await k('bills').where({ id: b.id }).update({ status: 'cancelled', cancel_reason: reason, cancelled_at: k.fn.now() })
  for (const l of await k('bill_lines').where({ shop_id: sid, bill_id: b.id }).orderBy('item_id')) if (l.item_id) await moveStock(k, { shopId: sid, itemId: l.item_id, change: l.qty, reason: 'sale_cancel', refType: 'bill', refId: b.id, userId: req.auth.userId })
  const owed = b.total - b.amount_paid
  if (owed > 0 && b.customer_id) await k('khata_entries').insert({ shop_id: sid, customer_id: b.customer_id, amount: -owed, bill_id: b.id, mode: 'bill', note: `Bill ${b.bill_no} cancelled` })
  // Each payment goes back the way it came in, so the day's cash, UPI and card totals stay right.
  for (const p of await k('payments').where({ shop_id: sid, bill_id: b.id }).groupBy('mode').select('mode', k.raw('sum(amount)::bigint as paid'))) if (Number(p.paid) > 0)
    await k('payments').insert({ shop_id: sid, customer_id: b.customer_id, bill_id: b.id, amount: -Number(p.paid), mode: p.mode, kind: 'refund', note: `Refund: ${b.bill_no} cancelled`, created_by: req.auth.userId })
  await audit(k, { type: 'user', id: req.auth.userId }, 'bill.cancel', { shopId: sid, targetType: 'bill', targetId: b.id, meta: { billNo: b.bill_no, reason, total: b.total } })
  res.json({ ok: true })
}))

// ---------- persistent billing drafts (kept on the server so they survive app restarts and sync across devices) ----------
bills.get('/drafts', h(async (req, res) => {
  res.json({ drafts: await req.db('bill_drafts').where({ shop_id: req.auth.shopId, user_id: req.auth.userId }).orderBy('updated_at', 'desc') })
}))
bills.put('/drafts/:id', h(async (req, res) => {
  const did = parse(z.uuid(), req.params.id)
  const b = parse(z.object({ label: z.string().max(80).optional(), data: z.record(z.string(), z.unknown()) }), req.body)
  if (JSON.stringify(b.data).length > 200_000) throw httpError(413, 'Draft is too large')
  const cnt = await req.db('bill_drafts').where({ shop_id: req.auth.shopId, user_id: req.auth.userId }).whereNot({ id: did }).count<{ n: number }[]>('* as n').first()
  if (Number(cnt?.n) >= 20) throw httpError(409, 'You have 20 open drafts. Finish or delete one first.', 'TOO_MANY_DRAFTS')
  // A draft id that already belongs to another shop trips Row Level Security on the upsert (SQLSTATE 42501): answer 404, not 500.
  const [d] = await req.db('bill_drafts').insert({ id: did, shop_id: req.auth.shopId, user_id: req.auth.userId, label: b.label, data: JSON.stringify(b.data) })
    .onConflict('id').merge({ label: b.label, data: JSON.stringify(b.data), updated_at: req.db.fn.now() }).where('bill_drafts.user_id', req.auth.userId).returning('*').catch((e: { code?: string }) => { if (e.code === '42501') throw httpError(404, 'Draft not found', 'NOT_FOUND'); throw e })
  if (!d) throw httpError(404, 'Draft not found', 'NOT_FOUND')
  res.json({ draft: d })
}))
bills.delete('/drafts/:id', h(async (req, res) => {
  await req.db('bill_drafts').where({ shop_id: req.auth.shopId, user_id: req.auth.userId, id: parse(z.uuid(), req.params.id) }).del()
  res.status(204).end()
}))
