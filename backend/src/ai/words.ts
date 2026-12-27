// Turns Hindi, English and Hinglish spellings of a word into one form, so "Sharma", "शर्मा" and "sharmaa" compare equal.

const CONS: Record<string, string> = {
  क: 'k', ख: 'kh', ग: 'g', घ: 'gh', ङ: 'n', च: 'ch', छ: 'chh', ज: 'j', झ: 'jh', ञ: 'n', ट: 't', ठ: 'th', ड: 'd', ढ: 'dh', ण: 'n', त: 't', थ: 'th', द: 'd', ध: 'dh', न: 'n',
  प: 'p', फ: 'ph', ब: 'b', भ: 'bh', म: 'm', य: 'y', र: 'r', ल: 'l', ळ: 'l', व: 'v', श: 'sh', ष: 'sh', स: 's', ह: 'h', 'ड़': 'r', 'ढ़': 'r', 'ज़': 'j',
}
const VOWEL: Record<string, string> = { अ: 'a', आ: 'aa', इ: 'i', ई: 'i', उ: 'u', ऊ: 'u', ऋ: 'ri', ए: 'e', ऐ: 'ai', ओ: 'o', औ: 'au', ऑ: 'o', ऍ: 'e' }
const SIGN: Record<string, string> = { 'ा': 'aa', 'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'u', 'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ॉ': 'o', 'ॅ': 'e', '्': '' }
export const isHindi = (s: string) => /[\u0900-\u097F]/.test(s)

function latin(word: string) {
  const c = [...word.normalize('NFD')]
  let out = ''
  for (let i = 0; i < c.length; i++) {
    let ch = c[i]
    if (c[i + 1] === '़') { ch = (ch + '़').normalize('NFD'); i++ }
    const cons = CONS[ch] ?? CONS[ch[0]]
    if (cons) {
      out += cons
      const next = c[i + 1]
      if (next in SIGN) { out += SIGN[next]; i++ } else if (next !== undefined) out += 'a' // the unwritten "a", silent at the end of a word
    } else if (ch in VOWEL) out += VOWEL[ch]
    else if (ch === 'ं' || ch === 'ँ') out += 'n'
    else if (/[०-९]/.test(ch)) out += ch.charCodeAt(0) - 0x966
    else if (/[a-z0-9]/i.test(ch)) out += ch
  }
  return out
}

/** One spelling per sound: aa=a, ee=i, oo=u, sh=s, w=v, z=j, no aspirates, no doubled letters. */
export const norm = (word: string) => (isHindi(word) ? latin(word) : word.normalize('NFKD').replace(/\p{M}/gu, '')).toLowerCase()
  .replace(/chh?/g, 'C').replace(/sh/g, 's').replace(/ph/g, 'f').replace(/ck/g, 'k').replace(/q/g, 'k').replace(/x/g, 'ks').replace(/w/g, 'v').replace(/z/g, 'j').replace(/c/g, 'k').replace(/C/g, 'c')
  .replace(/([bgdjkt])h/g, '$1').replace(/ee|ie/g, 'i').replace(/oo|ou|ue/g, 'u').replace(/a+/g, 'a').replace(/ai/g, 'e').replace(/au/g, 'o').replace(/m(?=[pb])/g, 'n')
  .replace(/(.)\1+/g, (m, ch) => (/\d/.test(ch) ? m : ch)).replace(/y$/, 'i')
const LETTERS: [string, string][] = Object.entries({ a: 'ए', b: 'बी', c: 'सी', d: 'डी', e: 'ई', f: 'एफ', g: 'जी', h: 'एच', i: 'आई', j: 'जे', k: 'के', l: 'एल', m: 'एम', n: 'एन', o: 'ओ', p: 'पी', q: 'क्यू', r: 'आर', s: 'एस', t: 'टी', u: 'यू', v: 'वी', w: 'डब्ल्यू', x: 'एक्स', y: 'वाई', z: 'जेड' })
  .sort((a, b) => b[1].length - a[1].length)
/** Phones write a spoken "ABC" as "एबीसी" or "ए बी सी". Turned back into letters, but only where `name` says a record is called that. */
export function unspell(q: string, name: (s: string) => boolean) {
  const w = q.normalize('NFC').split(/(\s+)/)
  for (let i = 0; i < w.length; i += 2) for (let n = Math.min(w.length, i + 11); n > i; n -= 2) {
    let s = w.slice(i, n).filter((_, j) => j % 2 === 0).join(''), out = ''
    for (let hit; s && (hit = LETTERS.find(([, h]) => s.startsWith(h))); s = s.slice(hit[1].length)) out += hit[0]
    if (!s && out.length > 1 && name(out)) { w.splice(i, n - i, out.toUpperCase()); break }
  }
  return w.join('')
}

/** `norm` without the inner "a", which Hindi does not write and people type differently (Rajkumar, राजकुमार). */
export const key = (word: string) => { const n = norm(word); return n.slice(0, 1) + n.slice(1).replace(/a/g, '') }

/** Edit distance, for "did you mean". */
export function distance(a: string, b: string) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    row = next
  }
  return row[b.length]
}

