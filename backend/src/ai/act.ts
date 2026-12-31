import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { rs } from '../bill'
import { localDate } from '../util'
import { manualLink } from '../whatsapp'
import { having, KINDS, type Kind, type Lang, type Masked } from './mask'
import { ACTS } from './models'
import { day, one, owedSalary, plus, tri, type Card, type Ctx, type Focus } from './tools'
import { COSTS, known } from './words'

// Work the assistant does for the owner. Nothing here is saved or sent on its own: `propose` only writes a draft and shows it,
// and `carryOut` runs after the owner's own "yes", through the app's own routes, so every permission and check applies.

export const draftBody = z.object({
  /** Makes a second "yes" to the same draft harmless. */
  id: z.uuid(),
  do: z.enum(ACTS),
  /** The record it is about. */
  who: z.number().int().positive().nullish(),
  kind: z.enum(KINDS).nullish(),
  name: z.string().max(80).nullish(),
  mobile: z
    .string()
    .regex(/^\d{10}$/)
    .nullish(),
  paise: z.number().int().positive().max(1e11).nullish(),
  mode: z.enum(['cash', 'upi', 'card', 'bank']).nullish(),
  title: z.string().max(120).nullish(),
  on: z.iso.date().nullish(),
  qty: z
    .number()
    .int()
    .refine(n => n !== 0 && Math.abs(n) <= 1e6)
    .nullish(),
  /** A bill: products by id, or a plain amount. `udhaar`: nothing is paid now. */
  lines: z
    .array(
      z.object({
        id: z.number().int().positive().nullish(),
        paise: z.number().int().positive().max(1e11).nullish(),
        qty: z.number().int().positive().max(100000).nullish(),
      }),
    )
    .max(20)
    .nullish(),
  udhaar: z.boolean().nullish(),
  status: z.enum(['present', 'absent', 'half_day', 'leave']).nullish(),
  /** The order a supplier payment goes to. */ order: z.number().int().positive().nullish(),
  /** The whole udhaar was paid. */ full: z.boolean().nullish(),
  /** What a WhatsApp message says; a reminder writes its own. */
  text: z.string().max(300).nullish(),
  reminder: z.boolean().nullish(),
  /** The assistant's own idea ("shall I remind them?"), not yet asked for by the owner. */
  offer: z.boolean().nullish(),
  /** The language of the talk: "600" or a bare name has none of its own. */
  lang: z.enum(['en', 'hi', 'hinglish']).nullish(),
})
export type Draft = z.infer<typeof draftBody>
export type Command = { do: Draft['do']; who?: string | null }

// ---- what was said ----
const list = (o: Record<number, string>) =>
  Object.fromEntries(
    Object.entries(o).flatMap(([n, w]) =>
      w
        .normalize('NFC')
        .split(' ')
        .map(x => [x, Number(n)]),
    ),
  )
const NUMBER = list({
  1: 'ek एक one',
  2: 'दो two',
  3: 'teen तीन three',
  4: 'char chaar चार four',
  5: 'paanch panch पांच पाँच five',
  6: 'chhe chhah छह छः छे six',
  7: 'saat सात seven',
  8: 'aath आठ eight',
  9: 'nau नौ nine',
  10: 'das दस ten',
  11: 'gyarah ग्यारह eleven',
  12: 'barah बारह twelve',
  15: 'pandrah पंद्रह fifteen',
  20: 'bees बीस twenty',
  25: 'pachees पच्चीस',
  30: 'tees तीस thirty',
  40: 'chalis चालीस forty',
  50: 'pachas पचास fifty',
  60: 'saath साठ sixty',
  70: 'sattar सत्तर seventy',
  75: 'pachhattar पचहत्तर',
  80: 'assi अस्सी eighty',
  90: 'nabbe नब्बे ninety',
})
for (const [w, n] of Object.entries({ dedh: 1.5, डेढ़: 1.5, dhai: 2.5, ढाई: 2.5, sava: 1.25, सवा: 1.25 })) NUMBER[w.normalize('NFC')] = n
const TIMES = list({ 12: 'dozen darjan दर्जन', 100: 'sau सौ hundred', 1000: 'hazar hazaar हज़ार हजार thousand', 100000: 'lakh लाख' })
const west = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFC')
    .replace(/[०-९]/g, d => String(d.charCodeAt(0) - 0x966))
    .replace(/(\d),(?=\d)/g, '$1')
/** "bana do": the word before makes this "do" a verb. After "banao" it is the number two. */
const verb = (before = '') =>
  ['made', 'add', 'is', 'give', 'tell', 'show', 'send', 'remind'].includes(known(before)?.word ?? '') && !/(?:o|ओ|ो)$/i.test(before)
