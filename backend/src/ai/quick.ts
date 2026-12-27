import type { Focus } from './tools'
import type { Masked } from './mask'
import type { Step } from './models'

// Everyday questions are answered without an AI call: faster, free, and they still work when the daily limit is used up.
// A question matches only when every meaningful word in it is accounted for; anything else goes to the AI.

const FILLER = new Set(['show', 'tell', 'give', 'want', 'need', 'check', 'find', 'me', 'my', 'of', 'from', 'to', 'the', 'is', 'are', 'what', 'which', 'who', 'whom', 'how', 'howmuch', 'please', 'and', 'all', 'total', 'only', 'sir', 'shop', 'money', 'list', 'name', 'now', 'this', 'full',
  'any', 'able', 'soon', 'so', 'okay', 'repeat', 'stop', 'hello', 'thanks', 'help', 'you', 'if', 'because', 'future', 'one'])
const WHEN: [string[], NonNullable<Step['period']>][] = [
  [['last', 'week'], 'last_week'], [['last', 'month'], 'last_month'], [['week'], 'this_week'], [['month'], 'this_month'], [['year'], 'this_year'], [['today'], 'today'], [['yesterday'], 'yesterday'],
]
const step = (tool: Step['tool'], o: Partial<Step> = {}): Step[] => [{ tool, ...o }]

export type Chat = 'hello' | 'thanks' | 'help' | 'repeat' | 'stop'
/** Talk that is not a question about the shop: nothing but polite words, with one of these in it. */
export function chat(m: Masked): Chat | null {
  const w = new Set(m.words), only = (...ok: string[]) => m.words.every(x => ok.includes(x) || ['please', 'sir', 'okay', 'so', 'is', 'of', 'the', 'give', 'me', 'now', 'and', 'any', 'all', 'able', 'only'].includes(x))
  if (w.has('stop') && only('stop', 'thanks', 'not', 'need', 'want', 'hello')) return 'stop'
  if (w.has('repeat') && only('repeat', 'tell', 'show', 'what', 'last', 'from', 'one', 'times')) return 'repeat'
  if (w.has('thanks') && only('thanks', 'hello', 'best', 'he')) return 'thanks'
  if (only('what', 'how', 'which', 'he', 'tell', 'show', 'help', 'need', 'want', 'who', 'find', 'name', 'my') && (w.has('help') || (w.has('able') && w.has('what') && (w.has('tell') || w.has('show') || w.has('so'))) || ((w.has('who') || w.has('which')) && w.has('so') && m.words.length < 6))) return 'help'
  if (w.has('hello') && only('hello', 'how', 'what', 'he')) return 'hello'
  return null
}

// Words that can be about the shop. Time, money and polite words alone are what people say to each other all day.
const TOPIC = new Set(['details', 'account', 'sales', 'business', 'profit', 'loss', 'compare', 'stock', 'item', 'price', 'category', 'bill', 'customer', 'supplier', 'employee', 'udhaar', 'overdue', 'expense', 'purchase', 'toorder', 'offer', 'salary', 'report', 'tax', 'whatsapp', 'token', 'qr', 'backup', 'cancelled', 'advice', 'grow', 'loan', 'marketing', 'joke', 'remind'])
// These are about the shop only in a question: "kis kis se lena hai", not "paani dena" or "thoda kam karo".
const MAYBE = ['low', 'less', 'finished', 'left', 'collect', 'pay', 'payable', 'attendance', 'problem', 'season', 'rule', 'mean', 'you', 'buy'], ASKS = ['who', 'which', 'what', 'how', 'howmuch']
/** Heard, but said to somebody else in the shop: no question for the agent in it. The mic stays on while people talk, so this must cost no AI call and get no answer. */
export function aside(m: Masked, focus?: Focus) {
  if (chat(m)) return false
  if (Object.keys(m.labels).some(l => !l.startsWith('UNKNOWN') || m.labels[l].near)) return false // a name from the shop's records
  const plain = m.words.filter(w => !m.labels[w]), unknown = Object.values(m.labels).reduce((n, l) => n + l.raw.split(' ').length, 0)
  const asks = ASKS.some(w => plain.includes(w))
  if (!plain.some(w => TOPIC.has(w) || (asks && MAYBE.includes(w)))) return !quick(m) // "aaj kya hua" is a question; "haan yaar woh batana" is not, whoever the last answer was about
  return unknown > 2 && (unknown >= plain.length || !(asks || ['show', 'tell', 'want'].some(w => plain.includes(w)))) && !(quick(m, focus) && plain.some(w => TOPIC.has(w) && !['customer', 'supplier', 'employee', 'item'].includes(w)))
}

