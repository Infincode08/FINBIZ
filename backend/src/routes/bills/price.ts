// What a basket costs: prices, stock, offers and GST. The server is the only source of truth for totals.
import { z } from 'zod'
import { calcTotals, type Line } from '../../bill'
import { branchOf, hasBranches, stockIn } from '../../branch'
import { type Offer, offerDiscount } from '../../offers'
import { can, must } from '../../perm'
import { httpError, mobile, paise, ymd } from '../../util'

export const MODES = ['cash', 'upi', 'card', 'bank', 'other'] as const

export const billBody = z.object({
  idempotencyKey: z.uuid(),
  lines: z
    .array(
      z
        .object({
          itemId: z.number().int().positive().optional(),
          name: z.string().trim().min(1).max(120).optional(),
          qty: z.number().int().positive().max(100000),
          pricePaise: paise.optional(),
          discountPaise: paise.default(0),
          gstRate: z
            .union([z.literal(0), z.literal(3), z.literal(5), z.literal(12), z.literal(18), z.literal(28), z.literal(40)])
            .optional(),
        })
        .refine(l => l.itemId || (l.name && l.pricePaise), 'Custom items need a name and a price'),
    )
    .min(1, 'Add at least one item')
    .max(200),
  discountPaise: paise.default(0),
  offerId: z.number().int().positive().optional(),
  couponCode: z.string().trim().max(30).optional(),
  payMode: z.enum(MODES).default('cash'),
  amountPaidPaise: paise.optional(),
  dueDate: ymd.optional(),
  customerId: z.number().int().positive().optional(),
  customerName: z.string().trim().max(80).optional(),
  customerMobile: mobile.optional(),
  customerWhatsapp: mobile.optional(),
  interState: z.boolean().default(false),
  tokenNo: z.number().int().optional(),
  notes: z.string().max(300).optional(),
})

async function loadOffer(req: Parameters<typeof must>[0], b: { offerId?: number; couponCode?: string }) {
  if (!b.offerId && !b.couponCode) return undefined
  const q = req
    .db('offers')
    .where({ shop_id: req.auth.shopId })
    .where(x => (b.offerId ? x.where({ id: b.offerId }) : x.whereRaw('upper(code) = ?', [b.couponCode!.toUpperCase()])))
  const o: Offer | undefined = await q.first()
  if (!o) throw httpError(400, 'Coupon not found', 'COUPON_INVALID')
  return o
}
async function offerContext(req: Parameters<typeof must>[0], o: Offer, customerId?: number) {
  const k = req.db,
    sid = req.auth.shopId
  const used = await k('bills').where({ shop_id: sid, offer_id: o.id, status: 'active' }).count<{ n: number }[]>('* as n').first()
  const byCustomer = customerId
    ? await k('bills')
        .where({ shop_id: sid, offer_id: o.id, customer_id: customerId, status: 'active' })
        .count<{ n: number }[]>('* as n')
        .first()
    : { n: 0 }
  const c = customerId
    ? await k('customers as c')
        .where({ 'c.shop_id': sid, 'c.id': customerId })
        .first(
          'c.created_at',
          k.raw("(select count(*)::int from bills b where b.customer_id = c.id and b.status = 'active') as visits"),
          k.raw(
            "(select coalesce(sum(total - returned),0)::bigint from bills b where b.customer_id = c.id and b.status = 'active') as spent",
          ),
          k.raw('(select max(created_at) from bills b where b.customer_id = c.id) as last_visit'),
        )
    : null
  return {
    used: Number(used?.n ?? 0),
    usedByCustomer: Number(byCustomer?.n ?? 0),
    customer: c ? { visits: c.visits, spent: c.spent, lastVisit: c.last_visit, createdAt: c.created_at } : null,
  }
}

// Price a basket without saving: the app calls this to show totals and to check a coupon; the server is the only source of truth.
export async function price(req: Parameters<typeof must>[0], b: z.infer<typeof billBody>, lock: boolean) {
  const k = req.db,
    sid = req.auth.shopId!
  const shop = await k('shops').where({ id: sid }).first()
  const ids = [...new Set(b.lines.map(l => l.itemId).filter(Boolean) as number[])].sort((x, y) => x - y)
  const q = k('items').where({ shop_id: sid, active: true }).whereIn('id', ids).orderBy('id')
  const items = ids.length ? await (lock ? q.forUpdate() : q) : []
  const branch = await branchOf(req)
  if (ids.length && (await hasBranches(k, sid))) {
    // each branch sells only what it holds
    const here = new Map(
      (
        await k('items as i')
          .where('i.shop_id', sid)
          .whereIn('i.id', ids)
          .select('i.id', k.raw(`${stockIn(branch.id, true)} as qty`))
      ).map(x => [x.id, x.qty]),
    )
    for (const it of items) it.stock = here.get(it.id)
  }
  const needEdit = new Set<string>()
  const want = new Map<number, number>()
  const lines: (Line & { category?: string | null })[] = b.lines.map(l => {
    if (!l.itemId) return { name: l.name!, gst: l.gstRate ?? 0, qty: l.qty, price: l.pricePaise!, cost: 0, disc: l.discountPaise }
    const it = items.find(i => i.id === l.itemId)
    if (!it) throw httpError(400, 'A product in this bill was deleted or does not exist', 'ITEM_NOT_FOUND', { itemId: l.itemId })
    if (l.pricePaise !== undefined && l.pricePaise !== it.price_paise) needEdit.add(it.name)
    want.set(it.id, (want.get(it.id) ?? 0) + l.qty)
    return {
      itemId: it.id,
      name: it.name,
      hsn: it.hsn,
      gst: Number(it.gst_rate),
      qty: l.qty,
      price: l.pricePaise ?? it.price_paise,
      cost: it.cost_paise,
      category: it.category,
      disc: l.discountPaise,
    }
  })
  if (needEdit.size || b.lines.some(l => !l.itemId)) await must(req, 'edit_price')
  for (const [itemId, qty] of want) {
    const it = items.find(i => i.id === itemId)!
    if (it.stock < qty && !shop.allow_negative_stock)
      throw httpError(409, it.stock <= 0 ? `${it.name} is out of stock` : `Only ${it.stock} of ${it.name} in stock`, 'INSUFFICIENT_STOCK', {
        itemId,
        available: it.stock,
        requested: qty,
      })
  }
  let customerId = b.customerId
  if (!customerId && b.customerMobile) customerId = (await k('customers').where({ shop_id: sid, mobile: b.customerMobile }).first('id'))?.id
  let discount = b.discountPaise,
    offer: Offer | undefined
  const o = await loadOffer(req, b)
  if (o) {
    const r = offerDiscount(o, lines, new Date(), await offerContext(req, o, customerId))
    if ('error' in r) throw httpError(400, r.error, 'COUPON_INVALID')
    discount += r.discount
    offer = o
  }
  const gross = lines.reduce((s, l) => s + l.price * l.qty, 0),
    lineDisc = lines.reduce((s, l) => s + (l.disc ?? 0), 0)
  if (discount + lineDisc > gross * 0.1 && !(await can(req, 'discount_above_10')))
    throw httpError(403, 'Discount above 10% needs the owner or manager', 'FORBIDDEN', { permission: 'discount_above_10' })
  const totals = calcTotals(lines, discount, shop.gst_mode, shop.prices_include_gst, b.interState)
  return { shop, lines, totals, branch: branch.id, offer, customerId, couponDiscount: discount - b.discountPaise }
}
