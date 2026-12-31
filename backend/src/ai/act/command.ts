// Turns a sentence into a draft, or changes the open one.
import { randomUUID } from 'node:crypto'
import { localDate } from '../../util'
import { having, type Kind, type Masked } from '../mask'
import { type Ctx, type Focus, one, plus } from '../tools'
import { COSTS, known } from '../words'
import { type Command, type Draft } from './draft'
import {
  ABSENT,
  amount,
  DONT,
  EASY,
  FULL,
  GAVE,
  GO,
  HALF,
  LEAVE,
  LENT,
  mode,
  MODE,
  MONEY,
  NO,
  NUMBER,
  numberIn,
  PHONE,
  RECEIVED,
  said,
  SMALL,
  SOLD,
  SPENT,
  SPOILT,
  statusIn,
  TELL,
  TIMES,
  verb,
  west,
  WHEN,
} from './words'

/** An order plain enough to need no AI. Anything doubtful is null. */
export function command(m: Masked, raw: string, focus?: Focus): Command | null {
  const w = new Set(m.words),
    any = (...x: string[]) => x.some(y => w.has(y)),
    names = Object.keys(m.labels).filter(l => !l.startsWith('PHONE')),
    asks = any('who', 'which', 'howmuch', 'when', 'why', 'show')
  if (DONT.test(raw)) return null
  const of = (k: Kind) =>
    names.find(l => l.startsWith(k.toUpperCase()) || (l.startsWith('NAME') && m.labels[l].found.some(e => e.kind === k))) ??
    (w.has('he') && focus?.kind === k && !names.length ? 'LAST' : undefined)
  const person = names.find(l => /^(CUSTOMER|NAME)/.test(l)) ?? of('customer'),
    supplier = of('supplier'),
    employee = of('employee')
  if (!asks && !w.has('what') && (w.has('call') || PHONE.test(raw))) {
    const who = person ?? supplier ?? employee
    if (who) return { do: 'call', who }
  }
  if (
    w.has('remind') ||
    TELL.test(raw) ||
    (w.has('whatsapp') && (any('send', 'add', 'tell', 'give') || /\bkarn[ai]\b|करन[ाी]/i.test(raw)))
  ) {
    const who =
      person ?? supplier ?? employee ?? (w.has('whatsapp') ? names.find(l => l.startsWith('UNKNOWN') && m.labels[l].near) : undefined)
    return who && (!asks || any('send', 'remind')) ? { do: 'whatsapp', who } : null
  }
  if (asks) return null
  const n = amount(raw, m),
    what = w.has('what'),
    goods = names.some(
      l => /^(ITEM|CATEGORY)/.test(l) || (l.startsWith('NAME') && m.labels[l].found.some(e => e.kind === 'item' || e.kind === 'category')),
    )
  // Staff: "aaj nahi aayi" is said to have it written down; "aaj aayi hai" may be a question, so that needs the word attendance.
  if (
    employee &&
    !what &&
    !any('salary', 'money', 'tell', 'account') &&
    !n &&
    statusIn(raw) &&
    (ABSENT.test(raw) ||
      LEAVE.test(raw) ||
      HALF.test(raw) ||
      /aa ga|आ ग/i.test(raw) ||
      /lag[ae]|likh|daal|dal|mark|\bkar|लग|लिख|डाल|कर/i.test(raw)) &&
    !w.has('month')
  )
    return { do: 'attendance', who: employee }
  if (w.has('not')) return null
  if (
    employee &&
    !what &&
    GAVE.test(raw) &&
    !/kar (?:do|di)|कर (?:दो|दी)/i.test(raw) &&
    (n || w.has('salary')) &&
    !any('full', 'month') &&
    !/\bne\b|ने(?=\s)/.test(raw)
  )
    return { do: 'salary', who: employee }
  if (supplier && n && !what && /\bko\b|को(?=\s)/i.test(raw) && GAVE.test(raw) && !w.has('yesterday'))
    return { do: 'supplier_payment', who: supplier }
  if (any('new', 'add') && any('item') && n && !person && !goods && names.length) return { do: 'item' }
  if (w.has('new') && any('item') && n && !person) return { do: 'item' }
  // A bill, or goods given on udhaar.
  const makes = w.has('bill') && !COSTS.test(raw) && (w.has('add') || (w.has('made') && w.has('give')))
  if (
    !what &&
    (makes ||
      (goods && w.has('udhaar') && person && any('give', 'add', 'pay')) ||
      (goods && n && SOLD.test(raw) && !any('month', 'week', 'today', 'yesterday', 'price')))
  )
    return { do: 'bill', who: person ?? null }
  if (
    w.has('customer') &&
    any('add', 'new') &&
    !any('udhaar', 'sales', 'bill', 'offer', 'month', 'week', 'today', 'yesterday') &&
    (w.has('add') || names.length)
  )
    return { do: 'customer' }
  const item = names.find(l => /^(ITEM|CATEGORY)/.test(l))
  if (item && !person && n && w.has('price') && /kar|rakh|badha|ghata|set|change|make|कर|रख|बढ़ा|घटा|सेट/i.test(raw))
    return { do: 'price', who: item }
  const lent = /(?:\bko\b|को(?=\s))[^.]*(?:diy|दि[एय])/i.test(raw)
  if (
    person &&
    !what &&
    !n &&
    FULL.test(raw) &&
    (RECEIVED.test(raw) || any('full')) &&
    any('pay', 'udhaar', 'money') &&
    !lent &&
    (any('pay') || /chukta|clear|settle|चुकता|क्लियर/i.test(raw))
  )
    return { do: 'payment', who: person }
  if (!n) return null
  if (
    person &&
    (w.has('udhaar') || (w.has('account') && w.has('add') && !any('pay', 'less', 'collect'))) &&
    !goods &&
    !what &&
    (LENT.test(raw) || lent || (any('add', 'give') && !any('collect', 'less') && !RECEIVED.test(raw)))
  )
    return { do: 'bill', who: person }
  if (w.has('expense') && !person && !any('month', 'week', 'year', 'more', 'less')) return { do: 'expense' }
  if (
    !person &&
    !supplier &&
    !employee &&
    !goods &&
    !what &&
    COSTS.test(raw) &&
    (GAVE.test(raw) || SPENT.test(raw)) &&
    !any('month', 'week', 'year', 'more', 'less')
  )
    return { do: 'expense' }
  if (person && RECEIVED.test(raw) && !lent && !w.has('yesterday')) return { do: 'payment', who: person }
  if (
    item &&
    !person &&
    !any('sales', 'price', 'bill') &&
    (any('add', 'collect', 'purchase') || SPOILT.test(raw) || (any('less', 'delete', 'low') && any('give', 'delete')))
  )
    return { do: 'stock', who: item }
  return null
}

