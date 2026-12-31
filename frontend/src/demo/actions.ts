// What changes the store: selling, buying, stock, attendance.
import { averageCost } from '../../../backend/src/purchase'
import { ApiError } from '../lib/api'
import { today } from '../lib/money'
import { ctx } from './context'
import { paySupplier, receiveValue } from './more'
import { type Any, bad, db, nid, nowIso, save, sum } from './store'
import { nextNo, price, shopRow } from './views'

export function customerPayment(cid: number, amount: number, mode: string, note = 'Payment received') {
  db.ledger.push({
    id: nid(),
    shop_id: 1,
    customer_id: cid,
    amount: -amount,
    bill_id: null,
    mode,
    note,
    created_at: nowIso(),
    due_date: null,
    payment_id: null,
  })
  let left = amount // pay the oldest unpaid bills first
  for (const b of db.bills.filter(x => x.bill.customer_id === cid && x.bill.status === 'active' && x.bill.payment_status !== 'paid')) {
    if (left <= 0) break
    const pay = Math.min(left, b.bill.total - b.bill.returned - b.bill.amount_paid)
    left -= pay
    b.bill.amount_paid += pay
    b.bill.payment_status = b.bill.amount_paid >= b.bill.total - b.bill.returned ? 'paid' : 'partial'
    b.payments.push({
      id: nid(),
      shop_id: 1,
      customer_id: cid,
      bill_id: b.bill.id,
      amount: pay,
      mode,
      kind: 'udhaar',
      reference: null,
      note: null,
      created_by: 1,
      received_at: nowIso(),
    })
  }
}
export function stockMove(
  it: Any,
  change: number,
  reason: string,
  ref?: number,
  note?: string,
  refType = 'bill',
  value = change * it.cost_paise,
) {
  it.stock += change
  it.updated_at = nowIso()
  db.moves.push({
    id: nid(),
    shop_id: 1,
    item_id: it.id,
    change,
    stock_after: it.stock,
    value,
    reason,
    ref_type: ref ? refType : null,
    ref_id: ref ?? null,
    note: note ?? null,
    created_by: 1,
    created_at: nowIso(),
  })
}
/** Goods coming in at a cost of their own: bought, or taken back from a customer (the server's moveStock). */
export function stockIn(it: Any, qty: number, unit: number, reason: string, ref: number, refType: string) {
  if (!unit || (it.stock < 0 && reason !== 'purchase')) return stockMove(it, qty, reason, ref, undefined, refType)
  if (!it.cost_paise && it.stock > 0) {
    stockMove(it, 0, 'revalue', undefined, 'Cost price now known', undefined, it.stock * unit)
    it.cost_paise = unit
  }
  const was = it.stock * it.cost_paise
  it.cost_paise = averageCost(it.stock, it.cost_paise, qty, unit)
  stockMove(it, qty, reason, ref, undefined, refType, (it.stock + qty) * it.cost_paise - was)
}

