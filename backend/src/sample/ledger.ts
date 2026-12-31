import { randomUUID } from 'node:crypto'
import { billNo, calcTotals, type GstMode, type Line } from '../bill'
import { headKind } from '../heads'
import { offerDiscount, type Offer } from '../offers'
import { averageCost, lineMath, splitGst } from '../purchase'
import { returnMath } from '../returns'
import { newQrCode } from '../stock'

export type Row = Record<string, any>
export type Shop = {
  id: number
  gst_mode: GstMode
  prices_include_gst: boolean
  bill_prefix: string
  next_bill_seq: number
  next_note_seq: number
}
export type Start = {
  shop: Shop
  userId: number
  /** The next free id of a table. */
  id: (table: string) => number
  /** Expense heads the shop already has: lower-case name → id. */
  heads: Map<string, number>
}
type Pay = 'cash' | 'upi' | 'card' | 'bank'

/**
 * A shop's records in memory, written the way the routes write them (same arithmetic, same rows), so months of trade can be saved in
 * a few inserts instead of thousands of requests. test/sample.test.ts holds the result against the app's own reports.
 */
export class Ledger {
  readonly rows: Record<string, Row[]> = {}
  private readonly paid = new Map<number, Pay>()
  billSeq: number
  noteSeq: number
  constructor(readonly s: Start) {
    this.billSeq = s.shop.next_bill_seq
    this.noteSeq = s.shop.next_note_seq
  }

  of = (table: string) => (this.rows[table] ??= [])
  add(table: string, row: Row): Row {
    const r = { id: this.s.id(table), shop_id: this.s.shop.id, ...row }
    this.of(table).push(r)
    return r
  }
  private by = () => ({ created_by: this.s.userId })

  // ---- stock ----
  item(row: Row, stock: number, at: Date) {
    const it = this.add('items', { ...row, stock: 0, qr_code: newQrCode(), created_at: at, updated_at: at })
    this.move(it, stock, 'initial', { at })
    return it
  }
  /** Pieces on the shelf of a branch; the main shop (null) holds whatever the branches do not. */
  held(item: Row, branch: number | null = null): number {
    const at = this.of('branch_stock').filter(b => b.item_id === item.id)
    return branch ? (at.find(b => b.branch_id === branch)?.qty ?? 0) : item.stock - at.reduce((s, b) => s + b.qty, 0)
  }
  move(
    it: Row,
    change: number,
    reason: string,
    o: { at: Date; day?: string; unit?: number; ref?: [string, number]; branch?: number | null; note?: string },
  ) {
    const was = it.stock * it.cost_paise
    if (o.unit !== undefined) it.cost_paise = averageCost(it.stock, it.cost_paise, change, o.unit)
    it.stock += change
    it.updated_at = o.at
    if (o.branch) {
      const b =
        this.of('branch_stock').find(x => x.item_id === it.id && x.branch_id === o.branch) ??
        this.add('branch_stock', { branch_id: o.branch, item_id: it.id, qty: 0 })
      b.qty += change
    }
    this.add('stock_movements', {
      item_id: it.id,
      change,
      stock_after: it.stock,
      value: it.stock * it.cost_paise - was,
      reason,
      ref_type: o.ref?.[0] ?? null,
      ref_id: o.ref?.[1] ?? null,
      note: o.note ?? null,
      branch_id: o.branch ?? null,
      day: o.day ?? null,
      created_at: o.at,
      ...this.by(),
    })
  }

