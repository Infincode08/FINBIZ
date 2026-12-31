import { addDays, addMonths } from './days'
import type { HeadKind } from './heads'

// Double-entry bookkeeping, pure: what each record of the shop writes into the journal, and the statements read from it.
// The server stores the entries; the offline demo works them out in memory with the same functions.
export type Type = 'asset' | 'liability' | 'equity' | 'income' | 'cost'
export const ACCOUNTS: Record<string, [string, Type]> = {
  1000: ['Cash', 'asset'],
  1010: ['Bank, UPI and card', 'asset'],
  1020: ['Other payment methods', 'asset'],
  1100: ['Customers (udhaar)', 'asset'],
  1200: ['Stock', 'asset'],
  1300: ['Prepaid expenses', 'asset'],
  1400: ['Fixed assets', 'asset'],
  1410: ['Depreciation so far', 'asset'],
  1500: ['Input CGST', 'asset'],
  1501: ['Input SGST', 'asset'],
  1502: ['Input IGST', 'asset'],
  2000: ['Suppliers', 'liability'],
  2100: ['Output CGST', 'liability'],
  2101: ['Output SGST', 'liability'],
  2102: ['Output IGST', 'liability'],
  2110: ['GST paid to the government', 'liability'],
  2200: ['Expenses still to pay', 'liability'],
  2300: ['Loans', 'liability'],
  2400: ['Provisions', 'liability'],
  2500: ['Income tax payable', 'liability'],
  3000: ["Owner's capital", 'equity'],
  3010: ['Money taken by the owner', 'equity'],
  3015: ['Goods taken for own use', 'equity'],
  3020: ['Stock added without a purchase bill', 'equity'],
  3030: ['Stock moved between branches', 'equity'],
  4000: ['Sales', 'income'],
  4010: ['Sales returns', 'income'],
  4020: ['Discounts given', 'income'],
  4030: ['Round-off', 'income'],
  4100: ['Other business income', 'income'],
  4200: ['Other income', 'income'],
  5000: ['Purchases', 'cost'],
  5010: ['Purchase returns', 'cost'],
  5100: ['Change in stock', 'cost'],
  5200: ['Stock lost, damaged or miscounted', 'cost'],
  6100: ['Depreciation', 'cost'],
  6110: ['Amortisation', 'cost'],
  6200: ['Bad debts', 'cost'],
  6300: ['Provisions made', 'cost'],
  6400: ['GST on sales (composition)', 'cost'],
  6900: ['Income tax', 'cost'],
}
/** Expense heads are accounts too: `exp:<category id>`, or `exp:0` for an expense without a head. */
export type Head = { id: number; name: string; kind: HeadKind }
export const accountName = (a: string, heads: Head[]) => ACCOUNTS[a]?.[0] ?? heads.find(h => `exp:${h.id}` === a)?.name ?? 'Other expenses'
export const accountType = (a: string): Type => ACCOUNTS[a]?.[1] ?? 'cost'
export const isAccount = (a: string, heads: Head[]) => a in ACCOUNTS || a === 'exp:0' || heads.some(h => `exp:${h.id}` === a)

/** Stock only changes through the stock screens, so nobody writes these by hand. */
export const NOT_BY_HAND = ['1200', '3015', '3020', '3030', '5000', '5010', '5100', '5200']
/** Positive = debit, negative = credit. */
export type Line = { account: string; amount: number; branch?: number | null }
export type Entry = {
  source: string
  id: number
  part?: number
  day: string
  narration: string
  branch?: number | null
  lines: Line[]
  fp?: string
}

const money = (mode: string | null | undefined) => (mode === 'cash' || !mode ? '1000' : mode === 'other' ? '1020' : '1010')
/** Adds up lines on one account, drops zeros, and refuses anything that does not balance. */
export function tidy(lines: Line[]): Line[] {
  const m = new Map<string, Line>()
  for (const l of lines) {
    const key = `${l.account}|${l.branch ?? ''}`,
      x = m.get(key)
    if (x) x.amount += l.amount
    else m.set(key, { ...l })
  }
  const out = [...m.values()].filter(l => l.amount)
  if (out.reduce((s, l) => s + l.amount, 0) !== 0) throw new Error('Debits and credits are not equal')
  return out
}
export const flip = (lines: Line[]) => lines.map(l => ({ ...l, amount: -l.amount }))

