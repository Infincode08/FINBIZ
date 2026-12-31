// What every answer is built from: names and dates in the question, and the rows of a card.
import { rs } from '../../bill'
import { type Entity, having, type Kind, type Label, type Lang, similar } from '../mask'
import { MODE_NAME, type Step } from '../models'
import { isHindi } from '../words'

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
export class NotFound extends Error {
  raw: string
  constructor(raw: string) {
    super('not found')
    this.raw = raw
  }
}

export const tri = (lang: Lang, en: string, hi: string, hing: string) => (lang === 'hi' ? hi : lang === 'hinglish' ? hing : en)

// ---- who ----
const ref = (e: Focus) => `${e.kind}:${e.id}`
export function resolve(c: Ctx, who: string | null | undefined, kinds: Kind[]): Entity[] {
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
export const when = (r: ReturnType<typeof dates>, c: Ctx) => {
  if (r.period !== 'dates') return tri(c.lang, ...PERIOD[r.period])
  const a = day(r.from, c),
    b = day(r.to, c)
  return a === b ? tri(c.lang, `on ${a}`, `${a} को`, `${a} ko`) : tri(c.lang, `from ${a} to ${b}`, `${a} से ${b} तक`, `${a} se ${b} tak`)
}

// ---- shared rows ----
export const billRow = (b: any, c: Ctx, name = true) => ({
  title: name ? b.customer_name || 'Walk-in customer' : b.bill_no,
  sub: `${name ? b.bill_no + ', ' : ''}${day(b.created_at, c)}`,
  paise: b.total,
  link: `/bills/${b.id}`,
  tone: b.status === 'cancelled' ? undefined : b.total - (b.returned ?? 0) > b.amount_paid ? ('red' as const) : ('green' as const),
})
export const pick = (v: string | null | undefined, allowed: string[], fallback: string) => (v && allowed.includes(v) ? v : fallback)
/** What is left of this month's salary. Only a monthly salary has a fixed amount. */
export const owedSalary = (e: any, payments: any[], today: string) =>
  e.salary_paise && e.salary_type === 'monthly'
    ? Math.max(e.salary_paise - payments.filter(p => p.period === today.slice(0, 7)).reduce((t, p) => t + p.amount, 0), 0)
    : undefined
export const purchaseRow = (p: any, c: Ctx, name = true) => ({
  title: name ? p.supplier_name || 'Supplier' : p.supplier_bill_no || `#${p.id}`,
  sub: day(p.bill_date ?? p.created_at, c),
  paise: p.total,
  tone: p.status !== 'cancelled' && p.total - (p.returned ?? 0) > p.paid ? ('red' as const) : undefined,
})

/** "Cash ₹500, UPI ₹200." from payment rows, which may have one mode more than once. */
export const byMode = (l: { mode: string; total: number }[]) => {
  const m = new Map<string, number>()
  for (const r of l) m.set(r.mode, (m.get(r.mode) ?? 0) + r.total)
  return m.size ? [...m].map(([k, v]) => `${MODE_NAME[k] ?? k} ${rs(v)}`).join(', ') + '.' : ''
}

export type Tools = Record<Step['tool'], (s: Step, c: Ctx) => Promise<Answer>>
/** Whether two texts share the words of `want`, in any script. */
export const like = (want: string, text: string) => having(want, [{ kind: 'item', id: 0, name: text }]).length > 0
export const stockRow = (i: any) => ({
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
