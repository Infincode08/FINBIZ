import { Router } from 'express'
import { z } from 'zod'
import { must } from '../perm'
import { moveStock } from '../stock'
import { audit } from '../guard'
import { branchOf, onBranch, stockIn, viewBranch, hasBranches } from '../branch'
import { lineMath, splitGst } from '../purchase'
import { openDay } from '../books-lock'
import { h, httpError, id, localDate, paise, parse, ymd } from '../util'

export const purchases = Router()
const MODES = ['cash', 'upi', 'card', 'bank', 'other'] as const

purchases.get(
  '/purchases',
  h(async (req, res) => {
    await must(req, 'manage_purchases')
    const k = req.db
    const q = k('purchases as p')
      .leftJoin('suppliers as s', 's.id', 'p.supplier_id')
      .where('p.shop_id', req.auth.shopId)
      .modify(onBranch(await viewBranch(req), 'p.branch_id'))
    if (req.query.status) q.where('p.status', String(req.query.status))
    if (req.query.supplierId) q.where('p.supplier_id', Number(req.query.supplierId))
    const rows = await q
      .select(
        'p.*',
        's.name as supplier_name',
        's.mobile as supplier_mobile',
        k.raw(
          "(select coalesce(json_agg(json_build_object('id', l.id, 'itemId', l.item_id, 'name', l.name, 'qty', l.qty, 'received', l.received_qty, 'returned', l.returned_qty, 'cost', l.cost_paise, 'gst', l.gst_rate) order by l.id), '[]') from purchase_lines l where l.shop_id = p.shop_id and l.purchase_id = p.id) as lines",
        ),
      )
      .orderBy('p.created_at', 'desc')
      .limit(200)
    res.json({ purchases: rows, open: rows.filter((r: { status: string }) => ['draft', 'ordered', 'partial'].includes(r.status)) })
  }),
)

const RATE = z.union([z.literal(0), z.literal(3), z.literal(5), z.literal(12), z.literal(18), z.literal(28), z.literal(40)])
const lineBody = z.object({
  itemId: z.number().int().positive(),
  qty: z.number().int().positive().max(1e6),
  costPaise: paise,
  gstRate: RATE.optional(),
})
const poBody = z.object({
  supplierId: z.number().int().positive().optional(),
  supplierBillNo: z.string().max(40).optional(),
  billDate: ymd,
  expectedDate: ymd.optional(),
  notes: z.string().max(300).optional(),
  status: z.enum(['draft', 'ordered']).default('ordered'),
  gstType: z.enum(['none', 'included', 'extra']).default('none'),
  interState: z.boolean().default(false),
  lines: z.array(lineBody).min(1, 'Add at least one product').max(200),
})

async function writeLines(
  req: Parameters<typeof must>[0],
  po: { id: number; gst_type: 'none' | 'included' | 'extra' },
  lines: z.infer<typeof lineBody>[],
) {
  const ids = [...new Set(lines.map(l => l.itemId))]
  const items = await req.db('items').where({ shop_id: req.auth.shopId }).whereIn('id', ids)
  if (items.length !== ids.length) throw httpError(400, 'Some products were not found', 'ITEM_NOT_FOUND')
  const rows = lines.map(l => {
    const it = items.find(i => i.id === l.itemId)!
    return {
      purchase_id: po.id,
      shop_id: req.auth.shopId,
      item_id: l.itemId,
      name: it.name,
      qty: l.qty,
      cost_paise: l.costPaise,
      gst_rate: po.gst_type === 'none' ? 0 : (l.gstRate ?? Number(it.gst_rate)),
    }
  })
  await req.db('purchase_lines').insert(rows)
  return rows.reduce((s, l) => s + lineMath(l.qty, l.cost_paise, l.gst_rate, po.gst_type, false).total, 0)
}

purchases.post(
  '/purchases',
  h(async (req, res) => {
    await must(req, 'manage_purchases')
    const b = parse(poBody, req.body),
      k = req.db
    if (b.supplierId && !(await k('suppliers').where({ shop_id: req.auth.shopId, id: b.supplierId }).first('id')))
      throw httpError(400, 'Supplier not found')
    const [p] = await k('purchases')
      .insert({
        shop_id: req.auth.shopId,
        supplier_id: b.supplierId,
        supplier_bill_no: b.supplierBillNo,
        bill_date: b.billDate,
        expected_date: b.expectedDate,
        notes: b.notes,
        status: b.status,
        gst_type: b.gstType,
        inter_state: b.interState,
        branch_id: (await branchOf(req)).id,
        total: 0,
        paid: 0,
        created_by: req.auth.userId,
      })
      .returning('*')
    const total = await writeLines(req, p, b.lines)
    const [row] = await k('purchases')
      .where({ id: p.id })
      .update({ total, po_no: `PO-${String(p.id).padStart(5, '0')}` })
      .returning('*')
    res.status(201).json({ purchase: row })
  }),
)

