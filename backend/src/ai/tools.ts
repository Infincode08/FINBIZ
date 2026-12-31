import { rs } from '../bill'
import { localDate } from '../util'
import type { Entity, Kind, Label, Lang } from './mask'
import { having, similar } from './mask'
import { MODE_NAME } from './models'
import type { Step } from './models'
import { isHindi } from './words'

// The assistant's read tools. Each reads through the app's own GET routes as the logged-in user, so permissions, modules and
// figures are exactly those of the screens, and builds the answer from a template: no number ever comes from an AI.

type Tone = 'red' | 'green' | 'amber'
type Value = { paise?: number; text?: string | number; tone?: Tone }
export type Card = {
  title: string
  name?: string
  link?: string
  stats: (Value & { label: string })[]
  rows: (Value & { title: string; sub?: string; link?: string })[]
  total?: number
  /** Words to show in full, such as a message about to be sent. */ note?: string
}
export type Focus = { kind: Kind; id: number }
export type Answer = { say: string; card?: Card; focus?: Focus; /** What this one customer owes, in paise. */ owes?: number }
export type Choice = { label: string; options: { id: string; kind: Kind; name: string; hint?: string }[] }
export type Ctx = {
  get: (path: string) => Promise<any>
  tz: string
  lang: Lang
  labels: Record<string, Label>
  entities: Entity[]
  focus?: Focus
  picks: Record<string, string>
  /** Words of the question. */ asked?: string[]
}
/** The question names something that fits several records: the person picks, the AI never does. */
export class Choose extends Error {
  choice: Choice
  constructor(choice: Choice) {
    super('choose')
    this.choice = choice
  }
}
class NotFound extends Error {
  raw: string
  constructor(raw: string) {
    super('not found')
    this.raw = raw
  }
}

export const tri = (lang: Lang, en: string, hi: string, hing: string) => (lang === 'hi' ? hi : lang === 'hinglish' ? hing : en)

// ---- who ----
const ref = (e: Focus) => `${e.kind}:${e.id}`
function resolve(c: Ctx, who: string | null | undefined, kinds: Kind[]): Entity[] {
  if (!who) throw new NotFound('')
  const find = (r: string) => c.entities.find(e => ref(e) === r)
  if (who === 'LAST') {
    const e = c.focus && find(ref(c.focus))
    if (e && kinds.includes(e.kind)) return [e]
    throw new NotFound('')
  }
  const l = c.labels[who]
  if (!l) throw new NotFound('')
  if (c.picks[who]) {
    const e = find(c.picks[who])
    if (e && kinds.includes(e.kind)) return [e]
  }
  const found = l.found.filter(e => kinds.includes(e.kind))
  if (found.length) return found
  if (kinds.includes('item') && l.found.length) {
    const part = having(
      l.raw,
      c.entities.filter(e => e.kind === 'item'),
    )
    if (part.length) return part
  }
  const stem = having(
    l.raw.replace(/(?:on|e|o)(?=\s|$)/gi, 'a').replace(/े(?=\s|$)/g, 'ा'),
    c.entities.filter(e => kinds.includes(e.kind)),
  ) // "kurte"
  if (stem.length && l.raw.length > 3) return stem
  const near = similar(
    l.raw,
    c.entities.filter(e => kinds.includes(e.kind)),
  )
  if (near.length === 1 && isHindi(l.raw) && l.raw.length > 8) return near // a long name only the script changed: ब्लू कॉटन कुर्ता
  if (near.length) throw choose(who, near)
  if (l.stray) {
    // not a name at all: the one record that was named is meant, or the name is still missing
    const real = Object.values(c.labels)
      .map(x => x.found.filter(e => kinds.includes(e.kind)))
      .filter(x => x.length)
    if (real.length === 1) return real[0]
    if (!kinds.includes('item')) throw new NotFound('')
  }
  throw new NotFound(l.raw)
}
const choose = (label: string, list: Entity[]) =>
  new Choose({
    label,
    options: list
      .slice(0, 8)
      .map(e => ({ id: ref(e), kind: e.kind, name: e.name, hint: e.mobile ? `••${e.mobile.slice(-4)}` : undefined })),
  })
export function one(c: Ctx, who: string | null | undefined, kinds: Kind[]) {
  const l = resolve(c, who, kinds)
  if (l.length > 1) throw choose(who!, l)
  return l[0]
}

// ---- when ----
export const plus = (d: string, n: number) => new Date(+new Date(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10)
export function dates(
  s: Pick<Step, 'period' | 'from' | 'to'>,
  today: string,
  fallback: Step['period'] = 'today',
): { from: string; to: string; period: NonNullable<Step['period']> } {
  const monday = plus(today, -((new Date(today + 'T00:00:00Z').getUTCDay() + 6) % 7)),
    first = today.slice(0, 8) + '01'
  let period = s.period ?? (s.from ? 'dates' : fallback!)
  if (period === 'dates' && !s.from && !s.to) period = fallback!
  const r = {
    today: [today, today],
    yesterday: [plus(today, -1), plus(today, -1)],
    this_week: [monday, today],
    last_week: [plus(monday, -7), plus(monday, -1)],
    this_month: [first, today],
    last_month: [plus(first, -1).slice(0, 8) + '01', plus(first, -1)],
    last_7_days: [plus(today, -6), today],
    last_30_days: [plus(today, -29), today],
    this_year: [today.slice(0, 5) + '01-01', today],
    dates: [s.from ?? s.to!, s.to ?? (s.from! > today ? s.from! : today)],
  }[period]
  return r[0] <= r[1] ? { from: r[0], to: r[1], period } : { from: r[1], to: r[0], period }
}
const PERIOD: Record<string, [string, string, string]> = {
  today: ['today', 'आज', 'aaj'],
  yesterday: ['yesterday', 'कल', 'kal'],
  this_week: ['this week', 'इस हफ़्ते', 'is hafte'],
  last_week: ['last week', 'पिछले हफ़्ते', 'pichle hafte'],
  this_month: ['this month', 'इस महीने', 'is mahine'],
  last_month: ['last month', 'पिछले महीने', 'pichle mahine'],
  last_7_days: ['in the last 7 days', 'पिछले 7 दिनों में', 'pichle 7 din mein'],
  last_30_days: ['in the last 30 days', 'पिछले 30 दिनों में', 'pichle 30 din mein'],
  this_year: ['this year', 'इस साल', 'is saal'],
}
export const day = (d: string | Date | null, c: Pick<Ctx, 'lang' | 'tz'>) =>
  d
    ? new Intl.DateTimeFormat(c.lang === 'hi' ? 'hi-IN' : 'en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: typeof d === 'string' && d.length === 10 ? 'UTC' : c.tz,
      }).format(new Date(d))
    : ''
const when = (r: ReturnType<typeof dates>, c: Ctx) => {
  if (r.period !== 'dates') return tri(c.lang, ...PERIOD[r.period])
  const a = day(r.from, c),
    b = day(r.to, c)
  return a === b ? tri(c.lang, `on ${a}`, `${a} को`, `${a} ko`) : tri(c.lang, `from ${a} to ${b}`, `${a} से ${b} तक`, `${a} se ${b} tak`)
}

// ---- shared rows ----
const billRow = (b: any, c: Ctx, name = true) => ({
  title: name ? b.customer_name || 'Walk-in customer' : b.bill_no,
  sub: `${name ? b.bill_no + ', ' : ''}${day(b.created_at, c)}`,
  paise: b.total,
  link: `/bills/${b.id}`,
  tone: b.status === 'cancelled' ? undefined : b.total - (b.returned ?? 0) > b.amount_paid ? ('red' as const) : ('green' as const),
})
const pick = (v: string | null | undefined, allowed: string[], fallback: string) => (v && allowed.includes(v) ? v : fallback)