// ---------- what each record writes ----------
type Tax = { cgst: number; sgst: number; igst: number }
const output = (t: Tax, sign: number): Line[] => [
  { account: '2100', amount: sign * t.cgst },
  { account: '2101', amount: sign * t.sgst },
  { account: '2102', amount: sign * t.igst },
]
const input = (t: Tax, sign: number): Line[] => [
  { account: '1500', amount: sign * t.cgst },
  { account: '1501', amount: sign * t.sgst },
  { account: '1502', amount: sign * t.igst },
]
export type BillRow = Tax & {
  id: number
  bill_no: string
  customer_name: string | null
  day: string
  branch_id: number | null
  subtotal: number
  discount: number
  taxable: number
  round_off: number
  total: number
  stock: number
}

function billLines(b: BillRow): Line[] {
  const tax = b.cgst + b.sgst + b.igst,
    after = b.subtotal - b.discount
  // With GST inside the price, the discount on the bill holds GST as well; only the shop's part of it is a discount in the books.
  const inside = tax > 0 && Math.abs(after - b.taxable - tax) < Math.abs(after - b.taxable),
    disc = inside ? Math.round((b.discount * b.taxable) / (b.taxable + tax)) : b.discount
  return [
    { account: '1100', amount: b.total },
    { account: '4000', amount: -(b.taxable + disc) },
    { account: '4020', amount: disc },
    ...output(b, -1),
    { account: '4030', amount: -b.round_off },
    { account: '5100', amount: -b.stock },
    { account: '1200', amount: b.stock },
  ]
}
/** `stock`: value of the goods that left (negative) with the bill. */
export const billEntry = (b: BillRow): Entry => ({
  source: 'bill',
  id: b.id,
  day: b.day,
  branch: b.branch_id,
  narration: `Bill ${b.bill_no}${b.customer_name ? ` · ${b.customer_name}` : ''}`,
  lines: billLines(b),
})
export const cancelEntry = (b: BillRow): Entry => ({
  source: 'cancel',
  id: b.id,
  day: b.day,
  branch: b.branch_id,
  narration: `Bill ${b.bill_no} cancelled`,
  lines: flip(billLines(b)),
})
export const returnEntry = (
  r: Tax & {
    id: number
    note_no: string
    bill_no: string
    day: string
    branch_id: number | null
    taxable: number
    round_off: number
    total: number
    stock: number
  },
): Entry => ({
  source: 'return',
  id: r.id,
  day: r.day,
  branch: r.branch_id,
  narration: `Return ${r.note_no} on bill ${r.bill_no}`,
  lines: [
    { account: '4010', amount: r.taxable },
    ...output(r, 1),
    { account: '4030', amount: r.round_off },
    { account: '1100', amount: -r.total },
    { account: '1200', amount: r.stock },
    { account: '5100', amount: -r.stock },
  ],
})
export const paymentEntry = (p: {
  id: number
  day: string
  amount: number
  mode: string
  kind: string
  branch_id: number | null
  who: string | null
  bill_no: string | null
}): Entry => ({
  source: 'payment',
  id: p.id,
  day: p.day,
  branch: p.branch_id,
  narration: `${p.kind === 'writeoff' ? 'Udhaar written off' : p.amount < 0 ? 'Refund' : 'Received'}${p.who ? ` · ${p.who}` : ''}${p.bill_no ? ` · Bill ${p.bill_no}` : ''}`,
  lines: [
    { account: p.kind === 'writeoff' ? '6200' : money(p.mode), amount: p.amount },
    { account: '1100', amount: -p.amount },
  ],
})
type Buy = Tax & {
  id: number
  day: string
  branch_id: number | null
  taxable: number
  total: number
  itc: boolean
  po_no: string
  who: string | null
}
const buyLines = (r: Buy, account: string, s: number): Line[] => [
  { account, amount: s * (r.itc ? r.taxable : r.total) },
  ...(r.itc ? input(r, s) : []),
  { account: '2000', amount: -s * r.total },
]
export const purchaseEntry = (r: Buy): Entry => ({
  source: 'purchase',
  id: r.id,
  day: r.day,
  branch: r.branch_id,
  narration: `Purchase ${r.po_no}${r.who ? ` · ${r.who}` : ''}`,
  lines: buyLines(r, '5000', 1),
})
export const purchaseReturnEntry = (r: Buy): Entry => ({
  source: 'purchase_return',
  id: r.id,
  day: r.day,
  branch: r.branch_id,
  narration: `Returned to supplier, ${r.po_no}${r.who ? ` · ${r.who}` : ''}`,
  lines: buyLines(r, '5010', -1),
})
export const supplierPaymentEntry = (p: {
  id: number
  day: string
  amount: number
  mode: string
  branch_id: number | null
  who: string | null
  po_no: string | null
  reference: string | null
  fp?: string
}): Entry => ({
  source: 'supplier_payment',
  id: p.id,
  day: p.day,
  branch: p.branch_id,
  fp: p.fp,
  narration: `${p.amount < 0 ? 'Money back from' : 'Paid to'} ${p.who ?? 'supplier'}${p.po_no ? ` · ${p.po_no}` : ''}${p.reference ? ` · ${p.reference}` : ''}`,
  lines: [
    { account: '2000', amount: p.amount },
    { account: money(p.mode), amount: -p.amount },
  ],
})
export const expenseEntry = (e: {
  id: number
  day: string
  amount: number
  mode: string
  title: string
  category_id: number | null
  branch_id: number | null
  salary: boolean
  fp?: string
}): Entry => ({
  source: e.salary ? 'salary' : 'expense',
  id: e.id,
  day: e.day,
  branch: e.branch_id,
  fp: e.fp,
  narration: e.title,
  lines: [
    { account: `exp:${e.category_id ?? 0}`, amount: e.amount },
    { account: money(e.mode), amount: -e.amount },
  ],
})

