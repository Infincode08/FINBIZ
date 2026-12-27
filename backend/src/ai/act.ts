import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { rs } from '../bill'
import { localDate } from '../util'
import { manualLink } from '../whatsapp'
import type { Masked } from './mask'
import { ACTS } from './models'
import { day, one, plus, tri, type Card, type Ctx, type Focus } from './tools'
import { known } from './words'

// Work the assistant does for the owner. Nothing here is saved or sent on its own: `propose` only writes a draft and shows it,
// and `carryOut` runs after the owner's own "yes", through the app's own routes, so every permission and check applies.

export const draftBody = z.object({
  /** Makes a second "yes" to the same draft harmless. */
  id: z.uuid(), do: z.enum(ACTS),
  /** The customer or product. */
  who: z.number().int().positive().nullish(), name: z.string().max(80).nullish(), mobile: z.string().regex(/^\d{10}$/).nullish(),
  paise: z.number().int().positive().max(1e11).nullish(), mode: z.enum(['cash', 'upi', 'card', 'bank']).nullish(), title: z.string().max(120).nullish(), on: z.iso.date().nullish(),
  qty: z.number().int().refine(n => n !== 0 && Math.abs(n) <= 1e6).nullish(),
  /** What a WhatsApp message says; a reminder writes its own. */
  text: z.string().max(300).nullish(), reminder: z.boolean().nullish(),
  /** The assistant's own idea ("shall I remind them?"), not yet asked for by the owner. */
  offer: z.boolean().nullish(),
  /** The language of the talk: "600" or a bare name has none of its own. */
  lang: z.enum(['en', 'hi', 'hinglish']).nullish(),
})
export type Draft = z.infer<typeof draftBody>
export type Command = { do: Draft['do']; who?: string | null }

// ---- what was said ----
const list = (o: Record<number, string>) => Object.fromEntries(Object.entries(o).flatMap(([n, w]) => w.normalize('NFC').split(' ').map(x => [x, Number(n)])))
const NUMBER = list({
  1: 'ek एक one', 2: 'दो two', 3: 'teen तीन three', 4: 'char chaar चार four', 5: 'paanch panch पांच पाँच five', 6: 'chhe chhah छह छः छे six', 7: 'saat सात seven', 8: 'aath आठ eight', 9: 'nau नौ nine', 10: 'das दस ten', 11: 'gyarah ग्यारह eleven', 12: 'barah बारह twelve', 15: 'pandrah पंद्रह fifteen',
  20: 'bees बीस twenty', 25: 'pachees पच्चीस', 30: 'tees तीस thirty', 40: 'chalis चालीस forty', 50: 'pachas पचास fifty', 60: 'saath साठ sixty', 70: 'sattar सत्तर seventy', 75: 'pachhattar पचहत्तर', 80: 'assi अस्सी eighty', 90: 'nabbe नब्बे ninety',
})
for (const [w, n] of Object.entries({ dedh: 1.5, 'डेढ़': 1.5, dhai: 2.5, 'ढाई': 2.5, sava: 1.25, 'सवा': 1.25 })) NUMBER[w.normalize('NFC')] = n
const TIMES = list({ 100: 'sau सौ hundred', 1000: 'hazar hazaar हज़ार हजार thousand', 100000: 'lakh लाख' })
const west = (s: string) => s.toLowerCase().normalize('NFC').replace(/[०-९]/g, d => String(d.charCodeAt(0) - 0x966)).replace(/(\d),(?=\d)/g, '$1')
/** The number in a sentence: "1,500", "2.5 हज़ार", "पाँच सौ". Null when there is none, or several and nobody could tell which one is meant. */
export function numberIn(raw: string): number | null {
  const found: number[] = [], words = west(raw).replace(/\d+\s*(?:din|days?|baar|times|baje|tarikh|दिन|बार|बजे|तारीख)(?![\p{L}\p{M}])/gu, ' ').match(/\d+(?:\.\d+)?|[\p{L}\p{M}]+/gu) ?? []
  let sum = 0, part: number | null = null, half = 0, unsure = false
  const end = () => { if (part !== null || sum) found.push(sum + (part ?? 0)); sum = 0; part = null }
  words.forEach((w, i) => {
    if (/^(?:saa?dhe|साढ़े|साढे)$/u.test(w.normalize('NFC')) && words[i + 1] in NUMBER) { half = .5; return end() } // साढ़े तीन सौ is 350
    const times = TIMES[w], n = /^\d/.test(w) ? Number(w) : NUMBER[w] ?? (w === 'do' && words[i + 1] in TIMES ? 2 : undefined) // "do" is mostly "give"
    if (times && part === null && i && !known(words[i - 1])) unsure = true // "सत्रह सौ": a number this list does not know
    if (times) { sum += (part ?? 1) * times; part = null } // "do hazaar paanch sau"
    else if (n === undefined) end()
    else { if (part !== null) end(); part = n + half; half = 0 }
  })
  end()
  if (unsure) return null
  const sure = found.length > 1 ? found.filter(n => n !== 1) : found // "ek kharcha likho, 200"
  return new Set(sure).size === 1 ? sure[0] : null
}
/** The sentence without the names of records and mobiles, so "Kurta 2" is not a quantity. */
const plain = (raw: string, m: Masked) => Object.entries(m.labels).filter(([l]) => !l.startsWith('UNKNOWN')).reduce((s, [, l]) => s.replaceAll(l.raw, ' '), raw.replace(/\d[\d\s-]{8,}\d/g, ' '))
const amount = (raw: string, m: Masked) => numberIn(plain(raw, m))

