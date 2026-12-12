import { Router } from 'express'
import { z } from 'zod'
import { db } from '../db'
import { billNo, calcTotals, type Line } from '../bill'
import { offerDiscount, type Offer } from '../offers'
import { can, must } from '../perm'
import { h, id, mobile, paise, parse, range } from '../util'

export const bills = Router()

const billBody = z.object({
  lines: z.array(z.object({ itemId: z.number().int(), qty: z.number().int().positive(), pricePaise: paise.optional() })).min(1, 'Add at least one item'),
  discountPaise: paise.default(0), offerId: z.number().int().optional(), couponCode: z.string().optional(),
  payMode: z.enum(['cash', 'upi', 'card', 'udhaar']), customerName: z.string().trim().optional(), customerMobile: mobile.optional(),
  interState: z.boolean().default(false), tokenNo: z.number().int().optional(),
})

bills.post('/bills', async (req, res, next) => {
  try {
    const b = parse(billBody, req.body)
    if (b.payMode === 'udhaar' && !b.customerMobile) return res.status(400).json({ error: 'Udhaar needs the customer mobile number' })
    const sid = req.auth.shopId!
    const bill = await db.transaction(async trx => {
      const shop = await trx('shops').where({ id: sid }).forUpdate().first() // lock: bill numbers never repeat
      const items = await trx('items').where({ shop_id: sid }).whereIn('id', b.lines.map(l => l.itemId)).forUpdate()
      const lines: (Line & { category?: string | null })[] = b.lines.map(l => {
        const it = items.find(i => i.id === l.itemId)
        if (!it) throw Object.assign(new Error(`Item ${l.itemId} not found`), { status: 400 })
        return { itemId: it.id, name: it.name, hsn: it.hsn, gst: it.gst_rate, qty: l.qty, price: l.pricePaise ?? it.price_paise, cost: it.cost_paise, category: it.category }
      })
      let discount = b.discountPaise, offerId: number | undefined
      if (b.offerId || b.couponCode) {
        const o: Offer | undefined = await trx('offers').where({ shop_id: sid }).where(q => b.offerId ? q.where({ id: b.offerId }) : q.whereRaw('upper(code) = ?', [b.couponCode!.toUpperCase()])).first()
        if (!o) throw Object.assign(new Error('Coupon not found'), { status: 400 })
        const r = offerDiscount(o, lines)
        if ('error' in r) throw Object.assign(new Error(r.error), { status: 400 })
        discount += r.discount; offerId = o.id
      }
      const sub = lines.reduce((s, l) => s + l.price * l.qty, 0)
      if (b.discountPaise > sub * 0.1 && !(await can(req, 'discount_above_10'))) throw Object.assign(new Error('Discount above 10% needs the owner'), { status: 403 })
      let customerId: number | undefined
      if (b.customerMobile) {
        const [c] = await trx('customers').insert({ shop_id: sid, mobile: b.customerMobile, name: b.customerName || 'Customer' })
          .onConflict(['shop_id', 'mobile']).merge(b.customerName ? { name: b.customerName, updated_at: trx.fn.now() } : { updated_at: trx.fn.now() }).returning('id')
        customerId = c.id
      }
      const t = calcTotals(lines, discount, shop.gst_mode, shop.prices_include_gst, b.interState)
      const [row] = await trx('bills').insert({
        shop_id: sid, bill_no: billNo(shop.bill_prefix, shop.next_bill_seq), customer_id: customerId, customer_name: b.customerName, customer_mobile: b.customerMobile,
        pay_mode: b.payMode, inter_state: b.interState, token_no: b.tokenNo, offer_id: offerId, created_by: req.auth.userId,
        subtotal: t.sub, discount: t.disc, taxable: t.taxable, cgst: t.cgst, sgst: t.sgst, igst: t.igst, round_off: t.roundOff, total: t.total, cost: t.cost, profit: t.profit,
      }).returning('*')
      await trx('bill_lines').insert(lines.map(l => ({ bill_id: row.id, item_id: l.itemId, name: l.name, hsn: l.hsn, gst_rate: l.gst, qty: l.qty, price_paise: l.price, cost_paise: l.cost })))
      await trx('shops').where({ id: sid }).increment('next_bill_seq', 1)
      for (const l of lines) await trx('items').where({ id: l.itemId }).decrement('stock', l.qty)
      if (b.payMode === 'udhaar') await trx('khata_entries').insert({ shop_id: sid, customer_id: customerId, amount: t.total, bill_id: row.id, mode: 'bill', note: `Bill ${row.bill_no}` })
      return row
    })
    res.status(201).json({ bill })
  } catch (e) { next(e) }
})

bills.get('/bills', h(async (req, res) => {
  const { from, to } = range(req.query)
  const q = db('bills').where({ shop_id: req.auth.shopId }).whereRaw('created_at::date between ? and ?', [from, to]).orderBy('created_at', 'desc')
  if (req.query.q) q.where(b => b.whereILike('bill_no', `%${req.query.q}%`).orWhereILike('customer_name', `%${req.query.q}%`).orWhere('customer_mobile', 'like', `%${req.query.q}%`))
  if (req.query.status) q.where('status', String(req.query.status))
  if (req.query.payMode) q.where('pay_mode', String(req.query.payMode))
  const rows = await q.select('bills.*', db.raw('(select count(*)::int from bill_lines where bill_id = bills.id) as item_count'))
  const active = rows.filter(r => r.status === 'active')
  const showProfit = await can(req, 'see_profit')
  res.json({ bills: showProfit ? rows : rows.map(({ profit, cost, ...r }) => r), summary: { count: active.length, total: active.reduce((s, r) => s + r.total, 0), profit: showProfit ? active.reduce((s, r) => s + r.profit, 0) : undefined } })
}))

bills.get('/bills/:id', h(async (req, res) => {
  const bill = await db('bills').where({ shop_id: req.auth.shopId, id: id(req) }).first()
  if (!bill) return res.status(404).json({ error: 'Bill not found' })
  const [lines, shop] = await Promise.all([db('bill_lines').where({ bill_id: bill.id }).orderBy('id'), db('shops').where({ id: req.auth.shopId }).first()])
  res.json({ bill, lines, shop })
}))

// Cancel: stock goes back, udhaar is reversed, the bill stays in history marked cancelled.
bills.post('/bills/:id/cancel', h(async (req, res) => {
  await must(req, 'cancel_bill')
  const { reason } = parse(z.object({ reason: z.string().trim().min(3, 'Write a reason') }), req.body)
  await db.transaction(async trx => {
    const b = await trx('bills').where({ shop_id: req.auth.shopId, id: id(req) }).forUpdate().first()
    if (!b) throw Object.assign(new Error('Bill not found'), { status: 404 })
    if (b.status !== 'active') throw Object.assign(new Error('Bill is already cancelled'), { status: 409 })
    await trx('bills').where({ id: b.id }).update({ status: 'cancelled', cancel_reason: reason, cancelled_at: trx.fn.now() })
    for (const l of await trx('bill_lines').where({ bill_id: b.id })) if (l.item_id) await trx('items').where({ id: l.item_id }).increment('stock', l.qty)
    if (b.pay_mode === 'udhaar' && b.customer_id) await trx('khata_entries').insert({ shop_id: b.shop_id, customer_id: b.customer_id, amount: -b.total, bill_id: b.id, mode: 'bill', note: `Bill ${b.bill_no} cancelled` })
  })
  res.json({ ok: true })
}))