/** Against which account a stock change is booked, by its reason. */
const AGAINST: Record<string, string> = {
  sale: '5100',
  sale_cancel: '5100',
  sale_return: '5100',
  purchase: '5100',
  purchase_return: '5100',
  damage: '5200',
  theft: '5200',
  count: '5200',
  adjust: '5200',
  own_use: '3015',
  transfer: '3030',
}
/** Stock changes that are a loss (or, when counted up, a gain) of the shop. */
export const LOST = Object.keys(AGAINST).filter(r => AGAINST[r] === '5200')
const WHY: Record<string, string> = {
  purchase: 'Goods received into stock',
  purchase_return: 'Goods sent back out of stock',
  damage: 'Stock damaged',
  theft: 'Stock lost or stolen',
  count: 'Stock count corrected',
  adjust: 'Stock count corrected',
  own_use: 'Goods taken for own use',
  transfer: 'Stock moved between branches',
  initial: 'First stock of new products',
  import: 'Stock added by import',
  added: 'Stock added',
  revalue: 'Cost price corrected',
  sale_return: 'Returned goods back in stock',
}
/** Movements of one day and reason together. */
export const stockEntry = (m: {
  id: number
  day: string
  reason: string
  value: number
  branch_id: number | null
  name?: string | null
}): Entry => ({
  source: 'stock',
  id: m.id,
  day: m.day,
  branch: m.branch_id,
  narration: `${WHY[m.reason] ?? 'Stock changed'}${m.name ? ` · ${m.name}` : ''}`,
  lines: [
    { account: '1200', amount: m.value },
    { account: AGAINST[m.reason] ?? '3020', amount: -m.value },
  ],
})