type Pay = {
  supplierId: number | null
  purchaseId?: number
  amount: number
  mode: string
  paidOn: string
  reference?: string
  note?: string
  branchId?: number | null
}
const payRow = (req: Parameters<typeof must>[0], p: Pay) =>
  req
    .db('supplier_payments')
    .insert({
      shop_id: req.auth.shopId,
      supplier_id: p.supplierId,
      purchase_id: p.purchaseId,
      amount: p.amount,
      mode: p.mode,
      paid_on: p.paidOn,
      reference: p.reference,
      note: p.note,
      branch_id: p.branchId ?? null,
      created_by: req.auth.userId,
    })
    .returning('*')

// Receive goods (partly or fully). The idempotency key makes a repeated tap/retry a no-op, so stock is never added twice.
purchases.post(
  '/purchases/:id/receive',
  h(async (req, res) => {
    await must(req, 'manage_purchases')
    const today = localDate(req.auth.timezone)
    const b = parse(
      z.object({
        idempotencyKey: z.uuid(),
        lines: z
          .array(z.object({ lineId: z.number().int().positive(), qty: z.number().int().positive(), costPaise: paise.optional() }))
          .min(1),
        paidPaise: paise.default(0),
        mode: z.enum(MODES).default('cash'),
        receivedOn: ymd.default(today),
      }),
      req.body,
    )
    const k = req.db,
      sid = req.auth.shopId!
    const p = await k('purchases')
      .where({ shop_id: sid, id: id(req) })
      .forUpdate()
      .first()
    if (!p) throw httpError(404, 'Purchase order not found', 'NOT_FOUND')
    if (await k('purchase_receipts').where({ shop_id: sid, idempotency_key: b.idempotencyKey }).first('id'))
      return res.json({ purchase: p, duplicate: true })
    if (!['draft', 'ordered', 'partial'].includes(p.status))
      throw httpError(409, p.status === 'received' ? 'This order is already fully received' : 'This order is cancelled', 'BAD_STATUS')
    if (b.receivedOn > today) throw httpError(400, 'This day has not come yet', 'FUTURE_DAY')
    await openDay(req, b.receivedOn)
    const shop = await k('shops').where({ id: sid }).first('gst_mode'),
      claim = shop.gst_mode === 'regular' && p.gst_type !== 'none'
    const lines = await k('purchase_lines').where({ shop_id: sid, purchase_id: p.id }).forUpdate()
    let taxable = 0,
      tax = 0
    for (const r of b.lines) {
      const l = lines.find(x => x.id === r.lineId)
      if (!l) throw httpError(400, 'Line does not belong to this order')
      if (l.received_qty + r.qty > l.qty) throw httpError(409, `${l.name}: only ${l.qty - l.received_qty} left to receive`, 'OVER_RECEIVE')
      await k('purchase_lines')
        .where({ id: l.id })
        .update({ received_qty: l.received_qty + r.qty, ...(r.costPaise !== undefined ? { cost_paise: r.costPaise } : {}) })
      l.received_qty += r.qty
      if (r.costPaise !== undefined) l.cost_paise = r.costPaise
      const m = lineMath(r.qty, l.cost_paise, l.gst_rate, p.gst_type, claim)
      taxable += m.taxable
      tax += m.tax
      if (l.item_id)
        await moveStock(k, {
          shopId: sid,
          itemId: l.item_id,
          change: r.qty,
          unitCost: m.unit,
          reason: 'purchase',
          refType: 'purchase',
          refId: p.id,
          day: b.receivedOn,
          userId: req.auth.userId,
          branchId: p.branch_id,
        })
    }
    const got = taxable + tax
    await k('purchase_receipts').insert({
      shop_id: sid,
      purchase_id: p.id,
      idempotency_key: b.idempotencyKey,
      lines: JSON.stringify(b.lines),
      received_on: b.receivedOn,
      taxable,
      ...splitGst(tax, p.inter_state),
      total: got,
      itc: claim,
      branch_id: p.branch_id,
      created_by: req.auth.userId,
    })
    const done = lines.every(l => l.received_qty >= l.qty)
    const received = p.received_total + got,
      total = done
        ? received
        : received + lines.reduce((s, l) => s + lineMath(l.qty - l.received_qty, l.cost_paise, l.gst_rate, p.gst_type, false).total, 0)
    const paid = Math.min(total - p.returned, p.paid + b.paidPaise)
    if (paid > p.paid)
      await payRow(req, {
        supplierId: p.supplier_id,
        purchaseId: p.id,
        amount: paid - p.paid,
        mode: b.mode,
        paidOn: b.receivedOn,
        branchId: p.branch_id,
      })
    const [row] = await k('purchases')
      .where({ id: p.id })
      .update({
        status: done ? 'received' : 'partial',
        total,
        received_total: received,
        paid: Math.max(p.paid, paid),
        updated_at: k.fn.now(),
      })
      .returning('*')
    res.json({ purchase: row })
  }),
)