async function profile(s: Step, c: Ctx): Promise<Answer> {
  const all: Kind[] = ['customer', 'item', 'supplier', 'employee']
  const e = one(c, s.who, all.includes(s.filter as Kind) ? [s.filter as Kind] : all),
    n = e.name,
    focus = { kind: e.kind, id: e.id }
  if (e.kind === 'customer') {
    const { customer: x, ledger, bills } = await c.get(`/customers/${e.id}`)
    const due = x.balance > 0,
      q = new Set(c.asked)
    const has = (...w: string[]) => w.some(x => q.has(x)),
      nothing = tri(c.lang, `${n} has not bought anything yet.`, `${n} ने अभी तक कुछ नहीं ख़रीदा है।`, `${n} ne abhi tak kuch nahi kharida hai.`)
    let one: string | undefined // a single thing was asked
    if (has('number', 'mobile'))
      one = tri(c.lang, `${n}'s number is ${x.mobile}.`, `${n} का नंबर ${x.mobile} है।`, `${n} ka number ${x.mobile} hai.`)
    else if (has('when', 'last') && has('pay')) {
      const p = ledger.find((l: any) => l.amount < 0)
      one = p
        ? tri(
            c.lang,
            `${n} last paid ${rs(-p.amount)} on ${day(p.created_at, c)}.`,
            `${n} ने पिछली बार ${day(p.created_at, c)} को ${rs(-p.amount)} दिए थे।`,
            `${n} ne pichhli baar ${day(p.created_at, c)} ko ${rs(-p.amount)} diye the.`,
          )
        : tri(
            c.lang,
            `${n} has not paid any udhaar yet.`,
            `${n} ने अभी तक उधार का कोई पैसा नहीं दिया है।`,
            `${n} ne abhi tak udhaar ka koi paisa nahi diya hai.`,
          )
    } else if (has('when', 'last', 'visit', 'purchase') && !has('udhaar')) {
      const b = bills.find((b: any) => b.status === 'active'),
        lines =
          b &&
          (await c.get(`/bills/${b.id}`)).lines
            .slice(0, 4)
            .map((l: any) => `${l.name} × ${l.qty}`)
            .join(', ')
      one = b
        ? tri(
            c.lang,
            `${n} last came on ${day(b.created_at, c)} and bought ${lines} for ${rs(b.total)}.`,
            `${n} पिछली बार ${day(b.created_at, c)} को आए थे: ${lines}, कुल ${rs(b.total)}।`,
            `${n} pichhli baar ${day(b.created_at, c)} ko aaye the: ${lines}, kul ${rs(b.total)}.`,
          )
        : nothing
    }
    const onlyDue = (q.has('udhaar') || q.has('pay') || q.has('collect')) && !['details', 'account', 'report', 'all'].some(w => q.has(w)) // answer what was asked; the card has the rest
    return {
      focus,
      owes: due ? x.balance : undefined,
      say:
        one ??
        (onlyDue
          ? due
            ? tri(c.lang, `${n} owes you ${rs(x.balance)}.`, `${n} पर ${rs(x.balance)} उधार है।`, `${n} par ${rs(x.balance)} udhaar hai.`)
            : tri(c.lang, `${n} owes you nothing.`, `${n} पर कोई उधार नहीं है।`, `${n} par koi udhaar nahi hai.`)
          : tri(
              c.lang,
              `${n} ${x.visits ? `has spent ${rs(x.spent)} in ${x.visits} ${x.visits === 1 ? 'visit' : 'visits'}` : 'has not bought anything yet'}. ${due ? `Udhaar is ${rs(x.balance)}.` : 'No udhaar.'}`,
              `${n} ने ${x.visits ? `${x.visits} बार में ${rs(x.spent)} की ख़रीदारी की है` : 'अभी तक कुछ नहीं ख़रीदा है'}। ${due ? `उधार ${rs(x.balance)} है।` : 'कोई उधार नहीं है।'}`,
              `${n} ne ${x.visits ? `${x.visits} baar mein ${rs(x.spent)} ki kharidari ki hai` : 'abhi tak kuch nahi kharida hai'}. ${due ? `Udhaar ${rs(x.balance)} hai.` : 'Koi udhaar nahi hai.'}`,
            )),
      card: {
        title: 'Customer',
        name: n,
        link: `/customers/${e.id}`,
        stats: [
          { label: 'Udhaar', paise: Math.max(x.balance, 0), tone: due ? 'red' : 'green' },
          { label: 'Total spent', paise: x.spent },
          { label: 'Visits', text: x.visits },
          { label: 'Last visit', text: day(x.last_visit, c) || '-' },
          { label: 'Mobile', text: x.mobile ?? '-' },
          ...(due && x.oldest_due
            ? [
                {
                  label: 'Oldest due date',
                  text: day(x.oldest_due, c),
                  tone: x.oldest_due < localDate(c.tz) ? ('red' as const) : undefined,
                },
              ]
            : []),
        ],
        rows: [
          ...bills.slice(0, 5).map((b: any) => billRow(b, c, false)),
          ...ledger
            .filter((l: any) => l.amount < 0 && l.mode !== 'bill')
            .slice(0, 5)
            .map((l: any) => ({ title: 'Payment received', sub: day(l.created_at, c), paise: -l.amount, tone: 'green' as const })),
        ],
      },
    }
  }
  if (e.kind === 'item') {
    const { item: x } = await c.get(`/items/${e.id}`),
      q = new Set(c.asked),
      cost = x.cost_paise !== undefined
    const one =
      q.has('profit') && cost
        ? tri(
            c.lang,
            `You earn ${rs(x.profit_paise)} on each ${n}, ${x.margin_pct}%.`,
            `एक ${n} पर ${rs(x.profit_paise)} बचते हैं, ${x.margin_pct}%।`,
            `Ek ${n} par ${rs(x.profit_paise)} bachte hain, ${x.margin_pct}%.`,
          )
        : (q.has('cost') || q.has('purchase')) && cost
          ? tri(
              c.lang,
              `${n} costs you ${rs(x.cost_paise)}.`,
              `${n} आपको ${rs(x.cost_paise)} का पड़ता है।`,
              `${n} aapko ${rs(x.cost_paise)} ka padta hai.`,
            )
          : q.has('price')
            ? tri(
                c.lang,
                `${n} sells for ${rs(x.price_paise)}.`,
                `${n} का भाव ${rs(x.price_paise)} है।`,
                `${n} ka bhav ${rs(x.price_paise)} hai.`,
              )
            : undefined
    return {
      focus,
      say:
        one ??
        tri(
          c.lang,
          `${n}: ${x.stock} left in stock, selling price ${rs(x.price_paise)}.`,
          `${n}: स्टॉक में ${x.stock} बचे हैं, बिक्री भाव ${rs(x.price_paise)} है।`,
          `${n}: stock mein ${x.stock} bache hain, selling price ${rs(x.price_paise)} hai.`,
        ),
      card: {
        title: 'Product',
        name: n,
        link: `/stock/${e.id}`,
        stats: [
          { label: 'In stock', text: x.stock, tone: x.stock <= 0 ? 'red' : x.stock <= x.low_stock_at ? 'amber' : 'green' },
          { label: 'Selling price', paise: x.price_paise },
          ...(x.cost_paise === undefined
            ? []
            : [
                { label: 'Cost price', paise: x.cost_paise },
                { label: 'Profit per piece', paise: x.profit_paise },
              ]),
          ...(x.category ? [{ label: 'Category', text: x.category }] : []),
          ...(x.sku ? [{ label: 'SKU', text: x.sku }] : []),
        ],
        rows: [],
      },
    }
  }
  if (e.kind === 'supplier') {
    const [{ suppliers }, { purchases }] = await Promise.all([c.get('/suppliers'), c.get(`/purchases?supplierId=${e.id}`)])
    const x = suppliers.find((r: any) => r.id === e.id) ?? {}
    const q = new Set(c.asked),
      latest = purchases[0],
      just =
        q.has('number') || q.has('mobile')
          ? x.mobile
            ? tri(c.lang, `${n}'s number is ${x.mobile}.`, `${n} का नंबर ${x.mobile} है।`, `${n} ka number ${x.mobile} hai.`)
            : undefined
          : (q.has('last') || q.has('when')) && latest
            ? tri(
                c.lang,
                `The last order from ${n} was on ${day(latest.bill_date, c)}, ${rs(latest.total)}.`,
                `${n} से पिछला माल ${day(latest.bill_date, c)} को आया था, ${rs(latest.total)} का।`,
                `${n} se pichhla maal ${day(latest.bill_date, c)} ko aaya tha, ${rs(latest.total)} ka.`,
              )
            : undefined
    return {
      focus,
      say:
        just ??
        tri(
          c.lang,
          `You owe ${n} ${rs(x.owed ?? 0)}. ${purchases.length} orders so far.`,
          `${n} को ${rs(x.owed ?? 0)} देने हैं। अब तक ${purchases.length} ऑर्डर।`,
          `${n} ko ${rs(x.owed ?? 0)} dene hain. Ab tak ${purchases.length} order.`,
        ),
      card: {
        title: 'Supplier',
        name: n,
        link: '/purchases',
        stats: [
          { label: 'You owe', paise: x.owed ?? 0, tone: x.owed ? 'red' : 'green' },
          { label: 'Mobile', text: x.mobile || '-' },
          { label: 'Last purchase', text: day(x.last_purchase, c) || '-' },
        ],
        rows: purchases.slice(0, 10).map((p: any) => purchaseRow(p, c, false)),
        total: purchases.length,
      },
    }
  }
  const { employee: x, payments, attendance } = await c.get(`/employees/${e.id}`)
  const present = attendance.reduce((t: number, a: any) => t + (a.status === 'present' ? 1 : a.status === 'half_day' ? 0.5 : 0), 0)
  const q = new Set(c.asked),
    left = owedSalary(x, payments, localDate(c.tz)),
    just =
      (q.has('salary') || q.has('pay') || q.has('payable')) && x.salary_paise !== undefined
        ? (q.has('udhaar') || q.has('left') || q.has('payable')) && left !== undefined
          ? tri(
              c.lang,
              `${rs(left)} of ${n}'s salary is left to pay this month.`,
              `${n} की इस महीने की ${rs(left)} सैलरी देनी बाकी है।`,
              `${n} ki is mahine ki ${rs(left)} salary deni baki hai.`,
            )
          : tri(
              c.lang,
              `${n}'s salary is ${rs(x.salary_paise)}${x.salary_type === 'monthly' ? ' a month' : ''}.`,
              `${n} की सैलरी ${rs(x.salary_paise)}${x.salary_type === 'monthly' ? ' महीना' : ''} है।`,
              `${n} ki salary ${rs(x.salary_paise)}${x.salary_type === 'monthly' ? ' mahina' : ''} hai.`,
            )
        : (q.has('number') || q.has('mobile')) && x.mobile
          ? tri(c.lang, `${n}'s number is ${x.mobile}.`, `${n} का नंबर ${x.mobile} है।`, `${n} ka number ${x.mobile} hai.`)
          : undefined
  return {
    focus,
    say:
      just ??
      tri(
        c.lang,
        `${n}: present ${present} days this month.`,
        `${n}: इस महीने ${present} दिन हाज़िर।`,
        `${n}: is mahine ${present} din haazir.`,
      ),
    card: {
      title: 'Employee',
      name: n,
      link: '/employees',
      stats: [
        { label: 'Present this month', text: present },
        ...(x.salary_paise === undefined ? [] : [{ label: 'Salary', paise: x.salary_paise }]),
        { label: 'Mobile', text: x.mobile || '-' },
      ],
      rows: payments.slice(0, 10).map((p: any) => ({ title: 'Salary paid', sub: day(p.paid_on, c), paise: p.amount })),
      total: payments.length,
    },
  }
}
/** What is left of this month's salary. Only a monthly salary has a fixed amount. */
export const owedSalary = (e: any, payments: any[], today: string) =>
  e.salary_paise && e.salary_type === 'monthly'
    ? Math.max(e.salary_paise - payments.filter(p => p.period === today.slice(0, 7)).reduce((t, p) => t + p.amount, 0), 0)
    : undefined