export type Opening = {
  cash: number
  bank: number
  other?: number
  fixedAssets?: number
  loans?: number
  gstCredit?: number
  gstDue?: number
}
/** Balances on the evening before the books start. What the shop owns less what it owes is the owner's capital. */
export function openingEntry(starts: string, o: Opening, known: { stock: number; customers: number; suppliers: number }): Entry {
  const lines: Line[] = [
    { account: '1000', amount: o.cash },
    { account: '1010', amount: o.bank },
    { account: '1020', amount: o.other ?? 0 },
    { account: '1100', amount: known.customers },
    { account: '1200', amount: known.stock },
    { account: '1400', amount: o.fixedAssets ?? 0 },
    // the split between CGST and SGST is not asked for: half each
    ...input({ cgst: Math.floor((o.gstCredit ?? 0) / 2), sgst: Math.ceil((o.gstCredit ?? 0) / 2), igst: 0 }, 1),
    ...output({ cgst: Math.floor((o.gstDue ?? 0) / 2), sgst: Math.ceil((o.gstDue ?? 0) / 2), igst: 0 }, -1),
    { account: '2000', amount: -known.suppliers },
    { account: '2300', amount: -(o.loans ?? 0) },
  ]
  const net = lines.reduce((s, l) => s + l.amount, 0)
  return {
    source: 'opening',
    id: 0,
    day: addDays(starts, -1),
    narration: 'Opening balances',
    lines: [...lines, { account: '3000', amount: -net }],
    fp: [starts, ...lines.map(l => l.amount)].join('|'),
  }
}

// ---------- entries the owner or accountant makes ----------
export const ADJUSTMENTS = {
  accrued: 'Expense used but not paid yet',
  prepaid: 'Expense paid in advance',
  asset: 'Machine, furniture or vehicle bought',
  depreciation: 'Depreciation',
  amortisation: 'Amortisation',
  provision: 'Provision for a future cost',
  capital: 'Money put in by the owner',
  drawings: 'Money taken by the owner',
  loan_in: 'Loan received',
  loan_repay: 'Loan repaid',
  to_bank: 'Cash put into the bank',
  to_cash: 'Cash taken from the bank',
  income: 'Other business income',
  income_other: 'Income from outside the business',
  gst_paid: 'GST paid to the government',
  tax: 'Income tax for the year (from your CA)',
  tax_paid: 'Income tax paid',
  manual: 'Journal entry by an accountant',
} as const
export type AdjustmentKind = keyof typeof ADJUSTMENTS
export type Adjustment = {
  id: number
  kind: string
  day: string
  amount: number
  account: string | null
  mode: string | null
  months: number | null
  note: string
  lines: { account: string; amount: number }[] | null
  branch_id: number | null
}
/** Which details each kind needs. */
export const NEEDS: Record<AdjustmentKind, { head?: true; mode?: true; months?: true }> = {
  accrued: { head: true },
  prepaid: { head: true, months: true },
  asset: { mode: true, months: true },
  depreciation: { months: true },
  amortisation: { months: true },
  provision: {},
  capital: { mode: true },
  drawings: { mode: true },
  loan_in: { mode: true },
  loan_repay: { mode: true },
  to_bank: {},
  to_cash: {},
  income: { mode: true },
  income_other: { mode: true },
  gst_paid: { mode: true },
  tax: {},
  tax_paid: { mode: true },
  manual: {},
}
/** Everything an adjustment has written up to today: some repeat every month, and an unpaid expense is taken back next month, when the real bill comes. */
export function adjustmentEntries(a: Adjustment, today: string): Entry[] {
  const m = money(a.mode),
    x = a.amount,
    name = ADJUSTMENTS[a.kind as AdjustmentKind] ?? a.kind
  const e = (part: number, day: string, lines: Line[], more = ''): Entry => ({
    source: 'adjustment',
    id: a.id,
    part,
    day,
    branch: a.branch_id,
    narration: `${name}${a.note ? ` · ${a.note}` : ''}${more}`,
    lines,
  })
  const two = (dr: string, cr: string, amount = x): Line[] => [
    { account: dr, amount },
    { account: cr, amount: -amount },
  ]
  const monthly = (dr: string, cr: string, from: number) => {
    const n = a.months ?? 1,
      each = Math.floor(x / n)
    return Array.from({ length: n }, (_, i) =>
      e(
        from + i,
        i ? `${addMonths(a.day.slice(0, 7), i)}-01` : a.day,
        two(dr, cr, i === n - 1 ? x - each * (n - 1) : each),
        ` · ${i + 1} of ${n}`,
      ),
    )
  }
  const out = ((): Entry[] => {
    switch (a.kind) {
      case 'accrued':
        return [
          e(0, a.day, two(a.account!, '2200')),
          e(1, `${addMonths(a.day.slice(0, 7), 1)}-01`, two('2200', a.account!), ' · taken back, the bill is entered when paid'),
        ]
      case 'prepaid':
        return [e(0, a.day, two('1300', a.account!)), ...monthly(a.account!, '1300', 1)]
      case 'asset':
        return [e(0, a.day, two('1400', m)), ...(a.months ? monthly('6100', '1410', 1) : [])]
      case 'depreciation':
        return monthly('6100', '1410', 0)
      case 'amortisation':
        return monthly('6110', '1410', 0)
      case 'provision':
        return [e(0, a.day, two('6300', '2400'))]
      case 'capital':
        return [e(0, a.day, two(m, '3000'))]
      case 'drawings':
        return [e(0, a.day, two('3010', m))]
      case 'loan_in':
        return [e(0, a.day, two(m, '2300'))]
      case 'loan_repay':
        return [e(0, a.day, two('2300', m))]
      case 'to_bank':
        return [e(0, a.day, two('1010', '1000'))]
      case 'to_cash':
        return [e(0, a.day, two('1000', '1010'))]
      case 'income':
        return [e(0, a.day, two(m, '4100'))]
      case 'income_other':
        return [e(0, a.day, two(m, '4200'))]
      case 'gst_paid':
        return [e(0, a.day, two(a.account ?? '2110', m))] // a composition shop's GST is its own cost: account 6400
      case 'tax':
        return [e(0, a.day, two('6900', '2500'))]
      case 'tax_paid':
        return [e(0, a.day, two('2500', m))]
      default:
        return [e(0, a.day, a.lines ?? [])]
    }
  })()
  return out.filter(y => y.day <= today)
}

