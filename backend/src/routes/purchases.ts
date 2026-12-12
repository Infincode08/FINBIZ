import { Router } from 'express'
import { z } from 'zod'
import { db } from '../db'
import { must } from '../perm'
import { h, id, mobile, paise, parse } from '../util'

export const purchases = Router()

purchases.get('/suppliers', h(async (req, res) => {
  res.json({ suppliers: await db('suppliers as s').where('s.shop_id', req.auth.shopId).select('s.*',
    db.raw("(select coalesce(sum(total - paid),0)::bigint from purchases p where p.supplier_id = s.id and p.status = 'received') as owed"),
    db.raw("(select max(bill_date) from purchases p where p.supplier_id = s.id) as last_purchase")).orderBy('name') })
}))
purchases.post('/suppliers', h(async (req, res) => {
  const b = parse(z.object({ name: z.string().min(1), mobile: mobile.optional(), address: z.string().optional() }), req.body)
  const [s] = await db('suppliers').insert({ ...b, shop_id: req.auth.shopId }).returning('*')
  res.status(201).json({ supplier: s })
}))

purchases.get('/purchases', h(async (req, res) => {
  const rows = await db('purchases as p').leftJoin('suppliers as s', 's.id', 'p.supplier_id').where('p.shop_id', req.auth.shopId)
    .select('p.*', 's.name as supplier_name', 's.mobile as supplier_mobile', db.raw("(select coalesce(json_agg(json_build_object('name', name, 'qty', qty, 'cost', cost_paise)), '[]') from purchase_lines where purchase_id = p.id) as lines"))
    .orderBy('p.created_at', 'desc').limit(100)
  res.json({ drafts: rows.filter(r => r.status === 'draft'), entries: rows.filter(r => r.status !== 'draft') })
}))

// Received purchase: adds stock and updates the item's cost price.
purchases.post('/purchases', h(async (req, res) => {
  await must(req, 'edit_stock')
  const b = parse(z.object({
    supplierId: z.number().int().optional(), supplierBillNo: z.string().optional(), billDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), paidPaise: paise.default(0),
    status: z.enum(['draft', 'received']).default('received'),
    lines: z.array(z.object({ itemId: z.number().int(), qty: z.number().int().positive(), costPaise: paise })).min(1),
  }), req.body)
  const p = await db.transaction(async trx => {
    const items = await trx('items').where({ shop_id: req.auth.shopId }).whereIn('id', b.lines.map(l => l.itemId))
    if (items.length !== new Set(b.lines.map(l => l.itemId)).size) throw Object.assign(new Error('Some items were not found'), { status: 400 })
    const total = b.lines.reduce((s, l) => s + l.qty * l.costPaise, 0)
    const [row] = await trx('purchases').insert({ shop_id: req.auth.shopId, supplier_id: b.supplierId, supplier_bill_no: b.supplierBillNo, bill_date: b.billDate, total, paid: Math.min(b.paidPaise, total), status: b.status }).returning('*')
    await trx('purchase_lines').insert(b.lines.map(l => ({ purchase_id: row.id, item_id: l.itemId, name: items.find(i => i.id === l.itemId)!.name, qty: l.qty, cost_paise: l.costPaise })))
    if (b.status === 'received') for (const l of b.lines) await trx('items').where({ id: l.itemId }).update({ stock: trx.raw('stock + ?', [l.qty]), cost_paise: l.costPaise })
    return row
  })
  res.status(201).json({ purchase: p })
}))

// Auto reorder: one draft order per supplier for items at or below their alert level.
purchases.post('/purchases/drafts', h(async (req, res) => {
  const low = await db('items').where({ shop_id: req.auth.shopId, active: true }).whereRaw('stock <= low_stock_at')
  const bySupplier = Object.groupBy(low, i => String(i.supplier_id ?? 'none'))
  const created = []
  for (const [sup, its] of Object.entries(bySupplier)) {
    const lines = its!.map(i => ({ itemId: i.id, name: i.name, qty: Math.max(i.low_stock_at * 3 - i.stock, 1), cost: i.cost_paise }))
    const [p] = await db('purchases').insert({ shop_id: req.auth.shopId, supplier_id: sup === 'none' ? null : Number(sup), status: 'draft', bill_date: db.raw('current_date'), total: lines.reduce((s, l) => s + l.qty * l.cost, 0) }).returning('*')
    await db('purchase_lines').insert(lines.map(l => ({ purchase_id: p.id, item_id: l.itemId, name: l.name, qty: l.qty, cost_paise: l.cost })))
    created.push(p)
  }
  res.status(201).json({ drafts: created })
}))

purchases.post('/purchases/:id/receive', h(async (req, res) => {
  await must(req, 'edit_stock')
  await db.transaction(async trx => {
    const p = await trx('purchases').where({ shop_id: req.auth.shopId, id: id(req), status: 'draft' }).forUpdate().first()
    if (!p) throw Object.assign(new Error('Draft order not found'), { status: 404 })
    await trx('purchases').where({ id: p.id }).update({ status: 'received', updated_at: trx.fn.now() })
    for (const l of await trx('purchase_lines').where({ purchase_id: p.id })) if (l.item_id) await trx('items').where({ id: l.item_id }).update({ stock: trx.raw('stock + ?', [l.qty]), cost_paise: l.cost_paise })
  })
  res.json({ ok: true })
}))