/** The number in a sentence: "1,500", "2.5 हज़ार", "पाँच सौ". Null when there is none, or several and nobody could tell which one is meant. */
export function numberIn(raw: string): number | null {
  const found: number[] = [],
    words =
      west(raw)
        .replace(/\d+\s*(?:din|days?|baar|times|baje|tarikh|दिन|बार|बजे|तारीख)(?![\p{L}\p{M}])/gu, ' ')
        .match(/\d+(?:\.\d+)?|[\p{L}\p{M}]+/gu) ?? []
  let sum = 0,
    part: number | null = null,
    half = 0,
    unsure = false
  const end = () => {
    if (part !== null || sum) found.push(sum + (part ?? 0))
    sum = 0
    part = null
  }
  words.forEach((w, i) => {
    if (/^(?:saa?dhe|साढ़े|साढे)$/u.test(w.normalize('NFC')) && words[i + 1] in NUMBER) {
      half = 0.5
      return end()
    } // साढ़े तीन सौ is 350
    const times = TIMES[w],
      n = /^\d/.test(w)
        ? Number(w)
        : w === 'do'
          ? words[i + 1] in TIMES
            ? 2
            : undefined
          : w === 'दो' && i && (verb(words[i - 1]) || (i === words.length - 1 && known(words[i - 1])))
            ? undefined
            : NUMBER[w] // "do" is mostly "give"
    if (times && part === null && i && !known(words[i - 1])) unsure = true // "सत्रह सौ": a number this list does not know
    if (times) {
      sum += (part ?? 1) * times
      part = null
    } // "do hazaar paanch sau"
    else if (n === undefined) end()
    else {
      if (part !== null) end()
      part = n + half
      half = 0
    }
  })
  end()
  if (unsure) return null
  const sure = found.length > 1 ? found.filter(n => n !== 1) : found // "ek kharcha likho, 200"
  return new Set(sure).size === 1 ? sure[0] : null
}
/** The sentence without the names of records and mobiles, so "Kurta 2" is not a quantity. */
const plain = (raw: string, m: Masked) =>
  Object.entries(m.labels)
    .filter(([l]) => !l.startsWith('UNKNOWN'))
    .reduce((s, [, l]) => s.replaceAll(l.raw, ' '), raw.replace(/\d[\d\s-]{8,}\d/g, ' '))
const amount = (raw: string, m: Masked) => numberIn(plain(raw, m))