// ---------- statements ----------
/** Net debit of each account. */
export type Balances = Record<string, number>
export type StatementRow = { key: string; label: string; amount: number; accounts?: string[]; total?: true; info?: true }
const pct = (a: number, b: number) => (b > 0 ? Math.round((a * 1000) / b) / 10 : null)

/** `before`: balances up to the day before the period; `period`: what the period itself added. */
export function profitAndLoss(before: Balances, period: Balances, heads: Head[]) {
  const d = (a: string) => period[a] ?? 0,
    rows: StatementRow[] = []
  const add = (key: string, label: string, amount: number, accounts?: string[], always = false) => {
    if (amount || always) rows.push({ key, label, amount, ...(accounts && { accounts }) })
    return amount
  }
  const total = (key: string, label: string, amount: number) => {
    rows.push({ key, label, amount, total: true })
    return amount
  }
  const all = [...heads, ...(period['exp:0'] ? [{ id: 0, name: 'Other expenses', kind: 'operating' as const }] : [])]
  const headsOf = (kind: HeadKind) =>
    all
      .filter(h => h.kind === kind && d(`exp:${h.id}`))
      .sort((a, b) => d(`exp:${b.id}`) - d(`exp:${a.id}`))
      .reduce((s, h) => s + add(`exp:${h.id}`, h.name, -d(`exp:${h.id}`), [`exp:${h.id}`]), 0)
  const line = (a: string, always = false) => add(a, ACCOUNTS[a][0], -d(a), [a], always)
  const revenue = total('revenue', 'Net revenue', line('4000', true) + line('4010') + line('4020'))
  const opening = before['1200'] ?? 0,
    closing = opening + d('1200')
  let cogs =
    add('opening', 'Opening stock', -opening, ['1200'], true) +
    line('5000', true) +
    line('5010') +
    add('3020', ACCOUNTS[3020][0], d('3020'), ['3020']) +
    add('3015', ACCOUNTS[3015][0], d('3015'), ['3015']) +
    add('3030', ACCOUNTS[3030][0], d('3030'), ['3030'])
  cogs += headsOf('direct') + add('closing', 'Closing stock', closing, ['1200'], true)
  if (d('5200'))
    rows.push({ key: '5200', label: 'Included: stock lost, damaged or miscounted', amount: -d('5200'), accounts: ['5200'], info: true })
  total('cogs', 'Cost of goods sold', cogs)
  const gross = total('gross', 'Gross profit', revenue + cogs)
  const ebitda = total(
    'ebitda',
    'EBITDA',
    gross + line('4100') + line('4030') + headsOf('operating') + line('6200') + line('6300') + line('6400'),
  )
  const ebit = total('ebit', 'EBIT (operating profit)', ebitda + line('6100') + line('6110'))
  const pbt = total('pbt', 'Profit before tax', ebit + line('4200') + headsOf('interest'))
  const pat = total('pat', 'Net profit after tax', pbt + line('6900') + headsOf('tax'))
  return {
    rows,
    revenue,
    cogs: -cogs,
    gross,
    ebitda,
    ebit,
    pbt,
    pat,
    grossMargin: pct(gross, revenue),
    netMargin: pct(pat, revenue),
    opening,
    closing,
  }
}
const profitOf = (b: Balances) => -Object.entries(b).reduce((s, [a, v]) => s + (['income', 'cost'].includes(accountType(a)) ? v : 0), 0)

