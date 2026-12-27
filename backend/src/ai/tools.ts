import { rs } from '../bill'
import { localDate } from '../util'
import type { Entity, Kind, Label, Lang } from './mask'
import { similar } from './mask'
import type { Step } from './models'
import { isHindi } from './words'

// The assistant's read tools. Each reads through the app's own GET routes as the logged-in user, so permissions, modules and
// figures are exactly those of the screens, and builds the answer from a template: no number ever comes from an AI.

type Tone = 'red' | 'green' | 'amber'
type Value = { paise?: number; text?: string | number; tone?: Tone }
export type Card = { title: string; name?: string; link?: string; stats: (Value & { label: string })[]; rows: (Value & { title: string; sub?: string; link?: string })[]; total?: number }
export type Focus = { kind: Kind; id: number }
export type Answer = { say: string; card?: Card; focus?: Focus }
export type Choice = { label: string; options: { id: string; kind: Kind; name: string; hint?: string }[] }
export type Ctx = {
  get: (path: string) => Promise<any>; tz: string; lang: Lang; labels: Record<string, Label>; entities: Entity[]; focus?: Focus; picks: Record<string, string>
}
/** The question names something that fits several records: the person picks, the AI never does. */
export class Choose extends Error { choice: Choice; constructor(choice: Choice) { super('choose'); this.choice = choice } }
class NotFound extends Error { raw: string; constructor(raw: string) { super('not found'); this.raw = raw } }

export const tri = (lang: Lang, en: string, hi: string, hing: string) => (lang === 'hi' ? hi : lang === 'hinglish' ? hing : en)

// ---- who ----
const ref = (e: Focus) => `${e.kind}:${e.id}`
function resolve(c: Ctx, who: string | null | undefined, kinds: Kind[]): Entity[] {
  if (!who) throw new NotFound('')
  const find = (r: string) => c.entities.find(e => ref(e) === r)
  if (who === 'LAST') { const e = c.focus && find(ref(c.focus)); if (e && kinds.includes(e.kind)) return [e]; throw new NotFound('') }
  const l = c.labels[who]
  if (!l) throw new NotFound('')
  if (c.picks[who]) { const e = find(c.picks[who]); if (e && kinds.includes(e.kind)) return [e] }
  const found = l.found.filter(e => kinds.includes(e.kind))
  if (found.length) return found
  const near = similar(l.raw, c.entities.filter(e => kinds.includes(e.kind)))
  if (near.length === 1 && isHindi(l.raw) && l.raw.length > 8) return near // a long name only the script changed: ब्लू कॉटन कुर्ता
  if (near.length) throw choose(who, near)
  throw new NotFound(l.raw)
}
const choose = (label: string, list: Entity[]) => new Choose({ label, options: list.slice(0, 8).map(e => ({ id: ref(e), kind: e.kind, name: e.name, hint: e.mobile ? `••${e.mobile.slice(-4)}` : undefined })) })
function one(c: Ctx, who: string | null | undefined, kinds: Kind[]) {
  const l = resolve(c, who, kinds)
  if (l.length > 1) throw choose(who!, l)
  return l[0]
}

// ---- when ----
const plus = (d: string, n: number) => new Date(+new Date(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10)
export function dates(s: Pick<Step, 'period' | 'from' | 'to'>, today: string, fallback: Step['period'] = 'today'): { from: string; to: string; period: NonNullable<Step['period']> } {
  const monday = plus(today, -((new Date(today + 'T00:00:00Z').getUTCDay() + 6) % 7)), first = today.slice(0, 8) + '01'
  let period = s.period ?? (s.from ? 'dates' : fallback!)
  if (period === 'dates' && !s.from && !s.to) period = fallback!
  const r = {
    today: [today, today], yesterday: [plus(today, -1), plus(today, -1)], this_week: [monday, today], last_week: [plus(monday, -7), plus(monday, -1)],
    this_month: [first, today], last_month: [plus(first, -1).slice(0, 8) + '01', plus(first, -1)], last_7_days: [plus(today, -6), today], last_30_days: [plus(today, -29), today],
    this_year: [today.slice(0, 5) + '01-01', today], dates: [s.from ?? s.to!, s.to ?? (s.from! > today ? s.from! : today)],
  }[period]
  return r[0] <= r[1] ? { from: r[0], to: r[1], period } : { from: r[1], to: r[0], period }
}
const PERIOD: Record<string, [string, string, string]> = {
  today: ['today', 'आज', 'aaj'], yesterday: ['yesterday', 'कल', 'kal'], this_week: ['this week', 'इस हफ़्ते', 'is hafte'], last_week: ['last week', 'पिछले हफ़्ते', 'pichle hafte'],
  this_month: ['this month', 'इस महीने', 'is mahine'], last_month: ['last month', 'पिछले महीने', 'pichle mahine'], last_7_days: ['in the last 7 days', 'पिछले 7 दिनों में', 'pichle 7 din mein'],
  last_30_days: ['in the last 30 days', 'पिछले 30 दिनों में', 'pichle 30 din mein'], this_year: ['this year', 'इस साल', 'is saal'],
}
const day = (d: string | Date | null, c: Ctx) => (d ? new Intl.DateTimeFormat(c.lang === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: typeof d === 'string' && d.length === 10 ? 'UTC' : c.tz }).format(new Date(d)) : '')
const when = (r: ReturnType<typeof dates>, c: Ctx) => {
  if (r.period !== 'dates') return tri(c.lang, ...PERIOD[r.period])
  const a = day(r.from, c), b = day(r.to, c)
  return a === b ? tri(c.lang, `on ${a}`, `${a} को`, `${a} ko`) : tri(c.lang, `from ${a} to ${b}`, `${a} से ${b} तक`, `${a} se ${b} tak`)
}

