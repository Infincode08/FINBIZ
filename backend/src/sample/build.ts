import type { Opening } from '../books'
import { addDays, addMonths, daysBetween } from '../days'
import { localDate } from '../util'
import { BRANCH, CUSTOMERS, LIMITS, MONTHLY, PLAN, PRODUCTS, STAFF, SUPPLIERS } from './data'
import { Ledger, type Row, type Start } from './ledger'

const rupees = (n: number) => Math.round(n * 100)
/** Seeded, so the same day always gives the same shop. */
function dice(seed: number) {
  const next = () => {
    seed = (seed * 48271) % 2147483647
    return seed / 2147483647
  }
  return { next, upTo: (n: number) => Math.floor(next() * n), chance: (p: number) => next() < p }
}
/** The moment a clock in this time zone shows this time. */
export function moment(day: string, hour: number, minute: number, tz: string) {
  const utc = Date.parse(`${day}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00Z`)
  const shown = new Date(utc).toLocaleString('sv-SE', { timeZone: tz }).replace(' ', 'T') + 'Z'
  return new Date(utc - (Date.parse(shown) - utc))
}

export type Plan = Start & {
  now: Date
  tz: string
  /** First day of the shop's own accounts, when it has already started them. */
  booksFrom: string | null
  /** Mobiles, barcodes, SKUs and coupon codes this shop already uses (upper case). */
  taken: Set<string>
}