purchases.post(
  '/purchases/:id/cancel',
  h(async (req, res) => {
    await must(req, 'manage_purchases')
    const p = await req
      .db('purchases')
      .where({ shop_id: req.auth.shopId, id: id(req) })
      .forUpdate()
      .first()
    if (!p) throw httpError(404, 'Purchase order not found', 'NOT_FOUND')
    if (p.status !== 'draft' && p.status !== 'ordered')
      throw httpError(409, 'Only orders with nothing received can be cancelled', 'BAD_STATUS')
    await req.db('purchases').where({ id: p.id }).update({ status: 'cancelled' })
    res.json({ ok: true })
  }),
)

const payBody = (today: string) =>
  z.object({
    amountPaise: paise.refine(v => v > 0, 'Amount must be more than ₹0'),
    mode: z.enum(MODES).default('cash'),
    paidOn: ymd.default(today).refine(d => d <= today, 'This day has not come yet'),
    reference: z.string().trim().max(60).optional(),
    note: z.string().trim().max(200).optional(),
  })
purchases.post(
  '/purchases/:id/pay',
  h(async (req, res) => {
    await must(req, 'manage_purchases')
    const b = parse(payBody(localDate(req.auth.timezone)), req.body)
    const p = await req
      .db('purchases')
      .where({ shop_id: req.auth.shopId, id: id(req) })
      .forUpdate()
      .first()
    if (!p) throw httpError(404, 'Purchase order not found', 'NOT_FOUND')
    if (p.status === 'cancelled') throw httpError(409, 'This order is cancelled', 'BAD_STATUS')
    if (p.paid + b.amountPaise > p.total - p.returned) throw httpError(409, 'This is more than the order total', 'OVERPAYMENT')
    await openDay(req, b.paidOn)
    await payRow(req, { ...b, supplierId: p.supplier_id, purchaseId: p.id, amount: b.amountPaise, branchId: p.branch_id })
    const [row] = await req
      .db('purchases')
      .where({ id: p.id })
      .update({ paid: p.paid + b.amountPaise })
      .returning('*')
    res.json({ purchase: row })
  }),
)