// ---- shared rows ----
const billRow = (b: any, c: Ctx, name = true) => ({
  title: name ? b.customer_name || 'Walk-in customer' : b.bill_no, sub: `${name ? b.bill_no + ', ' : ''}${day(b.created_at, c)}`, paise: b.total, link: `/bills/${b.id}`,
  tone: b.status === 'cancelled' ? undefined : b.total > b.amount_paid ? 'red' as const : 'green' as const,
})
const pick = (v: string | null | undefined, allowed: string[], fallback: string) => (v && allowed.includes(v) ? v : fallback)

async function profile(s: Step, c: Ctx): Promise<Answer> {
  const all: Kind[] = ['customer', 'item', 'supplier', 'employee']
  const e = one(c, s.who, all.includes(s.filter as Kind) ? [s.filter as Kind] : all), n = e.name, focus = { kind: e.kind, id: e.id }
  if (e.kind === 'customer') {
    const { customer: x, ledger, bills } = await c.get(`/customers/${e.id}`)
    const due = x.balance > 0
    return { focus, say: tri(c.lang,
      `${n} ${x.visits ? `has spent ${rs(x.spent)} in ${x.visits} ${x.visits === 1 ? 'visit' : 'visits'}` : 'has not bought anything yet'}. ${due ? `Udhaar is ${rs(x.balance)}.` : 'No udhaar.'}`,
      `${n} ने ${x.visits ? `${x.visits} बार में ${rs(x.spent)} की ख़रीदारी की है` : 'अभी तक कुछ नहीं ख़रीदा है'}। ${due ? `उधार ${rs(x.balance)} है।` : 'कोई उधार नहीं है।'}`,
      `${n} ne ${x.visits ? `${x.visits} baar mein ${rs(x.spent)} ki kharidari ki hai` : 'abhi tak kuch nahi kharida hai'}. ${due ? `Udhaar ${rs(x.balance)} hai.` : 'Koi udhaar nahi hai.'}`),
    card: { title: 'Customer', name: n, link: `/customers/${e.id}`, stats: [
      { label: 'Udhaar', paise: Math.max(x.balance, 0), tone: due ? 'red' : 'green' }, { label: 'Total spent', paise: x.spent }, { label: 'Visits', text: x.visits }, { label: 'Last visit', text: day(x.last_visit, c) || '-' },
      { label: 'Mobile', text: x.mobile ?? '-' }, ...(due && x.oldest_due ? [{ label: 'Oldest due date', text: day(x.oldest_due, c), tone: x.oldest_due < localDate(c.tz) ? 'red' as const : undefined }] : [])],
    rows: [...bills.slice(0, 5).map((b: any) => billRow(b, c, false)), ...ledger.filter((l: any) => l.amount < 0 && l.mode !== 'bill').slice(0, 5).map((l: any) => ({ title: 'Payment received', sub: day(l.created_at, c), paise: -l.amount, tone: 'green' as const }))] } }
  }
  if (e.kind === 'item') {
    const { item: x } = await c.get(`/items/${e.id}`)
    return { focus, say: tri(c.lang, `${n}: ${x.stock} left in stock, selling price ${rs(x.price_paise)}.`, `${n}: स्टॉक में ${x.stock} बचे हैं, बिक्री भाव ${rs(x.price_paise)} है।`, `${n}: stock mein ${x.stock} bache hain, selling price ${rs(x.price_paise)} hai.`),
      card: { title: 'Product', name: n, link: `/stock/${e.id}`, stats: [{ label: 'In stock', text: x.stock, tone: x.stock <= 0 ? 'red' : x.stock <= x.low_stock_at ? 'amber' : 'green' }, { label: 'Selling price', paise: x.price_paise },
        ...(x.cost_paise === undefined ? [] : [{ label: 'Cost price', paise: x.cost_paise }, { label: 'Profit per piece', paise: x.profit_paise }]), ...(x.category ? [{ label: 'Category', text: x.category }] : []), ...(x.sku ? [{ label: 'SKU', text: x.sku }] : [])], rows: [] } }
  }
  if (e.kind === 'supplier') {
    const [{ suppliers }, { purchases }] = await Promise.all([c.get('/suppliers'), c.get(`/purchases?supplierId=${e.id}`)])
    const x = suppliers.find((r: any) => r.id === e.id) ?? {}
    return { focus, say: tri(c.lang, `You owe ${n} ${rs(x.owed ?? 0)}. ${purchases.length} orders so far.`, `${n} को ${rs(x.owed ?? 0)} देने हैं। अब तक ${purchases.length} ऑर्डर।`, `${n} ko ${rs(x.owed ?? 0)} dene hain. Ab tak ${purchases.length} order.`),
      card: { title: 'Supplier', name: n, link: '/purchases', stats: [{ label: 'You owe', paise: x.owed ?? 0, tone: x.owed ? 'red' : 'green' }, { label: 'Mobile', text: x.mobile || '-' }, { label: 'Last purchase', text: day(x.last_purchase, c) || '-' }],
        rows: purchases.slice(0, 10).map((p: any) => purchaseRow(p, c, false)), total: purchases.length } }
  }
  const { employee: x, payments, attendance } = await c.get(`/employees/${e.id}`)
  const present = attendance.reduce((t: number, a: any) => t + (a.status === 'present' ? 1 : a.status === 'half_day' ? 0.5 : 0), 0)
  return { focus, say: tri(c.lang, `${n}: present ${present} days this month.`, `${n}: इस महीने ${present} दिन हाज़िर।`, `${n}: is mahine ${present} din haazir.`),
    card: { title: 'Employee', name: n, link: '/employees', stats: [{ label: 'Present this month', text: present }, ...(x.salary_paise === undefined ? [] : [{ label: 'Salary', paise: x.salary_paise }]), { label: 'Mobile', text: x.mobile || '-' }],
      rows: payments.slice(0, 10).map((p: any) => ({ title: 'Salary paid', sub: day(p.paid_on, c), paise: p.amount })), total: payments.length } }
}
const purchaseRow = (p: any, c: Ctx, name = true) => ({ title: name ? p.supplier_name || 'Supplier' : p.supplier_bill_no || `#${p.id}`, sub: day(p.bill_date ?? p.created_at, c), paise: p.total, tone: p.status !== 'cancelled' && p.total > p.paid ? 'red' as const : undefined })