const purchaseRow = (p: any, c: Ctx, name = true) => ({
  title: name ? p.supplier_name || 'Supplier' : p.supplier_bill_no || `#${p.id}`,
  sub: day(p.bill_date ?? p.created_at, c),
  paise: p.total,
  tone: p.status !== 'cancelled' && p.total - (p.returned ?? 0) > p.paid ? ('red' as const) : undefined,
})

/** "Cash ₹500, UPI ₹200." from payment rows, which may have one mode more than once. */
const byMode = (l: { mode: string; total: number }[]) => {
  const m = new Map<string, number>()
  for (const r of l) m.set(r.mode, (m.get(r.mode) ?? 0) + r.total)
  return m.size ? [...m].map(([k, v]) => `${MODE_NAME[k] ?? k} ${rs(v)}`).join(', ') + '.' : ''
}

const run: Record<Step['tool'], (s: Step, c: Ctx) => Promise<Answer>> = {
  profile,
  async today(_s, c) {
    const x = await c.get('/dashboard'),
      money = c.asked?.some(w => w === 'money' || w === 'collect') && !c.asked.includes('sales'),
      sum = x.received.reduce((t: number, r: any) => t + r.total, 0)
    return {
      say: money
        ? tri(
            c.lang,
            `${rs(sum)} came in today. ${byMode(x.received)}`,
            `आज ${rs(sum)} आए। ${byMode(x.received)}`,
            `Aaj ${rs(sum)} aaye. ${byMode(x.received)}`,
          ).trim()
        : tri(
            c.lang,
            `Today's sales are ${rs(x.today.sales)} from ${x.today.bills} bills.`,
            `आज की बिक्री ${rs(x.today.sales)} है, ${x.today.bills} बिल से।`,
            `Aaj ki bikri ${rs(x.today.sales)} hai, ${x.today.bills} bill se.`,
          ),
      card: {
        title: 'Today',
        link: '/',
        stats: [
          { label: 'Sales', paise: x.today.sales },
          { label: 'Bills', text: x.today.bills },
          ...(x.today.profit === undefined ? [] : [{ label: 'Profit', paise: x.today.profit }]),
          { label: 'Cash received', paise: x.cashToday },
          ...(x.expensesToday === undefined ? [] : [{ label: 'Expenses', paise: x.expensesToday }]),
          { label: 'Total udhaar', paise: x.udhaarDue, tone: x.udhaarDue > 0 ? 'red' : 'green' },
          { label: 'Low stock items', text: x.lowStock, tone: x.lowStock ? 'amber' : undefined },
        ],
        rows: [],
      },
    }
  },
  async report(s, c) {
    const r = dates(s, localDate(c.tz)),
      w = when(r, c),
      W = w[0].toUpperCase() + w.slice(1),
      f = pick(
        s.filter,
        ['summary', 'profit', 'top_items', 'categories', 'payments', 'gst', 'compare', 'item', 'average', 'hours', 'days'],
        'summary',
      )
    const x = await c.get(`/reports?from=${r.from}&to=${r.to}${s.who ? '&top=500' : ''}`),
      base = { title: 'Report', name: `${day(r.from, c)}${r.from === r.to ? '' : ' - ' + day(r.to, c)}`, link: '/reports' }
    if (s.who) {
      // how much of one product or category sold
      const l = resolve(c, s.who, ['category', 'item']),
        cat = l.find(e => e.kind === 'category'),
        name = cat?.name ?? (l.length === 1 ? l[0].name : (c.labels[s.who]?.raw ?? ''))
      const names = new Set(l.filter(e => e.kind === 'item').map(e => e.name)),
        hits = x.topItems.filter((i: any) => names.has(i.name)),
        sum = (k: string) => hits.reduce((t: number, i: any) => t + i[k], 0)
      if (cat) {
        const y = x.byCategory.find((i: any) => i.category === cat.name)
        return {
          say: tri(
            c.lang,
            `${name} sales ${w}: ${rs(y?.sales ?? 0)}.`,
            `${W} ${name} की बिक्री ${rs(y?.sales ?? 0)}।`,
            `${W} ${name} ki bikri ${rs(y?.sales ?? 0)}.`,
          ),
          card: {
            ...base,
            name,
            stats: [
              { label: 'Sales', paise: y?.sales ?? 0 },
              { label: 'Profit', paise: y?.profit ?? 0 },
            ],
            rows: [],
          },
        }
      }
      return {
        focus: l.length === 1 ? { kind: 'item', id: l[0].id } : undefined,
        say: hits.length
          ? tri(
              c.lang,
              `${name} ${w}: ${sum('qty')} sold for ${rs(sum('sales'))}, profit ${rs(sum('profit'))}.`,
              `${W} ${name} के ${sum('qty')} पीस बिके, ${rs(sum('sales'))} के। मुनाफ़ा ${rs(sum('profit'))}।`,
              `${W} ${name} ke ${sum('qty')} piece bike, ${rs(sum('sales'))} ke. Munafa ${rs(sum('profit'))}.`,
            )
          : tri(c.lang, `${name} did not sell ${w}.`, `${W} ${name} नहीं बिका।`, `${W} ${name} nahi bika.`),
        card: {
          ...base,
          name,
          stats: [
            { label: 'Sales', paise: sum('sales') },
            { label: 'Profit', paise: sum('profit') },
          ],
          rows: hits.slice(0, 10).map((i: any) => ({ title: i.name, sub: `× ${i.qty}`, paise: i.sales })),
        },
      }
    }
    if (f === 'average') {
      const a = x.bills ? Math.round(x.billed / x.bills) : 0
      return {
        say: tri(
          c.lang,
          `The average bill ${w} is ${rs(a)}, from ${x.bills} bills.`,
          `${W} औसत बिल ${rs(a)} का है, ${x.bills} बिल से।`,
          `${W} average bill ${rs(a)} ka hai, ${x.bills} bill se.`,
        ),
        card: {
          ...base,
          stats: [
            { label: 'Sales', paise: x.billed },
            { label: 'Bills', text: x.bills },
          ],
          rows: [],
        },
      }
    }
    if ((f === 'hours' && x.hours.length) || (f === 'days' && x.daily.length)) {
      const clock = (h: number) => `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`,
        slot = (h: number) => `${clock(h)} - ${clock((h + 1) % 24)}`
      if (f === 'hours') {
        const l = [...x.hours].sort((a: any, b: any) => b.bills - a.bills)
        return {
          say: tri(
            c.lang,
            `You are busiest from ${slot(l[0].hour)}, ${l[0].bills} bills ${w}.`,
            `सबसे ज़्यादा भीड़ ${slot(l[0].hour)} के बीच रहती है, ${w} ${l[0].bills} बिल।`,
            `Sabse zyada bheed ${slot(l[0].hour)} ke beech rehti hai, ${w} ${l[0].bills} bill.`,
          ),
          card: { ...base, stats: [], rows: l.slice(0, 5).map((i: any) => ({ title: slot(i.hour), text: i.bills })) },
        }
      }
      const l = [...x.daily].sort((a: any, b: any) => b.sales - a.sales)
      return {
        say: tri(
          c.lang,
          `The best day ${w} was ${day(l[0].day, c)}, with sales of ${rs(l[0].sales)}.`,
          `${W} सबसे ज़्यादा बिक्री ${day(l[0].day, c)} को हुई, ${rs(l[0].sales)}।`,
          `${W} sabse zyada bikri ${day(l[0].day, c)} ko hui, ${rs(l[0].sales)}.`,
        ),
        card: { ...base, stats: [], rows: l.slice(0, 7).map((i: any) => ({ title: day(i.day, c), sub: `× ${i.bills}`, paise: i.sales })) },
      }
    }
    if (f === 'top_items') {
      const l = [...x.topItems].sort((a, b) => b.qty - a.qty)
      return {
        say: l.length
          ? tri(
              c.lang,
              `Best seller ${w}: ${l[0].name}, ${l[0].qty} sold.`,
              `${W} सबसे ज़्यादा बिका: ${l[0].name}, ${l[0].qty} पीस।`,
              `${W} sabse zyada bika: ${l[0].name}, ${l[0].qty} piece.`,
            )
          : tri(c.lang, `No sales ${w}.`, `${W} कोई बिक्री नहीं हुई।`, `${W} koi bikri nahi hui.`),
        card: {
          ...base,
          title: 'Best sellers',
          stats: [],
          rows: l.slice(0, 10).map(i => ({ title: i.name, sub: `× ${i.qty}`, paise: i.sales })),
        },
      }
    }
    if (f === 'compare') {
      const n = Math.round((+new Date(r.to) - +new Date(r.from)) / 86400000) + 1,
        to = plus(r.from, -1),
        from = plus(to, 1 - n)
      const y = await c.get(`/reports?from=${from}&to=${to}`),
        diff = x.billed - y.billed,
        pct = y.billed ? ` (${diff > 0 ? '+' : ''}${Math.round((diff * 100) / y.billed)}%)` : ''
      const before = from === to ? day(from, c) : `${day(from, c)} - ${day(to, c)}`
      return {
        say: tri(
          c.lang,
          `Sales ${w}: ${rs(x.billed)}. Before that (${before}): ${rs(y.billed)}. Difference ${rs(diff)}${pct}.`,
          `${W} बिक्री ${rs(x.billed)}। उससे पहले (${before}) ${rs(y.billed)}। अंतर ${rs(diff)}${pct}।`,
          `${W} bikri ${rs(x.billed)}. Usse pehle (${before}) ${rs(y.billed)}. Farq ${rs(diff)}${pct}.`,
        ),
        card: {
          ...base,
          stats: [
            { label: 'Sales', paise: x.billed },
            { label: 'Sales before', paise: y.billed },
            { label: 'Net profit', paise: x.netProfit },
            { label: 'Net profit before', paise: y.netProfit },
            { label: 'Bills', text: x.bills },
            { label: 'Bills before', text: y.bills },
          ],
          rows: [],
        },
      }
    }
    const rows =
      f === 'categories'
        ? x.byCategory.map((i: any) => ({ title: i.category, paise: i.sales }))
        : f === 'payments'
          ? x.paymentsReceived.map((p: any) => ({
              title: p.mode === 'upi' ? 'UPI' : p.mode[0].toUpperCase() + p.mode.slice(1),
              sub: p.kind,
              paise: p.total,
            }))
          : []
    return {
      say:
        f === 'profit'
          ? tri(
              c.lang,
              `Net profit ${w}: ${rs(x.netProfit)}, after ${rs(x.expenses)} expenses.`,
              `${W} शुद्ध मुनाफ़ा ${rs(x.netProfit)} है, ${rs(x.expenses)} खर्च निकालकर।`,
              `${W} net profit ${rs(x.netProfit)} hai, ${rs(x.expenses)} kharcha nikaalkar.`,
            )
          : f === 'gst'
            ? tri(
                c.lang,
                `GST billed ${w}: ${rs(x.gst.cgst + x.gst.sgst + x.gst.igst)}.`,
                `${W} बिलों में GST ${rs(x.gst.cgst + x.gst.sgst + x.gst.igst)}।`,
                `${W} bills mein GST ${rs(x.gst.cgst + x.gst.sgst + x.gst.igst)}.`,
              )
            : f === 'payments'
              ? (() => {
                  const sum = x.paymentsReceived.reduce((t: number, p: any) => t + p.total, 0)
                  return tri(
                    c.lang,
                    `${rs(sum)} came in ${w}. ${byMode(x.paymentsReceived)}`,
                    `${W} ${rs(sum)} आए। ${byMode(x.paymentsReceived)}`,
                    `${W} ${rs(sum)} aaye. ${byMode(x.paymentsReceived)}`,
                  ).trim()
                })()
              : f === 'categories' && x.byCategory[0]
                ? tri(
                    c.lang,
                    `${x.byCategory[0].category} sells the most ${w}: ${rs(x.byCategory[0].sales)}.`,
                    `${W} सबसे ज़्यादा ${x.byCategory[0].category} बिका, ${rs(x.byCategory[0].sales)}।`,
                    `${W} sabse zyada ${x.byCategory[0].category} bika, ${rs(x.byCategory[0].sales)}.`,
                  )
                : tri(
                    c.lang,
                    `Sales ${w}: ${rs(x.billed)} from ${x.bills} bills.`,
                    `${W} बिक्री ${rs(x.billed)}, ${x.bills} बिल से।`,
                    `${W} bikri ${rs(x.billed)}, ${x.bills} bill se.`,
                  ),
      card: {
        ...base,
        rows,
        stats:
          f === 'gst'
            ? [
                { label: 'Taxable', paise: x.gst.taxable },
                { label: 'CGST', paise: x.gst.cgst },
                { label: 'SGST', paise: x.gst.sgst },
                { label: 'IGST', paise: x.gst.igst },
              ]
            : [
                { label: 'Sales', paise: x.billed },
                { label: 'Bills', text: x.bills },
                { label: 'Gross profit', paise: x.grossProfit },
                { label: 'Expenses', paise: x.expenses },
                { label: 'Net profit', paise: x.netProfit, tone: x.netProfit < 0 ? 'red' : 'green' },
              ],
      },
    }
  },
  async customers(s, c) {
    const f = pick(s.filter, ['due', 'overdue', 'remind', 'vip', 'regular', 'new', 'inactive', 'best', 'most', 'all'], 'all')
    if (f === 'due' || f === 'overdue' || f === 'remind') {
      // sorted by the oldest due date, with a total over everyone
      const x = await c.get('/khata/overdue'),
        l = x.customers.filter((r: any) => f !== 'overdue' || r.overdue),
        sum = l.reduce((t: number, r: any) => t + r.balance, 0)
      return {
        say:
          (l.length
            ? tri(
                c.lang,
                `${l.length} ${l.length === 1 ? 'customer owes' : 'customers owe'} ${rs(sum)}${f === 'overdue' ? ' past the due date' : ''}.`,
                `${l.length} ${l.length === 1 ? 'ग्राहक' : 'ग्राहकों'} पर ${rs(sum)} ${f === 'overdue' ? 'का उधार देर से है' : 'उधार है'}।`,
                `${l.length} ${l.length === 1 ? 'customer' : 'customers'} par ${rs(sum)} ${f === 'overdue' ? 'ka udhaar late hai' : 'udhaar hai'}.`,
              )
            : tri(c.lang, 'No udhaar to collect.', 'वसूलने के लिए कोई उधार नहीं है।', 'Vasoolne ke liye koi udhaar nahi hai.')) +
          (f === 'remind' && l.length
            ? tri(
                c.lang,
                ' I write one message at a time. Say a name, like "remind ' + l[0].name + '".',
                ` मैं एक-एक को मैसेज लिखता हूँ। नाम बोलिए, जैसे "${l[0].name} को याद दिला दो"।`,
                ` Main ek-ek ko message likhta hoon. Naam boliye, jaise "${l[0].name} ko yaad dila do".`,
              )
            : ''),
        card: {
          title: f === 'overdue' ? 'Overdue' : 'Udhaar to collect',
          link: `/customers?segment=${f === 'overdue' ? f : 'due'}`,
          stats: [{ label: 'Total udhaar', paise: sum, tone: sum ? 'red' : 'green' }],
          total: l.length,
          rows: l
            .slice(0, 10)
            .map((r: any) => ({
              title: r.name,
              sub: day(r.oldest_due, c),
              paise: r.balance,
              tone: r.overdue ? 'red' : 'amber',
              link: `/customers/${r.id}`,
            })),
        },
      }
    }
    if (f === 'best' || f === 'most') {
      const { customers: all } = await c.get(`/customers?limit=10&sort=${f === 'best' ? 'spent' : 'balance'}`),
        of = (r: any) => (f === 'best' ? r.spent : r.balance),
        l = all.filter((r: any) => of(r) > 0),
        t = l[0]
      return {
        focus: t && { kind: 'customer', id: t.id },
        owes: f === 'most' ? t?.balance : undefined,
        say: !t
          ? tri(c.lang, 'Nobody yet.', 'अभी कोई नहीं।', 'Abhi koi nahi.')
          : f === 'best'
            ? tri(
                c.lang,
                `Your best customer is ${t.name}: ${rs(t.spent)} in ${t.visits} visits.`,
                `आपके सबसे अच्छे ग्राहक ${t.name} हैं: ${t.visits} बार में ${rs(t.spent)} की ख़रीदारी।`,
                `Aapke sabse acche customer ${t.name} hain: ${t.visits} baar mein ${rs(t.spent)} ki kharidari.`,
              )
            : tri(
                c.lang,
                `${t.name} owes the most: ${rs(t.balance)}.`,
                `सबसे ज़्यादा उधार ${t.name} पर है: ${rs(t.balance)}।`,
                `Sabse zyada udhaar ${t.name} par hai: ${rs(t.balance)}.`,
              ),
        card: {
          title: f === 'best' ? 'Best customers' : 'Udhaar to collect',
          link: '/customers',
          stats: [],
          rows: l.map((r: any) => ({ title: r.name, paise: of(r), tone: f === 'most' ? 'red' : undefined, link: `/customers/${r.id}` })),
        },
      }
    }
    const x = await c.get(`/customers?limit=10${f === 'all' ? '' : `&segment=${f}`}`)
    return {
      say: tri(c.lang, `${x.total} ${f === 'all' ? '' : f + ' '}customers.`, `${x.total} ग्राहक।`, `${x.total} customers.`),
      card: {
        title: 'Customers',
        link: `/customers${f === 'all' ? '' : `?segment=${f}`}`,
        stats: [],
        total: x.total,
        rows: x.customers.map((r: any) => ({ title: r.name, sub: day(r.last_visit, c), paise: r.spent, link: `/customers/${r.id}` })),
      },
    }
  },
  async bills(s, c) {
    const e = s.who ? one(c, s.who, ['customer']) : undefined,
      f = pick(s.filter, ['unpaid', 'partial', 'paid', 'cancelled', 'last', 'biggest', 'all'], 'all')
    if (f === 'last' || f === 'biggest') {
      const r = dates(s, localDate(c.tz), 'this_month'),
        { bills: all } = await c.get(
          `/bills?status=active&limit=${f === 'last' ? 1 : 200}${f === 'last' ? '' : `&from=${r.from}&to=${r.to}`}${e ? `&customerId=${e.id}` : ''}`,
        ) // shortcut: the biggest of the latest 200 bills in the period
      const l = [...all].sort((a: any, b: any) => (f === 'last' ? 0 : b.total - a.total)),
        t = l[0],
        name = t?.customer_name || tri(c.lang, 'a walk-in customer', 'बिना नाम के ग्राहक', 'bina naam ke customer'),
        w = when(r, c)
      return {
        focus: t?.customer_id ? { kind: 'customer', id: t.customer_id } : undefined,
        say: !t
          ? tri(c.lang, 'There is no bill.', 'कोई बिल नहीं है।', 'Koi bill nahi hai.')
          : f === 'last'
            ? tri(
                c.lang,
                `The last bill was for ${name}: ${rs(t.total)}, on ${day(t.created_at, c)}.`,
                `आख़िरी बिल ${name} का था: ${rs(t.total)}, ${day(t.created_at, c)}।`,
                `Aakhri bill ${name} ka tha: ${rs(t.total)}, ${day(t.created_at, c)}.`,
              )
            : tri(
                c.lang,
                `The biggest bill ${w} was for ${name}: ${rs(t.total)}.`,
                `${w} सबसे बड़ा बिल ${name} का था: ${rs(t.total)}।`,
                `${w} sabse bada bill ${name} ka tha: ${rs(t.total)}.`,
              ),
        card: { title: 'Bills', link: '/bills', stats: [], rows: l.slice(0, 5).map((b: any) => billRow(b, c)) },
      }
    }
    const r = s.period || s.from || s.to ? dates(s, localDate(c.tz)) : undefined,
      q = new URLSearchParams({ limit: '10' })
    if (e) q.set('customerId', String(e.id))
    if (r) {
      q.set('from', r.from)
      q.set('to', r.to)
    }
    if (f === 'cancelled') {
      q.set('status', f)
      q.set('limit', '200')
    } else if (f !== 'all') {
      q.set('payStatus', f)
      q.set('status', 'active')
    }
    const x = await c.get(`/bills?${q}`),
      w = r ? ' ' + when(r, c) : '',
      of = e ? `${e.name}: ` : ''
    if (f === 'unpaid') {
      // to a shopkeeper a part-paid bill is still unpaid
      q.set('payStatus', 'partial')
      const y = await c.get(`/bills?${q}`)
      x.bills = [...x.bills, ...y.bills].sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at))
      for (const k of ['count', 'total', 'outstanding']) x.summary[k] += y.summary[k]
    }
    const n = f === 'cancelled' ? x.bills.length : x.summary.count
    const money = f === 'cancelled' ? '' : `, ${rs(x.summary.total)}`
    return {
      focus: e && { kind: e.kind, id: e.id },
      say: `${of}${tri(c.lang, `${n} ${f === 'all' ? '' : f + ' '}bills${w}${money}.`, `${w.trim()} ${n} बिल${money}।`, `${w.trim()} ${n} bill${money}.`).trim()}`,
      card: {
        title: 'Bills',
        name: e?.name,
        link: e ? `/customers/${e.id}` : '/bills',
        stats:
          f !== 'cancelled'
            ? [
                { label: 'Total', paise: x.summary.total },
                { label: 'Due', paise: x.summary.outstanding, tone: x.summary.outstanding ? 'red' : 'green' },
              ]
            : [],
        total: n,
        rows: x.bills.slice(0, 10).map((b: any) => billRow(b, c, !e)),
      },
    }
  },
  async bill(s, c) {
    const raw = c.labels[s.who ?? '']?.raw ?? s.who ?? ''
    if (!/\d/.test(raw)) throw new NotFound(raw)
    const { bills } = await c.get(`/bills?limit=200&q=${encodeURIComponent(raw)}`)
    const hits = bills.filter(
      (b: any) => b.bill_no.toLowerCase() === raw.toLowerCase() || b.bill_no.replace(/^.*?0*(\d+)$/, '$1') === raw.replace(/^0+/, ''),
    )
    if (!hits.length) throw new NotFound(raw)
    if (hits.length > 1)
      return {
        say: tri(c.lang, `${hits.length} bills match ${raw}.`, `${raw} से ${hits.length} बिल मिले।`, `${raw} se ${hits.length} bill mile.`),
        card: { title: 'Bills', link: '/bills', stats: [], rows: hits.slice(0, 10).map((b: any) => billRow(b, c)) },
      }
    const { bill: b, lines } = await c.get(`/bills/${hits[0].id}`),
      due = b.status === 'cancelled' ? 0 : b.total - (b.returned ?? 0) - b.amount_paid
    return {
      focus: b.customer_id ? { kind: 'customer', id: b.customer_id } : undefined,
      say:
        b.status === 'cancelled'
          ? tri(c.lang, `Bill ${b.bill_no} was cancelled.`, `बिल ${b.bill_no} रद्द है।`, `Bill ${b.bill_no} cancel hai.`)
          : tri(
              c.lang,
              `Bill ${b.bill_no}: ${rs(b.total)}, ${due > 0 ? `${rs(due)} due` : 'fully paid'}.`,
              `बिल ${b.bill_no}: ${rs(b.total)}, ${due > 0 ? `${rs(due)} बाकी` : 'पूरा भुगतान हो गया'}।`,
              `Bill ${b.bill_no}: ${rs(b.total)}, ${due > 0 ? `${rs(due)} baaki` : 'poora paid'}.`,
            ),
      card: {
        title: 'Bill',
        name: b.bill_no,
        link: `/bills/${b.id}`,
        stats: [
          { label: 'Total', paise: b.total },
          { label: 'Due', paise: due, tone: due > 0 ? 'red' : 'green' },
          { label: 'Customer', text: b.customer_name || '-' },
          { label: 'Date', text: day(b.created_at, c) },
        ],
        rows: lines.map((l: any) => ({ title: l.name, sub: `× ${l.qty}`, paise: l.total_paise ?? l.taxable_paise })),
      },
    }
  },
  async stock(s, c) {
    if (s.filter === 'expensive' || s.filter === 'cheap') {
      const top = s.filter === 'expensive',
        { items: l } = await c.get(`/items?limit=10&sort=price&dir=${top ? 'desc' : 'asc'}`),
        t = l[0]
      return {
        say: t
          ? tri(
              c.lang,
              `Your ${top ? 'most expensive' : 'cheapest'} product is ${t.name}, ${rs(t.price_paise)}.`,
              `सबसे ${top ? 'महँगा' : 'सस्ता'} प्रोडक्ट ${t.name} है, ${rs(t.price_paise)}।`,
              `Sabse ${top ? 'mehnga' : 'sasta'} product ${t.name} hai, ${rs(t.price_paise)}.`,
            )
          : tri(c.lang, 'No products yet.', 'अभी कोई प्रोडक्ट नहीं है।', 'Abhi koi product nahi hai.'),
        card: {
          title: 'Stock',
          link: '/stock',
          stats: [],
          rows: l.map((i: any) => ({ title: i.name, paise: i.price_paise, link: `/stock/${i.id}` })),
        },
      }
    }
    const f = pick(s.filter, ['low', 'out', 'all'], 'all')
    if (s.who) {
      const l = resolve(c, s.who, ['category', 'item'])
      if (l.length === 1 && l[0].kind === 'item') return profile({ ...s, tool: 'profile', filter: 'item' }, c)
      const cat = l.find(e => e.kind === 'category')
      const items = cat
        ? (await c.get(`/items?limit=200&category=${encodeURIComponent(cat.name)}`)).items
        : await Promise.all(l.slice(0, 10).map(async e => (await c.get(`/items/${e.id}`)).item))
      const list = items.filter((i: any) => f === 'all' || (f === 'out' ? i.stock <= 0 : i.stock <= i.low_stock_at)),
        n = list.reduce((t: number, i: any) => t + Math.max(i.stock, 0), 0),
        name = cat?.name ?? c.labels[s.who]?.raw ?? ''
      const count = !cat && l.length > 10 ? l.length : list.length // only the first 10 are read, so their sum is not said
      return {
        say:
          count > list.length
            ? tri(
                c.lang,
                `${count} products match ${name}. Here are 10.`,
                `${name} के ${count} प्रोडक्ट हैं। यहाँ 10 हैं।`,
                `${name} ke ${count} product hain. Yahan 10 hain.`,
              )
            : tri(
                c.lang,
                `${name}: ${n} pieces in ${count} products.`,
                `${name}: ${count} प्रोडक्ट में ${n} पीस।`,
                `${name}: ${count} product mein ${n} piece.`,
              ),
        card: { title: 'Stock', name, link: '/stock', stats: [], total: count, rows: list.slice(0, 10).map(stockRow) },
      }
    }
    const x = await c.get(`/items?limit=10&sort=stock${f === 'all' ? '' : `&filter=${f}`}`),
      z = x.summary
    return {
      say:
        f === 'low'
          ? tri(
              c.lang,
              `${z.low} products are low and ${z.out} are out of stock.`,
              `${z.low} प्रोडक्ट कम हैं और ${z.out} ख़त्म हैं।`,
              `${z.low} product kam hain aur ${z.out} khatam hain.`,
            )
          : f === 'out'
            ? tri(c.lang, `${z.out} products are out of stock.`, `${z.out} प्रोडक्ट ख़त्म हैं।`, `${z.out} product khatam hain.`)
            : c.asked?.join(' ').includes('howmuch of') && z.stock_value !== undefined
              ? tri(
                  c.lang,
                  `Your stock is worth ${rs(z.stock_value)} at cost, ${z.count} products.`,
                  `दुकान में ${rs(z.stock_value)} का माल है, ${z.count} प्रोडक्ट, ख़रीद के भाव से।`,
                  `Dukaan mein ${rs(z.stock_value)} ka maal hai, ${z.count} product, khareed ke bhav se.`,
                )
              : tri(
                  c.lang,
                  `${z.count} products. ${z.low} low, ${z.out} out of stock.`,
                  `कुल ${z.count} प्रोडक्ट। ${z.low} कम, ${z.out} ख़त्म।`,
                  `Kul ${z.count} product. ${z.low} kam, ${z.out} khatam.`,
                ),
      card: {
        title: 'Stock',
        link: `/stock${f === 'all' ? '' : `?filter=${f}`}`,
        stats: [
          { label: 'Low', text: z.low, tone: z.low ? 'amber' : undefined },
          { label: 'Out of stock', text: z.out, tone: z.out ? 'red' : undefined },
          ...(z.stock_value === undefined ? [] : [{ label: 'Stock value at cost', paise: z.stock_value }]),
        ],
        total: x.total,
        rows: x.items.map(stockRow),
      },
    }
  },
  // What to buy next, from what really sold: 30 days of sales against what is left on the shelf.
  async advice(s, c) {
    // Questions about the whole business are answered by the business assistant's own figures.
    const topic = (
      { why_sales: 'why_sales', why_costs: 'why_costs', improve: 'improve', grow: 'profit', focus: 'focus' } as Record<string, string>
    )[s.filter ?? '']
    if (topic) {
      const a = (await c.get(`/advice?topic=${topic}&lang=${c.lang}`)).answer
      return {
        say: a.say,
        card: {
          title: 'What to do',
          link: '/assistant/business',
          stats: [],
          rows: a.actions.map((x: any) => ({ title: x.title, sub: x.text, link: x.action.to })),
        },
      }
    }
    const today = localDate(c.tz),
      x = await c.get(`/reports?from=${plus(today, -29)}&to=${today}&top=500`),
      items: any[] = []
    for (let page = 0; page < 5; page++) {
      const r = await c.get(`/items?limit=200&offset=${page * 200}`)
      items.push(...r.items)
      if (items.length >= r.total) break
    } // shortcut: advice covers the first 1,000 products
    const stock = new Map(items.map(i => [i.name, i])),
      sold = (x.topItems as any[]).filter(i => i.qty > 0)
    const link = '/reports',
      best = sold.toSorted((a, b) => b.qty - a.qty)[0],
      earns = sold[0]?.profit > 0 ? sold[0] : undefined
    if (s.filter === 'loss') {
      const l = sold.filter(i => i.profit < 0).reverse()
      return {
        say: l.length
          ? tri(
              c.lang,
              `${l.length} products lost money in the last 30 days: ${l
                .slice(0, 3)
                .map(i => `${i.name} ${rs(-i.profit)}`)
                .join(', ')}. Check their price.`,
              `पिछले 30 दिनों में ${l.length} प्रोडक्ट घाटे में बिके: ${l
                .slice(0, 3)
                .map(i => `${i.name} ${rs(-i.profit)}`)
                .join(', ')}। इनका भाव देख लीजिए।`,
              `Pichle 30 din mein ${l.length} product ghaate mein bike: ${l
                .slice(0, 3)
                .map(i => `${i.name} ${rs(-i.profit)}`)
                .join(', ')}. Inka bhav dekh lijiye.`,
            )
          : tri(
              c.lang,
              'No product sold at a loss in the last 30 days.',
              'पिछले 30 दिनों में कोई प्रोडक्ट घाटे में नहीं बिका।',
              'Pichle 30 din mein koi product ghaate mein nahi bika.',
            ),
        card: {
          title: 'Sold at a loss',
          link: '/reports',
          stats: [],
          rows: l.slice(0, 10).map(i => ({ title: i.name, sub: `× ${i.qty}`, paise: i.profit, tone: 'red' })),
        },
      }
    }
    if (s.filter === 'slow') {
      const names = new Set(sold.map(i => i.name)),
        l = items
          .filter(i => i.stock > 0 && !names.has(i.name))
          .sort((a, b) => b.stock * (b.cost_paise ?? 0) - a.stock * (a.cost_paise ?? 0)),
        first = l
          .slice(0, 3)
          .map(i => i.name)
          .join(', ')
      return {
        say: l.length
          ? tri(
              c.lang,
              `${l.length} products did not sell in the last 30 days: ${first}. Do not buy more of these. An offer can help clear them.`,
              `${l.length} प्रोडक्ट पिछले 30 दिनों में नहीं बिके: ${first}। इन्हें अभी और मत मँगवाइए। ऑफ़र लगाकर निकाल सकते हैं।`,
              `${l.length} product pichle 30 din mein nahi bike: ${first}. Inhe abhi aur mat mangwaiye. Offer lagakar nikaal sakte hain.`,
            )
          : tri(
              c.lang,
              'Everything in stock sold at least once in the last 30 days.',
              'स्टॉक का हर प्रोडक्ट पिछले 30 दिनों में बिका है।',
              'Stock ka har product pichle 30 din mein bika hai.',
            ),
        card: { title: 'Not selling', link: '/stock', stats: [], total: l.length, rows: l.slice(0, 10).map(stockRow) },
      }
    }
    if (!best) {
      const low = await run.stock({ tool: 'stock', filter: 'low' }, c)
      return {
        ...low,
        say: `${tri(c.lang, 'Nothing was sold in the last 30 days, so I can only go by the stock.', 'पिछले 30 दिनों में कोई बिक्री नहीं हुई, इसलिए मैं सिर्फ़ स्टॉक देखकर बता सकता हूँ।', 'Pichle 30 din mein koi bikri nahi hui, isliye main sirf stock dekhkar bata sakta hoon.')} ${low.say}`,
      }
    }
    const top =
      best === earns
        ? tri(
            c.lang,
            `In the last 30 days ${best.name} sold the most, ${best.qty} pieces, and also earned the most, ${rs(best.profit)}.`,
            `पिछले 30 दिनों में ${best.name} सबसे ज़्यादा बिका, ${best.qty} पीस, और सबसे ज़्यादा मुनाफ़ा भी इसी से हुआ, ${rs(best.profit)}।`,
            `Pichle 30 din mein ${best.name} sabse zyada bika, ${best.qty} piece, aur sabse zyada munafa bhi isi se hua, ${rs(best.profit)}.`,
          )
        : tri(
            c.lang,
            `In the last 30 days ${best.name} sold the most, ${best.qty} pieces.${earns ? ` ${earns.name} earned the most, ${rs(earns.profit)}.` : ''}`,
            `पिछले 30 दिनों में सबसे ज़्यादा ${best.name} बिका, ${best.qty} पीस।${earns ? ` सबसे ज़्यादा मुनाफ़ा ${earns.name} से हुआ, ${rs(earns.profit)}।` : ''}`,
            `Pichle 30 din mein sabse zyada ${best.name} bika, ${best.qty} piece.${earns ? ` Sabse zyada munafa ${earns.name} se hua, ${rs(earns.profit)}.` : ''}`,
          )
    if (s.filter === 'profit')
      return {
        say: top,
        card: {
          title: 'Top products by profit',
          link,
          stats: [],
          rows: sold.slice(0, 10).map(i => ({ title: i.name, sub: `× ${i.qty}`, paise: i.profit })),
        },
      }
    // Enough for the next 30 days at the same speed. Loss makers are never suggested; what runs out within 15 days is, the best earner first.
    const buy = sold
      .filter(i => i.profit > 0 && stock.has(i.name))
      .map(i => {
        const left = Math.max(stock.get(i.name).stock, 0)
        return { ...i, left, days: Math.floor((left * 30) / i.qty), more: Math.ceil(i.qty - left) }
      })
      .filter(i => i.days < 15 && i.more > 0)
    const n = buy[0],
      next = !n
        ? tri(
            c.lang,
            'You have enough stock of what sells for now, so there is no hurry to buy.',
            'जो बिक रहा है उसका स्टॉक अभी काफ़ी है, इसलिए मँगवाने की जल्दी नहीं है।',
            'Jo bik raha hai uska stock abhi kaafi hai, isliye mangwane ki jaldi nahi hai.',
          )
        : `${n.left ? tri(c.lang, `Buy ${n.name} first: only ${n.left} left, about ${n.days} days.`, `पहले ${n.name} मँगवाइए: सिर्फ़ ${n.left} बचे हैं, करीब ${n.days} दिन चलेंगे।`, `Pehle ${n.name} mangwaiye: sirf ${n.left} bache hain, kareeb ${n.days} din chalenge.`) : tri(c.lang, `Buy ${n.name} first: it is out of stock.`, `पहले ${n.name} मँगवाइए, वह ख़त्म हो गया है।`, `Pehle ${n.name} mangwaiye, woh khatam ho gaya hai.`)} ${tri(c.lang, `About ${n.more} pieces will last a month.`, `करीब ${n.more} पीस एक महीने के लिए काफ़ी रहेंगे।`, `Kareeb ${n.more} piece ek mahine ke liye kaafi rahenge.`)}${
            buy[1]
              ? tri(
                  c.lang,
                  ` After that, ${buy
                    .slice(1, 3)
                    .map(i => i.name)
                    .join(' and ')}.`,
                  ` उसके बाद ${buy
                    .slice(1, 3)
                    .map(i => i.name)
                    .join(' और ')}।`,
                  ` Uske baad ${buy
                    .slice(1, 3)
                    .map(i => i.name)
                    .join(' aur ')}.`,
                )
              : ''
          }`
    return {
      say: `${top} ${next}`,
      card: buy.length
        ? {
            title: 'Buy next',
            link: '/purchases',
            stats: [],
            total: buy.length,
            rows: buy
              .slice(0, 10)
              .map(i => ({
                title: i.name,
                sub: tri(
                  c.lang,
                  `${i.qty} sold in 30 days, ${i.left} left`,
                  `30 दिन में ${i.qty} बिके, ${i.left} बचे`,
                  `30 din mein ${i.qty} bike, ${i.left} bache`,
                ),
                text: `+${i.more}`,
              })),
          }
        : {
            title: 'Top products by profit',
            link,
            stats: [],
            rows: sold.slice(0, 10).map(i => ({ title: i.name, sub: `× ${i.qty}`, paise: i.profit })),
          },
    }
  },
  async expenses(s, c) {
    const r = dates(s, localDate(c.tz), 'this_month'),
      w = when(r, c),
      x = await c.get(`/expenses?from=${r.from}&to=${r.to}`)
    const raw = s.who ? c.labels[s.who]?.raw : undefined
    if (raw) {
      // "bijli ka kharcha": by title or category
      const l = x.entries.filter((e: any) => like(raw, `${e.title ?? ''} ${e.category_name ?? ''}`)),
        sum = l.reduce((t: number, e: any) => t + e.amount, 0)
      return {
        say: tri(c.lang, `${raw} ${w}: ${rs(sum)}.`, `${w} ${raw} पर ${rs(sum)} खर्च।`, `${w} ${raw} par ${rs(sum)} kharch.`),
        card: {
          title: 'Expenses',
          name: raw,
          link: '/expenses',
          stats: [],
          total: l.length,
          rows: l.slice(0, 10).map((e: any) => ({ title: e.title || e.category_name, sub: day(e.spent_on, c), paise: e.amount })),
        },
      }
    }
    const most = s.filter === 'top' ? [...x.byCategory].sort((a: any, b: any) => b.total - a.total)[0] : undefined
    if (most)
      return {
        say: tri(
          c.lang,
          `You spent the most on ${most.category} ${w}: ${rs(most.total)}.`,
          `${w} सबसे ज़्यादा खर्च ${most.category} पर हुआ: ${rs(most.total)}।`,
          `${w} sabse zyada kharch ${most.category} par hua: ${rs(most.total)}.`,
        ),
        card: {
          title: 'Expenses',
          link: '/expenses',
          stats: [],
          rows: x.byCategory.map((i: any) => ({ title: i.category, paise: i.total })),
        },
      }
    return {
      say: tri(
        c.lang,
        `Expenses ${w}: ${rs(x.total)} in ${x.count} entries.`,
        `${w} का खर्च ${rs(x.total)}, ${x.count} एंट्री।`,
        `${w[0].toUpperCase() + w.slice(1)} ka kharcha ${rs(x.total)}, ${x.count} entry.`,
      ),
      card: {
        title: 'Expenses',
        link: '/expenses',
        stats: x.byCategory.slice(0, 6).map((i: any) => ({ label: i.category, paise: i.total })),
        total: x.count,
        rows: x.entries.slice(0, 10).map((e: any) => ({ title: e.title || e.category_name, sub: day(e.spent_on, c), paise: e.amount })),
      },
    }
  },
  async purchases(s, c) {
    const e = s.who ? one(c, s.who, ['supplier']) : undefined,
      x = await c.get(`/purchases${e ? `?supplierId=${e.id}` : ''}`),
      r = s.period || s.from ? dates(s, localDate(c.tz)) : undefined
    const l =
      s.filter === 'open'
        ? x.open
        : r
          ? x.purchases.filter((p: any) => p.status !== 'cancelled' && p.bill_date >= r.from && p.bill_date <= r.to)
          : x.purchases
    if (r) {
      const sum = l.reduce((t: number, p: any) => t + p.total, 0),
        w = when(r, c)
      return {
        say: tri(
          c.lang,
          `You bought stock for ${rs(sum)} ${w}, in ${l.length} orders.`,
          `${w} ${rs(sum)} का माल ख़रीदा, ${l.length} ऑर्डर में।`,
          `${w} ${rs(sum)} ka maal kharida, ${l.length} order mein.`,
        ),
        card: {
          title: 'Purchases',
          link: '/purchases',
          stats: [],
          total: l.length,
          rows: l.slice(0, 10).map((p: any) => purchaseRow(p, c)),
        },
      }
    }
    return {
      focus: e && { kind: e.kind, id: e.id },
      say: tri(
        c.lang,
        `${l.length} purchase orders, ${x.open.length} still open.`,
        `${l.length} ख़रीद ऑर्डर, ${x.open.length} अभी खुले।`,
        `${l.length} purchase order, ${x.open.length} abhi open.`,
      ),
      card: {
        title: 'Purchases',
        name: e?.name,
        link: '/purchases',
        stats: [],
        total: l.length,
        rows: l.slice(0, 10).map((p: any) => purchaseRow(p, c)),
      },
    }
  },
  async suppliers(_s, c) {
    const l = [...(await c.get('/suppliers')).suppliers].sort((a, b) => (b.owed ?? 0) - (a.owed ?? 0)),
      sum = l.reduce((t, r) => t + (r.owed ?? 0), 0)
    return {
      say: tri(c.lang, `You owe ${rs(sum)} to suppliers.`, `सप्लायरों को ${rs(sum)} देने हैं।`, `Suppliers ko ${rs(sum)} dene hain.`),
      card: {
        title: 'Suppliers',
        link: '/purchases',
        stats: [{ label: 'You owe', paise: sum, tone: sum ? 'red' : 'green' }],
        total: l.length,
        rows: l.slice(0, 10).map(r => ({ title: r.name, sub: r.mobile || undefined, paise: r.owed ?? 0 })),
      },
    }
  },
  async offers(s, c) {
    const { offers } = await c.get('/offers'),
      on = offers.filter((o: any) => o.state === 'active'),
      l = s.filter === 'all' ? offers : on
    return {
      say: tri(c.lang, `${on.length} offers are running.`, `${on.length} ऑफ़र चालू हैं।`, `${on.length} offer chalu hain.`),
      card: {
        title: 'Offers',
        link: '/offers',
        stats: [],
        total: l.length,
        rows: l
          .slice(0, 10)
          .map((o: any) => ({
            title: o.name,
            sub: o.code ?? undefined,
            text: `× ${o.used}`,
            tone: o.state === 'active' ? 'green' : undefined,
          })),
      },
    }
  },
  async employees(s, c) {
    const x = await c.get('/employees'),
      l = x.employees.filter((e: any) => e.status === 'active'),
      today = localDate(c.tz)
    if (['present', 'absent', 'salary_due'].includes(s.filter ?? '')) {
      const all: any[] = await Promise.all(l.slice(0, 40).map((e: any) => c.get(`/employees/${e.id}`))) // shortcut: the first 40 people
      if (s.filter === 'salary_due') {
        const due = all.map(p => ({ name: p.employee.name, left: owedSalary(p.employee, p.payments, today) ?? 0 })).filter(p => p.left > 0),
          sum = due.reduce((t, p) => t + p.left, 0)
        return {
          say: due.length
            ? tri(
                c.lang,
                `${rs(sum)} of this month's salary is left to pay: ${due
                  .slice(0, 3)
                  .map(p => `${p.name} ${rs(p.left)}`)
                  .join(', ')}.`,
                `इस महीने की ${rs(sum)} सैलरी देनी बाकी है: ${due
                  .slice(0, 3)
                  .map(p => `${p.name} ${rs(p.left)}`)
                  .join(', ')}।`,
                `Is mahine ki ${rs(sum)} salary deni baki hai: ${due
                  .slice(0, 3)
                  .map(p => `${p.name} ${rs(p.left)}`)
                  .join(', ')}.`,
              )
            : tri(
                c.lang,
                'No salary is left to pay this month.',
                'इस महीने किसी की सैलरी बाकी नहीं है।',
                'Is mahine kisi ki salary baki nahi hai.',
              ),
          card: { title: 'Salary', link: '/employees', stats: [], rows: due.map(p => ({ title: p.name, paise: p.left, tone: 'red' })) },
        }
      }
      const status = all.map(p => ({
        name: p.employee.name as string,
        s: p.attendance.find((a: any) => a.day === today)?.status as string | undefined,
      }))
      const here = status.filter(p => p.s === 'present' || p.s === 'half_day').map(p => p.name),
        away = status.filter(p => p.s === 'absent' || p.s === 'leave').map(p => p.name),
        open = status.filter(p => !p.s).map(p => p.name),
        names = (a: string[]) => a.slice(0, 5).join(', ')
      const main = s.filter === 'present' ? here : away
      return {
        say: [
          main.length
            ? s.filter === 'present'
              ? tri(c.lang, `Here today: ${names(here)}.`, `आज आए हैं: ${names(here)}।`, `Aaj aaye hain: ${names(here)}.`)
              : tri(c.lang, `Not here today: ${names(away)}.`, `आज नहीं आए: ${names(away)}।`, `Aaj nahi aaye: ${names(away)}.`)
            : s.filter === 'present'
              ? tri(c.lang, 'Nobody is marked present today.', 'आज किसी की हाज़िरी नहीं लगी है।', 'Aaj kisi ki haziri nahi lagi hai.')
              : tri(c.lang, 'Nobody is marked absent today.', 'आज किसी की छुट्टी नहीं लिखी है।', 'Aaj kisi ki chhutti nahi likhi hai.'),
          open.length && open.length < status.length
            ? tri(
                c.lang,
                `Not marked yet: ${names(open)}.`,
                `इनकी हाज़िरी अभी नहीं लगी: ${names(open)}।`,
                `Inki haziri abhi nahi lagi: ${names(open)}.`,
              )
            : '',
        ]
          .filter(Boolean)
          .join(' '),
        card: {
          title: 'Attendance',
          link: '/employees',
          stats: [],
          rows: status.map(p => ({
            title: p.name,
            text: p.s ? { present: 'Present', half_day: 'Half day', absent: 'Absent', leave: 'Leave' }[p.s] : '-',
            tone: p.s === 'present' ? 'green' : p.s === 'absent' ? 'red' : undefined,
          })),
        },
      }
    }
    const pay = l.reduce((t: number, e: any) => t + (e.salary_type === 'monthly' ? (e.salary_paise ?? 0) : 0), 0)
    if (c.asked?.some(w => w === 'salary' || w === 'expense') && pay)
      return {
        say: tri(
          c.lang,
          `Salaries come to ${rs(pay)} a month for ${l.length} people.`,
          `${l.length} लोगों की सैलरी महीने की ${rs(pay)} है।`,
          `${l.length} logon ki salary mahine ki ${rs(pay)} hai.`,
        ),
        card: {
          title: 'Employees',
          link: '/employees',
          stats: [],
          total: l.length,
          rows: l.slice(0, 10).map((e: any) => ({ title: e.name, sub: e.role, paise: e.salary_paise ?? 0 })),
        },
      }
    return {
      say: tri(c.lang, `${x.active} employees are active.`, `${x.active} कर्मचारी काम पर हैं।`, `${x.active} employee active hain.`),
      card: {
        title: 'Employees',
        link: '/employees',
        stats: [],
        total: l.length,
        rows: l
          .slice(0, 10)
          .map((e: any) => ({ title: e.name, sub: e.role, ...(e.salary_paise === undefined ? {} : { paise: e.salary_paise }) })),
      },
    }
  },
  async whatsapp(_s, c) {
    const { logs } = await c.get('/whatsapp/logs?limit=10')
    return {
      say: logs.length
        ? tri(
            c.lang,
            `Last ${logs.length} WhatsApp messages.`,
            `पिछले ${logs.length} WhatsApp संदेश।`,
            `Pichle ${logs.length} WhatsApp message.`,
          )
        : tri(c.lang, 'No WhatsApp messages yet.', 'अभी कोई WhatsApp संदेश नहीं।', 'Abhi koi WhatsApp message nahi.'),
      card: {
        title: 'WhatsApp',
        stats: [],
        rows: logs.map((l: any) => ({
          title: c.entities.find(e => e.kind === 'customer' && e.id === l.customer_id)?.name ?? l.to_mobile,
          sub: day(l.created_at, c),
          text: l.status,
          tone: l.status === 'failed' ? 'red' : undefined,
        })),
      },
    }
  },
  async tokens(_s, c) {
    const x = await c.get('/tokens')
    return {
      say: tri(
        c.lang,
        `${x.waiting.length} waiting, ${x.servedToday} served today.`,
        `${x.waiting.length} इंतज़ार में, आज ${x.servedToday} हो गए।`,
        `${x.waiting.length} waiting, aaj ${x.servedToday} ho gaye.`,
      ),
      card: {
        title: 'Tokens',
        stats: [
          { label: 'Now serving', text: x.serving?.number ?? '-' },
          { label: 'Waiting', text: x.waiting.length },
          { label: 'Served today', text: x.servedToday },
        ],
        rows: x.waiting.slice(0, 10).map((t: any) => ({ title: `#${t.number}`, sub: t.customer_name ?? undefined })),
      },
    }
  },
  async qr(s, c) {
    if (!s.who)
      return {
        say: tri(
          c.lang,
          'Print QR labels for your products here.',
          'अपने प्रोडक्ट के QR लेबल यहाँ से प्रिंट करें।',
          'Apne products ke QR label yahan se print karein.',
        ),
        card: { title: 'QR labels', link: '/stock/labels', stats: [], rows: [] },
      }
    const e = one(c, s.who, ['item']),
      x = await c.get(`/qr/items/${e.id}`)
    return {
      focus: { kind: 'item', id: e.id },
      say: tri(
        c.lang,
        `${x.name} has a QR label. Print it from here.`,
        `${x.name} का QR लेबल तैयार है। यहाँ से प्रिंट करें।`,
        `${x.name} ka QR label taiyaar hai. Yahan se print karein.`,
      ),
      card: { title: 'QR labels', name: x.name, link: '/stock/labels', stats: [{ label: 'Selling price', paise: x.pricePaise }], rows: [] },
    }
  },
  async backups(_s, c) {
    const b = (await c.get('/backups')).backups.find((x: any) => x.status === 'done')
    return {
      say: b
        ? tri(
            c.lang,
            `Last backup: ${day(b.created_at, c)}.`,
            `आख़िरी बैकअप: ${day(b.created_at, c)}।`,
            `Last backup: ${day(b.created_at, c)}.`,
          )
        : tri(c.lang, 'No backup yet.', 'अभी कोई बैकअप नहीं है।', 'Abhi koi backup nahi hai.'),
      card: { title: 'Backups', link: '/backups', stats: b ? [{ label: 'Last backup', text: day(b.created_at, c) }] : [], rows: [] },
    }
  },
}
/** Whether two texts share the words of `want`, in any script. */
const like = (want: string, text: string) => having(want, [{ kind: 'item', id: 0, name: text }]).length > 0
const stockRow = (i: any) => ({
  title: i.name,
  sub: i.sku ?? undefined,
  text: i.stock,
  tone: i.stock <= 0 ? ('red' as const) : i.stock <= i.low_stock_at ? ('amber' as const) : undefined,
  link: `/stock/${i.id}`,
})