export function createBill(body: Any) {
  const p = price(body),
    x = p.totals
  if (!shopRow().allow_negative_stock && p.lines.some(l => l.it && l.it.stock < l.qty))
    throw new ApiError(409, `Not enough stock for ${p.lines.find(l => l.it && l.it.stock < l.qty)!.name}`, 'OUT_OF_STOCK')
  const paid = Math.min(body.amountPaidPaise ?? x.total, x.total),
    due = x.total - paid
  let cust = body.customerId
    ? db.customers.find(c => c.id === body.customerId)
    : db.customers.find(c => body.customerMobile && c.mobile === body.customerMobile)
  if (!cust && (body.customerName || body.customerMobile)) {
    cust = {
      id: nid(),
      shop_id: 1,
      name: body.customerName || body.customerMobile,
      mobile: body.customerMobile ?? '',
      whatsapp: null,
      email: null,
      address: null,
      birthday: null,
      anniversary: null,
      loyalty_points: 0,
      udhaar_reminders: true,
      whatsapp_opt_in: false,
      created_at: nowIso(),
      updated_at: nowIso(),
    }
    db.customers.push(cust)
  }
  if (due > 0 && !cust) throw bad('Udhaar needs a customer. Enter a name and mobile number.', 'customerMobile')
  const id = nid(),
    no = nextNo()
  const bill = {
    id,
    shop_id: 1,
    bill_no: no,
    customer_id: cust?.id ?? null,
    customer_name: cust?.name ?? null,
    customer_mobile: cust?.mobile ?? null,
    pay_mode: body.payMode ?? 'cash',
    status: 'active',
    inter_state: !!body.interState,
    token_no: null,
    offer_id: p.offerId,
    subtotal: x.sub,
    discount: x.disc,
    taxable: x.taxable,
    cgst: x.cgst,
    sgst: x.sgst,
    igst: x.igst,
    round_off: x.roundOff,
    total: x.total,
    cost: x.cost,
    profit: x.profit,
    created_by: 1,
    cancel_reason: null,
    cancelled_at: null,
    created_at: nowIso(),
    updated_at: nowIso(),
    idempotency_key: body.idempotencyKey,
    customer_whatsapp: null,
    amount_paid: paid,
    returned: 0,
    payment_status: due === 0 ? 'paid' : paid > 0 ? 'partial' : 'unpaid',
    due_date: body.dueDate ?? null,
    notes: body.notes ?? null,
  }
  const lines = p.lines.map((l, i) => ({
    id: id * 100 + i,
    bill_id: id,
    item_id: l.itemId,
    name: l.name,
    hsn: l.hsn,
    gst_rate: l.gst,
    qty: l.qty,
    price_paise: l.price,
    cost_paise: l.cost,
    returned_qty: 0,
    shop_id: 1,
    discount_paise: l.disc,
    taxable_paise: x.lineTaxable[i],
  }))
  const payments =
    paid > 0
      ? [
          {
            id: nid(),
            shop_id: 1,
            customer_id: cust?.id ?? null,
            bill_id: id,
            amount: paid,
            mode: bill.pay_mode,
            kind: 'bill',
            reference: null,
            note: null,
            created_by: 1,
            received_at: nowIso(),
          },
        ]
      : []
  db.bills.push({ bill, lines, payments })
  p.lines.forEach(l => l.it && stockMove(l.it, -l.qty, 'sale', id))
  if (due > 0 && cust)
    db.ledger.push({
      id: nid(),
      shop_id: 1,
      customer_id: cust.id,
      amount: due,
      bill_id: id,
      mode: 'bill',
      note: `Bill ${no}`,
      created_at: nowIso(),
      due_date: bill.due_date,
      payment_id: null,
    })
  save()
  return { bill, lines }
}

