// Numbers, amounts and verbs as people say them, in English, Hindi and Hinglish.
import { type Masked } from '../mask'
import { known } from '../words'
import { type Draft } from './draft'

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
export const NUMBER = list({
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
export const TIMES = list({ 12: 'dozen darjan दर्जन', 100: 'sau सौ hundred', 1000: 'hazar hazaar हज़ार हजार thousand', 100000: 'lakh लाख' })
export const west = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFC')
    .replace(/[०-९]/g, d => String(d.charCodeAt(0) - 0x966))
    .replace(/(\d),(?=\d)/g, '$1')
/** "bana do": the word before makes this "do" a verb. After "banao" it is the number two. */
export const verb = (before = '') =>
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
export const amount = (raw: string, m: Masked) => numberIn(plain(raw, m))

export const RECEIVED = /diy[ae]\b|dedi|mil[ae]\b|mil ga|aay[ae]\b|jama|chuka|\bpaid\b|received|दिए|दिये|दिया|मिले|मिला|मिल ग|आए|आये|जमा|चुका/i
/** "Tell Keshav that …", "केशव को बोलो …". Not "tell me". */
export const TELL = /(?:\bko|को)\s+(?:bol|keh|kah|बोल|कह)|\btell\s+(?!me\b|us\b)\S+(?:\s\S+)?\s+(?:to|that)\b/i
export const DONT = /(?:\bmat|मत|\bdon'?t|\bdo not)\s+(?:bhej|send|likh|daal|dal|bol|भेज|लिख|डाल|बोल|tell)/i
/** The shop gave money: "ko 500 diye", "salary di", "bill bhara". */
export const GAVE = /\bdi\b|diy[aei]\b|dedi|de di|bhar[aei]?\b|chuka|\bpaid\b|\bpay\b|दी(?![\p{L}\p{M}])|दि[एय]|भर[ाे]|चुका/iu
export const FULL = /\b(?:pura|poora|pure|poore|sab|saara|sara|full|chukta|clear|settle)\b|पूर[ाे]|सार[ाे]|सब|चुकता|क्लियर/i
export const SPENT = /\blag[ei]?\b|\blaga\b|dalwa|लग[ाेी]|डलवा/i,
  SPOILT = /kharab|toot|tut ga|phat|chori|damage|expired|ख़राब|खराब|टूट|फट|चोरी/i
export const PHONE = /(?:phone|फोन|फ़ोन)\s+(?:lag|kar|mil|लग|कर|मिल)/i,
  LENT = /\bli(?:ya|ye|a)\b|लिया|लिए|लिये/i,
  SOLD = /\bbe?ch(?:a|i|e|di)?\b|बेच/i
export const ABSENT = /nahi+n? (?:aa|aay|aai|aya)|absent|नहीं आ|gair ?ha[zj]ir|गैर ?हा[जज़]/i,
  HALF = /half|\baa?dh[aei]\b|आधा|आधे|हाफ/i,
  LEAVE = /chh?utt?i|\bleave\b|छुट्टी/i,
  PRESENT = /ha[zj]i?ri|haa[zj]i?ri|attendance|\bpresent\b|हाज़?िरी|हाजिरी|aa ga[yi]|आ ग[यई]/i
export const statusIn = (raw: string): Draft['status'] =>
  HALF.test(raw) ? 'half_day' : ABSENT.test(raw) ? 'absent' : LEAVE.test(raw) ? 'leave' : PRESENT.test(raw) ? 'present' : undefined

export const NO = ['not', 'stop', 'cancelled', 'delete'],
  GO = ['okay', 'send', 'add', 'give'],
  EASY = [...GO, 'is', 'please', 'so', 'sir', 'he', 'whatsapp', 'now', 'the', 'of', 'collect', 'and']

/** The words to send: what follows "कि", or "ki" / "that" after the verb ("Diwali ki badhai" is not one). */
export const said = (raw: string) => {
  const x = told(raw)
  return x && /(?:\bko|को)\s+(?:message|msg|whatsapp|मैसेज|मेसेज|व्हाट्स)/i.test(x) ? undefined : x
}
// "ek baat karo ki Keshav ko message daal do" is the order itself
const told = (raw: string) =>
  (raw.match(/(?:मैसेज|मेसेज|संदेश|व्हाट्सएप|वॉट्सऐप|व्हाट्सऐप|बोल|लिख|कह|भेज)[^।.]*?\sकि[\s,:]+(.{3,})/) ??
    raw.match(/\b(?:bhej\S*|da+l\S*|kar\S*|do|de|dena|bol\S*|keh\S*|likh\S*|pe|par|whatsapp|message) ki[\s,:]+(.{3,})/i) ??
    raw.match(/\b(?:message|msg|whatsapp|tell|remind|send)\b.*?\s(?:that|saying)[\s,:]+(.{3,})/i))?.[1]
    .trim()
    .slice(0, 300)
export const MONEY = /udhaa?r|उधार|pais[ae]|पैस|ba+ki(?! baa?d)|बाकी(?! बाद)|बक़ाया|बकाया|\bpay|\bdues?\b|chuka|चुका|पेमेंट/i,
  WHEN = /\d|\b(?:tak|kal|aaj|by|before|tomorrow|today)\b|तक|कल|आज/i
export const MODE =
  /(upi|यूपीआई|phone ?pe|फोनपे|google pay|gpay|paytm|पेटीएम|online|ऑनलाइन)|(\bcard\b|कार्ड)|(\bbank\b|बैंक)|(cash|nakad|कैश|नकद)/i
export const mode = (raw: string): Draft['mode'] => {
  const x = raw.match(MODE)
  return x && (x[1] ? 'upi' : x[2] ? 'card' : x[3] ? 'bank' : 'cash')
}
export const SMALL = new Set([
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