/** Aloud, "3 customers owe" is only half an answer: the first names are said too. The rest is on the screen. */
export function firstNames(s: Step, a: Answer, lang: Lang) {
  if (
    !a.card ||
    !(
      s.tool === 'suppliers' ||
      (s.tool === 'customers' && ['due', 'overdue', 'remind'].includes(s.filter ?? '')) ||
      (s.tool === 'stock' && !s.who && ['low', 'out'].includes(s.filter ?? ''))
    )
  )
    return a.say
  const rows = a.card.rows.filter(r => r.paise !== 0),
    rest = (s.tool === 'suppliers' ? rows.length : (a.card.total ?? 0)) - 3
  if (!rows.length) return a.say
  const list = rows
    .slice(0, 3)
    .map(r => (r.paise ? `${r.title} ${rs(r.paise)}` : r.title))
    .join(', ')
  return `${a.say} ${tri(lang, `${list}${rest > 0 ? ` and ${rest} more` : ''}.`, `${list}${rest > 0 ? ` और ${rest} और` : ''}।`, `${list}${rest > 0 ? ` aur ${rest} aur` : ''}.`)}`
}

/** Runs one step. Choose passes through (the person must pick); what is missing or not allowed becomes a sentence. */
export const runStep = (s: Step, c: Ctx): Promise<Answer> => run[s.tool](s, c).catch(e => ({ say: explain(e, c) }))
/** Why something could not be done, as a sentence. Rethrows what the person cannot act on. */
export function explain(e: unknown, c: Ctx) {
  if (e instanceof NotFound)
    return e.raw
      ? tri(
          c.lang,
          `I could not find "${e.raw}" in your records.`,
          `"${e.raw}" आपके रिकॉर्ड में नहीं मिला।`,
          `"${e.raw}" aapke record mein nahi mila.`,
        )
      : tri(c.lang, 'Please say the name too.', 'कृपया नाम भी बताइए।', 'Naam bhi bataiye.')
  const status = (e as { status?: number }).status
  if (status === 403)
    return tri(
      c.lang,
      'This part is switched off for your shop.',
      'यह हिस्सा आपकी दुकान के लिए बंद है।',
      'Yeh hissa aapki dukaan ke liye band hai.',
    )
  if (status === 404) return tri(c.lang, 'That record no longer exists.', 'वह रिकॉर्ड अब नहीं है।', 'Woh record ab nahi hai.')
  throw e
}
