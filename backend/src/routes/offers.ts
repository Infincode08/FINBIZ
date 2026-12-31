import { Router } from 'express'
import { z } from 'zod'
import { must } from '../perm'
import { audit } from '../guard'
import { h, httpError, id, paise, parse } from '../util'

export const offers = Router()

// Active offers for the billing screen (cashiers may read them). Management needs manage_offers.
offers.get(
  '/offers',
  h(async (req, res) => {
    const k = req.db
    const rows = await k('offers as o')
      .where('o.shop_id', req.auth.shopId)
      .select(
        'o.*',
        k.raw("(select count(*)::int from bills b where b.offer_id = o.id and b.status = 'active') as used"),
        k.raw("(select coalesce(sum(total),0)::bigint from bills b where b.offer_id = o.id and b.status = 'active') as earned"),
      )
      .orderBy('o.created_at', 'desc')
    const now = Date.now()
    const state = (o: { starts_at: Date | null; ends_at: Date | null; active: boolean; usage_limit: number | null; used: number }) =>
      !o.active
        ? 'inactive'
        : o.ends_at && +o.ends_at < now
          ? 'expired'
          : o.starts_at && +o.starts_at > now
            ? 'scheduled'
            : o.usage_limit && o.used >= o.usage_limit
              ? 'used_up'
              : 'active'
    const slow = await k('items')
      .where({ shop_id: req.auth.shopId, active: true })
      .where('stock', '>', 0)
      .whereNotExists(
        k('bill_lines')
          .join('bills', 'bills.id', 'bill_lines.bill_id')
          .whereRaw('bill_lines.item_id = items.id')
          .where('bills.created_at', '>', k.raw("now() - interval '45 days'")),
      )
      .select('category')
      .count('* as n')
      .groupBy('category')
      .orderBy('n', 'desc')
      .first()
    res.json({
      offers: rows.map(o => ({ ...o, state: state(o) })),
      suggestion: slow ? { category: slow.category, items: Number(slow.n) } : null,
    })
  }),
)

const body = z
  .object({
    name: z.string().trim().min(1, 'Name the offer').max(80),
    description: z.string().max(300).optional(),
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9]{3,20}$/, 'Code: 3-20 letters or numbers')
      .optional()
      .or(z.literal('').transform(() => undefined)),
    type: z.enum(['pct', 'flat', 'bxgy']),
    value: z.number().min(0).max(1e6).default(0),
    buyQty: z.number().int().positive().optional(),
    getQty: z.number().int().positive().optional(),
    minBillPaise: paise.default(0),
    maxDiscountPaise: paise.optional(),
    appliesTo: z.enum(['all', 'category', 'items']).default('all'),
    category: z.string().max(60).optional(),
    itemIds: z.array(z.number().int()).max(500).optional(),
    segment: z.enum(['all', 'vip', 'regular', 'new', 'inactive']).default('all'),
    limitPerCustomer: z.number().int().positive().optional(),
    usageLimit: z.number().int().positive().optional(),
    startsAt: z.iso.datetime().optional(),
    endsAt: z.iso.datetime().optional(),
    active: z.boolean().default(true),
  })
  .refine(b => b.type !== 'pct' || (b.value > 0 && b.value <= 100), { message: 'Percent off must be between 1 and 100', path: ['value'] })
  .refine(b => b.type !== 'flat' || b.value > 0, { message: 'Enter the discount amount', path: ['value'] })
  .refine(b => b.type !== 'bxgy' || (b.buyQty && b.getQty), { message: 'Buy X Get Y needs both numbers', path: ['buyQty'] })
  .refine(b => b.appliesTo !== 'category' || b.category, { message: 'Pick a category', path: ['category'] })
  .refine(b => b.appliesTo !== 'items' || b.itemIds?.length, { message: 'Pick at least one product', path: ['itemIds'] })
  .refine(b => !b.startsAt || !b.endsAt || b.endsAt > b.startsAt, { message: 'End date must be after the start date', path: ['endsAt'] })
const row = (b: z.infer<typeof body>) => ({
  name: b.name,
  description: b.description,
  code: b.code ?? null,
  type: b.type,
  value: b.value,
  buy_qty: b.buyQty,
  get_qty: b.getQty,
  min_bill_paise: b.minBillPaise,
  max_discount_paise: b.maxDiscountPaise,
  applies_to: b.appliesTo,
  category: b.category,
  item_ids: b.itemIds,
  segment: b.segment,
  limit_per_customer: b.limitPerCustomer,
  usage_limit: b.usageLimit,
  starts_at: b.startsAt,
  ends_at: b.endsAt,
  active: b.active,
})

offers.post(
  '/offers',
  h(async (req, res) => {
    await must(req, 'manage_offers')
    const [o] = await req
      .db('offers')
      .insert({ ...row(parse(body, req.body)), shop_id: req.auth.shopId })
      .returning('*')
    res.status(201).json({ offer: o })
  }),
)
offers.put(
  '/offers/:id',
  h(async (req, res) => {
    await must(req, 'manage_offers')
    const [o] = await req
      .db('offers')
      .where({ shop_id: req.auth.shopId, id: id(req) })
      .update({ ...row(parse(body, req.body)), updated_at: req.db.fn.now() })
      .returning('*')
    if (!o) throw httpError(404, 'Offer not found', 'NOT_FOUND')
    res.json({ offer: o })
  }),
)
offers.post(
  '/offers/:id/toggle',
  h(async (req, res) => {
    await must(req, 'manage_offers')
    const [o] = await req
      .db('offers')
      .where({ shop_id: req.auth.shopId, id: id(req) })
      .update({ active: req.db.raw('not active') })
      .returning('*')
    if (!o) throw httpError(404, 'Offer not found', 'NOT_FOUND')
    res.json({ offer: o })
  }),
)
offers.delete(
  '/offers/:id',
  h(async (req, res) => {
    await must(req, 'manage_offers')
    await req
      .db('bills')
      .where({ shop_id: req.auth.shopId, offer_id: id(req) })
      .update({ offer_id: null }) // history keeps its discount
    await req
      .db('offers')
      .where({ shop_id: req.auth.shopId, id: id(req) })
      .del()
    await audit(req.db, { type: 'user', id: req.auth.userId }, 'offer.delete', { shopId: req.auth.shopId, targetId: id(req) })
    res.status(204).end()
  }),
)
