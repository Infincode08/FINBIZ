import type { Knex } from 'knex'
import { httpError } from './util'

export type PayMode = 'cash' | 'upi' | 'card' | 'bank' | 'other'

/** Records money received against one bill: payment row, khata credit, and the bill's paid amount/status. Never exceeds what is owed. */
export async function payBill(
  k: Knex,
  o: {
    shopId: number
    billId: number
    amount: number
    mode: PayMode
    userId?: number
    reference?: string
    kind?: 'bill' | 'khata' | 'writeoff'
    note?: string
  },
) {
  const b = await k('bills').where({ id: o.billId, shop_id: o.shopId }).forUpdate().first()
  if (!b) throw httpError(404, 'Bill not found', 'NOT_FOUND')
  if (b.status !== 'active') throw httpError(409, 'This bill is cancelled', 'BILL_CANCELLED')
  const owed = b.total - b.returned - b.amount_paid
  if (o.amount <= 0) throw httpError(400, 'Amount must be more than ₹0')
  if (o.amount > owed) throw httpError(409, `Only ₹${owed / 100} is pending on this bill`, 'OVERPAYMENT', { owed })
  const [p] = await k('payments')
    .insert({
      shop_id: o.shopId,
      customer_id: b.customer_id,
      bill_id: b.id,
      amount: o.amount,
      mode: o.mode,
      kind: o.kind ?? 'khata',
      reference: o.reference,
      note: o.note,
      created_by: o.userId,
    })
    .returning('id')
  const paid = b.amount_paid + o.amount
  await k('bills')
    .where({ id: b.id })
    .update({ amount_paid: paid, payment_status: paid >= b.total - b.returned ? 'paid' : 'partial', updated_at: k.fn.now() })
  if (b.customer_id && o.kind !== 'bill')
    await k('khata_entries').insert({
      shop_id: o.shopId,
      customer_id: b.customer_id,
      amount: -o.amount,
      bill_id: b.id,
      mode: o.mode,
      payment_id: p.id,
      note: o.note ?? `Payment for ${b.bill_no}`,
    })
  return { paymentId: p.id as number, paid, owed: owed - o.amount }
}

/** Customer pays an amount: it clears their oldest unpaid bills first. Anything extra is kept as an advance (negative balance). */
export async function payCustomer(
  k: Knex,
  o: {
    shopId: number
    customerId: number
    amount: number
    mode: PayMode
    userId?: number
    reference?: string
    kind?: 'khata' | 'writeoff'
    note?: string
  },
) {
  if (o.amount <= 0) throw httpError(400, 'Amount must be more than ₹0')
  const open = await k('bills')
    .where({ shop_id: o.shopId, customer_id: o.customerId, status: 'active' })
    .whereRaw('total - returned > amount_paid')
    .orderBy('created_at')
    .orderBy('id')
    .forUpdate()
  let left = o.amount
  const applied: { billId: number; amount: number }[] = []
  for (const b of open) {
    if (left <= 0) break
    const part = Math.min(left, b.total - b.returned - b.amount_paid)
    await payBill(k, { ...o, billId: b.id, amount: part })
    applied.push({ billId: b.id, amount: part })
    left -= part
  }
  if (left > 0) {
    const [p] = await k('payments')
      .insert({
        shop_id: o.shopId,
        customer_id: o.customerId,
        amount: left,
        mode: o.mode,
        kind: 'khata',
        reference: o.reference,
        note: 'Advance',
        created_by: o.userId,
      })
      .returning('id')
    await k('khata_entries').insert({
      shop_id: o.shopId,
      customer_id: o.customerId,
      amount: -left,
      mode: o.mode,
      payment_id: p.id,
      note: 'Advance payment',
    })
  }
  return { applied, advance: left }
}