// Goods sent back to the supplier: stock goes down, and so does what the shop owes. Money returned by the supplier is a payment with a minus sign.
purchases.post(
  '/purchases/:id/return',
  h(async (req, res) => {
    await must(req, 'manage_purchases')
    const today = localDate(req.auth.timezone)
    const b = parse(
      z.object({
        lines: z
          .array(z.object({ lineId: z.number().int().positive(), qty: z.number().int().positive() }))
          .min(1, 'Pick what went back')
          .max(200),
        note: z.string().trim().max(200).optional(),
        refundPaise: paise.default(0),
        mode: z.enum(MODES).default('cash'),
        day: ymd.default(today).refine(d => d <= today, 'This day has not come yet'),
      }),
      req.body,
    )
    const k = req.db,
      sid = req.auth.shopId!
    const p = await k('purchases')
      .where({ shop_id: sid, id: id(req) })
      .forUpdate()
      .first()
    if (!p) throw httpError(404, 'Purchase order not found', 'NOT_FOUND')
    await openDay(req, b.day)
    if (new Set(b.lines.map(x => x.lineId)).size !== b.lines.length) throw httpError(400, 'The same item is there twice')
    const itc = !!(await k('purchase_receipts').where({ shop_id: sid, purchase_id: p.id, itc: true }).first('id'))
    const lines = await k('purchase_lines').where({ shop_id: sid, purchase_id: p.id }).forUpdate(),
      any = await hasBranches(k, sid)
    let taxable = 0,
      tax = 0
    const back = []
    for (const x of b.lines) {
      const l = lines.find(y => y.id === x.lineId)
      if (!l) throw httpError(400, 'Line does not belong to this order')
      if (l.returned_qty + x.qty > l.received_qty)
        throw httpError(409, `${l.name}: only ${l.received_qty - l.returned_qty} can go back`, 'OVER_RETURN')
      const m = lineMath(x.qty, l.cost_paise, l.gst_rate, p.gst_type, itc)
      taxable += m.taxable
      tax += m.tax
      back.push({ lineId: l.id, itemId: l.item_id, name: l.name, qty: x.qty, taxable: m.taxable, tax: m.tax })
      await k('purchase_lines').where({ id: l.id }).increment('returned_qty', x.qty)
      if (!l.item_id) continue
      const s = await k('items as i')
        .where({ 'i.shop_id': sid, 'i.id': l.item_id })
        .first(k.raw(`${stockIn(p.branch_id, any)} as qty`))
      if (s.qty < x.qty) throw httpError(409, `Only ${s.qty} of ${l.name} in stock`, 'INSUFFICIENT_STOCK')
      await moveStock(k, {
        shopId: sid,
        itemId: l.item_id,
        change: -x.qty,
        reason: 'purchase_return',
        refType: 'purchase',
        refId: p.id,
        day: b.day,
        note: b.note,
        userId: req.auth.userId,
        branchId: p.branch_id,
      })
    }
    const total = taxable + tax
    if (b.refundPaise > p.paid) throw httpError(409, 'The supplier cannot return more than you paid', 'OVERPAYMENT')
    const [r] = await k('purchase_returns')
      .insert({
        shop_id: sid,
        purchase_id: p.id,
        supplier_id: p.supplier_id,
        day: b.day,
        note: b.note,
        lines: JSON.stringify(back),
        taxable,
        ...splitGst(tax, p.inter_state),
        total,
        itc,
        branch_id: p.branch_id,
        created_by: req.auth.userId,
      })
      .returning('*')
    if (b.refundPaise)
      await payRow(req, {
        supplierId: p.supplier_id,
        purchaseId: p.id,
        amount: -b.refundPaise,
        mode: b.mode,
        paidOn: b.day,
        note: 'Money back for returned goods',
        branchId: p.branch_id,
      })
    const [row] = await k('purchases')
      .where({ id: p.id })
      .update({ returned: p.returned + total, paid: p.paid - b.refundPaise, updated_at: k.fn.now() })
      .returning('*')
    await audit(k, { type: 'user', id: req.auth.userId }, 'purchase.return', {
      shopId: sid,
      targetType: 'purchase',
      targetId: p.id,
      meta: { poNo: p.po_no, total },
    })
    res.status(201).json({ return: r, purchase: row })
  }),
)

