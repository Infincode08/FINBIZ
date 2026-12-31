import { Router } from 'express'
import { z } from 'zod'
import { netPrice } from '../bill'
import { must, can } from '../perm'
import { moveStock, newQrCode } from '../stock'
import { audit } from '../guard'
import { branchOf, hasBranches, myStock, stockIn } from '../branch'
import { h, httpError, id, like, page, paise, parse } from '../util'

export const items = Router()

const opt = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform(v => v || undefined)
const itemBody = z.object({
  name: z.string().trim().min(1, 'Enter the product name').max(120),
  sku: opt(64),
  productCode: opt(64),
  barcode: opt(64),
  category: opt(60),
  description: opt(1000),
  brand: opt(60),
  hsn: z
    .string()
    .trim()
    .regex(/^(\d{4}|\d{6}|\d{8})?$/, 'HSN has 4, 6 or 8 digits')
    .optional()
    .transform(v => v || undefined),
  size: opt(30),
  color: opt(30),
  gstRate: z.union([z.literal(0), z.literal(3), z.literal(5), z.literal(12), z.literal(18), z.literal(28), z.literal(40)]).default(0),
  costPaise: paise.default(0),
  mrpPaise: paise.default(0),
  pricePaise: paise.refine(v => v > 0, 'Selling price must be more than ₹0'),
  lowStockAt: z.number().int().min(0).max(1e6).default(5),
  supplierId: z.number().int().positive().nullish(),
})
const createBody = itemBody.extend({ initialStock: z.number().int().min(0).max(1e7).default(0) })
const toRow = (b: z.infer<typeof itemBody>) => ({
  name: b.name,
  sku: b.sku ?? null,
  product_code: b.productCode ?? null,
  barcode: b.barcode ?? null,
  category: b.category ?? null,
  description: b.description ?? null,
  brand: b.brand ?? null,
  hsn: b.hsn ?? null,
  size: b.size ?? null,
  color: b.color ?? null,
  gst_rate: b.gstRate,
  cost_paise: b.costPaise,
  mrp_paise: b.mrpPaise,
  price_paise: b.pricePaise,
  low_stock_at: b.lowStockAt,
  supplier_id: b.supplierId ?? null,
})
/** The columns of a row whose field passes `keep` (cost_paise → costPaise): an update must not wipe what the caller never sent. */
const only = (row: ReturnType<typeof toRow>, keep: (field: string) => boolean) =>
  Object.fromEntries(Object.entries(row).filter(([c]) => keep(c.replace(/_(\w)/g, (_, x) => x.toUpperCase()))))
const gstIn = async (req: Parameters<typeof must>[0]) => {
  const s = await req.db('shops').where({ id: req.auth.shopId }).first('gst_mode', 'prices_include_gst')
  return s.gst_mode === 'regular' && s.prices_include_gst
}
/** Profit and margin always come from the stored cost and selling price, never from client input. */
const withMargin = <T extends { price_paise: number; cost_paise: number; gst_rate: number | string }>(
  it: T,
  showCost: boolean,
  gstInside: boolean,
) => {
  const net = netPrice(it.price_paise, Number(it.gst_rate), gstInside),
    profit = net - it.cost_paise // GST in the price is the government's, not the shop's
  const out = { ...it, profit_paise: profit, margin_pct: net ? Math.round((profit * 1000) / net) / 10 : 0 }
  return showCost ? out : { ...out, cost_paise: undefined, profit_paise: undefined, margin_pct: undefined }
}

/** A cost corrected by hand changes what the stock on the shelf is worth: kept as a movement of 0 pieces. */
async function newCost(req: Parameters<typeof must>[0], was: { id: number; stock: number; cost_paise: number }, cost?: number) {
  if (cost !== undefined && cost !== was.cost_paise && was.stock)
    await moveStock(req.db, {
      shopId: req.auth.shopId!,
      itemId: was.id,
      change: 0,
      setCost: cost,
      reason: 'revalue',
      note: 'Cost price changed',
      userId: req.auth.userId,
    })
}

async function checkUnique(
  req: Parameters<typeof must>[0],
  b: { sku?: string; barcode?: string; productCode?: string },
  exceptId?: number,
) {
  const k = req.db
  for (const [col, v, label] of [
    ['sku', b.sku, 'SKU'],
    ['barcode', b.barcode, 'Barcode'],
    ['product_code', b.productCode, 'Product code'],
  ] as const) {
    if (!v) continue
    const q = k('items')
      .where({ shop_id: req.auth.shopId, active: true })
      .whereRaw(col === 'barcode' ? 'barcode = ?' : `lower(${col}) = lower(?)`, [v])
    if (exceptId) q.whereNot({ id: exceptId })
    const dup = await q.first('id', 'name')
    if (dup) throw httpError(409, `${label} "${v}" is already used by ${dup.name}`, 'DUPLICATE', { field: col, itemId: dup.id })
  }
}

