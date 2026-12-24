import { Router } from 'express'
import { z } from 'zod'
import { must } from '../perm'
import { moveStock } from '../stock'
import { h, httpError, id, paise, parse, ymd } from '../util'

export const purchases = Router()

purchases.get('/purchases', h(async (req, res) => {
  await must(req, 'manage_purchases')
  const k = req.db
  const q = k('purchases as p').leftJoin('suppliers as s', 's.id', 'p.supplier_id').where('p.shop_id', req.auth.shopId)
  if (req.query.status) q.where('p.status', String(req.query.status))
  if (req.query.supplierId) q.where('p.supplier_id', Number(req.query.supplierId))
  const rows = await q.select('p.*', 's.name as supplier_name', 's.mobile as supplier_mobile',
    k.raw("(select coalesce(json_agg(json_build_object('id', l.id, 'itemId', l.item_id, 'name', l.name, 'qty', l.qty, 'received', l.received_qty, 'cost', l.cost_paise) order by l.id), '[]') from purchase_lines l where l.shop_id = p.shop_id and l.purchase_id = p.id) as lines"))
    .orderBy('p.created_at', 'desc').limit(200)
  res.json({ purchases: rows, open: rows.filter(r => ['draft', 'ordered', 'partial'].includes(r.status)) })
}))

const lineBody = z.object({ itemId: z.number().int().positive(), qty: z.number().int().positive().max(1e6), costPaise: paise })
const poBody = z.object({
  supplierId: z.number().int().positive().optional(), supplierBillNo: z.string().max(40).optional(), billDate: ymd, expectedDate: ymd.optional(), notes: z.string().max(300).optional(),
  status: z.enum(['draft', 'ordered']).default('ordered'), lines: z.array(lineBody).min(1, 'Add at least one product').max(200),
})

async function writeLines(req: Parameters<typeof must>[0], poId: number, lines: z.infer<typeof lineBody>[]) {
  const ids = [...new Set(lines.map(l => l.itemId))]
  const items = await req.db('items').where({ shop_id: req.auth.shopId }).whereIn('id', ids)
  if (items.length !== ids.length) throw httpError(400, 'Some products were not found', 'ITEM_NOT_FOUND')
  await req.db('purchase_lines').insert(lines.map(l => ({ purchase_id: poId, shop_id: req.auth.shopId, item_id: l.itemId, name: items.find(i => i.id === l.itemId)!.name, qty: l.qty, cost_paise: l.costPaise })))
  return lines.reduce((s, l) => s + l.qty * l.costPaise, 0)
}

purchases.post('/purchases', h(async (req, res) => {
  await must(req, 'manage_purchases')
  const b = parse(poBody, req.body), k = req.db
  if (b.supplierId && !(await k('suppliers').where({ shop_id: req.auth.shopId, id: b.supplierId }).first('id'))) throw httpError(400, 'Supplier not found')
  const [p] = await k('purchases').insert({ shop_id: req.auth.shopId, supplier_id: b.supplierId, supplier_bill_no: b.supplierBillNo, bill_date: b.billDate, expected_date: b.expectedDate, notes: b.notes, status: b.status, total: 0, paid: 0, created_by: req.auth.userId }).returning('*')
  const total = await writeLines(req, p.id, b.lines)
  const [row] = await k('purchases').where({ id: p.id }).update({ total, po_no: `PO-${String(p.id).padStart(5, '0')}` }).returning('*')
  res.status(201).json({ purchase: row })
}))