// ---------- one supplier's account ----------
const DUE = 'p.received_total - p.returned - p.paid'
purchases.get(
  '/suppliers/:id/account',
  h(async (req, res) => {
    await must(req, 'manage_purchases')
    const k = req.db,
      sid = req.auth.shopId!,
      s = await k('suppliers')
        .where({ shop_id: sid, id: id(req) })
        .first()
    if (!s) throw httpError(404, 'Supplier not found', 'NOT_FOUND')
    const [got, back, paid] = await Promise.all([
      k('purchase_receipts as r')
        .join('purchases as p', { 'p.shop_id': 'r.shop_id', 'p.id': 'r.purchase_id' })
        .where({ 'r.shop_id': sid, 'p.supplier_id': s.id })
        .select('r.received_on as day', 'r.total as amount', 'p.po_no', 'p.supplier_bill_no'),
      k('purchase_returns as r')
        .join('purchases as p', { 'p.shop_id': 'r.shop_id', 'p.id': 'r.purchase_id' })
        .where({ 'r.shop_id': sid, 'p.supplier_id': s.id })
        .select('r.day', 'r.total as amount', 'p.po_no'),
      k('supplier_payments as x')
        .leftJoin('purchases as p', { 'p.shop_id': 'x.shop_id', 'p.id': 'x.purchase_id' })
        .where({ 'x.shop_id': sid, 'x.supplier_id': s.id })
        .select('x.id', 'x.paid_on as day', 'x.amount', 'x.mode', 'x.reference', 'x.note', 'p.po_no'),
    ])
    let run = 0
    const rows = [
      ...got.map(x => ({ ...x, kind: 'received', change: x.amount })),
      ...back.map(x => ({ ...x, kind: 'returned', change: -x.amount })),
      ...paid.map(x => ({ ...x, kind: 'paid', change: -x.amount })),
    ]
      .sort((a, b) => a.day.localeCompare(b.day))
      .map(x => ({ ...x, balance: (run += x.change) }))
      .reverse()
    res.json({ supplier: s, owed: run, rows })
  }),
)
/** Clears the oldest unpaid orders first; anything extra is kept as an advance. */
purchases.post(
  '/suppliers/:id/pay',
  h(async (req, res) => {
    await must(req, 'manage_purchases')
    const b = parse(payBody(localDate(req.auth.timezone)), req.body),
      k = req.db,
      sid = req.auth.shopId!
    const s = await k('suppliers')
      .where({ shop_id: sid, id: id(req) })
      .forUpdate()
      .first('id')
    if (!s) throw httpError(404, 'Supplier not found', 'NOT_FOUND')
    await openDay(req, b.paidOn)
    let left = b.amountPaise
    for (const p of await k('purchases as p')
      .where({ shop_id: sid, supplier_id: s.id })
      .whereIn('status', ['received', 'partial'])
      .whereRaw(`${DUE} > 0`)
      .orderBy(['bill_date', 'id'])
      .forUpdate()) {
      const part = Math.min(left, p.received_total - p.returned - p.paid)
      if (part <= 0) break
      await payRow(req, { ...b, supplierId: s.id, purchaseId: p.id, amount: part, branchId: p.branch_id })
      await k('purchases')
        .where({ id: p.id })
        .update({ paid: p.paid + part })
      left -= part
    }
    if (left > 0) await payRow(req, { ...b, supplierId: s.id, amount: left, note: b.note ?? 'Advance', branchId: (await branchOf(req)).id })
    res.status(201).json({ advance: left })
  }),
)
purchases.delete(
  '/suppliers/payments/:id',
  h(async (req, res) => {
    await must(req, 'manage_purchases')
    const k = req.db,
      sid = req.auth.shopId!,
      p = await k('supplier_payments')
        .where({ shop_id: sid, id: id(req) })
        .forUpdate()
        .first()
    if (!p) throw httpError(404, 'Payment not found', 'NOT_FOUND')
    await openDay(req, p.paid_on)
    await k('supplier_payments').where({ id: p.id }).del()
    if (p.purchase_id) await k('purchases').where({ shop_id: sid, id: p.purchase_id }).decrement('paid', p.amount)
    await audit(k, { type: 'user', id: req.auth.userId }, 'supplier_payment.delete', {
      shopId: sid,
      targetType: 'supplier',
      targetId: p.supplier_id,
      meta: { amount: p.amount, mode: p.mode, day: p.paid_on },
    })
    res.status(204).end()
  }),
)

// Auto reorder: one draft order per supplier for items at or below their alert level (skips items already on an open order).
purchases.post(
  '/purchases/drafts',
  h(async (req, res) => {
    await must(req, 'manage_purchases')
    const k = req.db,
      sid = req.auth.shopId!
    const low = await k('items as i')
      .where({ 'i.shop_id': sid, 'i.active': true })
      .whereRaw('i.stock <= i.low_stock_at')
      .whereNotExists(
        k('purchase_lines as l')
          .join('purchases as p', 'p.id', 'l.purchase_id')
          .whereRaw('l.item_id = i.id')
          .whereIn('p.status', ['draft', 'ordered', 'partial']),
      )
      .select('i.*')
    const bySupplier = Object.groupBy(low, i => String(i.supplier_id ?? 'none'))
    const created = []
    for (const [sup, its] of Object.entries(bySupplier)) {
      const lines = its!.map(i => ({ itemId: i.id, qty: Math.max(i.low_stock_at * 3 - i.stock, 1), costPaise: i.cost_paise }))
      const [p] = await k('purchases')
        .insert({
          shop_id: sid,
          supplier_id: sup === 'none' ? null : Number(sup),
          status: 'draft',
          bill_date: k.raw('current_date'),
          branch_id: (await branchOf(req)).id,
          total: 0,
          created_by: req.auth.userId,
        })
        .returning('*')
      const total = await writeLines(req, p, lines)
      created.push(
        (
          await k('purchases')
            .where({ id: p.id })
            .update({ total, po_no: `PO-${String(p.id).padStart(5, '0')}` })
            .returning('*')
        )[0],
      )
    }
    res.status(201).json({ drafts: created })
  }),
)