items.get(
  '/items',
  h(async (req, res) => {
    const k = req.db,
      sid = req.auth.shopId!,
      { limit, offset } = page(req.query)
    const S = await myStock(req) // pieces where this person works
    const q = k('items as i').leftJoin('suppliers as s', 's.id', 'i.supplier_id').where({ 'i.shop_id': sid, 'i.active': true })
    if (req.query.q) {
      const t = String(req.query.q)
      q.where(b =>
        b
          .whereILike('i.name', like(t))
          .orWhere('i.barcode', t)
          .orWhereILike('i.sku', like(t))
          .orWhereILike('i.product_code', like(t))
          .orWhere('i.qr_code', t.toUpperCase()),
      )
    }
    if (req.query.category) q.where('i.category', String(req.query.category))
    if (req.query.filter === 'low') q.whereRaw(`${S} <= i.low_stock_at and ${S} > 0`)
    if (req.query.filter === 'out') q.whereRaw(`${S} <= 0`)
    if (req.query.filter === 'in') q.whereRaw(`${S} > 0`)
    const sort =
      ({ name: 'i.name', stock: 'i.stock', price: 'i.price_paise', updated: 'i.updated_at' } as Record<string, string>)[
        String(req.query.sort ?? 'name')
      ] ?? 'i.name'
    const [rows, total, summary, categories] = await Promise.all([
      q
        .clone()
        .select('i.*', 's.name as supplier_name', k.raw(`${S} as stock`))
        .orderBy(sort, req.query.dir === 'desc' ? 'desc' : 'asc')
        .orderBy('i.id')
        .limit(limit)
        .offset(offset),
      q.clone().count<{ n: number }[]>('* as n').first(),
      k('items as i')
        .where({ 'i.shop_id': sid, 'i.active': true })
        .first(
          k.raw('count(*)::int as count'),
          k.raw(`coalesce(sum(greatest(${S},0) * cost_paise),0)::bigint as stock_value`),
          k.raw(`count(*) filter (where ${S} <= low_stock_at and ${S} > 0)::int as low`),
          k.raw(`count(*) filter (where ${S} <= 0)::int as out`),
        ),
      k('items').where({ shop_id: sid, active: true }).whereNotNull('category').distinct('category').orderBy('category'),
    ])
    const showCost = await can(req, 'see_profit')
    const inside = await gstIn(req)
    res.json({
      items: rows.map(r => withMargin(r, showCost, inside)),
      total: Number(total?.n ?? 0),
      summary: { ...summary, stock_value: showCost ? summary.stock_value : undefined },
      categories: categories.map(c => c.category),
    })
  }),
)

// Scan: QR code, barcode or SKU → the product (with live stock). Unknown codes get a clear 404.
items.get(
  '/items/lookup/:code',
  h(async (req, res) => {
    let code = String(req.params.code).trim()
    const m = code.match(/^INFQ1\|([A-Z0-9]{8,20})/i) // our QR payload: INFQ1|<qr_code>|<name>|<sku>|<price>
    if (m) code = m[1].toUpperCase()
    else if (/^INFQ/i.test(code)) throw httpError(400, 'This QR code is damaged or not from INFINCODE', 'QR_INVALID')
    if (code.length > 64) throw httpError(400, 'This code is not a product code', 'QR_INVALID')
    const it = await req
      .db('items as i')
      .where({ shop_id: req.auth.shopId, active: true })
      .select('i.*', req.db.raw(`${await myStock(req)} as stock`))
      .where(b =>
        b
          .where('qr_code', code.toUpperCase())
          .orWhere('barcode', code)
          .orWhereRaw('lower(sku) = lower(?)', [code])
          .orWhereRaw('lower(product_code) = lower(?)', [code]),
      )
      .first()
    if (!it) throw httpError(404, 'No product in your shop matches this code', 'PRODUCT_NOT_FOUND', { scanned: code })
    res.json({ item: withMargin(it, await can(req, 'see_profit'), await gstIn(req)) })
  }),
)