// Receive goods (partly or fully). The idempotency key makes a repeated tap/retry a no-op, so stock is never added twice.
purchases.post('/purchases/:id/receive', h(async (req, res) => {
  await must(req, 'manage_purchases')
  const b = parse(z.object({ idempotencyKey: z.uuid(), lines: z.array(z.object({ lineId: z.number().int().positive(), qty: z.number().int().positive(), costPaise: paise.optional() })).min(1), paidPaise: paise.default(0) }), req.body)
  const k = req.db, sid = req.auth.shopId!
  const p = await k('purchases').where({ shop_id: sid, id: id(req) }).forUpdate().first()
  if (!p) throw httpError(404, 'Purchase order not found', 'NOT_FOUND')
  if (await k('purchase_receipts').where({ shop_id: sid, idempotency_key: b.idempotencyKey }).first('id')) return res.json({ purchase: p, duplicate: true })
  if (!['draft', 'ordered', 'partial'].includes(p.status)) throw httpError(409, p.status === 'received' ? 'This order is already fully received' : 'This order is cancelled', 'BAD_STATUS')
  const lines = await k('purchase_lines').where({ shop_id: sid, purchase_id: p.id }).forUpdate()
  for (const r of b.lines) {
    const l = lines.find(x => x.id === r.lineId)
    if (!l) throw httpError(400, 'Line does not belong to this order')
    if (l.received_qty + r.qty > l.qty) throw httpError(409, `${l.name}: only ${l.qty - l.received_qty} left to receive`, 'OVER_RECEIVE')
    await k('purchase_lines').where({ id: l.id }).update({ received_qty: l.received_qty + r.qty, ...(r.costPaise !== undefined ? { cost_paise: r.costPaise } : {}) })
    l.received_qty += r.qty
    if (r.costPaise !== undefined) l.cost_paise = r.costPaise
    if (l.item_id) {
      await moveStock(k, { shopId: sid, itemId: l.item_id, change: r.qty, reason: 'purchase', refType: 'purchase', refId: p.id, userId: req.auth.userId })
      await k('items').where({ id: l.item_id }).update({ cost_paise: l.cost_paise })
    }
  }
  await k('purchase_receipts').insert({ shop_id: sid, purchase_id: p.id, idempotency_key: b.idempotencyKey, lines: JSON.stringify(b.lines), created_by: req.auth.userId })
  const done = lines.every(l => l.received_qty >= l.qty)
  const total = lines.reduce((s, l) => s + l.qty * l.cost_paise, 0)
  const [row] = await k('purchases').where({ id: p.id }).update({ status: done ? 'received' : 'partial', total, paid: Math.min(total, p.paid + b.paidPaise), updated_at: k.fn.now() }).returning('*')
  res.json({ purchase: row })
}))

purchases.post('/purchases/:id/cancel', h(async (req, res) => {
  await must(req, 'manage_purchases')
  const p = await req.db('purchases').where({ shop_id: req.auth.shopId, id: id(req) }).forUpdate().first()
  if (!p) throw httpError(404, 'Purchase order not found', 'NOT_FOUND')
  if (p.status !== 'draft' && p.status !== 'ordered') throw httpError(409, 'Only orders with nothing received can be cancelled', 'BAD_STATUS')
  await req.db('purchases').where({ id: p.id }).update({ status: 'cancelled' })
  res.json({ ok: true })
}))

purchases.post('/purchases/:id/pay', h(async (req, res) => {
  await must(req, 'manage_purchases')
  const b = parse(z.object({ amountPaise: paise.refine(v => v > 0) }), req.body)
  const p = await req.db('purchases').where({ shop_id: req.auth.shopId, id: id(req) }).forUpdate().first()
  if (!p) throw httpError(404, 'Purchase order not found', 'NOT_FOUND')
  if (p.paid + b.amountPaise > p.total) throw httpError(409, 'This is more than the order total', 'OVERPAYMENT')
  const [row] = await req.db('purchases').where({ id: p.id }).update({ paid: p.paid + b.amountPaise }).returning('*')
  res.json({ purchase: row })
}))

// Auto reorder: one draft order per supplier for items at or below their alert level (skips items already on an open order).
purchases.post('/purchases/drafts', h(async (req, res) => {
  await must(req, 'manage_purchases')
  const k = req.db, sid = req.auth.shopId!
  const low = await k('items as i').where({ 'i.shop_id': sid, 'i.active': true }).whereRaw('i.stock <= i.low_stock_at')
    .whereNotExists(k('purchase_lines as l').join('purchases as p', 'p.id', 'l.purchase_id').whereRaw('l.item_id = i.id').whereIn('p.status', ['draft', 'ordered', 'partial'])).select('i.*')
  const bySupplier = Object.groupBy(low, i => String(i.supplier_id ?? 'none'))
  const created = []
  for (const [sup, its] of Object.entries(bySupplier)) {
    const lines = its!.map(i => ({ itemId: i.id, qty: Math.max(i.low_stock_at * 3 - i.stock, 1), costPaise: i.cost_paise }))
    const [p] = await k('purchases').insert({ shop_id: sid, supplier_id: sup === 'none' ? null : Number(sup), status: 'draft', bill_date: k.raw('current_date'), total: 0, created_by: req.auth.userId }).returning('*')
    const total = await writeLines(req, p.id, lines)
    created.push((await k('purchases').where({ id: p.id }).update({ total, po_no: `PO-${String(p.id).padStart(5, '0')}` }).returning('*'))[0])
  }
  res.status(201).json({ drafts: created })
}))