const RECEIVED = /diy[ae]\b|dedi|mil[ae]\b|mil ga|aay[ae]\b|jama|chuka|\bpaid\b|received|दिए|दिये|दिया|मिले|मिला|मिल ग|आए|आये|जमा|चुका/i
/** "Tell Keshav that …", "केशव को बोलो …". Not "tell me". */
const TELL = /(?:\bko|को)\s+(?:bol|keh|kah|बोल|कह)|\btell\s+(?!me\b|us\b)\S+(?:\s\S+)?\s+(?:to|that)\b/i
const DONT = /(?:\bmat|मत|\bdon'?t|\bdo not)\s+(?:bhej|send|likh|daal|dal|bol|भेज|लिख|डाल|बोल|tell)/i
/** The shop gave money: "ko 500 diye", "salary di", "bill bhara". */
const GAVE = /\bdi\b|diy[aei]\b|dedi|de di|bhar[aei]?\b|chuka|\bpaid\b|\bpay\b|दी(?![\p{L}\p{M}])|दि[एय]|भर[ाे]|चुका/iu
const FULL = /\b(?:pura|poora|pure|poore|sab|saara|sara|full|chukta|clear|settle)\b|पूर[ाे]|सार[ाे]|सब|चुकता|क्लियर/i
const SPENT = /\blag[ei]?\b|\blaga\b|dalwa|लग[ाेी]|डलवा/i,
  SPOILT = /kharab|toot|tut ga|phat|chori|damage|expired|ख़राब|खराब|टूट|फट|चोरी/i
const PHONE = /(?:phone|फोन|फ़ोन)\s+(?:lag|kar|mil|लग|कर|मिल)/i,
  LENT = /\bli(?:ya|ye|a)\b|लिया|लिए|लिये/i,
  SOLD = /\bbe?ch(?:a|i|e|di)?\b|बेच/i
const ABSENT = /nahi+n? (?:aa|aay|aai|aya)|absent|नहीं आ|gair ?ha[zj]ir|गैर ?हा[जज़]/i,
  HALF = /half|\baa?dh[aei]\b|आधा|आधे|हाफ/i,
  LEAVE = /chh?utt?i|\bleave\b|छुट्टी/i,
  PRESENT = /ha[zj]i?ri|haa[zj]i?ri|attendance|\bpresent\b|हाज़?िरी|हाजिरी|aa ga[yi]|आ ग[यई]/i
const statusIn = (raw: string): Draft['status'] =>
  HALF.test(raw) ? 'half_day' : ABSENT.test(raw) ? 'absent' : LEAVE.test(raw) ? 'leave' : PRESENT.test(raw) ? 'present' : undefined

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

const NO = ['not', 'stop', 'cancelled', 'delete'],
  GO = ['okay', 'send', 'add', 'give'],
  EASY = [...GO, 'is', 'please', 'so', 'sir', 'he', 'whatsapp', 'now', 'the', 'of', 'collect', 'and']
/** The answer to "shall I?". Only a short and clear one counts. */
export function decision(m: Masked, raw: string): 'yes' | 'no' | null {
  const w = m.words,
    has = (l: string[]) => w.some(x => l.includes(x))
  if (!w.length || w.length > 8) return null
  if (DONT.test(raw) || (has(NO) && w.every(x => EASY.includes(x) || NO.includes(x) || ['want', 'any', 'need'].includes(x)))) return 'no'
  return has(GO) && w.every(x => EASY.includes(x)) ? 'yes' : null
}

/** The words to send: what follows "कि", or "ki" / "that" after the verb ("Diwali ki badhai" is not one). */
const said = (raw: string) => {
  const x = told(raw)
  return x && /(?:\bko|को)\s+(?:message|msg|whatsapp|मैसेज|मेसेज|व्हाट्स)/i.test(x) ? undefined : x
} // "ek baat karo ki Keshav ko message daal do" is the order itself
const told = (raw: string) =>
  (raw.match(/(?:मैसेज|मेसेज|संदेश|व्हाट्सएप|वॉट्सऐप|व्हाट्सऐप|बोल|लिख|कह|भेज)[^।.]*?\sकि[\s,:]+(.{3,})/) ??
    raw.match(/\b(?:bhej\S*|da+l\S*|kar\S*|do|de|dena|bol\S*|keh\S*|likh\S*|pe|par|whatsapp|message) ki[\s,:]+(.{3,})/i) ??
    raw.match(/\b(?:message|msg|whatsapp|tell|remind|send)\b.*?\s(?:that|saying)[\s,:]+(.{3,})/i))?.[1]
    .trim()
    .slice(0, 300)
const MONEY = /udhaa?r|उधार|pais[ae]|पैस|ba+ki(?! baa?d)|बाकी(?! बाद)|बक़ाया|बकाया|\bpay|\bdues?\b|chuka|चुका|पेमेंट/i,
  WHEN = /\d|\b(?:tak|kal|aaj|by|before|tomorrow|today)\b|तक|कल|आज/i
const MODE = /(upi|यूपीआई|phone ?pe|फोनपे|google pay|gpay|paytm|पेटीएम|online|ऑनलाइन)|(\bcard\b|कार्ड)|(\bbank\b|बैंक)|(cash|nakad|कैश|नकद)/i
const mode = (raw: string): Draft['mode'] => {
  const x = raw.match(MODE)
  return x && (x[1] ? 'upi' : x[2] ? 'card' : x[3] ? 'bank' : 'cash')
}
const SMALL = new Set([
  'expense',
  'add',
  'of',
  'is',
  'money',
  'today',
  'yesterday',
  'me',
  'my',
  'so',
  'pay',
  'one',
  'the',
  'give',
  'okay',
  'please',
  'sir',
  'now',
  'from',
  'to',
  'this',
  'and',
  'new',
  'tell',
  'shop',
  'he',
])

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

type Send = (path: string, body: object, method?: string) => Promise<any>
/** `ready`: nothing is missing, a yes carries it out. `open`: WhatsApp with the message typed in, for the owner to press send. */
export type Proposal = { text: string; cards: Card[]; draft: Draft | null; ready: boolean; open?: string }
/** The official WhatsApp API may write only to customers who agreed to it. */
const sends = async (x: Ctx, c: { whatsapp_opt_in?: boolean }) =>
  !!c.whatsapp_opt_in && ((await x.get('/whatsapp/status')).configured as boolean)
/** Name and numbers of whoever a message or a call goes to. */
const contact = async (d: Draft, x: Ctx) => {
  if (d.kind === 'supplier') {
    const c = (await x.get('/suppliers')).suppliers.find((s: any) => s.id === d.who)
    if (!c) throw Object.assign(new Error('gone'), { status: 404 })
    return c
  }
  return d.kind === 'employee' ? (await x.get(`/employees/${d.who}`)).employee : (await x.get(`/customers/${d.who}`)).customer
}
/** Shows exactly what would be done, or asks for the one thing that is missing. */
export async function propose(d: Draft, x: Ctx & { post: Send }): Promise<Proposal> {
  const l = x.lang,
    ask = (text: string): Proposal => ({ text, cards: [], draft: d, ready: false })
  const show = (text: string, title: string, card: Partial<Card>): Proposal => ({
    text,
    cards: [{ title, stats: [], rows: [], ...card }],
    draft: d,
    ready: true,
  })
  const way = { cash: 'Cash', upi: 'UPI', card: 'Card', bank: 'Bank' }[d.mode ?? 'cash']
  if (d.do === 'whatsapp' || d.do === 'call') {
    const c = await contact(d, x),
      n = c.name,
      to = c.whatsapp || c.mobile
    if (!to)
      return {
        ...ask(tri(l, `No mobile number is saved for ${n}.`, `${n} का मोबाइल नंबर ऐप में नहीं है।`, `${n} ka mobile number app mein nahi hai.`)),
        draft: null,
      }
    if (d.do === 'call')
      return {
        text: tri(l, `Calling ${n}.`, `${n} को फ़ोन लगा रहा हूँ।`, `${n} ko phone laga raha hoon.`),
        cards: [],
        draft: null,
        ready: false,
        open: `tel:+91${(c.mobile || to).slice(-10)}`,
      }
    if (d.reminder && !d.text) {
      if (c.balance <= 0)
        return {
          ...ask(
            tri(
              l,
              `${n} has no udhaar left, so there is nothing to remind about. What else should I write?`,
              `${n} पर कोई उधार बाकी नहीं है। फिर भी मैसेज भेजना हो तो बोलिए, क्या लिखूँ?`,
              `${n} par koi udhaar baki nahi hai. Phir bhi message bhejna ho to boliye, kya likhoon?`,
            ),
          ),
          draft: { ...d, reminder: false },
        }
      const shop = (await x.get('/shop')).shop?.name ?? ''
      d = {
        ...d,
        text: tri(
          l,
          `Hello ${n}, a gentle reminder from ${shop}: ${rs(c.balance)} is pending. Please pay when you can. Thank you.`,
          `नमस्ते ${n} जी, ${shop} की तरफ़ से एक छोटा सा निवेदन: आपका ${rs(c.balance)} उधार बाकी है। कृपया जल्दी चुका दीजिए। धन्यवाद।`,
          `Namaste ${n} ji, ${shop} ki taraf se ek chhota sa nivedan: aapka ${rs(c.balance)} udhaar baki hai. Kripya jaldi chuka dijiye. Dhanyavaad.`,
        ).slice(0, 300),
      }
    }
    if (!d.text) return ask(tri(l, `What should I write to ${n}?`, `${n} को क्या लिखूँ?`, `${n} ko kya likhoon?`))
    const card: Partial<Card> = { name: n, stats: [{ label: 'Mobile', text: to }], note: d.text }
    if (d.offer)
      return show(
        tri(l, `Shall I send this to ${n} on WhatsApp?`, `${n} को WhatsApp पर यह भेज दूँ?`, `${n} ko WhatsApp par yeh bhej doon?`),
        'WhatsApp message',
        card,
      )
    // Without the WhatsApp API the owner presses send in WhatsApp itself, which is the "yes": asking here too would only be in the way.
    if (!(await sends(x, c)))
      return {
        ...show(
          tri(
            l,
            `The message to ${n} is ready. Opening WhatsApp, just press send.`,
            `${n} के लिए मैसेज लिख दिया है। WhatsApp खोल रहा हूँ, बस भेजें दबा दीजिए।`,
            `${n} ke liye message likh diya hai. WhatsApp khol raha hoon, bas send daba dijiye.`,
          ),
          'WhatsApp message',
          card,
        ),
        draft: null,
        ready: false,
        open: manualLink(to, d.text),
      }
    return show(
      tri(
        l,
        `This is the message to ${n}. Shall I send it?`,
        `${n} के लिए यह मैसेज लिखा है। भेज दूँ?`,
        `${n} ke liye yeh message likha hai. Bhej doon?`,
      ),
      'WhatsApp message',
      card,
    )
  }
  if (d.do === 'payment') {
    const { customer: c } = await x.get(`/customers/${d.who}`)
    if (d.full && !d.paise) {
      if (c.balance <= 0)
        return {
          ...ask(tri(l, `${c.name} owes nothing.`, `${c.name} पर कोई उधार बाकी नहीं है।`, `${c.name} par koi udhaar baki nahi hai.`)),
          draft: null,
        }
      d = { ...d, paise: c.balance }
    }
    if (!d.paise) return ask(tri(l, `How much did ${c.name} pay?`, `${c.name} ने कितने रुपये दिए?`, `${c.name} ne kitne rupaye diye?`))
    return show(
      tri(
        l,
        `${c.name} paid ${rs(d.paise)}. Shall I save it?`,
        `${c.name} से ${rs(d.paise)} मिले। लिख दूँ?`,
        `${c.name} se ${rs(d.paise)} mile. Likh doon?`,
      ),
      'Payment received',
      {
        name: c.name,
        stats: [
          { label: 'Amount', paise: d.paise, tone: 'green' },
          { label: 'Payment method', text: way },
          { label: 'Udhaar now', paise: c.balance },
          { label: 'Udhaar after', paise: c.balance - d.paise },
        ],
      },
    )
  }
  if (d.do === 'expense') {
    if (!d.paise) return ask(tri(l, 'How much was spent?', 'कितने रुपये खर्च हुए?', 'Kitne rupaye kharch hue?'))
    d = { ...d, title: d.title || tri(l, 'Expense', 'खर्च', 'Kharch') }
    return show(
      tri(
        l,
        `Expense of ${rs(d.paise!)} for ${d.title}. Shall I save it?`,
        `${d.title}, ${rs(d.paise!)} का खर्च। लिख दूँ?`,
        `${d.title}, ${rs(d.paise!)} ka kharch. Likh doon?`,
      ),
      'Expenses',
      {
        name: d.title!,
        stats: [
          { label: 'Amount', paise: d.paise!, tone: 'red' },
          { label: 'Payment method', text: way },
          { label: 'Date', text: day(d.on ?? localDate(x.tz), x) },
        ],
      },
    )
  }
  if (d.do === 'customer') {
    if (!d.name) return ask(tri(l, "What is the customer's name?", 'ग्राहक का नाम क्या है?', 'Customer ka naam kya hai?'))
    if (!d.mobile)
      return ask(tri(l, `What is ${d.name}'s mobile number?`, `${d.name} का मोबाइल नंबर बोलिए।`, `${d.name} ka mobile number boliye.`))
    return show(
      tri(l, `New customer ${d.name}. Shall I save?`, `नया ग्राहक ${d.name}। जोड़ दूँ?`, `Naya customer ${d.name}. Jod doon?`),
      'Customer',
      { name: d.name, stats: [{ label: 'Mobile', text: d.mobile }] },
    )
  }
  if (d.do === 'bill') {
    if (!d.lines?.length)
      return ask(tri(l, 'Which products, and how many?', 'कौन सा सामान, और कितने पीस?', 'Kaunsa saman, aur kitne piece?'))
    const items = await Promise.all(d.lines.map(async y => (y.id ? (await x.get(`/items/${y.id}`)).item : null))),
      c = d.who ? (await x.get(`/customers/${d.who}`)).customer : null
    const blank = d.lines.findIndex(y => !y.qty)
    if (blank >= 0)
      return ask(
        tri(l, `How many pieces of ${items[blank]?.name}?`, `${items[blank]?.name} के कितने पीस?`, `${items[blank]?.name} ke kitne piece?`),
      )
    const list = d.lines.map((y, i) => ({
      title: items[i]?.name ?? LINE(l),
      qty: y.qty!,
      price: items[i]?.price_paise ?? y.paise!,
      stock: items[i]?.stock as number | undefined,
    }))
    if (d.udhaar && !c)
      return ask(tri(l, "Whose udhaar is it? Say the customer's name.", 'किसके नाम पर उधार लिखूँ?', 'Kiske naam par udhaar likhoon?'))
    const short = list.find(y => y.stock !== undefined && y.stock < y.qty),
      n = c?.name
    const few =
      short &&
      (short.stock! > 0
        ? tri(
            l,
            `Only ${short.stock} of ${short.title} are in stock.`,
            `${short.title} के सिर्फ़ ${short.stock} पीस स्टॉक में हैं।`,
            `${short.title} ke sirf ${short.stock} piece stock mein hain.`,
          )
        : tri(l, `${short.title} is out of stock.`, `${short.title} स्टॉक में नहीं है।`, `${short.title} stock mein nahi hai.`))
    const priced = await x.post('/bills/preview', billOf(d, l)).catch(e => {
      if (e.code === 'INSUFFICIENT_STOCK' && few) return null
      throw e
    })
    if (!priced)
      return ask(
        `${few} ${short!.stock! > 0 ? tri(l, 'How many shall I put?', 'कितने लिखूँ?', 'Kitne likhoon?') : tri(l, 'Add the stock first, then make the bill.', 'पहले स्टॉक जोड़िए, फिर बिल बनेगा।', 'Pehle stock jodiye, phir bill banega.')}`,
      )
    const t = priced.totals
    const extra = [
      few,
      d.text &&
        tri(
          l,
          `I did not use the number ${d.text}. To change a price or give a discount, make the bill in Billing.`,
          `${d.text} मैंने बिल में नहीं जोड़ा। भाव बदलना या छूट देनी हो तो बिलिंग में बिल बनाइए।`,
          `${d.text} maine bill mein nahi joda. Bhav badalna ya chhoot deni ho to Billing mein bill banaiye.`,
        ),
    ]
      .filter(Boolean)
      .join(' ')
    const text = d.udhaar
      ? tri(
          l,
          `${rs(t.total)} on udhaar for ${n}. Shall I save it?`,
          `${n} के नाम ${rs(t.total)} उधार। लिख दूँ?`,
          `${n} ke naam ${rs(t.total)} udhaar. Likh doon?`,
        )
      : tri(
          l,
          `Bill of ${rs(t.total)}${n ? ` for ${n}` : ''}, paid by ${way}. Shall I make it?`,
          `${n ? n + ' का ' : ''}${rs(t.total)} का बिल, ${way} में। बना दूँ?`,
          `${n ? n + ' ka ' : ''}${rs(t.total)} ka bill, ${way} mein. Bana doon?`,
        )
    return show([extra, text].filter(Boolean).join(' '), 'Bill', {
      name: n,
      stats: [
        { label: 'Total', paise: t.total },
        { label: 'Payment method', text: d.udhaar ? 'Udhaar' : way, tone: d.udhaar ? 'red' : undefined },
        ...(c && d.udhaar
          ? [
              { label: 'Udhaar now', paise: c.balance },
              { label: 'Udhaar after', paise: c.balance + t.total },
            ]
          : []),
      ],
      rows: list.map(y => ({ title: y.title, sub: `${y.qty} × ${rs(y.price)}`, paise: y.price * y.qty })),
    })
  }
  if (d.do === 'attendance' || d.do === 'salary') {
    const { employee: e, payments } = await x.get(`/employees/${d.who}`),
      n = e.name
    if (d.do === 'attendance') {
      if (!d.status)
        return ask(
          tri(
            l,
            `Was ${n} present, absent, half day or on leave?`,
            `${n} हाज़िर, ग़ैरहाज़िर, आधा दिन या छुट्टी पर?`,
            `${n} haazir, absent, aadha din ya chhutti par?`,
          ),
        )
      const [en, hi, hing] = {
          present: ['present', 'हाज़िर', 'haazir'],
          absent: ['absent', 'ग़ैरहाज़िर', 'absent'],
          half_day: ['half day', 'आधा दिन', 'aadha din'],
          leave: ['on leave', 'छुट्टी पर', 'chhutti par'],
        }[d.status],
        on = day(d.on ?? localDate(x.tz), x)
      return show(
        tri(l, `${n}, ${en}, ${on}. Shall I save it?`, `${n}, ${on}, ${hi}। लिख दूँ?`, `${n}, ${on}, ${hing}. Likh doon?`),
        'Attendance',
        {
          name: n,
          stats: [
            { label: 'Date', text: on },
            { label: 'Attendance', text: { present: 'Present', absent: 'Absent', half_day: 'Half day', leave: 'Leave' }[d.status] },
          ],
        },
      )
    }
    const left = owedSalary(e, payments, localDate(x.tz))
    d = { ...d, paise: d.paise || left || undefined } // "Sunita ki salary de di": what is left of this month
    if (!d.paise) return ask(tri(l, `How much did you pay ${n}?`, `${n} को कितने रुपये दिए?`, `${n} ko kitne rupaye diye?`))
    return show(
      tri(
        l,
        `Salary of ${rs(d.paise)} to ${n}. Shall I save it?`,
        `${n} को ${rs(d.paise)} सैलरी दी। लिख दूँ?`,
        `${n} ko ${rs(d.paise)} salary di. Likh doon?`,
      ),
      'Salary',
      {
        name: n,
        stats: [
          { label: 'Amount', paise: d.paise, tone: 'red' },
          { label: 'Payment method', text: way },
          ...(left === undefined ? [] : [{ label: 'Salary left this month', paise: Math.max(left - d.paise, 0) }]),
        ],
      },
    )
  }
  if (d.do === 'supplier_payment') {
    const [c, { purchases }] = await Promise.all([contact({ ...d, kind: 'supplier' }, x), x.get(`/purchases?supplierId=${d.who}`)]),
      n = c.name
    if (!d.paise) return ask(tri(l, `How much did you pay ${n}?`, `${n} को कितने रुपये दिए?`, `${n} ko kitne rupaye diye?`))
    const open = purchases.filter((p: any) => p.status !== 'cancelled' && p.total - p.returned > p.paid).reverse(),
      p = open.find((p: any) => p.id === d.order) ?? open.find((p: any) => p.total - p.returned - p.paid >= d.paise!) // the oldest order it fits in
    if (!p)
      return {
        ...ask(
          open.length
            ? tri(
                l,
                `${rs(d.paise)} is more than any one order of ${n} has left to pay. Please enter it in Purchases, order by order.`,
                `${rs(d.paise)} ${n} के किसी एक ऑर्डर की बाकी रकम से ज़्यादा है। इसे Purchases में ऑर्डर के हिसाब से लिखिए।`,
                `${rs(d.paise)} ${n} ke kisi ek order ki baki rakam se zyada hai. Ise Purchases mein order ke hisaab se likhiye.`,
              )
            : tri(
                l,
                `No order of ${n} has money left to pay.`,
                `${n} के किसी ऑर्डर का पैसा बाकी नहीं है।`,
                `${n} ke kisi order ka paisa baki nahi hai.`,
              ),
        ),
        draft: null,
      }
    d = { ...d, order: p.id }
    return show(
      tri(
        l,
        `You paid ${n} ${rs(d.paise!)}. Shall I save it?`,
        `${n} को ${rs(d.paise!)} दिए। लिख दूँ?`,
        `${n} ko ${rs(d.paise!)} diye. Likh doon?`,
      ),
      'Supplier',
      {
        name: n,
        stats: [
          { label: 'Amount', paise: d.paise!, tone: 'red' },
          { label: 'Order', text: `${p.supplier_bill_no || `#${p.id}`}, ${day(p.bill_date ?? p.created_at, x)}` },
          { label: 'You owe', paise: p.total - p.returned - p.paid },
          { label: 'Left after this', paise: p.total - p.returned - p.paid - d.paise! },
        ],
      },
    )
  }
  if (d.do === 'item') {
    if (!d.name) return ask(tri(l, 'What is the product called?', 'प्रोडक्ट का नाम क्या है?', 'Product ka naam kya hai?'))
    if (!d.paise) return ask(tri(l, `What does ${d.name} sell for?`, `${d.name} का भाव कितना है?`, `${d.name} ka bhav kitna hai?`))
    return show(
      tri(
        l,
        `New product ${d.name}, ${rs(d.paise)}. Shall I save?`,
        `नया प्रोडक्ट ${d.name}, भाव ${rs(d.paise)}। जोड़ दूँ?`,
        `Naya product ${d.name}, bhav ${rs(d.paise)}. Jod doon?`,
      ),
      'Product',
      {
        name: d.name,
        stats: [
          { label: 'Selling price', paise: d.paise },
          { label: 'In stock', text: 0 },
        ],
      },
    )
  }
  const { item: i } = await x.get(`/items/${d.who}`),
    n = i.name
  if (d.do === 'price') {
    if (!d.paise) return ask(tri(l, `What is the new price of ${n}?`, `${n} का नया भाव कितना रखूँ?`, `${n} ka naya bhav kitna rakhoon?`))
    const low =
      i.cost_paise && d.paise * (i.cost_paise + i.profit_paise) < i.cost_paise * i.price_paise // without the GST in the price
        ? tri(
            l,
            `This is below its cost of ${rs(i.cost_paise)}. `,
            `यह ख़रीद भाव ${rs(i.cost_paise)} से कम है। `,
            `Yeh khareed bhav ${rs(i.cost_paise)} se kam hai. `,
          )
        : ''
    return show(
      low +
        tri(
          l,
          `Price of ${n} from ${rs(i.price_paise)} to ${rs(d.paise)}. Shall I change it?`,
          `${n} का भाव ${rs(i.price_paise)} से ${rs(d.paise)} कर दूँ?`,
          `${n} ka bhav ${rs(i.price_paise)} se ${rs(d.paise)} kar doon?`,
        ),
      'Product',
      {
        name: n,
        stats: [
          { label: 'Price now', paise: i.price_paise },
          { label: 'New price', paise: d.paise },
        ],
      },
    )
  }
  if (!d.qty) return ask(tri(l, `How many pieces of ${n}?`, `${n} के कितने पीस?`, `${n} ke kitne piece?`))
  const q = Math.abs(d.qty)
  return show(
    d.qty > 0
      ? tri(l, `Add ${q} pieces of ${n}. Shall I save?`, `${n} के स्टॉक में ${q} पीस जोड़ दूँ?`, `${n} ke stock mein ${q} piece jod doon?`)
      : tri(l, `Take ${q} pieces off ${n}. Shall I save?`, `${n} के स्टॉक से ${q} पीस घटा दूँ?`, `${n} ke stock se ${q} piece ghata doon?`),
    'Stock',
    {
      name: n,
      stats: [
        { label: 'In stock', text: i.stock },
        { label: 'Stock after', text: i.stock + d.qty },
      ],
    },
  )
}

const LINE = (l: Lang) => tri(l, 'Goods', 'सामान', 'Saman')
const billOf = (d: Draft, l: Lang) => ({
  idempotencyKey: d.id,
  lines: d.lines!.map(y => (y.id ? { itemId: y.id, qty: y.qty } : { name: LINE(l), pricePaise: y.paise, qty: 1 })),
  payMode: d.mode ?? 'cash',
  ...(d.udhaar && { amountPaidPaise: 0 }),
  ...(d.who && { customerId: d.who }),
})

/** Asks for a sum: "500 aur 300 kitna hota hai", "1200 ka 18 percent". Null for anything with other words in it. */
export function maths(raw: string, l: Lang): string | null {
  const N = '(\\d+(?:\\.\\d+)?)',
    s = west(raw)
      .replace(/₹|rupaye|rupay[ae]|रुपये|रुपए|\brs\.?/g, ' ')
      .replace(/[?।]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  const END =
    '(?: (?:gst|जीएसटी|kitn[aei]|kitna|hot[aei]|hog[aei]|hua|hue|hai|hain|kya|batao|bata|do|is|equals|much|कितन[ाेी]|होत[ाेी]|होग[ाेी]|हुआ|हुए|है|हैं|क्या|बताओ|बता|दो))*$'
  const START = "^(?:(?:what is|how much is|what's|calculate|batao|बताओ|jodo|जोड़ो) )?",
    fmt = (n: number) => (Math.round(n * 100) / 100).toLocaleString('en-IN'),
    at = (x: string) => s.normalize('NFC').match(new RegExp((START + x + END).normalize('NFC'), 'u'))
  const PC = '(?:%|percent|per cent|परसेंट|प्रतिशत|pratishat|टका|taka)'
  let m = at(`${N} (?:ka|ki|pe|par|per|mein|on|का|की|पे|पर|में) ${N} ?${PC}`),
    a = m && Number(m[1]),
    p = m && Number(m[2])
  if (!m && (m = at(`${N} ?${PC} (?:of|on|gst on) ${N}`))) {
    p = Number(m[1])
    a = Number(m[2])
  }
  if (a !== null && p !== null) {
    const x = (a * p) / 100
    return tri(
      l,
      `${p}% of ${fmt(a)} is ${fmt(x)}. Together ${fmt(a + x)}.`,
      `${fmt(a)} का ${p}% होता है ${fmt(x)}। जोड़कर ${fmt(a + x)}, घटाकर ${fmt(a - x)}।`,
      `${fmt(a)} ka ${p}% hota hai ${fmt(x)}. Jodkar ${fmt(a + x)}, ghatakar ${fmt(a - x)}.`,
    )
  }
  const OPS: [string, string, (a: number, b: number) => number][] = [
    ['(?:aur|plus|\\+|और|प्लस|and)', '+', (a, b) => a + b],
    ['(?:minus|-|माइनस|mein se|में से)', '-', (a, b) => a - b],
    ['(?:guna|into|x|\\*|times|गुना|गुणा|इंटू)', '×', (a, b) => a * b],
    ['(?:divided by|divide|bhag|/|भाग|÷)', '÷', (a, b) => a / b],
  ]
  for (const [op, sign, f] of OPS)
    if ((m = at(`${N} ?${op} ?${N}`)) && !(sign === '÷' && !Number(m[2])) && (/[^\d\s./-]/.test(s) || !/^\d+[-/]\d/.test(s)))
      return `${fmt(Number(m[1]))} ${sign} ${fmt(Number(m[2]))} = ${fmt(f(Number(m[1]), Number(m[2])))}`
  return null
}

/** Runs a draft the owner has said yes to. */
export async function carryOut(d: Draft, x: Ctx & { post: Send }): Promise<{ text: string }> {
  const l = x.lang
  if (d.do === 'whatsapp') {
    await x.post('/whatsapp/send', { kind: 'update', customerId: d.who, lang: l === 'en' ? 'en' : 'hi', message: d.text })
    return { text: tri(l, 'Message sent.', 'मैसेज भेज दिया।', 'Message bhej diya.') }
  }
  if (d.do === 'payment') {
    await x.post(`/customers/${d.who}/payments`, { amountPaise: d.paise, mode: d.mode ?? 'cash' })
    const { customer: c } = await x.get(`/customers/${d.who}`)
    return {
      text:
        c.balance > 0
          ? tri(
              l,
              `Saved. ${c.name} still owes ${rs(c.balance)}.`,
              `लिख दिया। ${c.name} पर अब ${rs(c.balance)} बाकी है।`,
              `Likh diya. ${c.name} par ab ${rs(c.balance)} baki hai.`,
            )
          : tri(
              l,
              `Saved. ${c.name} has paid everything.`,
              `लिख दिया। ${c.name} का हिसाब अब पूरा साफ़ है।`,
              `Likh diya. ${c.name} ka hisaab ab poora saaf hai.`,
            ),
    }
  }
  if (d.do === 'bill') {
    const { bill: b } = await x.post('/bills', billOf(d, l)),
      due = b.total - b.amount_paid
    return {
      text:
        due > 0
          ? tri(
              l,
              `Saved. Bill ${b.bill_no}, ${rs(due)} on udhaar.`,
              `लिख दिया। बिल ${b.bill_no}, ${rs(due)} उधार।`,
              `Likh diya. Bill ${b.bill_no}, ${rs(due)} udhaar.`,
            )
          : tri(
              l,
              `Bill ${b.bill_no} is made, ${rs(b.total)}.`,
              `बिल ${b.bill_no} बन गया, ${rs(b.total)} का।`,
              `Bill ${b.bill_no} ban gaya, ${rs(b.total)} ka.`,
            ),
    }
  }
  if (d.do === 'price') {
    const { item: i } = await x.get(`/items/${d.who}`),
      opt = (v: unknown) => v ?? undefined
    await x.post(
      `/items/${d.who}`,
      {
        name: i.name,
        sku: opt(i.sku),
        barcode: opt(i.barcode),
        category: opt(i.category),
        brand: opt(i.brand),
        hsn: opt(i.hsn),
        size: opt(i.size),
        color: opt(i.color),
        gstRate: i.gst_rate,
        costPaise: opt(i.cost_paise),
        mrpPaise: i.mrp_paise,
        pricePaise: d.paise,
        lowStockAt: i.low_stock_at,
        supplierId: i.supplier_id,
      },
      'PUT',
    )
  } else if (d.do === 'attendance')
    await x.post(`/employees/${d.who}/attendance`, { day: d.on ?? localDate(x.tz), status: d.status }, 'PUT')
  else if (d.do === 'salary')
    await x.post(`/employees/${d.who}/salary`, {
      amountPaise: d.paise,
      period: localDate(x.tz).slice(0, 7),
      paidOn: localDate(x.tz),
      mode: d.mode ?? 'cash',
    })
  else if (d.do === 'supplier_payment') await x.post(`/purchases/${d.order}/pay`, { amountPaise: d.paise, mode: d.mode ?? 'cash' })
  else if (d.do === 'item') await x.post('/items', { name: d.name, pricePaise: d.paise })
  else if (d.do === 'expense')
    await x.post('/expenses', {
      categoryName: 'Other',
      title: d.title,
      amountPaise: d.paise,
      mode: d.mode ?? 'cash',
      spentOn: d.on ?? localDate(x.tz),
    })
  else if (d.do === 'customer') await x.post('/customers', { name: d.name, mobile: d.mobile })
  else {
    const { stock } = await x.post(`/items/${d.who}/adjust`, { change: d.qty, note: 'Assistant' })
    return { text: tri(l, `Done. ${stock} in stock now.`, `हो गया। अब स्टॉक में ${stock} हैं।`, `Ho gaya. Ab stock mein ${stock} hain.`) }
  }
  return { text: tri(l, 'Done, saved.', 'हो गया, लिख दिया।', 'Ho gaya, likh diya.') }
}
