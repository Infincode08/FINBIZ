// Cancelling a bill, or taking part of it back.
import { Router } from 'express'
import { z } from 'zod'
import { billNo } from '../../bill'
import { audit } from '../../guard'
import { hideProfit, must } from '../../perm'
import { returnMath } from '../../returns'
import { moveStock } from '../../stock'
import { h, httpError, id, parse } from '../../util'
import { MODES } from './price'

export const undo = Router()

/** Money given up on is not money received, so there is nothing to hand back for it. */
async function noWriteoff(req: Parameters<typeof must>[0], billId: number) {
  if (await req.db('payments').where({ shop_id: req.auth.shopId, bill_id: billId, kind: 'writeoff' }).first('id'))
    throw httpError(409, 'Part of this bill was written off as a loss, so it can no longer be cancelled or returned', 'WRITTEN_OFF')
}
// Cancel: stock returns, khata is reversed, money already received is recorded as a refund. The bill stays in history.
undo.post(
  '/bills/:id/cancel',
  h(async (req, res) => {
    await must(req, 'cancel_bill')
    const { reason } = parse(z.object({ reason: z.string().trim().min(3, 'Write a reason') }), req.body)
    const k = req.db,
      sid = req.auth.shopId!
    const b = await k('bills')
      .where({ shop_id: sid, id: id(req) })
      .forUpdate()
      .first()
    if (!b) throw httpError(404, 'Bill not found', 'NOT_FOUND')
    if (b.status !== 'active') throw httpError(409, 'Bill is already cancelled', 'ALREADY_CANCELLED')
    if (b.returned)
      throw httpError(409, 'Some items of this bill were already returned. Return the other items instead of cancelling.', 'HAS_RETURNS')
    await noWriteoff(req, b.id)
    await k('bills').where({ id: b.id }).update({ status: 'cancelled', cancel_reason: reason, cancelled_at: k.fn.now() })
    for (const l of await k('bill_lines').where({ shop_id: sid, bill_id: b.id }).orderBy('item_id'))
      if (l.item_id)
        await moveStock(k, {
          shopId: sid,
          itemId: l.item_id,
          change: l.qty,
          unitCost: l.cost_paise || undefined,
          reason: 'sale_cancel',
          refType: 'bill',
          refId: b.id,
          userId: req.auth.userId,
          branchId: b.branch_id,
        })
    const owed = b.total - b.amount_paid
    if (owed > 0 && b.customer_id)
      await k('khata_entries').insert({
        shop_id: sid,
        customer_id: b.customer_id,
        amount: -owed,
        bill_id: b.id,
        mode: 'bill',
        note: `Bill ${b.bill_no} cancelled`,
      })
    // Each payment goes back the way it came in, so the day's cash, UPI and card totals stay right.
    for (const p of await k('payments')
      .where({ shop_id: sid, bill_id: b.id })
      .groupBy('mode')
      .select('mode', k.raw('sum(amount)::bigint as paid')))
      if (Number(p.paid) > 0)
        await k('payments').insert({
          shop_id: sid,
          customer_id: b.customer_id,
          bill_id: b.id,
          amount: -Number(p.paid),
          mode: p.mode,
          kind: 'refund',
          note: `Refund: ${b.bill_no} cancelled`,
          created_by: req.auth.userId,
        })
    await audit(k, { type: 'user', id: req.auth.userId }, 'bill.cancel', {
      shopId: sid,
      targetType: 'bill',
      targetId: b.id,
      meta: { billNo: b.bill_no, reason, total: b.total },
    })
    res.json({ ok: true })
  }),
)