  // ---- selling ----
  bill(o: {
    at: Date
    lines: ({ item: Row; qty: number; disc?: number } | { name: string; qty: number; price: number; gst: number })[]
    mode: Pay
    customer?: Row | null
    /** Paid now; the rest is udhaar. Left out: all of it. */
    paid?: number
    due?: string
    offer?: Row
    interState?: boolean
    branch?: number | null
    notes?: string
  }) {
    const lines: (Line & { category?: string })[] = o.lines.map(l =>
      'item' in l
        ? {
            itemId: l.item.id,
            name: l.item.name,
            hsn: l.item.hsn,
            gst: l.item.gst_rate,
            qty: l.qty,
            price: l.item.price_paise,
            cost: l.item.cost_paise,
            category: l.item.category,
            disc: l.disc,
          }
        : { name: l.name, gst: l.gst, qty: l.qty, price: l.price, cost: 0 },
    )
    const off = o.offer ? offerDiscount(o.offer as Offer, lines, o.at) : { discount: 0 }
    const { gst_mode, prices_include_gst, bill_prefix } = this.s.shop,
      t = calcTotals(lines, 'discount' in off ? off.discount : 0, gst_mode, prices_include_gst, o.interState)
    const paid = Math.min(o.paid ?? t.total, t.total),
      owed = t.total - paid
    const b = this.add('bills', {
      bill_no: billNo(bill_prefix, this.billSeq++, o.at),
      idempotency_key: randomUUID(),
      customer_id: o.customer?.id ?? null,
      customer_name: o.customer?.name ?? null,
      customer_mobile: o.customer?.mobile ?? null,
      pay_mode: owed === t.total ? 'udhaar' : o.mode,
      status: 'active',
      inter_state: o.interState ?? false,
      branch_id: o.branch ?? null,
      offer_id: o.offer?.id ?? null,
      notes: o.notes ?? 'Sample bill',
      due_date: owed ? (o.due ?? null) : null,
      amount_paid: paid,
      payment_status: owed === 0 ? 'paid' : paid > 0 ? 'partial' : 'unpaid',
      subtotal: t.sub,
      discount: t.disc,
      taxable: t.taxable,
      cgst: t.cgst,
      sgst: t.sgst,
      igst: t.igst,
      round_off: t.roundOff,
      total: t.total,
      returned: 0,
      cost: t.cost,
      profit: t.profit,
      cancel_reason: null,
      cancelled_at: null,
      created_at: o.at,
      updated_at: o.at,
      ...this.by(),
    })
    const saved = lines.map((l, i) =>
      this.add('bill_lines', {
        bill_id: b.id,
        item_id: l.itemId ?? null,
        name: l.name,
        hsn: l.hsn ?? null,
        gst_rate: l.gst,
        qty: l.qty,
        price_paise: l.price,
        cost_paise: l.cost,
        discount_paise: l.disc ?? 0,
        taxable_paise: t.lineTaxable[i],
        returned_qty: 0,
      }),
    )
    for (const l of o.lines) if ('item' in l) this.move(l.item, -l.qty, 'sale', { at: o.at, ref: ['bill', b.id], branch: o.branch })
    if (paid > 0) this.payment(b, paid, o.mode, 'bill', o.at)
    if (owed > 0) this.khata(b, owed, `Bill ${b.bill_no}`, o.at, { due_date: o.due ?? null })
    return { bill: b, lines: saved }
  }
  private payment(bill: Row, amount: number, mode: Pay, kind: string, at: Date, note: string | null = null) {
    if (kind === 'bill') this.paid.set(bill.id, mode)
    return this.add('payments', {
      customer_id: bill.customer_id,
      bill_id: bill.id,
      amount,
      mode,
      kind,
      note,
      received_at: at,
      ...this.by(),
    })
  }
  private khata(bill: Row, amount: number, note: string, at: Date, more: Row = {}) {
    if (bill.customer_id)
      this.add('khata_entries', {
        customer_id: bill.customer_id,
        amount,
        bill_id: bill.id,
        mode: 'bill',
        note,
        due_date: null,
        payment_id: null,
        created_at: at,
        updated_at: at,
        ...more,
      })
  }
  owedBy = (customer: Row): number =>
    this.of('khata_entries')
      .filter(e => e.customer_id === customer.id)
      .reduce((s, e) => s + e.amount, 0)
  /** A customer clears their oldest unpaid bills first. */
  collect(customer: Row, amount: number, mode: Pay, at: Date) {
    for (const b of this.of('bills').filter(x => x.customer_id === customer.id && x.status === 'active')) {
      const part = Math.min(amount, b.total - b.returned - b.amount_paid)
      if (part <= 0) continue
      const p = this.payment(b, part, mode, 'khata', at)
      b.amount_paid += part
      b.payment_status = b.amount_paid >= b.total - b.returned ? 'paid' : 'partial'
      b.updated_at = at
      this.khata(b, -part, `Payment for ${b.bill_no}`, at, { mode, payment_id: p.id })
      amount -= part
    }
  }
  takeBack(
    { bill: b, lines }: { bill: Row; lines: Row[] },
    back: { line: Row; qty: number }[],
    items: Row[],
    reason: string,
    mode: Pay,
    at: Date,
  ) {
    const r = returnMath(b as Parameters<typeof returnMath>[0], lines as Parameters<typeof returnMath>[1], back.map(x => ({ lineId: x.line.id, qty: x.qty }))) // prettier-ignore
    const note = this.add('bill_returns', {
      bill_id: b.id,
      customer_id: b.customer_id,
      note_no: billNo('CN/', this.noteSeq++, at),
      reason,
      branch_id: b.branch_id,
      taxable: r.taxable,
      cgst: r.cgst,
      sgst: r.sgst,
      igst: r.igst,
      round_off: r.roundOff,
      total: r.total,
      cost: r.cost,
      off_udhaar: r.offUdhaar,
      refund: r.refund,
      mode: r.refund ? mode : null,
      created_at: at,
      ...this.by(),
    })
    for (const x of r.lines) {
      const l = x.line as unknown as Row
      this.add('bill_return_lines', {
        return_id: note.id,
        bill_line_id: l.id,
        item_id: l.item_id,
        name: l.name,
        hsn: l.hsn,
        gst_rate: l.gst_rate,
        qty: x.qty,
        taxable_paise: x.taxable,
        tax_paise: x.tax,
        cost_paise: l.cost_paise,
        restocked: true,
      })
      l.returned_qty += x.qty
      const it = items.find(i => i.id === l.item_id)
      if (it) this.move(it, x.qty, 'sale_return', { at, unit: l.cost_paise || undefined, ref: ['return', note.id], branch: b.branch_id })
    }
    b.returned += r.total
    b.amount_paid -= r.refund
    b.payment_status = b.amount_paid >= b.total - b.returned ? 'paid' : b.amount_paid > 0 ? 'partial' : 'unpaid'
    b.updated_at = at
    if (r.offUdhaar) this.khata(b, -r.offUdhaar, `Return on ${b.bill_no}`, at)
    if (r.refund) this.payment(b, -r.refund, mode, 'refund', at, `Refund: ${note.note_no}`)
  }
  cancel({ bill: b, lines }: { bill: Row; lines: Row[] }, items: Row[], reason: string, at: Date) {
    Object.assign(b, { status: 'cancelled', cancel_reason: reason, cancelled_at: at })
    for (const l of lines) {
      const it = items.find(i => i.id === l.item_id)
      if (it) this.move(it, l.qty, 'sale_cancel', { at, unit: l.cost_paise || undefined, ref: ['bill', b.id], branch: b.branch_id })
    }
    if (b.total > b.amount_paid) this.khata(b, b.amount_paid - b.total, `Bill ${b.bill_no} cancelled`, at)
    if (b.amount_paid) this.payment(b, -b.amount_paid, this.paid.get(b.id)!, 'refund', at, `Refund: ${b.bill_no} cancelled`)
  }

