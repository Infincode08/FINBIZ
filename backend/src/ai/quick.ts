import type { Focus } from './tools'
import type { Masked } from './mask'
import type { Step } from './models'
import { localDate } from '../util'
import { COSTS } from './words'

// Everyday questions are answered without an AI call: faster, free, and they still work when the daily limit is used up.
// A question matches only when every meaningful word in it is accounted for; anything else goes to the AI.

const FILLER = new Set([
  'show',
  'tell',
  'give',
  'want',
  'need',
  'check',
  'find',
  'me',
  'my',
  'of',
  'from',
  'to',
  'the',
  'is',
  'are',
  'what',
  'which',
  'who',
  'whom',
  'how',
  'howmuch',
  'please',
  'and',
  'all',
  'total',
  'only',
  'sir',
  'shop',
  'money',
  'list',
  'name',
  'now',
  'this',
  'full',
  'any',
  'able',
  'soon',
  'so',
  'okay',
  'repeat',
  'stop',
  'hello',
  'thanks',
  'help',
  'you',
  'if',
  'because',
  'future',
  'one',
  'number',
  'active',
  'piece',
])
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
const WHEN: [string[], NonNullable<Step['period']>][] = [
  [['last', 'week'], 'last_week'],
  [['last', 'month'], 'last_month'],
  [['week'], 'this_week'],
  [['month'], 'this_month'],
  [['year'], 'this_year'],
  [['today'], 'today'],
  [['yesterday'], 'yesterday'],
]
const step = (tool: Step['tool'], o: Partial<Step> = {}): Step[] => [{ tool, ...o }]

export type Chat = 'go' | 'how' | 'name' | 'date' | 'hello' | 'thanks' | 'help' | 'repeat' | 'stop'
/** Talk that is not a question about the shop: nothing but polite words, with one of these in it. */
export function chat(m: Masked): Chat | null {
  const w = new Set(m.words),
    only = (...ok: string[]) =>
      m.words.every(
        x =>
          ok.includes(x) ||
          ['please', 'sir', 'okay', 'so', 'is', 'of', 'the', 'give', 'me', 'now', 'and', 'any', 'all', 'able', 'only'].includes(x),
      )
  if (w.has('one') && w.has('work') && only('one', 'work', 'my', 'best', 'tell', 'he', 'hello')) return 'go' // "ek kaam karo"
  if (w.has('how') && m.words.length < 5 && only('how', 'he', 'so', 'you', 'hello')) return 'how'
  if (w.has('name') && w.has('what') && m.words.length < 7 && only('name', 'what', 'my', 'so', 'you', 'he') && !w.has('my')) return 'name'
  if (
    (w.has('date') || w.has('time') || w.has('day')) &&
    (w.has('what') || w.has('which') || w.has('howmuch')) &&
    only('date', 'time', 'day', 'today', 'what', 'which', 'howmuch', 'tell')
  )
    return 'date'
  if (w.has('stop') && only('stop', 'thanks', 'not', 'need', 'want', 'hello')) return 'stop'
  if (w.has('repeat') && only('repeat', 'tell', 'show', 'what', 'last', 'from', 'one', 'times')) return 'repeat'
  if (w.has('thanks') && only('thanks', 'hello', 'best', 'he')) return 'thanks'
  if (
    only('what', 'how', 'which', 'he', 'tell', 'show', 'help', 'need', 'want', 'who', 'find', 'name', 'my') &&
    (w.has('help') ||
      (w.has('able') && w.has('what') && (w.has('tell') || w.has('show') || w.has('so'))) ||
      ((w.has('who') || w.has('which')) && w.has('so') && m.words.length < 6))
  )
    return 'help'
  if (w.has('hello') && only('hello', 'how', 'what', 'he')) return 'hello'
  return null
}

// Words that can be about the shop. Time, money and polite words alone are what people say to each other all day.
const TOPIC = new Set([
  'details',
  'account',
  'sales',
  'business',
  'profit',
  'loss',
  'compare',
  'stock',
  'item',
  'price',
  'category',
  'bill',
  'customer',
  'supplier',
  'employee',
  'udhaar',
  'overdue',
  'expense',
  'purchase',
  'toorder',
  'offer',
  'salary',
  'report',
  'tax',
  'whatsapp',
  'token',
  'qr',
  'backup',
  'cancelled',
  'advice',
  'grow',
  'loan',
  'marketing',
  'joke',
  'remind',
  'expensive',
  'crowd',
  'date',
])
// These are about the shop only in a question: "kis kis se lena hai", not "paani dena" or "thoda kam karo".
const MAYBE = [
    'low',
    'less',
    'finished',
    'left',
    'collect',
    'pay',
    'payable',
    'attendance',
    'problem',
    'season',
    'rule',
    'mean',
    'you',
    'buy',
  ],
  ASKS = ['who', 'which', 'what', 'how', 'howmuch']