const run: Record<Step['tool'], (s: Step, c: Ctx) => Promise<Answer>> = {
  profile,
  async today(_s, c) {
    const x = await c.get('/dashboard')
    return { say: tri(c.lang, `Today's sales are ${rs(x.today.sales)} from ${x.today.bills} bills.`, `आज की बिक्री ${rs(x.today.sales)} है, ${x.today.bills} बिल से।`, `Aaj ki bikri ${rs(x.today.sales)} hai, ${x.today.bills} bill se.`),
      card: { title: 'Today', link: '/', stats: [{ label: 'Sales', paise: x.today.sales }, { label: 'Bills', text: x.today.bills }, ...(x.today.profit === undefined ? [] : [{ label: 'Profit', paise: x.today.profit }]), { label: 'Cash received', paise: x.cashToday },
        ...(x.expensesToday === undefined ? [] : [{ label: 'Expenses', paise: x.expensesToday }]), { label: 'Total udhaar', paise: x.udhaarDue, tone: x.udhaarDue > 0 ? 'red' : 'green' }, { label: 'Low stock items', text: x.lowStock, tone: x.lowStock ? 'amber' : undefined }], rows: [] } }
  },
  async report(s, c) {
    const r = dates(s, localDate(c.tz)), w = when(r, c), W = w[0].toUpperCase() + w.slice(1), f = pick(s.filter, ['summary', 'profit', 'top_items', 'categories', 'payments', 'gst', 'compare'], 'summary')
    const x = await c.get(`/reports?from=${r.from}&to=${r.to}`), base = { title: 'Report', name: `${day(r.from, c)}${r.from === r.to ? '' : ' - ' + day(r.to, c)}`, link: '/reports' }
    if (f === 'top_items') {
      const l = [...x.topItems].sort((a, b) => b.qty - a.qty)
      return { say: l.length ? tri(c.lang, `Best seller ${w}: ${l[0].name}, ${l[0].qty} sold.`, `${W} सबसे ज़्यादा बिका: ${l[0].name}, ${l[0].qty} पीस।`, `${W} sabse zyada bika: ${l[0].name}, ${l[0].qty} piece.`) : tri(c.lang, `No sales ${w}.`, `${W} कोई बिक्री नहीं हुई।`, `${W} koi bikri nahi hui.`),
        card: { ...base, title: 'Top products by profit', stats: [], rows: l.slice(0, 10).map(i => ({ title: i.name, sub: `× ${i.qty}`, paise: i.sales })) } }
    }
    if (f === 'compare') {
      const n = Math.round((+new Date(r.to) - +new Date(r.from)) / 86400000) + 1, to = plus(r.from, -1), from = plus(to, 1 - n)
      const y = await c.get(`/reports?from=${from}&to=${to}`), diff = x.billed - y.billed, pct = y.billed ? ` (${diff > 0 ? '+' : ''}${Math.round(diff * 100 / y.billed)}%)` : ''
      const before = from === to ? day(from, c) : `${day(from, c)} - ${day(to, c)}`
      return { say: tri(c.lang, `Sales ${w}: ${rs(x.billed)}. Before that (${before}): ${rs(y.billed)}. Difference ${rs(diff)}${pct}.`, `${W} बिक्री ${rs(x.billed)}। उससे पहले (${before}) ${rs(y.billed)}। अंतर ${rs(diff)}${pct}।`, `${W} bikri ${rs(x.billed)}. Usse pehle (${before}) ${rs(y.billed)}. Farq ${rs(diff)}${pct}.`),
        card: { ...base, stats: [{ label: 'Sales', paise: x.billed }, { label: 'Sales before', paise: y.billed }, { label: 'Net profit', paise: x.netProfit }, { label: 'Net profit before', paise: y.netProfit }, { label: 'Bills', text: x.bills }, { label: 'Bills before', text: y.bills }], rows: [] } }
    }
    const rows = f === 'categories' ? x.byCategory.map((i: any) => ({ title: i.category, paise: i.sales })) : f === 'payments' ? x.paymentsReceived.map((p: any) => ({ title: p.mode === 'upi' ? 'UPI' : p.mode[0].toUpperCase() + p.mode.slice(1), sub: p.kind, paise: p.total })) : []
    return { say: f === 'profit'
      ? tri(c.lang, `Net profit ${w}: ${rs(x.netProfit)}, after ${rs(x.expenses)} expenses.`, `${W} शुद्ध मुनाफ़ा ${rs(x.netProfit)} है, ${rs(x.expenses)} खर्च निकालकर।`, `${W} net profit ${rs(x.netProfit)} hai, ${rs(x.expenses)} kharcha nikaalkar.`)
      : f === 'gst' ? tri(c.lang, `GST billed ${w}: ${rs(x.gst.cgst + x.gst.sgst + x.gst.igst)}.`, `${W} बिलों में GST ${rs(x.gst.cgst + x.gst.sgst + x.gst.igst)}।`, `${W} bills mein GST ${rs(x.gst.cgst + x.gst.sgst + x.gst.igst)}.`)
      : tri(c.lang, `Sales ${w}: ${rs(x.billed)} from ${x.bills} bills.`, `${W} बिक्री ${rs(x.billed)}, ${x.bills} बिल से।`, `${W} bikri ${rs(x.billed)}, ${x.bills} bill se.`),
    card: { ...base, rows, stats: f === 'gst' ? [{ label: 'Taxable', paise: x.gst.taxable }, { label: 'CGST', paise: x.gst.cgst }, { label: 'SGST', paise: x.gst.sgst }, { label: 'IGST', paise: x.gst.igst }]
      : [{ label: 'Sales', paise: x.billed }, { label: 'Bills', text: x.bills }, { label: 'Gross profit', paise: x.grossProfit }, { label: 'Expenses', paise: x.expenses }, { label: 'Net profit', paise: x.netProfit, tone: x.netProfit < 0 ? 'red' : 'green' }] } }
  },
  async customers(s, c) {
    const f = pick(s.filter, ['due', 'overdue', 'vip', 'regular', 'new', 'inactive', 'all'], 'all')
    if (f === 'due' || f === 'overdue') { // sorted by the oldest due date, with a total over everyone
      const x = await c.get('/khata/overdue'), l = x.customers.filter((r: any) => f === 'due' || r.overdue), sum = l.reduce((t: number, r: any) => t + r.balance, 0)
      return { say: l.length ? tri(c.lang, `${l.length} ${l.length === 1 ? 'customer owes' : 'customers owe'} ${rs(sum)}${f === 'overdue' ? ' past the due date' : ''}.`, `${l.length} ${l.length === 1 ? 'ग्राहक' : 'ग्राहकों'} पर ${rs(sum)} ${f === 'overdue' ? 'का उधार देर से है' : 'उधार है'}।`, `${l.length} ${l.length === 1 ? 'customer' : 'customers'} par ${rs(sum)} ${f === 'overdue' ? 'ka udhaar late hai' : 'udhaar hai'}.`) : tri(c.lang, 'No udhaar to collect.', 'वसूलने के लिए कोई उधार नहीं है।', 'Vasoolne ke liye koi udhaar nahi hai.'),
        card: { title: f === 'due' ? 'Udhaar to collect' : 'Overdue', link: `/customers?segment=${f}`, stats: [{ label: 'Total udhaar', paise: sum, tone: sum ? 'red' : 'green' }], total: l.length,
          rows: l.slice(0, 10).map((r: any) => ({ title: r.name, sub: day(r.oldest_due, c), paise: r.balance, tone: r.overdue ? 'red' : 'amber', link: `/customers/${r.id}` })) } }
    }
    const x = await c.get(`/customers?limit=10${f === 'all' ? '' : `&segment=${f}`}`)
    return { say: tri(c.lang, `${x.total} ${f === 'all' ? '' : f + ' '}customers.`, `${x.total} ग्राहक।`, `${x.total} customers.`),
      card: { title: 'Customers', link: `/customers${f === 'all' ? '' : `?segment=${f}`}`, stats: [], total: x.total, rows: x.customers.map((r: any) => ({ title: r.name, sub: day(r.last_visit, c), paise: r.spent, link: `/customers/${r.id}` })) } }
  },
  async bills(s, c) {
    const e = s.who ? one(c, s.who, ['customer']) : undefined, f = pick(s.filter, ['unpaid', 'partial', 'paid', 'cancelled', 'all'], 'all')
    const r = s.period || s.from || s.to ? dates(s, localDate(c.tz)) : undefined, q = new URLSearchParams({ limit: '10' })
    if (e) q.set('customerId', String(e.id))
    if (r) { q.set('from', r.from); q.set('to', r.to) }
    if (f === 'cancelled') { q.set('status', f); q.set('limit', '200') } else if (f !== 'all') { q.set('payStatus', f); q.set('status', 'active') }
    const x = await c.get(`/bills?${q}`), w = r ? ' ' + when(r, c) : '', of = e ? `${e.name}: ` : ''
    if (f === 'unpaid') { // to a shopkeeper a part-paid bill is still unpaid
      q.set('payStatus', 'partial'); const y = await c.get(`/bills?${q}`)
      x.bills = [...x.bills, ...y.bills].sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at))
      for (const k of ['count', 'total', 'outstanding']) x.summary[k] += y.summary[k]
    }
    const n = f === 'cancelled' ? x.bills.length : x.summary.count
    const money = f === 'cancelled' ? '' : `, ${rs(x.summary.total)}`
    return { focus: e && { kind: e.kind, id: e.id }, say: `${of}${tri(c.lang, `${n} ${f === 'all' ? '' : f + ' '}bills${w}${money}.`, `${w.trim()} ${n} बिल${money}।`, `${w.trim()} ${n} bill${money}.`).trim()}`,
      card: { title: 'Bills', name: e?.name, link: e ? `/customers/${e.id}` : '/bills', stats: f !== 'cancelled' ? [{ label: 'Total', paise: x.summary.total }, { label: 'Due', paise: x.summary.outstanding, tone: x.summary.outstanding ? 'red' : 'green' }] : [], total: n, rows: x.bills.slice(0, 10).map((b: any) => billRow(b, c, !e)) } }
  },
  async bill(s, c) {
    const raw = c.labels[s.who ?? '']?.raw ?? s.who ?? ''
    if (!/\d/.test(raw)) throw new NotFound(raw)
    const { bills } = await c.get(`/bills?limit=200&q=${encodeURIComponent(raw)}`)
    const hits = bills.filter((b: any) => b.bill_no.toLowerCase() === raw.toLowerCase() || b.bill_no.replace(/^.*?0*(\d+)$/, '$1') === raw.replace(/^0+/, ''))
    if (!hits.length) throw new NotFound(raw)
    if (hits.length > 1) return { say: tri(c.lang, `${hits.length} bills match ${raw}.`, `${raw} से ${hits.length} बिल मिले।`, `${raw} se ${hits.length} bill mile.`), card: { title: 'Bills', link: '/bills', stats: [], rows: hits.slice(0, 10).map((b: any) => billRow(b, c)) } }
    const { bill: b, lines } = await c.get(`/bills/${hits[0].id}`), due = b.status === 'cancelled' ? 0 : b.total - b.amount_paid
    return { focus: b.customer_id ? { kind: 'customer', id: b.customer_id } : undefined, say: b.status === 'cancelled' ? tri(c.lang, `Bill ${b.bill_no} was cancelled.`, `बिल ${b.bill_no} रद्द है।`, `Bill ${b.bill_no} cancel hai.`)
      : tri(c.lang, `Bill ${b.bill_no}: ${rs(b.total)}, ${due > 0 ? `${rs(due)} due` : 'fully paid'}.`, `बिल ${b.bill_no}: ${rs(b.total)}, ${due > 0 ? `${rs(due)} बाकी` : 'पूरा भुगतान हो गया'}।`, `Bill ${b.bill_no}: ${rs(b.total)}, ${due > 0 ? `${rs(due)} baaki` : 'poora paid'}.`),
    card: { title: 'Bill', name: b.bill_no, link: `/bills/${b.id}`, stats: [{ label: 'Total', paise: b.total }, { label: 'Due', paise: due, tone: due > 0 ? 'red' : 'green' }, { label: 'Customer', text: b.customer_name || '-' }, { label: 'Date', text: day(b.created_at, c) }], rows: lines.map((l: any) => ({ title: l.name, sub: `× ${l.qty}`, paise: l.total_paise ?? l.taxable_paise })) } }
  },
  async stock(s, c) {
    const f = pick(s.filter, ['low', 'out', 'all'], 'all')
    if (s.who) {
      const l = resolve(c, s.who, ['category', 'item'])
      if (l.length === 1 && l[0].kind === 'item') return profile({ ...s, tool: 'profile', filter: 'item' }, c)
      const cat = l.find(e => e.kind === 'category')
      const items = cat ? (await c.get(`/items?limit=200&category=${encodeURIComponent(cat.name)}`)).items : await Promise.all(l.slice(0, 10).map(async e => (await c.get(`/items/${e.id}`)).item))
      const list = items.filter((i: any) => f === 'all' || (f === 'out' ? i.stock <= 0 : i.stock <= i.low_stock_at)), n = list.reduce((t: number, i: any) => t + Math.max(i.stock, 0), 0), name = cat?.name ?? c.labels[s.who]?.raw ?? ''
      const count = !cat && l.length > 10 ? l.length : list.length // only the first 10 are read, so their sum is not said
      return { say: count > list.length ? tri(c.lang, `${count} products match ${name}. Here are 10.`, `${name} के ${count} प्रोडक्ट हैं। यहाँ 10 हैं।`, `${name} ke ${count} product hain. Yahan 10 hain.`) : tri(c.lang, `${name}: ${n} pieces in ${count} products.`, `${name}: ${count} प्रोडक्ट में ${n} पीस।`, `${name}: ${count} product mein ${n} piece.`), card: { title: 'Stock', name, link: '/stock', stats: [], total: count, rows: list.slice(0, 10).map(stockRow) } }
    }
    const x = await c.get(`/items?limit=10&sort=stock${f === 'all' ? '' : `&filter=${f}`}`), z = x.summary
    return { say: f === 'low' ? tri(c.lang, `${z.low} products are low and ${z.out} are out of stock.`, `${z.low} प्रोडक्ट कम हैं और ${z.out} ख़त्म हैं।`, `${z.low} product kam hain aur ${z.out} khatam hain.`)
      : f === 'out' ? tri(c.lang, `${z.out} products are out of stock.`, `${z.out} प्रोडक्ट ख़त्म हैं।`, `${z.out} product khatam hain.`) : tri(c.lang, `${z.count} products. ${z.low} low, ${z.out} out of stock.`, `कुल ${z.count} प्रोडक्ट। ${z.low} कम, ${z.out} ख़त्म।`, `Kul ${z.count} product. ${z.low} kam, ${z.out} khatam.`),
    card: { title: 'Stock', link: `/stock${f === 'all' ? '' : `?filter=${f}`}`, stats: [{ label: 'Low', text: z.low, tone: z.low ? 'amber' : undefined }, { label: 'Out of stock', text: z.out, tone: z.out ? 'red' : undefined }, ...(z.stock_value === undefined ? [] : [{ label: 'Stock value at cost', paise: z.stock_value }])], total: x.total, rows: x.items.map(stockRow) } }
  },
  async expenses(s, c) {
    const r = dates(s, localDate(c.tz), 'this_month'), w = when(r, c), x = await c.get(`/expenses?from=${r.from}&to=${r.to}`)
    return { say: tri(c.lang, `Expenses ${w}: ${rs(x.total)} in ${x.count} entries.`, `${w} का खर्च ${rs(x.total)}, ${x.count} एंट्री।`, `${w[0].toUpperCase() + w.slice(1)} ka kharcha ${rs(x.total)}, ${x.count} entry.`),
      card: { title: 'Expenses', link: '/expenses', stats: x.byCategory.slice(0, 6).map((i: any) => ({ label: i.category, paise: i.total })), total: x.count, rows: x.entries.slice(0, 10).map((e: any) => ({ title: e.title || e.category_name, sub: day(e.spent_on, c), paise: e.amount })) } }
  },
  async purchases(s, c) {
    const e = s.who ? one(c, s.who, ['supplier']) : undefined, x = await c.get(`/purchases${e ? `?supplierId=${e.id}` : ''}`), l = s.filter === 'open' ? x.open : x.purchases
    return { focus: e && { kind: e.kind, id: e.id }, say: tri(c.lang, `${l.length} purchase orders, ${x.open.length} still open.`, `${l.length} ख़रीद ऑर्डर, ${x.open.length} अभी खुले।`, `${l.length} purchase order, ${x.open.length} abhi open.`), card: { title: 'Purchases', name: e?.name, link: '/purchases', stats: [], total: l.length, rows: l.slice(0, 10).map((p: any) => purchaseRow(p, c)) } }
  },
  async suppliers(_s, c) {
    const l = [...(await c.get('/suppliers')).suppliers].sort((a, b) => (b.owed ?? 0) - (a.owed ?? 0)), sum = l.reduce((t, r) => t + (r.owed ?? 0), 0)
    return { say: tri(c.lang, `You owe ${rs(sum)} to suppliers.`, `सप्लायरों को ${rs(sum)} देने हैं।`, `Suppliers ko ${rs(sum)} dene hain.`), card: { title: 'Suppliers', link: '/purchases', stats: [{ label: 'You owe', paise: sum, tone: sum ? 'red' : 'green' }], total: l.length, rows: l.slice(0, 10).map(r => ({ title: r.name, sub: r.mobile || undefined, paise: r.owed ?? 0 })) } }
  },
  async offers(s, c) {
    const { offers } = await c.get('/offers'), on = offers.filter((o: any) => o.state === 'active'), l = s.filter === 'all' ? offers : on
    return { say: tri(c.lang, `${on.length} offers are running.`, `${on.length} ऑफ़र चालू हैं।`, `${on.length} offer chalu hain.`), card: { title: 'Offers', link: '/offers', stats: [], total: l.length, rows: l.slice(0, 10).map((o: any) => ({ title: o.name, sub: o.code ?? undefined, text: `× ${o.used}`, tone: o.state === 'active' ? 'green' : undefined })) } }
  },
  async employees(_s, c) {
    const x = await c.get('/employees'), l = x.employees.filter((e: any) => e.status === 'active')
    return { say: tri(c.lang, `${x.active} employees are active.`, `${x.active} कर्मचारी काम पर हैं।`, `${x.active} employee active hain.`), card: { title: 'Employees', link: '/employees', stats: [], total: l.length, rows: l.slice(0, 10).map((e: any) => ({ title: e.name, sub: e.role, ...(e.salary_paise === undefined ? {} : { paise: e.salary_paise }) })) } }
  },
  async whatsapp(_s, c) {
    const { logs } = await c.get('/whatsapp/logs?limit=10')
    return { say: logs.length ? tri(c.lang, `Last ${logs.length} WhatsApp messages.`, `पिछले ${logs.length} WhatsApp संदेश।`, `Pichle ${logs.length} WhatsApp message.`) : tri(c.lang, 'No WhatsApp messages yet.', 'अभी कोई WhatsApp संदेश नहीं।', 'Abhi koi WhatsApp message nahi.'),
      card: { title: 'WhatsApp', stats: [], rows: logs.map((l: any) => ({ title: c.entities.find(e => e.kind === 'customer' && e.id === l.customer_id)?.name ?? l.to_mobile, sub: day(l.created_at, c), text: l.status, tone: l.status === 'failed' ? 'red' : undefined })) } }
  },
  async tokens(_s, c) {
    const x = await c.get('/tokens')
    return { say: tri(c.lang, `${x.waiting.length} waiting, ${x.servedToday} served today.`, `${x.waiting.length} इंतज़ार में, आज ${x.servedToday} हो गए।`, `${x.waiting.length} waiting, aaj ${x.servedToday} ho gaye.`),
      card: { title: 'Tokens', stats: [{ label: 'Now serving', text: x.serving?.number ?? '-' }, { label: 'Waiting', text: x.waiting.length }, { label: 'Served today', text: x.servedToday }], rows: x.waiting.slice(0, 10).map((t: any) => ({ title: `#${t.number}`, sub: t.customer_name ?? undefined })) } }
  },
  async qr(s, c) {
    if (!s.who) return { say: tri(c.lang, 'Print QR labels for your products here.', 'अपने प्रोडक्ट के QR लेबल यहाँ से प्रिंट करें।', 'Apne products ke QR label yahan se print karein.'), card: { title: 'QR labels', link: '/stock/labels', stats: [], rows: [] } }
    const e = one(c, s.who, ['item']), x = await c.get(`/qr/items/${e.id}`)
    return { focus: { kind: 'item', id: e.id }, say: tri(c.lang, `${x.name} has a QR label. Print it from here.`, `${x.name} का QR लेबल तैयार है। यहाँ से प्रिंट करें।`, `${x.name} ka QR label taiyaar hai. Yahan se print karein.`), card: { title: 'QR labels', name: x.name, link: '/stock/labels', stats: [{ label: 'Selling price', paise: x.pricePaise }], rows: [] } }
  },
  async backups(_s, c) {
    const b = (await c.get('/backups')).backups.find((x: any) => x.status === 'done')
    return { say: b ? tri(c.lang, `Last backup: ${day(b.created_at, c)}.`, `आख़िरी बैकअप: ${day(b.created_at, c)}।`, `Last backup: ${day(b.created_at, c)}.`) : tri(c.lang, 'No backup yet.', 'अभी कोई बैकअप नहीं है।', 'Abhi koi backup nahi hai.'), card: { title: 'Backups', link: '/backups', stats: b ? [{ label: 'Last backup', text: day(b.created_at, c) }] : [], rows: [] } }
  },
}
const stockRow = (i: any) => ({ title: i.name, sub: i.sku ?? undefined, text: i.stock, tone: i.stock <= 0 ? 'red' as const : i.stock <= i.low_stock_at ? 'amber' as const : undefined, link: `/stock/${i.id}` })