/** What goes on a bill, in the order it was said: "2 kurta, 3 saree" or "kurta 2, saree 3". `left`: a number that belongs to no product. */
function goodsIn(m: Masked, raw: string, x: Ctx, skip?: string) {
  for (const [l, v] of Object.entries(m.labels))
    if (l.startsWith('UNKNOWN')) {
      // "saree teen": the number is no part of the name
      const bare = v.raw
        .split(' ')
        .filter(t => !(west(t) in NUMBER))
        .join(' ')
      if (bare)
        x.labels[l] = m.labels[l] = {
          ...v,
          raw: bare,
          found: having(
            bare,
            x.entities.filter(e => e.kind === 'item'),
          ),
        }
    }
  const at = Object.entries(m.labels)
    .filter(
      ([l, v]) =>
        l !== skip && !v.stray && !/^(PHONE|CUSTOMER)/.test(l) && raw.includes(v.raw) && !v.raw.split(' ').every(t => west(t) in NUMBER),
    )
    .map(([l, v]) => ({ l, raw: v.raw, i: raw.indexOf(v.raw) }))
    .sort((a, b) => a.i - b.i)
  const clean = (t: string) => (skip && m.labels[skip] ? t.replace(m.labels[skip].raw, ' ') : t).replace(/\d[\d\s-]{8,}\d/g, ' ')
  const gaps = [...at, { i: raw.length }].map((p, j) => clean(raw.slice(j ? at[j - 1].i + at[j - 1].raw.length : 0, p.i))),
    before = (t: string) =>
      numberIn(t.replace(/(?<!\S)do(?=(?:\s+\S+)?\s*$)/i, d => (verb(t.trim().split(/\s+/).at(-2)) ? d : '2')) + ' qz'),
    first = at.length ? before(gaps[0]) : null // "do kurta" is two
  const nums = at.map((_, j) => (first !== null ? before(gaps[j]) : numberIn(gaps[j + 1]))),
    rest = first !== null && at.length ? numberIn(gaps.at(-1)!) : null
  return {
    lines: at.map((p, j) => ({ id: one(x, p.l, ['item']).id, qty: nums[j] === null ? 1 : Number.isInteger(nums[j]) ? nums[j]! : null })),
    left: rest,
  }
}
/** The answer to "shall I?". Only a short and clear one counts. */
export function decision(m: Masked, raw: string): 'yes' | 'no' | null {
  const w = m.words,
    has = (l: string[]) => w.some(x => l.includes(x))
  if (!w.length || w.length > 8) return null
  if (DONT.test(raw) || (has(NO) && w.every(x => EASY.includes(x) || NO.includes(x) || ['want', 'any', 'need'].includes(x)))) return 'no'
  return has(GO) && w.every(x => EASY.includes(x)) ? 'yes' : null
}