export function itemFrom(b: Any, old?: Any): Any {
  if (!b.name?.trim()) throw bad('Enter the product name', 'name')
  if (!(b.pricePaise > 0)) throw bad('Selling price must be more than ₹0', 'pricePaise')
  return {
    ...(old ?? {
      id: nid(),
      shop_id: 1,
      photo_url: null,
      active: true,
      created_at: nowIso(),
      qr_code: Array.from({ length: 12 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join(''),
      stock: 0,
    }),
    name: b.name.trim(),
    category: b.category ?? null,
    brand: b.brand ?? null,
    barcode: b.barcode ?? null,
    hsn: b.hsn ?? null,
    size: b.size ?? null,
    color: b.color ?? null,
    gst_rate: b.gstRate ?? 0,
    cost_paise: b.costPaise ?? 0,
    mrp_paise: b.mrpPaise ?? b.pricePaise,
    price_paise: b.pricePaise,
    low_stock_at: b.lowStockAt ?? 5,
    supplier_id: b.supplierId ?? null,
    sku: b.sku ?? null,
    product_code: b.productCode ?? null,
    description: b.description ?? null,
    updated_at: nowIso(),
  }
}

// ---- CSV import: same answers as the server's /items/import, with the demo's simpler checks ----
export function importItems(body: Any) {
  const seen = new Set<string>(),
    summary = { total: body.rows.length, new: 0, update: 0, duplicate: 0, error: 0, created: 0, updated: 0 },
    results: Any[] = []
  ;(body.rows as Any[]).forEach((r, i) => {
    const row = i + 1,
      keys = [r.sku && 's:' + String(r.sku).toLowerCase(), r.barcode && 'b:' + r.barcode].filter(Boolean) as string[]
    const errors = [
      !r.name?.trim() && 'name: Enter the product name',
      !(Number.isInteger(r.pricePaise) && r.pricePaise > 0) && 'pricePaise: must be a number',
      ...['costPaise', 'mrpPaise', 'initialStock', 'lowStockAt'].map(
        k => r[k] !== undefined && !(Number.isInteger(r[k]) && r[k] >= 0) && `${k}: must be a number`,
      ),
      r.gstRate !== undefined && ![0, 3, 5, 12, 18, 28, 40].includes(r.gstRate) && 'gstRate: not a GST rate',
      keys.some(k => seen.has(k)) && 'Same SKU or barcode appears twice in this file',
    ].filter(Boolean)
    if (errors.length) {
      summary.error++
      results.push({ row, status: 'error', name: r.name, errors })
      return
    }
    keys.forEach(k => seen.add(k))
    const old = db.items.find(
      x => x.active && ((r.sku && x.sku?.toLowerCase() === String(r.sku).toLowerCase()) || (r.barcode && x.barcode === r.barcode)),
    )
    const status = !old ? 'new' : body.onDuplicate === 'update' ? 'update' : 'duplicate'
    summary[status]++
    results.push({ row, status, name: r.name })
    if (!body.commit || status === 'duplicate') return
    let sup = r.supplierName ? db.suppliers.find(x => x.name.toLowerCase() === r.supplierName.toLowerCase()) : undefined
    if (r.supplierName && !sup) {
      sup = { id: nid(), shop_id: 1, name: r.supplierName, mobile: null, address: null, created_at: nowIso() }
      db.suppliers.push(sup)
    }
    const it = itemFrom(
      {
        ...(old && Object.fromEntries(Object.entries(old).map(([c, v]) => [c.replace(/_(\w)/g, (_, x) => x.toUpperCase()), v]))),
        ...r,
        ...(sup && { supplierId: sup.id }),
      },
      old,
    )
    if (old) {
      Object.assign(old, it)
      summary.updated++
    } else {
      db.items.push(it)
      if (r.initialStock > 0) stockMove(it, r.initialStock, 'import')
      summary.created++
    }
  })
  return { summary, results: body.commit ? results.filter(r => r.status === 'error' || r.status === 'duplicate') : results }
}

// ---- purchase orders ----
export const OPEN = ['draft', 'ordered', 'partial']
export function makeOrder(b: Any) {
  const id = nid(),
    lines = (b.lines as Any[]).map(l => {
      const it = db.items.find(i => i.id === l.itemId)
      if (!it) throw bad('Some products were not found')
      return { id: nid(), itemId: l.itemId, name: it.name, qty: l.qty, received: 0, returned: 0, cost: l.costPaise, gst: l.gstRate ?? 0 }
    })
  const p = {
    id,
    shop_id: 1,
    supplier_id: b.supplierId ?? null,
    status: b.status ?? 'ordered',
    bill_date: b.billDate,
    total: sum(lines, l => l.qty * l.cost),
    paid: 0,
    gst_type: b.gstType ?? 'none',
    inter_state: !!b.interState,
    received_total: 0,
    returned: 0,
    got: [] as Any[],
    po_no: `PO-${String(id).padStart(5, '0')}`,
    created_at: nowIso(),
    lines,
    receipts: [] as string[],
  }
  db.purchases.push(p)
  return p
}
export function receive(p: Any, b: Any) {
  if (p.receipts.includes(b.idempotencyKey)) return { purchase: p, duplicate: true }
  if (!OPEN.includes(p.status))
    throw new ApiError(409, p.status === 'received' ? 'This order is already fully received' : 'This order is cancelled', 'BAD_STATUS')
  const got = (b.lines as Any[]).map(r => {
    const l = p.lines.find((x: Any) => x.id === r.lineId)
    if (!l) throw bad('Line does not belong to this order')
    if (l.received + r.qty > l.qty) throw new ApiError(409, `${l.name}: only ${l.qty - l.received} left to receive`, 'OVER_RECEIVE')
    return { l, qty: r.qty }
  })
  for (const { l, qty, m } of receiveValue(ctx(), p, got, b.receivedOn ?? today())) {
    l.received += qty
    const it = db.items.find(i => i.id === l.itemId)
    if (!it) continue
    stockIn(it, qty, m.unit, 'purchase', p.id, 'purchase')
  }
  p.receipts.push(b.idempotencyKey)
  p.status = p.lines.every((l: Any) => l.received >= l.qty) ? 'received' : 'partial'
  if (b.paidPaise > 0) {
    paySupplier(ctx(), p.supplier_id, p.id, { amountPaise: b.paidPaise, mode: b.mode, paidOn: b.receivedOn })
    p.paid += b.paidPaise
  }
  return { purchase: p }
}

// ---- attendance ----
export function markDay(day: string, marks: Any[]) {
  if (day > today()) throw bad('This day has not come yet')
  for (const m of marks) {
    const was = db.attendance.find(x => x.employee_id === m.employeeId && x.day === day),
      works = ['present', 'half_day'].includes(m.status)
    const row = {
      status: m.status,
      in_time: works ? (m.inTime === undefined ? (was?.in_time ?? null) : m.inTime) : null,
      out_time: works ? (m.outTime === undefined ? (was?.out_time ?? null) : m.outTime) : null,
    }
    if (was && (was.status !== row.status || was.in_time !== row.in_time || was.out_time !== row.out_time))
      db.attLog.push({
        employee_id: m.employeeId,
        day,
        from: { status: was.status, in: was.in_time, out: was.out_time },
        to: { status: row.status, in: row.in_time, out: row.out_time },
        by: 'Demo Owner',
        at: nowIso(),
      })
    if (was) Object.assign(was, row)
    else db.attendance.push({ employee_id: m.employeeId, day, ...row })
  }
  return { ok: true }
}