// The only words that may leave this server in a question. Each line: the word that is sent, English spellings | Hindi spellings.
// A word that is not here is replaced by a label before an AI provider sees the question, so never add a person's or product's name.
const LIST = `
show: display see view open|dikhao dikha dikhana dikhaiye dikhaye dekhna dekho dekhni
tell: say explain|batao bata bataiye bataye btao batana bolo
give:|do dedo dijiye de
want: need|chahiye chaiye chahie chahta chahti
check:|jaanch
find: search|dhundo khojo
me: i us we|mujhe mujhko hum hame humein main maine humne
my: mine our|mera meri mere hamara hamari hamare apna apni apne
of: for with by at on in|ka ki ke ko mein par pe liye wala wale wali
from:|se
to:|tak
the: a an
is: are was were be been am has have had did does|hai hain tha thi the ho hua hui hue raha rahi rahe gaya gayi gaye kiya kiye
and: also plus|aur or bhi tatha
or:|ya
list:|soochi suchi
not: no without|nahi nahin nai bina
what: whats|kya
which:|kaun kaunsa kaunsi konsa konsi kis
who: whom whose|kisne kisko kiska kiski kiske kinka kinse kisse
when:|kab
where:|kahan kaha
why:|kyun kyu kyon
how:|kaise kaisa kaisi
howmuch: much many count number|kitna kitni kitne ginti
please: kindly|kripya
all: every each entire|sab sabhi saare sara sari sabka
full: complete whole detailed|poora pura puri pure poori poore
details: detail info information profile record records|jaankari jankari vivaran detel
account: ledger history statement|hisaab hisab khata khaata lekha len-den
total:|kul total
only: just|sirf keval bas
he: she him her his their them they it its that|uska uski uske usko usne unka unki unke unko iska iski iske isko inka inki inke wo woh yeh ye us un
now: current currently|abhi filhal
today: todays|aaj aj
yesterday:|kal
daybefore:|parso parson
this: |is
last: previous past|pichla pichle pichli pichhle guzre
week: weekly|hafta hafte hafto saptah
month: monthly|mahina mahine maheene mahinay maah
year: yearly annual|saal sal varsh
day: days daily|din dino dinon roz rozana
date: |tarikh taarikh tareekh
january: jan|janvari
february: feb|farvari
march: mar|maarch
april: apr|aprail
may: |mai
june: jun|joon
july: jul|julai
august: aug|agast
september: sep sept|sitambar
october: oct|aktubar
november: nov|navambar
december: dec|disambar
sales: sale sell sold selling sel turnover|bikri bikree becha bechi beche bikne bikna bikta bikte bika biki bike
business: |dhandha dhanda karobar vyapar
profit: margin profits earning earnings|munafa munaafa kamai kamaai faayda fayda labh
loss: |nuksan nuksaan ghata
compare: comparison versus vs than difference change growth trend|tulna mukable mukabale farq fark
more: higher increase increased up|zyada jyada jada badha badhi adhik
less: lower decrease decreased down|kam ghata ghati
best: top highest most popular|sabse achha accha
worst: lowest least slow|dheema
low: short shortage lo|thoda
finished: out over empty zero finish|khatam khtm samapt
left: remaining available|bacha bachi bache maujood
stock: inventory stok quantity qty|maal samaan saman
item: items product products goods article articles aitam prodakt|cheez chij cheezein vastu
price: rate rates cost mrp value ret prais|daam dam keemat kimat bhav
category: categories type|shreni prakar
bill: bills invoice invoices receipt|bil bilon rasid raseed
sent: |bheja bheje bheji
customer: customers client clients buyer buyers kastamar kastomar|grahak graahak grahakon
supplier: suppliers vendor vendors dealer saplayar|vyapari
employee: employees staff worker workers team|karmchari karamchari naukar
udhaar: due dues credit outstanding owe owes unpaid pending balance|udhar baki baaki bakaya bakaaya udhari
overdue: late|der deri
collect: recover receive received collection|vasool vasuli wasool lena lene mila mile aaya aaye
pay: paid payment payments pement|diya diye dena dene bhugtan chukaya jama
money: amount cash rupees rupee rs rakam|paisa paise rupaye rupay rupaya nakad naqad
upi: online
card: 
bank: 
expense: expenses spend spent spending|kharcha kharch kharche kharchon
purchase: purchases order orders bought buying|kharid kharida kharidi kharidari mangwaya
offer: offers discount discounts coupon coupons scheme ofar|chhoot chhut
active: running live|chalu chal
expired: ended closed
salary: wages sailri|tankhwah tankhah vetan pagar
attendance: present absent leave|hajiri haziri haajri
report: reports summary overview riport|saaransh
tax: gst
whatsapp: message messages msg vatsep|sandesh
token: tokens queue waiting tokan|kataar line
qr: barcode code label labels
backup: backups baikap
cancelled: cancel canceled|radd
vip: 
regular: loyal frequent|niyamit
new: recent latest|naya naye nayi nai taaza
inactive: dormant|purane purana
unsold: 
visit: visits came come|aata aate aati
name: names|naam
mobile: phone contact|
shop: store|dukan dukaan
help: |madad sahayata
hello: hi hey|namaste namaskar
thanks: thank|dhanyavad shukriya
sir: madam|ji bhai bhaiya didi saab sahab
time: hour hours busy|samay baje
one: |ek
between: |beech
add: create make|jodo banao likho daalo dalo
change: edit update|badlo
delete: remove|hatao mitao
`
type Word = { word: string; hindi: boolean }
const byNorm = new Map<string, Word>(), byKey = new Map<string, Word>()
for (const line of LIST.trim().split('\n')) {
  const [word, rest] = line.split(':'), [en, hi = ''] = rest.split('|')
  const put = (s: string, hindi: boolean) => { const w = { word, hindi }; if (!byNorm.has(norm(s))) byNorm.set(norm(s), w); if (!byKey.has(key(s))) byKey.set(key(s), w) }
  put(word, false)
  en.split(' ').filter(Boolean).forEach(s => put(s, false)); hi.split(' ').filter(Boolean).forEach(s => put(s, true))
}
/** The dictionary word for a token, or undefined. Hindi script also matches without the unwritten "a" (कितना, kitna). */
export const known = (token: string) => byNorm.get(norm(token)) ?? (isHindi(token) && key(token).length > 2 ? byKey.get(key(token)) : undefined)