const ABOUT: Partial<Record<Draft['do'], Kind[]>> = {
  whatsapp: ['customer', 'supplier', 'employee'],
  call: ['customer', 'supplier', 'employee'],
  payment: ['customer'],
  bill: ['customer'],
  stock: ['item'],
  price: ['item'],
  attendance: ['employee'],
  salary: ['employee'],
  supplier_payment: ['supplier'],
}
/** Writes a draft from an order, or fills and corrects the open one (`d`) from what was said next. */
export function draft(c: Command | null, m: Masked, raw: string, x: Ctx, d?: Draft): Draft {
  const o: Draft = d ? { ...d } : { id: randomUUID(), do: c!.do, lang: x.lang },
    n = amount(raw, m),
    phone = Object.entries(m.labels)
      .find(([l]) => l.startsWith('PHONE'))?.[1]
      .raw.slice(-10)
  if (!d && !['expense', 'customer', 'item'].includes(o.do) && (o.do !== 'bill' || c!.who)) {
    const e = one(x, c!.who, ABOUT[o.do]!)
    o.who = e.id
    o.kind = e.kind
  }
  if (o.do === 'whatsapp') {
    const own = said(raw),
      other = !!o.kind && o.kind !== 'customer'
    if (d) o.text = own ?? raw.slice(0, 300)
    // About udhaar, and nothing more: a polite reminder with the right amount. Anything else goes in the owner's own words.
    else if (other) {
      o.reminder = false
      o.text = own
      o.offer = !m.words.some(w => w === 'whatsapp' || w === 'remind')
    } else {
      o.reminder = !own || !WHEN.test(own) ? MONEY.test(own ?? raw) || (!own && m.words.includes('remind')) : false
      o.text = o.reminder ? undefined : own
      o.offer = !m.words.some(w => w === 'whatsapp' || w === 'remind')
    } // "tell Keshav …" may be meant for somebody in the shop: ask first
  }
  if (o.do === 'bill') {
    const says = m.words.includes('udhaar') || (!d && m.words.includes('account')),
      labels = Object.keys(m.labels)
    // Someone not on record: "Pintoo ko 2 kurta ka bill". Said by name, so it is looked up, never dropped.
    const who =
      c?.who ??
      labels.find(l => /^(CUSTOMER|PHONE)/.test(l) && raw.includes(m.labels[l].raw)) ??
      labels.find(
        l =>
          !/^(ITEM|CATEGORY)/.test(l) &&
          new RegExp(`${m.labels[l].raw.replace(/[^\\p{L}\\p{M}\\p{N} ]/gu, '.')}\\s+(?:ko|ke|ka|को|के|का)(?=\\s)`, 'iu').test(raw),
      )
    if (who && who !== 'LAST') {
      const e = one(x, who, ['customer'])
      o.who = e.id
      o.kind = 'customer'
    }
    const { lines, left } = goodsIn(m, raw, x, who ?? undefined)
    if (lines.length) {
      const had = (o.lines ?? []).filter(l => l.id && !lines.some(y => y.id === l.id))
      o.lines = [...had, ...lines].slice(0, 20)
    } else if (n && d?.lines?.length === 1 && d.lines[0].id) o.lines = [{ ...d.lines[0], qty: Number.isInteger(n) ? n : null }]
    else if (n) o.lines = [{ paise: Math.round(n * 100), qty: 1 }]
    o.udhaar = says || (MODE.test(raw) ? false : (d?.udhaar ?? false))
    o.mode = mode(raw) ?? d?.mode ?? 'cash'
    o.text = left ? String(left) : undefined // said, but not used: the draft tells them so
  }
  if (o.do === 'attendance') {
    o.status = statusIn(raw) ?? d?.status
    o.on = m.words.includes('yesterday') ? plus(localDate(x.tz), -1) : (d?.on ?? localDate(x.tz))
  }
  if (o.do === 'salary' || o.do === 'supplier_payment') {
    if (n) {
      o.paise = Math.round(n * 100)
      o.order = null
    }
    o.mode = mode(raw) ?? d?.mode ?? 'cash'
  }
  if (o.do === 'price' && n) o.paise = Math.round(n * 100)
  if (o.do === 'item') {
    if (n) o.paise = Math.round(n * 100)
    o.name ||=
      Object.entries(m.labels)
        .filter(([l]) => !l.startsWith('PHONE'))
        .map(([, v]) => v.raw)
        .join(' ')
        .slice(0, 80) || undefined
  }
  if (o.do === 'payment' && !n && !d && FULL.test(raw)) o.full = true
  if (o.do === 'payment' || o.do === 'expense') {
    if (n) o.paise = Math.round(n * 100)
    o.mode = mode(raw) ?? d?.mode ?? 'cash'
  }
  if (o.do === 'expense' && !d) {
    o.on = m.words.includes('yesterday') ? plus(localDate(x.tz), -1) : localDate(x.tz)
    o.title =
      raw
        .normalize('NFC')
        .replace(MODE, ' ')
        .match(/[\p{L}\p{M}]+/gu)
        ?.filter(t => !(t.toLowerCase() in NUMBER) && !(t.toLowerCase() in TIMES) && !SMALL.has(known(t)?.word ?? ''))
        .join(' ')
        .slice(0, 120) || undefined
  }
  if (o.do === 'stock' && n && Number.isInteger(n))
    o.qty = (d ? (d.qty ?? 1) < 0 : SPOILT.test(raw) || m.words.some(w => ['less', 'low', 'delete'].includes(w))) ? -n : n
  if (o.do === 'customer') {
    o.name ||= Object.entries(m.labels)
      .filter(([l]) => !l.startsWith('PHONE'))
      .map(([, v]) =>
        v.raw
          .split(' ')
          .filter(t => !/^(naam|नाम|number|no|नंबर|phone|फोन)$/i.test(t))
          .join(' '),
      )
      .find(Boolean)
      ?.slice(0, 80)
    if (phone && /^\d{10}$/.test(phone)) o.mobile = phone
  }
  return o
}
/** Whether what was said fills or corrects the open draft, instead of being a new question. */
export function addsTo(d: Draft, m: Masked, raw: string) {
  const labels = Object.keys(m.labels),
    short = m.words.length < 9
  if (d.offer) return false
  if (d.do === 'whatsapp')
    return !!said(raw) || (!d.text && !d.reminder && !(m.words.includes('whatsapp') && command(m, raw)?.do === 'whatsapp')) // asked again: a new message, not its words
  if (d.do === 'bill')
    return (
      short &&
      !m.words.some(w => ['who', 'which', 'howmuch', 'when', 'show', 'tell', 'whatsapp'].includes(w)) &&
      (labels.length > 0 || amount(raw, m) !== null || MODE.test(raw) || m.words.includes('udhaar')) &&
      !RECEIVED.test(raw)
    )
  if (d.do === 'attendance') return short && !labels.length && !!statusIn(raw)
  if (d.do === 'customer') return labels.some(l => l.startsWith('PHONE')) || (!d.name && labels.length > 0 && short)
  return (
    short &&
    !labels.some(l => !l.startsWith('UNKNOWN')) &&
    (amount(raw, m) !== null || (!['stock', 'price', 'item'].includes(d.do) && MODE.test(raw)))
  )
}