const RECEIVED = /diy[ae]\b|dedi|mil[ae]\b|mil ga|aay[ae]\b|jama|chuka|\bpaid\b|received|दिए|दिये|दिया|मिले|मिला|मिल ग|आए|आये|जमा|चुका/i
/** "Tell Keshav that …", "केशव को बोलो …". Not "tell me". */
const TELL = /(?:\bko|को)\s+(?:bol|keh|kah|बोल|कह)|\btell\s+(?!me\b|us\b)\S+(?:\s\S+)?\s+(?:to|that)\b/i
const DONT = /(?:\bmat|मत|\bdon'?t|\bdo not)\s+(?:bhej|send|likh|daal|dal|bol|भेज|लिख|डाल|बोल|tell)/i
/** An order plain enough to need no AI. Anything doubtful is null. */
export function command(m: Masked, raw: string, focus?: Focus): Command | null {
  const w = new Set(m.words), any = (...x: string[]) => x.some(y => w.has(y)), names = Object.keys(m.labels).filter(l => !l.startsWith('PHONE')), asks = any('who', 'which', 'howmuch', 'when', 'why', 'show')
  if (DONT.test(raw)) return null
  const person = names.find(l => /^(CUSTOMER|NAME)/.test(l)) ?? (w.has('he') && focus?.kind === 'customer' && !names.length ? 'LAST' : undefined)
  if (w.has('remind') || TELL.test(raw) || (w.has('whatsapp') && any('send', 'add', 'tell', 'give'))) {
    const who = person ?? (w.has('whatsapp') ? names.find(l => l.startsWith('UNKNOWN') && m.labels[l].near) : undefined)
    return who && (!asks || any('send', 'remind')) ? { do: 'whatsapp', who } : null
  }
  if (asks || w.has('not')) return null
  if (w.has('customer') && any('add', 'new') && !any('udhaar', 'sales', 'bill', 'offer', 'month', 'week', 'today', 'yesterday') && (w.has('add') || names.length)) return { do: 'customer' }
  const n = amount(raw, m)
  if (!n) return null
  if (w.has('expense') && !person && !any('month', 'week', 'year', 'more', 'less')) return { do: 'expense' }
  if (person && RECEIVED.test(raw) && !/(?:\bko\b|को(?=\s))[^.]*(?:diy|दि[एय])/i.test(raw) && !w.has('yesterday')) return { do: 'payment', who: person }
  const item = names.find(l => l.startsWith('ITEM'))
  if (item && !person && !any('sales', 'price', 'bill') && (any('add', 'collect', 'purchase') || (any('less', 'delete', 'low') && any('give', 'delete')))) return { do: 'stock', who: item }
  return null
}

const NO = ['not', 'stop', 'cancelled', 'delete'], GO = ['okay', 'send', 'add', 'give'], EASY = [...GO, 'is', 'please', 'so', 'sir', 'he', 'whatsapp', 'now', 'the', 'of', 'collect', 'and']
/** The answer to "shall I?". Only a short and clear one counts. */
export function decision(m: Masked, raw: string): 'yes' | 'no' | null {
  const w = m.words, has = (l: string[]) => w.some(x => l.includes(x))
  if (!w.length || w.length > 8) return null
  if (DONT.test(raw) || (has(NO) && w.every(x => EASY.includes(x) || NO.includes(x) || ['want', 'any', 'need'].includes(x)))) return 'no'
  return has(GO) && w.every(x => EASY.includes(x)) ? 'yes' : null
}

/** The words to send: what follows "कि", or "ki" / "that" after the verb ("Diwali ki badhai" is not one). */
const said = (raw: string) => (raw.match(/(?:मैसेज|मेसेज|संदेश|व्हाट्सएप|वॉट्सऐप|व्हाट्सऐप|बोल|लिख|कह|भेज)[^।.]*?\sकि[\s,:]+(.{3,})/) ?? raw.match(/\b(?:bhej\S*|da+l\S*|kar\S*|do|de|dena|bol\S*|keh\S*|likh\S*|pe|par|whatsapp|message) ki[\s,:]+(.{3,})/i) ?? raw.match(/\b(?:message|msg|whatsapp|tell|remind|send)\b.*?\s(?:that|saying)[\s,:]+(.{3,})/i))?.[1].trim().slice(0, 300)
const MONEY = /udhaa?r|उधार|pais[ae]|पैस|ba+ki|बाकी|बक़ाया|बकाया|\bpay|\bdues?\b|chuka|चुका|पेमेंट/i, WHEN = /\d|\b(?:tak|kal|aaj|by|before|tomorrow|today)\b|तक|कल|आज/i
const MODE = /(upi|यूपीआई|phone ?pe|फोनपे|google pay|gpay|paytm|पेटीएम|online|ऑनलाइन)|(\bcard\b|कार्ड)|(\bbank\b|बैंक)|(cash|nakad|कैश|नकद)/i
const mode = (raw: string): Draft['mode'] => { const x = raw.match(MODE); return x && (x[1] ? 'upi' : x[2] ? 'card' : x[3] ? 'bank' : 'cash') }
const SMALL = new Set(['expense', 'add', 'of', 'is', 'money', 'today', 'yesterday', 'me', 'my', 'so', 'pay', 'one', 'the', 'give', 'okay', 'please', 'sir', 'now', 'from', 'to', 'this', 'and', 'new', 'tell', 'shop', 'he'])

/** Writes a draft from an order, or fills and corrects the open one (`d`) from what was said next. */
export function draft(c: Command | null, m: Masked, raw: string, x: Ctx, d?: Draft): Draft {
  const o: Draft = d ? { ...d } : { id: randomUUID(), do: c!.do, lang: x.lang }, n = amount(raw, m), phone = Object.entries(m.labels).find(([l]) => l.startsWith('PHONE'))?.[1].raw.slice(-10)
  if (!d && o.do !== 'expense' && o.do !== 'customer') o.who = one(x, c!.who, [o.do === 'stock' ? 'item' : 'customer']).id
  if (o.do === 'whatsapp') {
    const own = said(raw)
    if (d) o.text = own ?? raw.slice(0, 300)
    // About udhaar, and nothing more: a polite reminder with the right amount. Anything else goes in the owner's own words.
    else { o.reminder = !own || !WHEN.test(own) ? MONEY.test(own ?? raw) || (!own && m.words.includes('remind')) : false; o.text = o.reminder ? undefined : own; o.offer = !m.words.some(w => w === 'whatsapp' || w === 'remind') } // "tell Keshav …" may be meant for somebody in the shop: ask first
  }
  if (o.do === 'payment' || o.do === 'expense') { if (n) o.paise = Math.round(n * 100); o.mode = mode(raw) ?? d?.mode ?? 'cash' }
  if (o.do === 'expense' && !d) {
    o.on = m.words.includes('yesterday') ? plus(localDate(x.tz), -1) : localDate(x.tz)
    o.title = raw.normalize('NFC').replace(MODE, ' ').match(/[\p{L}\p{M}]+/gu)?.filter(t => !(t.toLowerCase() in NUMBER) && !(t.toLowerCase() in TIMES) && !SMALL.has(known(t)?.word ?? '')).join(' ').slice(0, 120) || undefined
  }
  if (o.do === 'stock' && n && Number.isInteger(n)) o.qty = (d ? (d.qty ?? 1) < 0 : m.words.some(w => ['less', 'low', 'delete'].includes(w))) ? -n : n
  if (o.do === 'customer') { o.name ||= Object.entries(m.labels).filter(([l]) => !l.startsWith('PHONE')).map(([, v]) => v.raw.split(' ').filter(t => !/^(naam|नाम|number|no|नंबर|phone|फोन)$/i.test(t)).join(' ')).find(Boolean)?.slice(0, 80); if (phone && /^\d{10}$/.test(phone)) o.mobile = phone }
  return o
}
/** Whether what was said fills or corrects the open draft, instead of being a new question. */
export function addsTo(d: Draft, m: Masked, raw: string) {
  const labels = Object.keys(m.labels), short = m.words.length < 9
  if (d.offer) return false
  if (d.do === 'whatsapp') return !!said(raw) || (!d.text && !d.reminder)
  if (d.do === 'customer') return labels.some(l => l.startsWith('PHONE')) || (!d.name && labels.length > 0 && short)
  return short && !labels.some(l => !l.startsWith('UNKNOWN')) && (amount(raw, m) !== null || (d.do !== 'stock' && MODE.test(raw)))
}

/** `ready`: nothing is missing, a yes carries it out. `open`: WhatsApp with the message typed in, for the owner to press send. */
export type Proposal = { text: string; cards: Card[]; draft: Draft | null; ready: boolean; open?: string }
/** The official WhatsApp API may write only to customers who agreed to it. */
const sends = async (x: Ctx, c: { whatsapp_opt_in?: boolean }) => !!c.whatsapp_opt_in && (await x.get('/whatsapp/status')).configured as boolean
/** Shows exactly what would be done, or asks for the one thing that is missing. */
export async function propose(d: Draft, x: Ctx): Promise<Proposal> {
  const l = x.lang, ask = (text: string): Proposal => ({ text, cards: [], draft: d, ready: false })
  const show = (text: string, title: string, card: Partial<Card>): Proposal => ({ text, cards: [{ title, stats: [], rows: [], ...card }], draft: d, ready: true })
  const way = { cash: 'Cash', upi: 'UPI', card: 'Card', bank: 'Bank' }[d.mode ?? 'cash']
  if (d.do === 'whatsapp') {
    const { customer: c } = await x.get(`/customers/${d.who}`), n = c.name
    if (d.reminder && !d.text) {
      if (c.balance <= 0) return { ...ask(tri(l, `${n} has no udhaar left, so there is nothing to remind about. What else should I write?`, `${n} पर कोई उधार बाकी नहीं है। फिर भी मैसेज भेजना हो तो बोलिए, क्या लिखूँ?`, `${n} par koi udhaar baki nahi hai. Phir bhi message bhejna ho to boliye, kya likhoon?`)), draft: { ...d, reminder: false } }
      const shop = (await x.get('/shop')).shop?.name ?? ''
      d = { ...d, text: tri(l, `Hello ${n}, a gentle reminder from ${shop}: ${rs(c.balance)} is pending. Please pay when you can. Thank you.`, `नमस्ते ${n} जी, ${shop} की तरफ़ से एक छोटा सा निवेदन: आपका ${rs(c.balance)} उधार बाकी है। कृपया जल्दी चुका दीजिए। धन्यवाद।`, `Namaste ${n} ji, ${shop} ki taraf se ek chhota sa nivedan: aapka ${rs(c.balance)} udhaar baki hai. Kripya jaldi chuka dijiye. Dhanyavaad.`).slice(0, 300) }
    }
    if (!d.text) return ask(tri(l, `What should I write to ${n}?`, `${n} को क्या लिखूँ?`, `${n} ko kya likhoon?`))
    const card: Partial<Card> = { name: n, stats: [{ label: 'Mobile', text: c.whatsapp || c.mobile }], note: d.text }
    if (d.offer) return show(tri(l, `Shall I send this to ${n} on WhatsApp?`, `${n} को WhatsApp पर यह भेज दूँ?`, `${n} ko WhatsApp par yeh bhej doon?`), 'WhatsApp message', card)
    // Without the WhatsApp API the owner presses send in WhatsApp itself, which is the "yes": asking here too would only be in the way.
    if (!(await sends(x, c))) return { ...show(tri(l, `The message to ${n} is ready. Opening WhatsApp, just press send.`, `${n} के लिए मैसेज लिख दिया है। WhatsApp खोल रहा हूँ, बस भेजें दबा दीजिए।`, `${n} ke liye message likh diya hai. WhatsApp khol raha hoon, bas send daba dijiye.`), 'WhatsApp message', card), draft: null, ready: false, open: manualLink(c.whatsapp || c.mobile, d.text) }
    return show(tri(l, `This is the message to ${n}. Shall I send it?`, `${n} के लिए यह मैसेज लिखा है। भेज दूँ?`, `${n} ke liye yeh message likha hai. Bhej doon?`), 'WhatsApp message', card)
  }
  if (d.do === 'payment') {
    const { customer: c } = await x.get(`/customers/${d.who}`)
    if (!d.paise) return ask(tri(l, `How much did ${c.name} pay?`, `${c.name} ने कितने रुपये दिए?`, `${c.name} ne kitne rupaye diye?`))
    return show(tri(l, `${c.name} paid ${rs(d.paise)}. Shall I save it?`, `${c.name} से ${rs(d.paise)} मिले। लिख दूँ?`, `${c.name} se ${rs(d.paise)} mile. Likh doon?`), 'Payment received', { name: c.name, stats: [{ label: 'Amount', paise: d.paise, tone: 'green' }, { label: 'Payment method', text: way }, { label: 'Udhaar now', paise: c.balance }, { label: 'Udhaar after', paise: c.balance - d.paise }] })
  }
  if (d.do === 'expense') {
    if (!d.paise) return ask(tri(l, 'How much was spent?', 'कितने रुपये खर्च हुए?', 'Kitne rupaye kharch hue?'))
    d = { ...d, title: d.title || tri(l, 'Expense', 'खर्च', 'Kharch') }
    return show(tri(l, `Expense of ${rs(d.paise!)} for ${d.title}. Shall I save it?`, `${d.title}, ${rs(d.paise!)} का खर्च। लिख दूँ?`, `${d.title}, ${rs(d.paise!)} ka kharch. Likh doon?`), 'Expenses', { name: d.title!, stats: [{ label: 'Amount', paise: d.paise!, tone: 'red' }, { label: 'Payment method', text: way }, { label: 'Date', text: day(d.on ?? localDate(x.tz), x) }] })
  }
  if (d.do === 'customer') {
    if (!d.name) return ask(tri(l, 'What is the customer\'s name?', 'ग्राहक का नाम क्या है?', 'Customer ka naam kya hai?'))
    if (!d.mobile) return ask(tri(l, `What is ${d.name}'s mobile number?`, `${d.name} का मोबाइल नंबर बोलिए।`, `${d.name} ka mobile number boliye.`))
    return show(tri(l, `New customer ${d.name}. Shall I save?`, `नया ग्राहक ${d.name}। जोड़ दूँ?`, `Naya customer ${d.name}. Jod doon?`), 'Customer', { name: d.name, stats: [{ label: 'Mobile', text: d.mobile }] })
  }
  const { item: i } = await x.get(`/items/${d.who}`), n = i.name
  if (!d.qty) return ask(tri(l, `How many pieces of ${n}?`, `${n} के कितने पीस?`, `${n} ke kitne piece?`))
  const q = Math.abs(d.qty)
  return show(d.qty > 0 ? tri(l, `Add ${q} pieces of ${n}. Shall I save?`, `${n} के स्टॉक में ${q} पीस जोड़ दूँ?`, `${n} ke stock mein ${q} piece jod doon?`) : tri(l, `Take ${q} pieces off ${n}. Shall I save?`, `${n} के स्टॉक से ${q} पीस घटा दूँ?`, `${n} ke stock se ${q} piece ghata doon?`),
    'Stock', { name: n, stats: [{ label: 'In stock', text: i.stock }, { label: 'Stock after', text: i.stock + d.qty }] })
}

/** Runs a draft the owner has said yes to. */
export async function carryOut(d: Draft, x: Ctx & { post: (path: string, body: object) => Promise<any> }): Promise<{ text: string }> {
  const l = x.lang
  if (d.do === 'whatsapp') {
    await x.post('/whatsapp/send', { kind: 'update', customerId: d.who, lang: l === 'en' ? 'en' : 'hi', message: d.text })
    return { text: tri(l, 'Message sent.', 'मैसेज भेज दिया।', 'Message bhej diya.') }
  }
  if (d.do === 'payment') {
    await x.post(`/customers/${d.who}/payments`, { amountPaise: d.paise, mode: d.mode ?? 'cash' })
    const { customer: c } = await x.get(`/customers/${d.who}`)
    return { text: c.balance > 0 ? tri(l, `Saved. ${c.name} still owes ${rs(c.balance)}.`, `लिख दिया। ${c.name} पर अब ${rs(c.balance)} बाकी है।`, `Likh diya. ${c.name} par ab ${rs(c.balance)} baki hai.`) : tri(l, `Saved. ${c.name} has paid everything.`, `लिख दिया। ${c.name} का हिसाब अब पूरा साफ़ है।`, `Likh diya. ${c.name} ka hisaab ab poora saaf hai.`) }
  }
  if (d.do === 'expense') await x.post('/expenses', { categoryName: 'Other', title: d.title, amountPaise: d.paise, mode: d.mode ?? 'cash', spentOn: d.on ?? localDate(x.tz) })
  else if (d.do === 'customer') await x.post('/customers', { name: d.name, mobile: d.mobile })
  else { const { stock } = await x.post(`/items/${d.who}/adjust`, { change: d.qty, note: 'Assistant' }); return { text: tri(l, `Done. ${stock} in stock now.`, `हो गया। अब स्टॉक में ${stock} हैं।`, `Ho gaya. Ab stock mein ${stock} hain.`) } }
  return { text: tri(l, 'Done, saved.', 'हो गया, लिख दिया।', 'Ho gaya, likh diya.') }
}
