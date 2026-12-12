import { Router } from 'express'
import { z } from 'zod'
import { db } from '../db'
import { must } from '../perm'
import { h, id, paise, parse } from '../util'

export const items = Router()

const itemBody = z.object({
  name: z.string().trim().min(1), category: z.string().optional(), brand: z.string().optional(), barcode: z.string().optional(), hsn: z.string().max(8).optional(),
  size: z.string().optional(), color: z.string().optional(), photoUrl: z.string().optional(),
  gstRate: z.union([z.literal(0), z.literal(5), z.literal(12), z.literal(18), z.literal(28)]).default(5),
  costPaise: paise.default(0), mrpPaise: paise.default(0), pricePaise: paise.refine(v => v > 0, 'Selling price must be more than ₹0'),
  stock: z.number().int().default(0), lowStockAt: z.number().int().min(0).default(3), supplierId: z.number().int().optional(),
})
const toRow = (b: z.infer<typeof itemBody>) => ({
  name: b.name, category: b.category, brand: b.brand, barcode: b.barcode, hsn: b.hsn, size: b.size, color: b.color, photo_url: b.photoUrl,
  gst_rate: b.gstRate, cost_paise: b.costPaise, mrp_paise: b.mrpPaise, price_paise: b.pricePaise, stock: b.stock, low_stock_at: b.lowStockAt, supplier_id: b.supplierId,
})

items.get('/items', h(async (req, res) => {
  const q = db('items').where({ shop_id: req.auth.shopId, active: true }).orderBy('name')
  if (req.query.q) q.where(b => b.whereILike('name', `%${req.query.q}%`).orWhere('barcode', String(req.query.q)).orWhereILike('category', `%${req.query.q}%`))
  if (req.query.category) q.where('category', String(req.query.category))
  if (req.query.filter === 'low') q.whereRaw('stock <= low_stock_at and stock > 0')
  if (req.query.filter === 'out') q.where('stock', '<=', 0)
  if (req.query.filter === 'dead') q.whereNotExists(db('bill_lines').join('bills', 'bills.id', 'bill_lines.bill_id').whereRaw('bill_lines.item_id = items.id').where('bills.created_at', '>', db.raw("now() - interval '45 days'")))
  const [rows, summary] = await Promise.all([q, db('items').where({ shop_id: req.auth.shopId, active: true }).first(
    db.raw('count(*)::int as count'), db.raw('coalesce(sum(greatest(stock,0) * cost_paise),0)::bigint as stock_value'),
    db.raw('count(*) filter (where stock <= low_stock_at and stock > 0)::int as low'), db.raw('count(*) filter (where stock <= 0)::int as out'))])
  res.json({ items: rows, summary, categories: (await db('items').where({ shop_id: req.auth.shopId, active: true }).whereNotNull('category').distinct('category').orderBy('category')).map(r => r.category) })
}))

items.get('/items/:id', h(async (req, res) => {
  const it = await db('items').where({ shop_id: req.auth.shopId, id: id(req) }).first()
  if (!it) return res.status(404).json({ error: 'Item not found' })
  res.json({ item: it })
}))

items.post('/items', h(async (req, res) => {
  await must(req, 'edit_stock')
  const [it] = await db('items').insert({ ...toRow(parse(itemBody, req.body)), shop_id: req.auth.shopId }).returning('*')
  res.status(201).json({ item: it })
}))

items.put('/items/:id', h(async (req, res) => {
  await must(req, 'edit_stock')
  const [it] = await db('items').where({ shop_id: req.auth.shopId, id: id(req) }).update({ ...toRow(parse(itemBody, req.body)), updated_at: db.fn.now() }).returning('*')
  if (!it) return res.status(404).json({ error: 'Item not found' })
  res.json({ item: it })
}))

// Soft delete: old bills keep pointing at the item.
items.delete('/items/:id', h(async (req, res) => {
  await must(req, 'edit_stock')
  await db('items').where({ shop_id: req.auth.shopId, id: id(req) }).update({ active: false })
  res.status(204).end()
}))

// Import CSV screen: the app reads the file and matches columns, then sends rows here.
items.post('/items/import', h(async (req, res) => {
  await must(req, 'edit_stock')
  const { items: rows } = parse(z.object({ items: z.array(itemBody).min(1).max(5000) }), req.body)
  await db.batchInsert('items', rows.map(r => ({ ...toRow(r), shop_id: req.auth.shopId })), 500)
  res.status(201).json({ imported: rows.length })
}))
