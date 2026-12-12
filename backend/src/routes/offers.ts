import { Router } from 'express'
import { z } from 'zod'
import { db } from '../db'
import { h, id, paise, parse } from '../util'

export const offers = Router()

offers.get('/offers', h(async (req, res) => {
  const rows = await db('offers as o').where('o.shop_id', req.auth.shopId).select('o.*',
    db.raw("(select count(*)::int from bills b where b.offer_id = o.id and b.status = 'active') as used"),
    db.raw("(select coalesce(sum(total),0)::bigint from bills b where b.offer_id = o.id and b.status = 'active') as earned")).orderBy('o.created_at', 'desc')
  const now = Date.now()
  const status = (o: { starts_at: Date | null; ends_at: Date | null; active: boolean }) => !o.active || (o.ends_at && +o.ends_at < now) ? 'expired' : o.starts_at && +o.starts_at > now ? 'scheduled' : 'active'
  // Smart suggestion: items with stock that have not sold in 45 days.
  const slow = await db('items').where({ shop_id: req.auth.shopId, active: true }).where('stock', '>', 0)
    .whereNotExists(db('bill_lines').join('bills', 'bills.id', 'bill_lines.bill_id').whereRaw('bill_lines.item_id = items.id').where('bills.created_at', '>', db.raw("now() - interval '45 days'")))
    .select('category').count('* as n').groupBy('category').orderBy('n', 'desc').first()
  res.json({ offers: rows.map(o => ({ ...o, state: status(o) })), suggestion: slow ? { category: slow.category, items: Number(slow.n), text: `${slow.n} ${slow.category ?? 'items'} not sold in 45 days. Create a 15% clearance offer?` } : null })
}))

const body = z.object({
  name: z.string().min(1), code: z.string().regex(/^[A-Z0-9]{3,20}$/, 'Code: 3-20 capital letters or numbers').optional(),
  type: z.enum(['pct', 'flat', 'bxgy', 'combo', 'loyalty']), value: z.number().min(0).default(0), buyQty: z.number().int().positive().optional(), getQty: z.number().int().positive().optional(),
  minBillPaise: paise.default(0), maxDiscountPaise: paise.optional(), appliesTo: z.enum(['all', 'category', 'items']).default('all'), category: z.string().optional(), itemIds: z.array(z.number().int()).optional(),
  segment: z.enum(['all', 'vip', 'regular', 'new', 'inactive']).default('all'), limitPerCustomer: z.number().int().positive().optional(),
  startsAt: z.iso.datetime().optional(), endsAt: z.iso.datetime().optional(), active: z.boolean().default(true),
}).refine(b => b.type !== 'pct' || b.value <= 100, 'Percent off cannot be more than 100').refine(b => b.type !== 'bxgy' || (b.buyQty && b.getQty), 'Buy X Get Y needs both numbers')
const row = (b: z.infer<typeof body>) => ({ name: b.name, code: b.code, type: b.type, value: b.value, buy_qty: b.buyQty, get_qty: b.getQty, min_bill_paise: b.minBillPaise, max_discount_paise: b.maxDiscountPaise,
  applies_to: b.appliesTo, category: b.category, item_ids: b.itemIds, segment: b.segment, limit_per_customer: b.limitPerCustomer, starts_at: b.startsAt, ends_at: b.endsAt, active: b.active })

offers.post('/offers', h(async (req, res) => {
  const [o] = await db('offers').insert({ ...row(parse(body, req.body)), shop_id: req.auth.shopId }).returning('*')
  res.status(201).json({ offer: o })
}))
offers.put('/offers/:id', h(async (req, res) => {
  const [o] = await db('offers').where({ shop_id: req.auth.shopId, id: id(req) }).update({ ...row(parse(body, req.body)), updated_at: db.fn.now() }).returning('*')
  if (!o) return res.status(404).json({ error: 'Offer not found' })
  res.json({ offer: o })
}))
offers.post('/offers/:id/toggle', h(async (req, res) => {
  const [o] = await db('offers').where({ shop_id: req.auth.shopId, id: id(req) }).update({ active: db.raw('not active') }).returning('*')
  res.json({ offer: o })
}))