/** Aloud, "3 customers owe" is only half an answer: the first names are said too. The rest is on the screen. */
export function firstNames(s: Step, a: Answer, lang: Lang) {
  if (!a.card || !(s.tool === 'suppliers' || (s.tool === 'customers' && ['due', 'overdue'].includes(s.filter ?? '')) || (s.tool === 'stock' && !s.who && ['low', 'out'].includes(s.filter ?? '')))) return a.say
  const rows = a.card.rows.filter(r => r.paise !== 0), rest = (s.tool === 'suppliers' ? rows.length : a.card.total ?? 0) - 3
  if (!rows.length) return a.say
  const list = rows.slice(0, 3).map(r => (r.paise ? `${r.title} ${rs(r.paise)}` : r.title)).join(', ')
  return `${a.say} ${tri(lang, `${list}${rest > 0 ? ` and ${rest} more` : ''}.`, `${list}${rest > 0 ? ` और ${rest} और` : ''}।`, `${list}${rest > 0 ? ` aur ${rest} aur` : ''}.`)}`
}

/** Runs one step. Choose passes through (the person must pick); what is missing or not allowed becomes a sentence. */
export async function runStep(s: Step, c: Ctx): Promise<Answer> {
  try { return await run[s.tool](s, c) } catch (e) {
    if (e instanceof NotFound) return { say: e.raw ? tri(c.lang, `I could not find "${e.raw}" in your records.`, `"${e.raw}" आपके रिकॉर्ड में नहीं मिला।`, `"${e.raw}" aapke record mein nahi mila.`) : tri(c.lang, 'Please say the name too.', 'कृपया नाम भी बताइए।', 'Naam bhi bataiye.') }
    const status = (e as { status?: number }).status
    if (status === 403) return { say: tri(c.lang, 'This part is switched off for your shop.', 'यह हिस्सा आपकी दुकान के लिए बंद है।', 'Yeh hissa aapki dukaan ke liye band hai.') }
    if (status === 404) return { say: tri(c.lang, 'That record no longer exists.', 'वह रिकॉर्ड अब नहीं है।', 'Woh record ab nahi hai.') }
    throw e
  }
}