items.get(
  '/items/:id',
  h(async (req, res) => {
    const k = req.db,
      sid = req.auth.shopId!,
      any = await hasBranches(k, sid),
      here = await branchOf(req)
    const it = await k('items as i')
      .where({ shop_id: sid, id: id(req) })
      .first('i.*', k.raw(`${stockIn(here.id, any)} as stock`))
    if (!it) throw httpError(404, 'Item not found', 'NOT_FOUND')
    const where =
      any && !here.pinned
        ? [
            {
              id: null,
              name: null,
              qty: (
                await k('items as i')
                  .where({ shop_id: sid, id: it.id })
                  .first(k.raw(`${stockIn(null, true)} as qty`))
              ).qty,
            },
            ...(await k('branches as b')
              .leftJoin('branch_stock as s', j => j.on('s.shop_id', 'b.shop_id').andOn('s.branch_id', 'b.id').andOnVal('s.item_id', it.id))
              .where({ 'b.shop_id': sid, 'b.active': true })
              .orderBy('b.id')
              .select('b.id', 'b.name', k.raw('coalesce(s.qty,0) as qty'))),
          ]
        : undefined
    const moves = await req.db('stock_movements').where({ shop_id: req.auth.shopId, item_id: it.id }).orderBy('id', 'desc').limit(30)
    res.json({ item: withMargin(it, await can(req, 'see_profit'), await gstIn(req)), movements: moves, branches: where })
  }),
)

items.post(
  '/items',
  h(async (req, res) => {
    await must(req, 'edit_stock')
    const b = parse(createBody, req.body)
    await checkUnique(req, b)
    const [it] = await req
      .db('items')
      .insert({ ...toRow(b), stock: 0, qr_code: newQrCode(), shop_id: req.auth.shopId })
      .returning('*')
    if (b.initialStock)
      it.stock = await moveStock(req.db, {
        shopId: req.auth.shopId!,
        itemId: it.id,
        change: b.initialStock,
        reason: 'initial',
        branchId: (await branchOf(req)).id,
        userId: req.auth.userId,
      })
    res.status(201).json({ item: withMargin(it, await can(req, 'see_profit'), await gstIn(req)) })
  }),
)

// Edit details. Stock is not edited here: use a stock adjustment so every change has a reason and a history row.
items.put(
  '/items/:id',
  h(async (req, res) => {
    await must(req, 'edit_stock')
    const b = parse(itemBody, req.body),
      iid = id(req)
    await checkUnique(req, b, iid)
    const showCost = await can(req, 'see_profit') // someone who cannot see the cost cannot be asked to send it back
    const row = only(toRow(b), f => (f === 'costPaise' ? showCost : ['productCode', 'description'].includes(f) ? f in req.body : true))
    const was = await req.db('items').where({ shop_id: req.auth.shopId, id: iid, active: true }).forUpdate().first()
    if (!was) throw httpError(404, 'Item not found', 'NOT_FOUND')
    await newCost(req, was, row.cost_paise as number | undefined)
    const [it] = await req
      .db('items')
      .where({ id: iid })
      .update({ ...row, updated_at: req.db.fn.now() })
      .returning('*')
    const seen = ['name', 'price_paise', 'cost_paise', 'gst_rate'].filter(c => String(was[c]) !== String(it[c]))
    if (seen.length)
      await audit(req.db, { type: 'user', id: req.auth.userId }, 'item.update', {
        shopId: req.auth.shopId,
        targetType: 'item',
        targetId: iid,
        meta: { name: it.name, from: Object.fromEntries(seen.map(c => [c, was[c]])), to: Object.fromEntries(seen.map(c => [c, it[c]])) },
      })
    res.json({ item: withMargin(it, showCost, await gstIn(req)) })
  }),
)

items.post(
  '/items/:id/adjust',
  h(async (req, res) => {
    await must(req, 'edit_stock')
    const b = parse(
      z
        .object({
          change: z
            .number()
            .int()
            .refine(v => v !== 0, 'Change cannot be 0')
            .refine(v => Math.abs(v) <= 1e7),
          note: z.string().trim().min(2, 'Write a reason').max(200),
          kind: z.enum(['adjust', 'count', 'damage', 'theft', 'own_use', 'added']).default('adjust'),
        })
        .refine(v => !(['damage', 'theft', 'own_use'].includes(v.kind) && v.change > 0), 'This reason only takes stock out')
        .refine(v => !(v.kind === 'added' && v.change < 0), 'This reason only adds stock'),
      req.body,
    )
    const it = await req
      .db('items')
      .where({ shop_id: req.auth.shopId, id: id(req), active: true })
      .forUpdate()
      .first()
    if (!it) throw httpError(404, 'Item not found', 'NOT_FOUND')
    const here = await branchOf(req),
      qty = (
        await req
          .db('items as i')
          .where({ shop_id: req.auth.shopId, id: it.id })
          .first(req.db.raw(`${await myStock(req)} as qty`))
      ).qty
    if (qty + b.change < 0) throw httpError(409, `Only ${qty} in stock`, 'INSUFFICIENT_STOCK')
    const stock = await moveStock(req.db, {
      shopId: req.auth.shopId!,
      itemId: it.id,
      change: b.change,
      reason: b.kind,
      note: b.note,
      userId: req.auth.userId,
      branchId: here.id,
    })
    res.json({ stock: here.id || qty !== it.stock ? qty + b.change : stock })
  }),
)

