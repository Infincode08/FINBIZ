import type { Focus } from './tools'
import type { Masked } from './mask'
import type { Step } from './models'

// Everyday questions are answered without an AI call: faster, free, and they still work when the daily limit is used up.
// A question matches only when every meaningful word in it is accounted for; anything else goes to the AI.

const FILLER = new Set(['show', 'tell', 'give', 'want', 'need', 'check', 'find', 'me', 'my', 'of', 'from', 'to', 'the', 'is', 'are', 'what', 'which', 'who', 'whom', 'how', 'howmuch', 'please', 'and', 'all', 'total', 'just', 'sir', 'shop', 'money', 'list', 'name', 'now', 'this', 'full'])
const WHEN: [string[], NonNullable<Step['period']>][] = [
  [['last', 'week'], 'last_week'], [['last', 'month'], 'last_month'], [['week'], 'this_week'], [['month'], 'this_month'], [['year'], 'this_year'], [['today'], 'today'], [['yesterday'], 'yesterday'],
]
const step = (tool: Step['tool'], o: Partial<Step> = {}): Step[] => [{ tool, ...o }]

export function quick(m: Masked, focus?: Focus): Step[] | null {
  const said = new Set(m.words), rest = new Set(m.words.filter(w => !FILLER.has(w) && w !== 'he')), names = Object.keys(m.labels)
  const only = (...allowed: string[]) => [...rest].every(w => allowed.includes(w))
  const exactly = (...ws: string[]) => rest.size === ws.length && ws.every(w => rest.has(w))
  if (said.has('or') || said.has('not')) return null

  const who = names[0] ?? (said.has('he') && focus ? 'LAST' : undefined)
  if (names.length > 1) return null
  if (who) {
    rest.delete(who)
    const kind = who === 'LAST' ? focus!.kind : who.split('_')[0].toLowerCase()
    const money = ['account', 'udhaar', 'details', 'mobile']
    if (kind === 'category') return only('stock', 'left', 'item') ? step('stock', { who }) : null
    if (kind === 'item') return only('stock', 'price', 'left', 'item', 'details') ? step('stock', { who }) : null
    if (kind === 'supplier') return only('supplier', 'pay', ...money) ? step('profile', { who, filter: 'supplier' }) : null
    if (kind === 'employee') return only('employee', 'salary', 'attendance', 'details', 'mobile') ? step('profile', { who, filter: 'employee' }) : null
    if (kind === 'customer' || kind === 'phone') return only('customer', ...money) ? step('profile', { who, filter: kind === 'phone' ? null : 'customer' }) : null
    for (const k of ['customer', 'supplier', 'employee', 'item'] as const) if (rest.has(k) && only(k, ...money)) return step('profile', { who, filter: k })
    if ([...rest].some(w => ['stock', 'price', 'left'].includes(w)) && only('stock', 'price', 'left', 'item')) return step('stock', { who })
    return kind === 'name' && only(...money) ? step('profile', { who }) : null
  }

  let period: Step['period']
  for (const [ws, p] of WHEN) if (ws.every(w => rest.has(w))) { period = p; ws.forEach(w => rest.delete(w)); break }
  if (!rest.size) return null
  if (rest.has('best')) rest.delete('more') // "sabse zyada"
  if (exactly('sales') || exactly('business')) return !period || period === 'today' ? step('today') : step('report', { period })
  if (exactly('profit')) return step('report', { filter: 'profit', period: period ?? 'today' })
  if (exactly('expense')) return step('expenses', { period: period ?? 'this_month' })
  if (exactly('best', 'item') || exactly('best', 'sales') || exactly('best', 'sales', 'item')) return step('report', { filter: 'top_items', period: period ?? 'this_month' })
  if (exactly('bill') && period) return step('bills', { period })
  if (period) return null // the lists below have no period: let the AI decide what was meant
  if (exactly('stock', 'low') || exactly('stock', 'less') || exactly('stock', 'less', 'item') || exactly('stock', 'low', 'item')) return step('stock', { filter: 'low' })
  if (exactly('stock', 'out') || exactly('stock', 'finished') || exactly('stock', 'finished', 'item')) return step('stock', { filter: 'out' })
  if (exactly('stock')) return step('stock')
  if (exactly('udhaar') || exactly('udhaar', 'customer') || exactly('udhaar', 'collect')) return step('customers', { filter: 'due' })
  if (exactly('overdue') || exactly('overdue', 'udhaar') || exactly('overdue', 'customer')) return step('customers', { filter: 'overdue' })
  if (exactly('customer')) return step('customers')
  if (exactly('supplier') || exactly('supplier', 'udhaar') || exactly('supplier', 'pay')) return step('suppliers')
  if (exactly('purchase')) return step('purchases')
  if (exactly('offer') || exactly('offer', 'active')) return step('offers')
  if (exactly('employee')) return step('employees')
  if (exactly('token')) return step('tokens')
  if (exactly('whatsapp')) return step('whatsapp')
  if (exactly('backup') || exactly('backup', 'last')) return step('backups')
  return null
}