export function trialBalance(b: Balances, heads: Head[]) {
  const rows = Object.entries(b)
    .filter(([, v]) => v)
    .sort(([a], [z]) => (a.startsWith('exp') ? 1 : 0) - (z.startsWith('exp') ? 1 : 0) || a.localeCompare(z, 'en', { numeric: true }))
    .map(([account, v]) => ({ account, name: accountName(account, heads), debit: Math.max(0, v), credit: Math.max(0, -v) }))
  const debit = rows.reduce((s, r) => s + r.debit, 0),
    credit = rows.reduce((s, r) => s + r.credit, 0)
  return { rows, debit, credit, equal: debit === credit }
}
/** `all`: every balance up to the day; `year`: the same since the financial year began, so this year's profit is shown on its own. */
export function balanceSheet(all: Balances, year: Balances) {
  const v = (...a: string[]) => a.reduce((s, x) => s + (all[x] ?? 0), 0),
    assets: StatementRow[] = [],
    owed: StatementRow[] = []
  const put = (label: string, accounts: string[], net = v(...accounts)) => {
    if (net > 0) assets.push({ key: accounts[0], label, amount: net, accounts })
    else if (net < 0) owed.push({ key: accounts[0], label, amount: -net, accounts })
  }
  for (const a of ['1000', '1010', '1020', '1100', '1200', '1300']) put(ACCOUNTS[a][0], [a])
  put('Fixed assets after depreciation', ['1400', '1410'])
  const gst = ['1500', '1501', '1502', '2100', '2101', '2102', '2110']
  put(v(...gst) > 0 ? 'GST credit to use' : 'GST to pay', gst)
  for (const a of ['2000', '2200', '2300', '2400', '2500']) put(ACCOUNTS[a][0], [a])
  const equity: StatementRow[] = ['3000', '3020', '3010', '3015']
    .filter(a => all[a])
    .map(a => ({ key: a, label: ACCOUNTS[a][0], amount: -all[a], accounts: [a] }))
  const now = profitOf(year),
    past = profitOf(all) - now
  if (past) equity.push({ key: 'past', label: 'Profit of earlier years', amount: past })
  equity.push({ key: 'profit', label: 'Profit this year', amount: now })
  const sum = (r: StatementRow[]) => r.reduce((s, x) => s + x.amount, 0),
    totalAssets = sum(assets),
    totalOwed = sum(owed),
    totalEquity = sum(equity)
  return { assets, owed, equity, totalAssets, totalOwed, totalEquity, equal: totalAssets === totalOwed + totalEquity }
}
/** One account, line by line with a running balance (a minus means credit). */
export function ledger<T extends { amount: number }>(opening: number, lines: T[]) {
  let run = opening
  return lines.map(l => ({ ...l, balance: (run += l.amount) }))
}

/** Balances from lines held in memory (the demo). */
export function balances(entries: Entry[], from: string | null, to: string, branch?: number | null): Balances {
  const b: Balances = {}
  for (const e of entries)
    if (e.day <= to && (!from || e.day >= from))
      for (const l of e.lines) {
        const at = l.branch === undefined ? (e.branch ?? null) : l.branch
        if (branch === undefined || at === branch) b[l.account] = (b[l.account] ?? 0) + l.amount
      }
  return b
}