// Soft delete keeps old bills intact. Items that still have stock need an explicit confirmation.
items.delete(
  '/items/:id',
  h(async (req, res) => {
    await must(req, 'edit_stock')
    const it = await req
      .db('items')
      .where({ shop_id: req.auth.shopId, id: id(req), active: true })
      .first()
    if (!it) throw httpError(404, 'Item not found', 'NOT_FOUND')
    if (it.stock > 0 && req.query.confirm !== 'with-stock')
      throw httpError(409, `${it.name} still has ${it.stock} in stock. Delete anyway?`, 'HAS_STOCK', { stock: it.stock })
    // Its stock leaves with it, so the stock value in the reports and in the books stays the same number.
    const parts = await req.db('branch_stock').where({ shop_id: req.auth.shopId, item_id: it.id }).whereNot({ qty: 0 }),
      main = it.stock - parts.reduce((s, p) => s + p.qty, 0)
    for (const p of [...parts, { branch_id: null, qty: main }])
      if (p.qty)
        await moveStock(req.db, {
          shopId: req.auth.shopId!,
          itemId: it.id,
          change: -p.qty,
          reason: 'count',
          note: 'Product deleted',
          userId: req.auth.userId,
          branchId: p.branch_id,
        })
    await req.db('items').where({ id: it.id }).update({ active: false, updated_at: req.db.fn.now() })
    await audit(req.db, { type: 'user', id: req.auth.userId }, 'item.delete', {
      shopId: req.auth.shopId,
      targetType: 'item',
      targetId: it.id,
      meta: { name: it.name, stock: it.stock },
    })
    res.status(204).end()
  }),
)