/** Four to five months of trade up to now, touching every feature: rows per table, ready to insert. Changes nothing by itself. */
export function buildSample(plan: Plan) {
  const { tz, now, taken } = plan,
    L = new Ledger(plan),
    d = dice(20261),
    today = localDate(tz, now),
    month = today.slice(0, 7),
    first = `${addMonths(month, -4)}-01`,
    booksFrom = plan.booksFrom ?? `${addMonths(month, -3)}-01`
  /** A time of a day, never later than now. */
  const time = (day: string, hour: number, minute = 0) => {
    const t = moment(day, hour, minute, tz)
    return t > now ? now : t
  }
  const unlessTaken = (code: string) => (taken.has(code) ? null : code)

  // ---- the shop as it stands on the first morning ----
  const start = time(first, 8),
    dated = { created_at: start, updated_at: start }
  const suppliers = SUPPLIERS.map(s => L.add('suppliers', { ...s, ...dated }))
  const items = PRODUCTS.map((p, i) => {
    const n = String(i + 1).padStart(3, '0')
    return L.item(
      {
        name: p.name,
        category: p.cat,
        brand: 'Sample',
        cost_paise: rupees(p.cost),
        price_paise: rupees(p.price),
        mrp_paise: rupees(p.mrp ?? p.price),
        gst_rate: p.gst,
        hsn: p.hsn,
        low_stock_at: p.low,
        supplier_id: suppliers[p.from].id,
        sku: unlessTaken(`SAMPLE-${n}`),
        barcode: unlessTaken(`2000000000${n}`),
      },
      p.fill,
      start,
    )
  })
  let mobile = 9000000200
  const customers = CUSTOMERS.map(c => {
    do mobile++
    while (taken.has(String(mobile)))
    return L.add('customers', { ...c, mobile: String(mobile), ...dated })
  })
  const staff = STAFF.map(s =>
    L.add('employees', {
      name: s.name,
      role: s.role,
      salary_paise: rupees(s.salary),
      salary_type: 'monthly',
      joining_date: first,
      status: 'active',
      notes: 'Sample data',
      ...dated,
    }),
  )
  L.add('holidays', { day: `${addMonths(month, -1)}-15`, name: 'Festival holiday (sample)' })
  const offer = (name: string, code: string, type: string, value: number, more: Row = {}) =>
    L.add('offers', {
      name: `${name} (sample)`,
      code: unlessTaken(code),
      type,
      value,
      min_bill_paise: 0,
      max_discount_paise: null,
      applies_to: 'all',
      segment: 'all',
      active: true,
      ...dated,
      ...more,
    })
  const festival = offer('Festival 10% off', 'FEST10', 'pct', 10, { min_bill_paise: rupees(500), max_discount_paise: rupees(150) })
  offer('Flat ₹50 off', 'FLAT50', 'flat', 50, { min_bill_paise: rupees(1000) })
  offer('Monsoon 5% off', 'RAIN5', 'pct', 5, { active: false })
  let branch: Row | null = null

  // ---- one basket ----
  const picks = PRODUCTS.flatMap((p, i) => Array<number>(Math.round(p.sells * 4)).fill(i))
  const basket = (size: number, at: number | null = null) => {
    const picked = new Map<number, number>()
    for (let i = 0; i < size; i++) {
      const n = picks[d.upTo(picks.length)],
        left = L.held(items[n], at) - (picked.get(n) ?? 0),
        qty = Math.min(1 + d.upTo(PRODUCTS[n].price < 50 ? 8 : 4), left)
      if (qty > 0) picked.set(n, (picked.get(n) ?? 0) + qty)
    }
    return [...picked].map(([n, qty]) => ({ item: items[n], qty }))
  }
  const order = (from: number, day: string, at: Date, want: (i: number) => number, rise = 1) => {
    const lines = PRODUCTS.flatMap((p, i) =>
      p.from === from && p.cost && want(i) > 0 ? [{ item: items[i], qty: want(i), cost: Math.round(rupees(p.cost) * rise) }] : [],
    )
    return lines.length ? L.order(suppliers[from], lines, day, at) : null
  }
  const adjust = (day: string, kind: string, amount: number, note: string, more: Row = {}) => {
    const to = L.s.shop.gst_mode
    if (day < booksFrom || (kind === 'gst_paid' && to === 'none')) return
    L.add('adjustments', {
      kind,
      day,
      amount: rupees(amount),
      account: kind === 'gst_paid' && to === 'composition' ? '6400' : null,
      mode: 'bank',
      months: null,
      note: `${note} (sample)`,
      created_at: time(day, 9),
      created_by: plan.userId,
      ...more,
    })
  }

  // ---- day by day ----
  const last = daysBetween(first, today)
  for (let n = 0; n <= last; n++) {
    const day = addDays(first, n),
      ago = last - n,
      date = Number(day.slice(8)),
      weekday = new Date(`${day}T00:00:00Z`).getUTCDay(),
      morning = time(day, 9),
      evening = time(day, 20, 30)

    for (const m of MONTHLY)
      if (date === m.on) L.expense(m.title, m.head, rupees(m.amount + (m.head === 'Electricity' ? d.upTo(600) : 0)), m.mode, day, morning)
    if (date === 2 && n > 27)
      for (const [i, s] of STAFF.entries())
        if (i < 3 || ago > 40)
          L.salary(staff[i], rupees(i === 2 ? s.salary - 1500 : s.salary), addMonths(day.slice(0, 7), -1), day, morning)
    if (date === 20) {
      adjust(day, 'to_bank', 40000, 'Cash put into the bank', { mode: null })
      adjust(day, 'gst_paid', 3500, 'GST for last month')
      adjust(day, 'drawings', 8000, 'For home')
      adjust(day, 'loan_repay', 5000, 'Shop loan instalment')
    }
    if (day === `${addMonths(month, -3)}-10`) adjust(day, 'asset', 36000, 'Display freezer', { months: 60 })

    // Goods come in every five days, one supplier after the other; half is paid at once and the rest with the next order.
    if (n % 5 === 3 && ago > 3) {
      const from = Math.floor(n / 5) % 3
      L.paySupplier(suppliers[from], L.owedTo(suppliers[from]), day, morning, `SAMPLE${n}`)
      const p = order(from, day, morning, i => Math.max(0, PRODUCTS[i].fill - L.held(items[i])))
      if (p) {
        L.receive(p, 1, items, day, morning)
        L.paySupplier(suppliers[from], Math.round(p.order.total / 2), day, morning, `SAMPLE${n}`)
      }
    }

    // A second shop opens five weeks ago, stocked from the main one.
    if (ago === 35) branch = L.add('branches', { ...BRANCH, active: true, created_at: morning })
    if (branch && ago % 10 === 5)
      for (const i of [0, 2, 3, 9, 10]) {
        const qty = Math.min(PRODUCTS[i].fill / 6, Math.max(0, L.held(items[i]) - PRODUCTS[i].low * 2)),
          note = `Main shop → ${BRANCH.name}`
        if (!qty) continue
        L.move(items[i], -qty, 'transfer', { at: morning, note })
        L.move(items[i], qty, 'transfer', { at: morning, note, branch: branch.id })
      }

    if (ago < 75 && weekday !== 0)
      for (const [i, e] of staff.entries()) {
        if (i === 3 && ago <= 40) continue
        const x = d.next(),
          status = x < 0.86 ? 'present' : x < 0.91 ? 'half_day' : x < 0.96 ? 'leave' : 'absent',
          here = status === 'present' || status === 'half_day'
        L.add('attendance', {
          employee_id: e.id,
          day,
          status,
          in_time: here ? (d.chance(0.8) ? '09:30' : '10:10') : null,
          out_time: !here || ago === 0 ? null : status === 'half_day' ? '14:00' : '19:30',
          marked_by: plan.userId,
          updated_at: evening,
        })
      }

    // Sales grow a little towards today, and Saturdays are busier.
    const count = 3 + d.upTo(2) + (weekday === 6 ? 1 : 0) + (ago < 35 ? 1 : 0)
    for (let b = 0; b < count; b++) {
      const at = moment(day, 10 + Math.floor((b * 10) / count), d.upTo(60), tz),
        c = d.chance(0.45) ? customers[d.upTo(customers.length)] : null,
        mode = (['cash', 'cash', 'upi', 'upi', 'upi', 'card'] as const)[d.upTo(6)],
        where = branch && b === count - 1 ? branch.id : null,
        lines = basket(2 + d.upTo(5), where),
        udhaar = c && ago > 0 && d.chance(0.3)
      if (at > now && b) break // today is not over; its first bill is there even early in the morning
      if (lines.length)
        L.bill({
          at: at > now ? now : at,
          lines,
          mode,
          customer: c,
          branch: where,
          ...(udhaar && { paid: d.chance(0.5) ? 0 : rupees(50), due: addDays(day, 15) }),
        })
    }
    // Most people clear their khata once a month; two of them are late.
    if (date === 10 && ago > 0)
      for (const [i, c] of customers.entries()) {
        const owed = L.owedBy(c)
        if (owed > 0 && ((i !== 1 && i !== 5) || ago > 80)) L.collect(c, i === 3 && ago < 35 ? Math.ceil(owed / 2) : owed, 'upi', evening)
      }
    if (ago === 41) Object.assign(staff[3], { status: 'inactive', updated_at: evening })
    if (ago === 25) L.move(items[4], -2, 'damage', { at: evening, note: 'Jars broken' })
    if (ago === 18) L.move(items[9], -6, 'theft', { at: evening, note: 'Missing at counting' })
    if (ago === 12) L.move(items[7], -1, 'own_use', { at: evening, note: 'Tea for the shop' })

    // One example of everything that does not happen every day.
    if (ago === 6) {
      const sold = L.bill({ at: time(day, 12), lines: basket(4), mode: 'upi', customer: customers[4] })
      L.takeBack(sold, [{ line: sold.lines[0], qty: 1 }], items, 'Packet was torn', 'upi', time(day, 18))
    }
    if (ago === 4) {
      const sold = L.bill({ at: time(day, 13), lines: basket(2), mode: 'cash', customer: customers[6], paid: 0, due: addDays(day, 15) })
      L.cancel(sold, items, 'Customer changed their mind', time(day, 14))
    }
    if (ago === 3) {
      const at = time(day, 11)
      const two = [items[0], items[2]].map(item => ({ item, qty: 2 }))
      L.bill({ at, lines: two, mode: 'card', customer: customers[0], offer: festival })
      L.bill({
        at,
        lines: [
          { item: items[1], qty: 6 },
          { item: items[3], qty: 10, disc: rupees(50) },
          { name: 'Home delivery', qty: 1, price: rupees(100), gst: 18 },
        ],
        mode: 'bank',
        customer: customers[7],
        interState: true,
        paid: rupees(2000),
        due: addDays(day, 10),
        notes: 'Sample bill. Delivered to the hotel',
      })
      for (const spent of [addDays(day, -1), day]) L.expense('Printer paper rolls', 'Administrative', rupees(480), 'cash', spent, at) // entered twice
      L.expense('Truck for the hotel order', 'Transportation', rupees(2600), 'cash', day, at)
      L.expense('Freezer repair', 'Maintenance', rupees(6500), 'upi', day, at)
    }
    if (ago === 2) {
      const at = time(day, 15)
      L.receive(
        order(1, day, at, i => (i === 3 ? 24 : i === 7 ? 12 : 0))!,
        0.5,
        items,
        day,
        at,
      )
      const dear = order(0, day, at, i => (i === 6 ? 20 : 0), 1.2)! // dearer than last time
      L.receive(dear, 1, items, day, at)
      L.sendBack(dear, 4, items, 'Damp packets', day, at)
      order(1, day, at, i => (i === 13 ? 6 : 0))!.order.status = 'cancelled'
    }
    if (ago === 1) {
      const at = time(day, 16)
      order(2, day, at, i => (i === 9 ? 60 : i === 10 ? 48 : 0))
      // One big order leaves some shelves low and one empty, so the stock warnings have something to show.
      const lines = [[8, 5], [11, 6], [12, 0]].map(([i, keep]) => ({ item: items[i], qty: L.held(items[i]) - keep })) // prettier-ignore
      L.bill({ at, lines: lines.filter(l => l.qty > 0), mode: 'bank', customer: customers[7], notes: 'Sample bill. Wedding order' })
    }
  }

  // ---- accounts ----
  if (!plan.booksFrom) {
    const opening: Opening = {
      cash: rupees(60000),
      bank: rupees(350000),
      other: 0,
      fixedAssets: rupees(80000),
      loans: rupees(150000),
      gstCredit: L.s.shop.gst_mode === 'regular' ? rupees(4000) : 0,
      gstDue: 0,
    }
    L.add('books', { starts_on: booksFrom, opening: JSON.stringify(opening), created_by: plan.userId })
  }
  bankStatement(L, addDays(today, -20))
  for (let i = 0; i < 8; i++)
    L.add('monthly_history', {
      month: addMonths(first.slice(0, 7), i - 8),
      sales: rupees(152000 + i * 6100),
      expenses: rupees(33000 + i * 450),
    })
  for (const [name, v] of [...Object.entries(PLAN).map(([k, v]) => [`plan:${k}`, v] as const), ...Object.entries(LIMITS)])
    if (v) L.add('expense_budgets', { category: name, monthly_limit: rupees(v) })
  return { rows: L.rows, nextBillSeq: L.billSeq, nextNoteSeq: L.noteSeq }
}

/** What the bank's statement would say about the last weeks, for "Match bank statement": most lines have an entry in the books, two do not. */
function bankStatement(L: Ledger, since: string) {
  const line = (day: string, description: string, amount: number, reference: string | null = null) => {
    const nth = L.of('bank_lines').filter(b => b.day === day && b.amount === amount && b.description === description).length
    L.add('bank_lines', { day, description, reference, amount, nth, status: 'open', created_by: L.s.userId })
  }
  for (const p of L.of('supplier_payments')) if (p.paid_on >= since) line(p.paid_on, 'NEFT TO SUPPLIER', -p.amount, p.reference)
  for (const e of L.of('expenses')) if (e.mode === 'bank' && e.spent_on >= since) line(e.spent_on, e.title.toUpperCase(), -e.amount)
  for (const a of L.of('adjustments')) if (a.kind === 'to_bank' && a.day >= since) line(a.day, 'CASH DEPOSIT', a.amount)
  line(addDays(since, 9), 'BANK CHARGES', -rupees(118))
  line(addDays(since, 14), 'INTEREST CREDIT', rupees(214))
}
