// Making a bill and taking money for it.
import { Router } from 'express'
import { z } from 'zod'
import { billNo } from '../../bill'
import { payBill } from '../../ledger'
import { hideProfit, must } from '../../perm'
import { moveStock } from '../../stock'
import { h, httpError, id, paise, parse } from '../../util'
import { billBody, MODES, price } from './price'

export const create = Router()

create.post(
  '/bills/preview',
  h(async (req, res) => {
    const b = parse(
      billBody
        .partial({ idempotencyKey: true })
        .transform(v => ({ idempotencyKey: '00000000-0000-4000-8000-000000000000', ...v }) as z.infer<typeof billBody>),
      req.body,
    )
    const p = await price(req, b, false)
    res.json({ totals: await hideProfit(req, p.totals), couponDiscount: p.couponDiscount, offerId: p.offer?.id ?? null })
  }),
)

create.post(
  '/bills',
  h(async (req, res) => {
    await must(req, 'create_bill')
    const b = parse(billBody, req.body),
      k = req.db,
      sid = req.auth.shopId!
    // Serialise bill creation per shop: unique numbers, and a repeated request (same key) returns the saved bill instead of a second one.
    await k('shops').where({ id: sid }).forUpdate().first('id')
    const dup = await k('bills').where({ shop_id: sid, idempotency_key: b.idempotencyKey }).first()
    if (dup) return res.status(200).json({ bill: await hideProfit(req, dup), duplicate: true })
    const p = await price(req, b, true)
    const total = p.totals.total
    const paid = b.amountPaidPaise ?? total
    if (paid > total) throw httpError(400, 'Amount paid is more than the bill total', 'OVERPAYMENT')
    const outstanding = total - paid
    if (outstanding > 0 && !(p.customerId || b.customerMobile))
      throw httpError(400, 'Add the customer (name and mobile) to keep an udhaar balance', 'CUSTOMER_REQUIRED')
    let customerId = p.customerId
    if (!customerId && b.customerMobile) {
      const [c] = await k('customers')
        .insert({ shop_id: sid, mobile: b.customerMobile, name: b.customerName || 'Customer', whatsapp: b.customerWhatsapp })
        .onConflict(['shop_id', 'mobile'])
        .merge(['updated_at'])
        .returning('id')
      customerId = c.id
    }
    const cust = customerId ? await k('customers').where({ shop_id: sid, id: customerId }).first() : null
    if (customerId && !cust) throw httpError(400, 'Customer not found', 'CUSTOMER_NOT_FOUND')
    const [bill] = await k('bills')
      .insert({
        shop_id: sid,
        bill_no: billNo(p.shop.bill_prefix, p.shop.next_bill_seq),
        idempotency_key: b.idempotencyKey,
        customer_id: customerId,
        customer_name: cust?.name ?? b.customerName,
        customer_mobile: cust?.mobile ?? b.customerMobile,
        customer_whatsapp: b.customerWhatsapp ?? cust?.whatsapp,
        pay_mode: outstanding === total ? 'udhaar' : b.payMode,
        inter_state: b.interState,
        branch_id: p.branch,
        token_no: b.tokenNo,
        offer_id: p.offer?.id,
        created_by: req.auth.userId,
        notes: b.notes,
        due_date: outstanding ? b.dueDate : null,
        amount_paid: paid,
        payment_status: outstanding === 0 ? 'paid' : paid > 0 ? 'partial' : 'unpaid',
        subtotal: p.totals.sub,
        discount: p.totals.disc,
        taxable: p.totals.taxable,
        cgst: p.totals.cgst,
        sgst: p.totals.sgst,
        igst: p.totals.igst,
        round_off: p.totals.roundOff,
        total,
        cost: p.totals.cost,
        profit: p.totals.profit,
      })
      .returning('*')
    await k('bill_lines').insert(
      p.lines.map((l, i) => ({
        taxable_paise: p.totals.lineTaxable[i],
        bill_id: bill.id,
        shop_id: sid,
        item_id: l.itemId,
        name: l.name,
        hsn: l.hsn,
        gst_rate: l.gst,
        qty: l.qty,
        price_paise: l.price,
        cost_paise: l.cost,
        discount_paise: l.disc ?? 0,
      })),
    )
    await k('shops').where({ id: sid }).increment('next_bill_seq', 1)
    for (const l of p.lines)
      if (l.itemId)
        await moveStock(k, {
          shopId: sid,
          itemId: l.itemId,
          change: -l.qty,
          reason: 'sale',
          refType: 'bill',
          refId: bill.id,
          userId: req.auth.userId,
          branchId: p.branch,
        })
    if (paid > 0)
      await k('payments').insert({
        shop_id: sid,
        customer_id: customerId,
        bill_id: bill.id,
        amount: paid,
        mode: b.payMode,
        kind: 'bill',
        created_by: req.auth.userId,
      })
    if (outstanding > 0)
      await k('khata_entries').insert({
        shop_id: sid,
        customer_id: customerId,
        amount: outstanding,
        bill_id: bill.id,
        mode: 'bill',
        due_date: b.dueDate,
        note: `Bill ${bill.bill_no}`,
      })
    res.status(201).json({ bill: await hideProfit(req, bill) })
  }),
)

// Money received later against one bill (udhaar). A bill only becomes "paid" through a payment row.
create.post(
  '/bills/:id/payments',
  h(async (req, res) => {
    await must(req, 'record_payment')
    const b = parse(
      z.object({
        amountPaise: paise.refine(v => v > 0, 'Amount must be more than ₹0'),
        mode: z.enum(MODES),
        reference: z.string().max(60).optional(),
      }),
      req.body,
    )
    res.status(201).json(
      await payBill(req.db, {
        shopId: req.auth.shopId!,
        billId: id(req),
        amount: b.amountPaise,
        mode: b.mode,
        userId: req.auth.userId,
        reference: b.reference,
      }),
    )
  }),
)