// ---------- CSV import (the app parses and maps columns; the server re-validates every row) ----------
const importRow = createBody.extend({ supplierName: opt(100) })
items.post(
  '/items/import',
  h(async (req, res) => {
    await must(req, 'edit_stock')
    const b = parse(
      z.object({
        rows: z.array(z.record(z.string(), z.unknown())).min(1, 'The file has no rows').max(5000, 'Import at most 5000 rows at a time'),
        commit: z.boolean().default(false),
        onDuplicate: z.enum(['skip', 'update']).default('skip'),
      }),
      req.body,
    )
    const k = req.db,
      sid = req.auth.shopId!
    const existing = await k('items').where({ shop_id: sid, active: true }).select('id', 'name', 'sku', 'barcode', 'product_code')
    const bySku = new Map(existing.filter(e => e.sku).map(e => [e.sku.toLowerCase(), e]))
    const byBarcode = new Map(existing.filter(e => e.barcode).map(e => [e.barcode, e]))
    const byCode = new Map(existing.filter(e => e.product_code).map(e => [e.product_code.toLowerCase(), e]))
    const seen = new Set<string>()
    const results = b.rows.map((raw, i) => {
      const r = importRow.safeParse(raw)
      if (!r.success) return { row: i + 1, status: 'error' as const, errors: r.error.issues.map(x => `${x.path.join('.')}: ${x.message}`) }
      const v = r.data
      const keys = [
        v.sku && 's:' + v.sku.toLowerCase(),
        v.barcode && 'b:' + v.barcode,
        v.productCode && 'c:' + v.productCode.toLowerCase(),
      ].filter(Boolean) as string[]
      if (keys.some(x => seen.has(x)))
        return { row: i + 1, status: 'error' as const, errors: ['Same SKU, barcode or product code appears twice in this file'] }
      keys.forEach(x => seen.add(x))
      const match =
        (v.sku && bySku.get(v.sku.toLowerCase())) ||
        (v.barcode && byBarcode.get(v.barcode)) ||
        (v.productCode && byCode.get(v.productCode.toLowerCase()))
      if (match)
        return {
          row: i + 1,
          status: b.onDuplicate === 'update' ? ('update' as const) : ('duplicate' as const),
          data: v,
          existing: { id: match.id, name: match.name },
        }
      return { row: i + 1, status: 'new' as const, data: v }
    })
    const summary = { total: results.length, new: 0, update: 0, duplicate: 0, error: 0 }
    for (const r of results) summary[r.status]++
    if (!b.commit) return res.json({ summary, results: results.map(({ data, ...r }) => ({ ...r, name: data?.name })) })

    // Commit: all or nothing in this request's transaction. Initial stock becomes an 'import' stock movement.
    const suppliers = new Map((await k('suppliers').where({ shop_id: sid })).map(s => [s.name.toLowerCase(), s.id]))
    const supplierId = async (name?: string) => {
      if (!name) return null
      if (!suppliers.has(name.toLowerCase())) {
        const [s] = await k('suppliers').insert({ shop_id: sid, name }).returning('id')
        suppliers.set(name.toLowerCase(), s.id)
      }
      return suppliers.get(name.toLowerCase())!
    }
    let created = 0,
      updated = 0
    for (const r of results) {
      if (r.status !== 'new' && r.status !== 'update') continue
      const row = { ...toRow(r.data!), supplier_id: r.data!.supplierId ?? (await supplierId(r.data!.supplierName)) }
      // Only the columns in the file change: a price list must not reset cost, GST or barcode.
      if (r.status === 'update') {
        const raw = b.rows[r.row - 1]
        const part = only(row, f => (f === 'supplierId' ? (raw.supplierId ?? raw.supplierName) : raw[f]) !== undefined)
        await newCost(req, await k('items').where({ shop_id: sid, id: r.existing!.id }).first(), part.cost_paise as number | undefined)
        await k('items')
          .where({ shop_id: sid, id: r.existing!.id })
          .update({ ...part, updated_at: k.fn.now() })
        updated++
        continue
      }
      const [it] = await k('items')
        .insert({ ...row, shop_id: sid, stock: 0, qr_code: newQrCode() })
        .returning('id')
      if (r.data!.initialStock)
        await moveStock(k, {
          shopId: sid,
          itemId: it.id,
          change: r.data!.initialStock,
          reason: 'import',
          userId: req.auth.userId,
          branchId: (await branchOf(req)).id,
        })
      created++
    }
    await audit(k, { type: 'user', id: req.auth.userId }, 'items.import', {
      shopId: sid,
      meta: { created, updated, skipped: summary.duplicate, errors: summary.error },
    })
    res
      .status(201)
      .json({
        summary: { ...summary, created, updated },
        results: results
          .filter(r => r.status === 'error' || r.status === 'duplicate')
          .map(({ data, ...r }) => ({ ...r, name: data?.name })),
      })
  }),
)

// Suppliers (used by items and purchase orders)
items.get(
  '/suppliers',
  h(async (req, res) => {
    const showOwed = await can(req, 'manage_purchases')
    const rows = await req
      .db('suppliers as s')
      .where('s.shop_id', req.auth.shopId)
      .select(
        's.*',
        req.db.raw(
          '(select coalesce(sum(received_total - returned - paid),0)::bigint from purchases p where p.shop_id = s.shop_id and p.supplier_id = s.id) - (select coalesce(sum(amount),0)::bigint from supplier_payments x where x.shop_id = s.shop_id and x.supplier_id = s.id and x.purchase_id is null) as owed',
        ),
        req.db.raw('(select max(bill_date) from purchases p where p.shop_id = s.shop_id and p.supplier_id = s.id) as last_purchase'),
      )
      .orderBy('name')
    res.json({ suppliers: showOwed ? rows : rows.map(({ owed, last_purchase, ...s }) => s) })
  }),
)
const supplierBody = z.object({
  name: z.string().trim().min(1).max(100),
  mobile: z
    .string()
    .transform(s => s.replace(/\D/g, '').slice(-10))
    .optional(),
  address: z.string().trim().max(300).optional(),
})
items.post(
  '/suppliers',
  h(async (req, res) => {
    await must(req, 'manage_purchases')
    const [s] = await req
      .db('suppliers')
      .insert({ ...parse(supplierBody, req.body), shop_id: req.auth.shopId })
      .returning('*')
    res.status(201).json({ supplier: s })
  }),
)
items.put(
  '/suppliers/:id',
  h(async (req, res) => {
    await must(req, 'manage_purchases')
    const [s] = await req
      .db('suppliers')
      .where({ shop_id: req.auth.shopId, id: id(req) })
      .update({ ...parse(supplierBody, req.body), updated_at: req.db.fn.now() })
      .returning('*')
    if (!s) throw httpError(404, 'Supplier not found', 'NOT_FOUND')
    res.json({ supplier: s })
  }),
)