  // ---- buying ----
  order(supplier: Row, lines: { item: Row; qty: number; cost: number }[], day: string, at: Date, status = 'ordered') {
    const p = this.add('purchases', {
      supplier_id: supplier.id,
      bill_date: day,
      status,
      gst_type: 'extra',
      inter_state: false,
      branch_id: null,
      notes: 'Sample order',
      total: 0,
      paid: 0,
      received_total: 0,
      returned: 0,
      created_at: at,
      updated_at: at,
      ...this.by(),
    })
    p.po_no = `PO-${String(p.id).padStart(5, '0')}`
    const saved = lines.map(l =>
      this.add('purchase_lines', {
        purchase_id: p.id,
        item_id: l.item.id,
        name: l.item.name,
        qty: l.qty,
        cost_paise: l.cost,
        gst_rate: l.item.gst_rate,
        received_qty: 0,
        returned_qty: 0,
      }),
    )
    p.total = saved.reduce((s, l) => s + lineMath(l.qty, l.cost_paise, l.gst_rate, 'extra', false).total, 0)
    return { order: p, lines: saved }
  }
  private claims = () => this.s.shop.gst_mode === 'regular'
  receive({ order: p, lines }: { order: Row; lines: Row[] }, share: number, items: Row[], day: string, at: Date) {
    let taxable = 0,
      tax = 0
    const got = lines.map(l => ({ l, qty: Math.ceil(l.qty * share) }))
    for (const { l, qty } of got) {
      const m = lineMath(qty, l.cost_paise, l.gst_rate, 'extra', this.claims())
      l.received_qty += qty
      taxable += m.taxable
      tax += m.tax
      this.move(
        items.find(i => i.id === l.item_id)!,
        qty,
        'purchase',
        { at, day, unit: m.unit, ref: ['purchase', p.id] },
      )
    }
    this.add('purchase_receipts', {
      purchase_id: p.id,
      idempotency_key: randomUUID(),
      lines: JSON.stringify(got.map(x => ({ lineId: x.l.id, qty: x.qty }))),
      received_on: day,
      taxable,
      ...splitGst(tax, false),
      total: taxable + tax,
      itc: this.claims(),
      branch_id: null,
      created_at: at,
      ...this.by(),
    })
    p.received_total += taxable + tax
    p.status = lines.every(l => l.received_qty >= l.qty) ? 'received' : 'partial'
    p.total =
      p.received_total + lines.reduce((s, l) => s + lineMath(l.qty - l.received_qty, l.cost_paise, l.gst_rate, 'extra', false).total, 0)
    p.updated_at = at
  }
  /** Pays the oldest unpaid orders of a supplier. */
  paySupplier(supplier: Row, amount: number, day: string, at: Date, reference: string) {
    for (const p of this.of('purchases').filter(x => x.supplier_id === supplier.id)) {
      const part = Math.min(amount, p.received_total - p.returned - p.paid)
      if (part <= 0) continue
      this.add('supplier_payments', {
        supplier_id: supplier.id,
        purchase_id: p.id,
        amount: part,
        mode: 'bank',
        paid_on: day,
        reference,
        note: null,
        branch_id: null,
        created_at: at,
        ...this.by(),
      })
      p.paid += part
      amount -= part
    }
  }
  owedTo = (supplier: Row): number =>
    this.of('purchases')
      .filter(p => p.supplier_id === supplier.id)
      .reduce((s, p) => s + p.received_total - p.returned - p.paid, 0)
  sendBack({ order: p, lines }: { order: Row; lines: Row[] }, qty: number, items: Row[], note: string, day: string, at: Date) {
    const l = lines[0],
      m = lineMath(qty, l.cost_paise, l.gst_rate, 'extra', this.claims())
    l.returned_qty += qty
    this.move(
      items.find(i => i.id === l.item_id)!,
      -qty,
      'purchase_return',
      { at, day, note, ref: ['purchase', p.id] },
    )
    this.add('purchase_returns', {
      purchase_id: p.id,
      supplier_id: p.supplier_id,
      day,
      note,
      lines: JSON.stringify([{ lineId: l.id, itemId: l.item_id, name: l.name, qty, taxable: m.taxable, tax: m.tax }]),
      taxable: m.taxable,
      ...splitGst(m.tax, false),
      total: m.taxable + m.tax,
      itc: this.claims(),
      branch_id: null,
      created_at: at,
      ...this.by(),
    })
    p.returned += m.taxable + m.tax
  }

  // ---- spending ----
  private head(name: string) {
    const key = name.toLowerCase()
    if (!this.s.heads.has(key)) this.s.heads.set(key, this.add('expense_categories', { name, kind: headKind(name) }).id)
    return this.s.heads.get(key)
  }
  expense(title: string, head: string, amount: number, mode: string, day: string, at: Date, more: Row = {}) {
    return this.add('expenses', {
      category: 'custom',
      category_id: this.head(head),
      title,
      amount,
      mode,
      spent_on: day,
      notes: 'Sample data',
      salary_payment_id: null,
      branch_id: null,
      created_at: at,
      updated_at: at,
      ...this.by(),
      ...more,
    })
  }
  salary(employee: Row, amount: number, period: string, day: string, at: Date) {
    const p = this.add('salary_payments', {
      employee_id: employee.id,
      amount,
      period,
      paid_on: day,
      mode: 'bank',
      created_at: at,
      ...this.by(),
    })
    this.expense(`Salary: ${employee.name} (${period})`, 'Salary', amount, 'bank', day, at, { category: 'salary', salary_payment_id: p.id })
  }
}