// Part return: some items come back. What is still owed on the bill is reduced first, the rest is refunded. The bill itself is never changed.
undo.post(
  '/bills/:id/return',
  h(async (req, res) => {
    await must(req, 'cancel_bill')
    const b = parse(
      z.object({
        lines: z
          .array(z.object({ lineId: z.number().int().positive(), qty: z.number().int().positive() }))
          .min(1, 'Pick what came back')
          .max(200),
        reason: z.string().trim().min(3, 'Write a reason').max(200),
        mode: z.enum(MODES).default('cash'),
        restock: z.boolean().default(true),
      }),
      req.body,
    )
    const k = req.db,
      sid = req.auth.shopId!
    const shop = await k('shops').where({ id: sid }).forUpdate().first('next_note_seq') // one note number at a time
    const bill = await k('bills')
      .where({ shop_id: sid, id: id(req) })
      .forUpdate()
      .first()
    if (!bill) throw httpError(404, 'Bill not found', 'NOT_FOUND')
    if (bill.status !== 'active') throw httpError(409, 'This bill is cancelled', 'BILL_CANCELLED')
    await noWriteoff(req, bill.id)
    const lines = await k('bill_lines').where({ shop_id: sid, bill_id: bill.id }).orderBy('id')
    for (const x of b.lines) {
      const l = lines.find(y => y.id === x.lineId)
      if (!l) throw httpError(400, 'This item is not on the bill')
      if (l.returned_qty + x.qty > l.qty) throw httpError(409, `${l.name}: only ${l.qty - l.returned_qty} can come back`, 'OVER_RETURN')
    }
    if (new Set(b.lines.map(x => x.lineId)).size !== b.lines.length) throw httpError(400, 'The same item is there twice')
    const r = returnMath(bill, lines, b.lines)
    const [note] = await k('bill_returns')
      .insert({
        shop_id: sid,
        bill_id: bill.id,
        customer_id: bill.customer_id,
        note_no: billNo('CN/', shop.next_note_seq),
        reason: b.reason,
        branch_id: bill.branch_id,
        taxable: r.taxable,
        cgst: r.cgst,
        sgst: r.sgst,
        igst: r.igst,
        round_off: r.roundOff,
        total: r.total,
        cost: b.restock ? r.cost : 0,
        off_udhaar: r.offUdhaar,
        refund: r.refund,
        mode: r.refund ? b.mode : null,
        created_by: req.auth.userId,
      })
      .returning('*')
    await k('shops').where({ id: sid }).increment('next_note_seq', 1)
    await k('bill_return_lines').insert(
      r.lines.map(x => ({
        shop_id: sid,
        return_id: note.id,
        bill_line_id: x.line.id,
        item_id: x.line.item_id,
        name: x.line.name,
        hsn: x.line.hsn,
        gst_rate: x.line.gst_rate,
        qty: x.qty,
        taxable_paise: x.taxable,
        tax_paise: x.tax,
        cost_paise: x.line.cost_paise,
        restocked: b.restock,
      })),
    )
    for (const x of r.lines) {
      await k('bill_lines').where({ id: x.line.id }).increment('returned_qty', x.qty)
      if (b.restock && x.line.item_id)
        await moveStock(k, {
          shopId: sid,
          itemId: x.line.item_id,
          change: x.qty,
          unitCost: x.line.cost_paise || undefined,
          reason: 'sale_return',
          refType: 'return',
          refId: note.id,
          userId: req.auth.userId,
          branchId: bill.branch_id,
        })
    }
    const paid = bill.amount_paid - r.refund,
      returned = bill.returned + r.total
    const [after] = await k('bills')
      .where({ id: bill.id })
      .update({
        returned,
        amount_paid: paid,
        payment_status: paid >= bill.total - returned ? 'paid' : paid > 0 ? 'partial' : 'unpaid',
        updated_at: k.fn.now(),
      })
      .returning('*')
    if (r.offUdhaar && bill.customer_id)
      await k('khata_entries').insert({
        shop_id: sid,
        customer_id: bill.customer_id,
        amount: -r.offUdhaar,
        bill_id: bill.id,
        mode: 'bill',
        note: `Return on ${bill.bill_no}`,
      })
    if (r.refund)
      await k('payments').insert({
        shop_id: sid,
        customer_id: bill.customer_id,
        bill_id: bill.id,
        amount: -r.refund,
        mode: b.mode,
        kind: 'refund',
        note: `Refund: ${note.note_no}`,
        created_by: req.auth.userId,
      })
    await audit(k, { type: 'user', id: req.auth.userId }, 'bill.return', {
      shopId: sid,
      targetType: 'bill',
      targetId: bill.id,
      meta: { billNo: bill.bill_no, note: note.note_no, total: r.total, reason: b.reason },
    })
    res.status(201).json({ return: await hideProfit(req, note), bill: await hideProfit(req, after) })
  }),
)