export function quick(m: Masked, focus?: Focus): Step[] | null {
  // "bata dena", "dikha do": the second word only makes it polite. "ya phir" at the end of a thought is not a choice.
  const ws = m.words.filter((w, i, a) => !(w === 'payable' && ['tell', 'show', 'give', 'find'].includes(a[i - 1])) && !(w === 'or' && a[i + 1] === 'repeat'))
  const said = new Set(ws), asksWho = said.has('who') || said.has('which')
  // "Who owes me?" with a misheard word in it is still that question. A word that is close to a record's name is never dropped.
  const names = Object.keys(m.labels).filter(l => !(asksWho && l.startsWith('UNKNOWN') && !m.labels[l].near))
  const rest = new Set(ws.filter(w => !FILLER.has(w) && w !== 'he' && (names.includes(w) || !m.labels[w])))
  const only = (...allowed: string[]) => [...rest].every(w => allowed.includes(w))
  const exactly = (...x: string[]) => rest.size === x.length && x.every(w => rest.has(w))
  /** The question is about `main`, and says nothing beyond `extra`. */
  const about = (main: string, ...extra: string[]) => rest.has(main) && only(main, ...extra)
  // Advice comes from this shop's own sales and stock. "Which item should I take, what sells most, what earns most" is all one question.
  const goods = ['stock', 'item', 'left'], sells = ['best', 'more', 'sales', 'profit', 'business', 'month', 'week', 'today', ...goods]
  if (said.has('not') && asksWho && about('sales', 'not', 'month', ...goods)) return step('advice', { filter: 'slow' })
  if (about('slow', 'sales', ...goods) && rest.size > 1) return step('advice', { filter: 'slow' })
  if (!said.has('not') && ['toorder', 'buy', 'grow', 'advice', 'purchase'].some(w => rest.has(w)) && only('toorder', 'buy', 'grow', 'advice', 'purchase', 'low', 'finished', ...sells)
    && (goods.some(w => rest.has(w)) || asksWho || rest.has('toorder') || said.has('want')) && (!rest.has('purchase') || said.has('want') || asksWho)) return step('advice', { filter: 'buy' })
  if (rest.has('profit') && asksWho && (rest.has('best') || rest.has('more') || rest.has('item')) && only(...sells)) return step('advice', { filter: 'profit' })
  if (said.has('not') && (exactly('not', 'pay', 'customer') || (asksWho && exactly('not', 'pay')))) return step('customers', { filter: 'due' })
  if (said.has('or') || said.has('not')) return null

  const who = names[0] ?? (said.has('he') && focus && !asksWho ? 'LAST' : undefined)
  if (names.length > 1) return null
  if (who) {
    rest.delete(who)
    const kind = who === 'LAST' ? focus!.kind : who.split('_')[0].toLowerCase()
    const money = ['account', 'udhaar', 'details', 'mobile', 'left', 'collect', 'report']
    if (kind === 'category') return only('stock', 'left', 'item') ? step('stock', { who }) : null
    if (kind === 'item') return only('stock', 'price', 'left', 'item', 'details') ? step('stock', { who }) : null
    if (kind === 'supplier') return only('supplier', 'pay', 'payable', ...money) ? step('profile', { who, filter: 'supplier' }) : null
    if (kind === 'employee') return only('employee', 'salary', 'attendance', 'details', 'mobile', 'pay', 'payable') ? step('profile', { who, filter: 'employee' }) : null
    if (kind === 'customer' || kind === 'phone') return only('customer', 'pay', 'payable', ...money) ? step('profile', { who, filter: kind === 'phone' ? null : 'customer' }) : null
    for (const k of ['customer', 'supplier', 'employee', 'item'] as const) if (rest.has(k) && only(k, ...money)) return step('profile', { who, filter: k })
    if ([...rest].some(w => ['stock', 'price', 'left'].includes(w)) && only('stock', 'price', 'left', 'item')) return step('stock', { who })
    return kind === 'name' && only(...money) ? step('profile', { who }) : null
  }

  let period: Step['period']
  for (const [x, p] of WHEN) if (x.every(w => rest.has(w))) { period = p; x.forEach(w => rest.delete(w)); break }
  const sales = () => (!period || period === 'today' ? step('today') : step('report', { period }))
  if (!rest.size) return period && ['what', 'how', 'howmuch', 'total'].some(w => said.has(w)) ? sales() : null // "aaj kya hua"
  if (rest.has('best')) rest.delete('more') // "sabse zyada"
  if (about('sales', 'stock', 'item') && rest.size > 1 && said.has('which')) return step('report', { filter: 'top_items', period: period ?? 'this_month' })
  if (about('sales', 'stock', 'business', 'report', 'account', 'details') || about('business', 'report', 'account', 'details') || (period && only('report', 'account', 'details', 'collect', 'day'))) return sales()
  if (about('profit', 'loss', 'report', 'details', 'business', 'left') || exactly('loss') || (period && exactly('left'))) return step('report', { filter: 'profit', period: period ?? 'today' })
  if (about('expense', 'pay', 'details', 'account', 'report', 'list')) return step('expenses', { period: period ?? 'this_month' })
  if (rest.has('best') && (rest.has('item') || rest.has('sales') || rest.has('stock')) && only('best', 'item', 'sales', 'stock')) return step('report', { filter: 'top_items', period: period ?? 'this_month' })
  if (about('bill', 'made', 'details') && period) return step('bills', { period })
  if (exactly('bill', 'udhaar')) return step('bills', { filter: 'unpaid', period })
  if (exactly('bill', 'cancelled')) return step('bills', { filter: 'cancelled', period })
  if (period) return null // the lists below have no period: let the AI decide what was meant
  if (said.has('soon') && about('finished', ...goods)) return step('stock', { filter: 'low' })
  if ((rest.has('low') || rest.has('less')) && only('low', 'less', ...goods) && (rest.has('stock') || rest.has('item'))) return step('stock', { filter: 'low' })
  if ((rest.has('out') || rest.has('finished')) && only('out', 'finished', 'stock', 'item')) return step('stock', { filter: 'out' })
  if (about('stock', 'item', 'left', 'price', 'details', 'report') || exactly('item') || exactly('item', 'left')) return step('stock')
  // Suppliers before customers: "supplier ko kitna udhaar dena hai" is what the shop owes.
  if (about('supplier', 'udhaar', 'pay', 'payable', 'left', 'details', 'account', 'collect')) return step('suppliers')
  const owed = ['customer', 'collect', 'left', 'details', 'account', 'pay', 'payable', 'more', 'best', 'day', 'report']
  if (about('overdue', 'udhaar', ...owed)) return step('customers', { filter: 'overdue' })
  if (about('udhaar', ...owed) || (asksWho && (exactly('left') || exactly('collect') || exactly('collect', 'left') || (exactly('pay') && said.has('me')) || exactly('customer', 'collect')))) return step('customers', { filter: 'due' })
  if (asksWho && (exactly('payable') || exactly('payable', 'left'))) return step('suppliers')
  if (about('customer', 'details')) return step('customers')
  if (exactly('customer', 'new') || exactly('customer', 'vip') || exactly('customer', 'regular') || exactly('customer', 'inactive')) return step('customers', { filter: [...rest].find(w => w !== 'customer') })
  if (exactly('purchase')) return step('purchases')
  if (exactly('offer') || exactly('offer', 'active')) return step('offers')
  if (about('employee', 'details', 'salary') || exactly('salary') || exactly('work')) return step('employees')
  if (exactly('token')) return step('tokens')
  if (exactly('whatsapp') || exactly('whatsapp', 'sent')) return step('whatsapp')
  if (exactly('backup') || about('backup', 'last', 'when')) return step('backups')
  return null
}