/** Heard, but said to somebody else in the shop: no question for the agent in it. The mic stays on while people talk, so this must cost no AI call and get no answer. */
export function aside(m: Masked, focus?: Focus) {
  if (chat(m)) return false
  if (Object.keys(m.labels).some(l => !l.startsWith('UNKNOWN') || m.labels[l].near)) return false // a name from the shop's records
  const plain = m.words.filter(w => !m.labels[w]),
    unknown = Object.values(m.labels).reduce((n, l) => n + l.raw.split(' ').length, 0)
  const asks = ASKS.some(w => plain.includes(w))
  if (!plain.some(w => TOPIC.has(w) || (asks && MAYBE.includes(w)))) return !quick(m) // "aaj kya hua" is a question; "haan yaar woh batana" is not, whoever the last answer was about
  return (
    unknown > 2 &&
    (unknown >= plain.length || !(asks || ['show', 'tell', 'want'].some(w => plain.includes(w)))) &&
    !(quick(m, focus) && plain.some(w => TOPIC.has(w) && !['customer', 'supplier', 'employee', 'item'].includes(w)))
  )
}

/** The whole sentence counts: a word nobody knows is left out when the rest is a question by itself. "Not in your records" about such a word would only get in the way. */
export function quick(m: Masked, focus?: Focus): Step[] | null {
  const steps = exact(m, focus),
    stray = strays(m)
  if (!stray.length || steps?.some(s => s.tool === 'expenses' && COSTS.test(m.labels[s.who ?? '']?.raw ?? ''))) return steps
  return exact({ ...m, words: m.words.filter(w => !stray.includes(w)), labels: {} }, focus) ?? steps
}
/** Words that could have been a name but were left out, when no record was named. */
export const strays = (m: Masked) => {
  const all = Object.keys(m.labels)
  return all.every(l => m.labels[l].stray) ? all : []
}
function exact(m: Masked, focus?: Focus): Step[] | null {
  // "bata dena", "dikha do": the second word only makes it polite. "ya phir" at the end of a thought is not a choice.
  const ws = m.words.filter(
    (w, i, a) =>
      !(w === 'payable' && ['tell', 'show', 'give', 'find'].includes(a[i - 1])) &&
      !(w === 'or' && ['repeat', 'less', 'not'].includes(a[i + 1])),
  )
  const said = new Set(ws),
    asksWho = said.has('who') || said.has('which')
  // "Who owes me?" with a misheard word in it is still that question. A word that is close to a record's name is never dropped.
  // "Sunita paani lao" asks nothing, so nothing is dropped from it.
  const real =
      Object.values(m.labels).some(l => l.found.length) &&
      ws.some(w => !m.labels[w] && (TOPIC.has(w) || ASKS.includes(w) || ['left', 'show', 'tell'].includes(w))),
    names = Object.keys(m.labels).filter(l => !(l.startsWith('UNKNOWN') && !m.labels[l].near && (asksWho || (real && m.labels[l].stray))))
  const rest = new Set(ws.filter(w => !FILLER.has(w) && w !== 'he' && (names.includes(w) || !m.labels[w])))
  const only = (...allowed: string[]) => [...rest].every(w => allowed.includes(w))
  const exactly = (...x: string[]) => rest.size === x.length && x.every(w => rest.has(w))
  /** The question is about `main`, and says nothing beyond `extra`. */
  const about = (main: string, ...extra: string[]) => rest.has(main) && only(main, ...extra)
  // Advice comes from this shop's own sales and stock. "Which item should I take, what sells most, what earns most" is all one question.
  const goods = ['stock', 'item', 'left'],
    sells = ['best', 'more', 'sales', 'profit', 'business', 'month', 'week', 'today', ...goods]
  // Questions about the whole business: why something changed, and what to do first.
  const talk = ['why', 'month', 'week', 'today', 'business', 'happening', 'increasing']
  if (said.has('why') && rest.has('sales') && only('sales', 'less', 'more', ...talk)) return step('advice', { filter: 'why_sales' })
  if (said.has('why') && rest.has('expense') && only('expense', 'more', 'less', ...talk)) return step('advice', { filter: 'why_costs' })
  if (rest.has('focus') && only('focus', 'business', 'first', 'advice', 'today', 'month')) return step('advice', { filter: 'focus' })
  if (said.has('not') && asksWho && about('sales', 'not', 'month', ...goods)) return step('advice', { filter: 'slow' })
  if (about('slow', 'sales', ...goods) && rest.size > 1) return step('advice', { filter: 'slow' })
  if (
    !said.has('not') &&
    ['toorder', 'buy', 'grow', 'advice', 'purchase'].some(w => rest.has(w)) &&
    only('toorder', 'buy', 'grow', 'advice', 'purchase', 'low', 'finished', ...sells) &&
    (goods.some(w => rest.has(w)) || asksWho || rest.has('toorder') || said.has('want')) &&
    (!rest.has('purchase') || said.has('want') || asksWho)
  )
    return step('advice', { filter: 'buy' })
  if (rest.has('profit') && asksWho && (rest.has('best') || rest.has('more') || rest.has('item')) && only(...sells))
    return step('advice', { filter: 'profit' })
  if (said.has('not') && (exactly('not', 'pay', 'customer') || (asksWho && exactly('not', 'pay'))))
    return step('customers', { filter: 'due' })
  const absent = said.has('which') && (rest.has('collect') || rest.has('visit') || rest.has('attendance')) && !rest.has('udhaar') // "kaun nahi aaya"
  if ((said.has('or') && !rest.has('compare') && !(rest.has('more') && rest.has('less'))) || (said.has('not') && !absent)) return null

  const who = names[0] ?? (said.has('he') && focus && !asksWho ? 'LAST' : undefined)
  if (names.length > 1) return null
  if (who) {
    rest.delete(who)
    const kind = who === 'LAST' ? focus!.kind : who.split('_')[0].toLowerCase()
    const money = ['account', 'udhaar', 'details', 'mobile', 'left', 'collect', 'report'],
      past = ['last', 'when', 'times', 'visit', 'purchase', 'stock', 'day', 'more', 'item', 'made']
    const span = WHEN.find(([x]) => x.every(w => rest.has(w))),
      extra = (...ok: string[]) => [...rest].every(w => ok.includes(w) || span?.[0].includes(w))
    if ((kind === 'item' || kind === 'category') && rest.has('sales') && extra('sales', 'item', 'stock', 'more'))
      return step('report', { who, filter: 'item', period: span?.[1] ?? 'this_month' })
    if (kind === 'item' && only('profit', 'cost', 'price', 'purchase', 'item', 'stock', 'left', 'finished', 'low', 'out'))
      return step('stock', { who })
    if (kind === 'item' && said.has('howmuch') && !rest.size) return step('stock', { who })
    if (kind === 'category' && !rest.size) return step('stock', { who })
    if (kind === 'employee' && extra('attendance', 'collect', 'visit', 'day', 'salary', 'left', 'udhaar', 'payable', 'pay', 'work', 'not'))
      return step('profile', { who, filter: 'employee' })
    if ((kind === 'customer' || kind === 'phone') && only('customer', 'pay', 'payable', 'sales', 'bill', ...money, ...past))
      return step('profile', { who, filter: kind === 'phone' ? null : 'customer' })
    if (kind === 'supplier' && only('supplier', 'pay', 'payable', ...money, ...past)) return step('profile', { who, filter: 'supplier' })
    if (kind === 'unknown' && m.labels[who].near && said.has('howmuch') && rest.has('sales') && extra('sales', 'item', 'stock'))
      return step('report', { who, filter: 'item', period: span?.[1] ?? 'this_month' })
    if (kind === 'unknown' && said.has('howmuch') && COSTS.test(m.labels[who].raw) && extra('pay', 'more', 'left', 'bill', 'collect'))
      return step('expenses', { who, period: span?.[1] ?? 'this_month' })
    if (kind === 'unknown' && rest.has('expense') && extra('expense', 'pay', 'more'))
      return step('expenses', { who, period: span?.[1] ?? 'this_month' })
    if (kind === 'category') return only('stock', 'left', 'item') ? step('stock', { who }) : null
    if (kind === 'item') return only('stock', 'price', 'left', 'item', 'details') ? step('stock', { who }) : null
    if (kind === 'supplier') return only('supplier', 'pay', 'payable', ...money) ? step('profile', { who, filter: 'supplier' }) : null
    if (kind === 'employee')
      return only('employee', 'salary', 'attendance', 'details', 'mobile', 'pay', 'payable')
        ? step('profile', { who, filter: 'employee' })
        : null
    if (kind === 'customer' || kind === 'phone')
      return only('customer', 'pay', 'payable', ...money) ? step('profile', { who, filter: kind === 'phone' ? null : 'customer' }) : null
    for (const k of ['customer', 'supplier', 'employee', 'item'] as const)
      if (rest.has(k) && only(k, ...money)) return step('profile', { who, filter: k })
    if ([...rest].some(w => ['stock', 'price', 'left'].includes(w)) && only('stock', 'price', 'left', 'item')) return step('stock', { who })
    return kind === 'name' && only(...money) ? step('profile', { who }) : null
  }

  if (
    said.has('all') &&
    !said.has('not') &&
    (said.has('remind') || (said.has('whatsapp') && said.has('send'))) &&
    only('remind', 'whatsapp', 'send', 'udhaar', 'customer', 'add')
  )
    return step('customers', { filter: 'remind' })
  // Comparing two times: "is mahine ki bikri pichle mahine se kam kyun hai".
  const twice = (w: string) => ws.filter(x => x === w).length > 1
  const both = twice('month')
    ? 'this_month'
    : twice('week')
      ? 'this_week'
      : twice('year')
        ? 'this_year'
        : rest.has('today') && rest.has('yesterday')
          ? 'today'
          : undefined
  const than =
    both ??
    (said.has('why') || rest.has('compare') ? (rest.has('month') ? 'this_month' : rest.has('week') ? 'this_week' : undefined) : undefined)
  if (
    than &&
    only('month', 'week', 'year', 'last', 'today', 'yesterday', 'sales', 'business', 'profit', 'more', 'less', 'compare', 'why', 'loss')
  )
    return step('report', { filter: 'compare', period: than })
  let period: Step['period']
  for (const [x, p] of WHEN)
    if (x.every(w => rest.has(w)) && !(p === 'this_year' && rest.has('last'))) {
      period = p
      x.forEach(w => rest.delete(w))
      break
    }
  let from: string | undefined, to: string | undefined
  const today = localDate('Asia/Kolkata'),
    back = (n: number) => new Date(+new Date(today) - n * 86400000).toISOString().slice(0, 10)
  const days = rest.has('last') && rest.has('day') ? [...rest].find(w => /^\d{1,3}$/.test(w) && Number(w)) : undefined,
    month = [...rest].find(w => MONTHS.includes(w))
  if (rest.has('daybefore')) {
    from = to = back(2)
    rest.delete('daybefore')
  } else if (days) {
    from = back(Number(days) - 1)
    to = today
    for (const w of [days, 'last', 'day']) rest.delete(w)
  } else if (month && !(month === 'may' && rest.size === 1)) {
    // the latest one that has started
    const n = MONTHS.indexOf(month) + 1,
      y = Number(today.slice(0, 4)) - (n > Number(today.slice(5, 7)) ? 1 : 0)
    rest.delete(month)
    from = `${y}-${String(n).padStart(2, '0')}-01`
    to = new Date(Date.UTC(y, n, 0)).toISOString().slice(0, 10)
  } else if (rest.has('last') && rest.has('year')) {
    const y = Number(today.slice(0, 4)) - 1
    from = `${y}-01-01`
    to = `${y}-12-31`
    rest.delete('last')
    rest.delete('year')
  }
  if (from) {
    const at = { period: 'dates' as const, from, to }
    if (!rest.size || only('sales', 'business', 'report', 'account', 'details')) return step('report', at)
    if (only('profit', 'left', 'loss')) return step('report', { ...at, filter: 'profit' })
    if (only('expense')) return step('expenses', at)
    if (only('bill', 'made')) return step('bills', at)
    if (only('tax', 'made')) return step('report', { ...at, filter: 'gst' })
    return null
  }
  const top = said.has('best') || said.has('more')
  if (said.has('best')) for (const w of rest) if (/^\d{1,2}$/.test(w)) rest.delete(w) // "top 5"
  if (twice('what') && about('sales', 'stock', 'item')) return step('report', { filter: 'top_items', period: period ?? 'today' })
  if (rest.has('expense') && rest.has('without') && only('expense', 'without', 'left', 'profit', 'less'))
    return step('report', { filter: 'profit', period: period ?? 'today' })
  if (said.has('active') && exactly('business') && !period) return step('report', { filter: 'compare', period: 'this_month' })
  if (about('average', 'bill', 'sales', 'customer')) return step('report', { filter: 'average', period: period ?? 'this_month' })
  for (const f of ['expensive', 'cheap']) if (about(f, 'item', 'stock', 'best')) return step('stock', { filter: f })
  if (said.has('best') && rest.has('less') && about('sales', 'best', 'less', 'item', 'stock')) return step('advice', { filter: 'slow' })
  if (rest.has('loss') && rest.has('business') && only('loss', 'business'))
    return step('report', { filter: 'profit', period: period ?? 'this_month' })
  if (exactly('report') && !period) return step('today')
  if (
    said.has('howmuch') &&
    period &&
    ((rest.has('customer') && only('customer', 'collect', 'visit', 'purchase')) ||
      (said.has('any') && only('purchase', 'collect', 'visit') && rest.size))
  )
    return period === 'today' ? step('today') : step('report', { period })
  if (rest.has('employee') && exactly('employee', 'expense')) return step('employees')
  if (
    (rest.has('time') || rest.has('crowd')) &&
    top &&
    only('time', 'crowd', 'customer', 'visit', 'sales', 'best', 'more', 'collect', 'when')
  )
    return step('report', { filter: 'hours', period: period ?? 'last_30_days' })
  if (top && about('day', 'sales', 'best', 'more')) return step('report', { filter: 'days', period: period ?? 'this_month' })
  if (rest.has('bill') && top && only('bill', 'best', 'more')) return step('bills', { filter: 'biggest', period: period ?? 'this_month' })
  if (rest.has('bill') && rest.has('last') && only('bill', 'last') && !period) return step('bills', { filter: 'last' })
  if ((rest.has('upi') || rest.has('card') || rest.has('bank')) && only('upi', 'card', 'bank', 'collect', 'sales', 'pay'))
    return step('report', { filter: 'payments', period: period ?? 'today' })
  if (asksWho && about('pay') && period && !said.has('not')) return step('report', { filter: 'payments', period })
  if (top && about('category', 'best', 'more', 'sales')) return step('report', { filter: 'categories', period: period ?? 'this_month' })
  if (about('tax', 'made', 'pay', 'left', 'collect') && (period || said.has('howmuch')))
    return step('report', { filter: 'gst', period: period ?? 'this_month' })
  if (top && about('expense', 'best', 'more', 'item')) return step('expenses', { filter: 'top', period: period ?? 'this_month' })
  if (top && about('customer', 'best', 'more', 'sales', 'purchase') && !said.has('not')) return step('customers', { filter: 'best' })
  if (rest.has('customer') && rest.has('not') && only('customer', 'not', 'collect', 'visit', 'day', 'more'))
    return step('customers', { filter: 'inactive' })
  if (period && about('customer', 'new', 'made', 'collect') && rest.has('new')) return step('customers', { filter: 'new' })
  if (asksWho && rest.has('udhaar') && top && only('udhaar', 'best', 'more', 'customer')) return step('customers', { filter: 'most' })
  if (
    asksWho &&
    [...rest].every(w => ['udhaar', 'inactive', 'best', 'more', 'overdue', 'day', 'month'].includes(w) || /^\d+$/.test(w)) &&
    rest.has('udhaar') &&
    rest.has('inactive')
  )
    return step('customers', { filter: 'due' })
  if (asksWho && period === 'today' && exactly('collect') && said.has('who')) return step('customers', { filter: 'due' })
  // Who came to work: "aaj kaun kaun aaya", "kaun nahi aaya", "kaun chhutti par hai".
  if (
    (!period || period === 'today') &&
    said.has('which') &&
    !said.has('money') &&
    (rest.has('collect') || rest.has('visit') || rest.has('attendance')) &&
    only('collect', 'visit', 'attendance', 'not', 'employee', 'work')
  )
    return step('employees', { filter: rest.has('not') || rest.has('attendance') ? 'absent' : 'present' })
  if ((!period || period === 'today') && about('attendance', 'employee')) return step('employees', { filter: 'present' })
  if (
    rest.has('salary') &&
    ['udhaar', 'left', 'payable', 'pay'].some(w => rest.has(w)) &&
    only('salary', 'udhaar', 'left', 'payable', 'pay', 'employee')
  )
    return step('employees', { filter: 'salary_due' })
  if (rest.has('loss') && asksWho && only('loss', 'item', 'stock')) return step('advice', { filter: 'loss' })
  if (rest.has('purchase') && ((asksWho && rest.has('udhaar')) || rest.has('left')) && only('purchase', 'udhaar', 'left', 'stock'))
    return step('purchases', { filter: 'open' })
  if (period && about('purchase', 'stock', 'item', 'collect')) return step('purchases', { period })
  if (rest.has('inactive') && about('stock', 'inactive', 'item', 'left')) return step('advice', { filter: 'slow' })
  if (rest.has('toorder') && only('toorder', 'new', 'item', 'stock')) return step('advice', { filter: 'buy' })
  const sales = () => (!period || period === 'today' ? step('today') : step('report', { period }))
  if (!rest.size) return period && ['what', 'how', 'howmuch', 'total'].some(w => said.has(w)) ? sales() : null // "aaj kya hua"
  if (rest.has('best')) rest.delete('more') // "sabse zyada"
  if (about('sales', 'stock', 'item') && rest.size > 1 && said.has('which'))
    return step('report', { filter: 'top_items', period: period ?? 'this_month' })
  if (
    about('sales', 'stock', 'business', 'report', 'account', 'details') ||
    about('business', 'report', 'account', 'details') ||
    (period && only('report', 'account', 'details', 'collect', 'day'))
  )
    return sales()
  if (about('profit', 'loss', 'report', 'details', 'business', 'left') || exactly('loss') || (period && exactly('left')))
    return step('report', { filter: 'profit', period: period ?? 'today' })
  if (about('expense', 'pay', 'details', 'account', 'report', 'list')) return step('expenses', { period: period ?? 'this_month' })
  if (rest.has('best') && (rest.has('item') || rest.has('sales') || rest.has('stock')) && only('best', 'item', 'sales', 'stock'))
    return step('report', { filter: 'top_items', period: period ?? 'this_month' })
  if (about('bill', 'made', 'details') && period) return step('bills', { period })
  if (exactly('bill', 'udhaar')) return step('bills', { filter: 'unpaid', period })
  if (exactly('bill', 'cancelled')) return step('bills', { filter: 'cancelled', period })
  if (period) return null // the lists below have no period: let the AI decide what was meant
  if (said.has('soon') && about('finished', ...goods)) return step('stock', { filter: 'low' })
  if ((rest.has('low') || rest.has('less')) && only('low', 'less', ...goods) && (rest.has('stock') || rest.has('item')))
    return step('stock', { filter: 'low' })
  if ((rest.has('out') || rest.has('finished')) && only('out', 'finished', 'stock', 'item')) return step('stock', { filter: 'out' })
  if (about('stock', 'item', 'left', 'price', 'details', 'report') || exactly('item') || exactly('item', 'left')) return step('stock')
  // Suppliers before customers: "supplier ko kitna udhaar dena hai" is what the shop owes.
  if (about('supplier', 'udhaar', 'pay', 'payable', 'left', 'details', 'account', 'collect')) return step('suppliers')
  const owed = ['customer', 'collect', 'left', 'details', 'account', 'pay', 'payable', 'more', 'best', 'day', 'report']
  if (about('overdue', 'udhaar', ...owed)) return step('customers', { filter: 'overdue' })
  if (
    about('udhaar', ...owed) ||
    (asksWho &&
      (exactly('left') ||
        exactly('collect') ||
        exactly('collect', 'left') ||
        (exactly('pay') && said.has('me')) ||
        exactly('customer', 'collect')))
  )
    return step('customers', { filter: 'due' })
  if (asksWho && (exactly('payable') || exactly('payable', 'left'))) return step('suppliers')
  if (about('customer', 'details')) return step('customers')
  if (exactly('customer', 'new') || exactly('customer', 'vip') || exactly('customer', 'regular') || exactly('customer', 'inactive'))
    return step('customers', { filter: [...rest].find(w => w !== 'customer') })
  if (exactly('purchase')) return step('purchases')
  if (exactly('offer') || exactly('offer', 'active')) return step('offers')
  if (about('employee', 'details', 'salary') || exactly('salary') || exactly('work')) return step('employees')
  if (exactly('token')) return step('tokens')
  if (exactly('whatsapp') || exactly('whatsapp', 'sent')) return step('whatsapp')
  if (exactly('backup') || about('backup', 'last', 'when')) return step('backups')
  return null
}
