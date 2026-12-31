// Turns Hindi, English and Hinglish spellings of a word into one form, so "Sharma", "शर्मा" and "sharmaa" compare equal.

const CONS: Record<string, string> = {
  क: 'k',
  ख: 'kh',
  ग: 'g',
  घ: 'gh',
  ङ: 'n',
  च: 'ch',
  छ: 'chh',
  ज: 'j',
  झ: 'jh',
  ञ: 'n',
  ट: 't',
  ठ: 'th',
  ड: 'd',
  ढ: 'dh',
  ण: 'n',
  त: 't',
  थ: 'th',
  द: 'd',
  ध: 'dh',
  न: 'n',
  प: 'p',
  फ: 'ph',
  ब: 'b',
  भ: 'bh',
  म: 'm',
  य: 'y',
  र: 'r',
  ल: 'l',
  ळ: 'l',
  व: 'v',
  श: 'sh',
  ष: 'sh',
  स: 's',
  ह: 'h',
  ड़: 'r',
  ढ़: 'r',
  ज़: 'j',
}
const VOWEL: Record<string, string> = {
  अ: 'a',
  आ: 'aa',
  इ: 'i',
  ई: 'i',
  उ: 'u',
  ऊ: 'u',
  ऋ: 'ri',
  ए: 'e',
  ऐ: 'ai',
  ओ: 'o',
  औ: 'au',
  ऑ: 'o',
  ऍ: 'e',
}
const SIGN: Record<string, string> = {
  'ा': 'aa',
  'ि': 'i',
  'ी': 'i',
  'ु': 'u',
  'ू': 'u',
  'ृ': 'ri',
  'े': 'e',
  'ै': 'ai',
  'ो': 'o',
  'ौ': 'au',
  'ॉ': 'o',
  'ॅ': 'e',
  '्': '',
}
export const isHindi = (s: string) => /[\u0900-\u097F]/.test(s)

function latin(word: string) {
  const c = [...word.normalize('NFD')]
  let out = ''
  for (let i = 0; i < c.length; i++) {
    let ch = c[i]
    if (c[i + 1] === '़') {
      ch = (ch + '़').normalize('NFD')
      i++
    }
    const cons = CONS[ch] ?? CONS[ch[0]]
    if (cons) {
      out += cons
      const next = c[i + 1]
      if (next in SIGN) {
        out += SIGN[next]
        i++
      } else if (next !== undefined) out += 'a' // the unwritten "a", silent at the end of a word
    } else if (ch in VOWEL) out += VOWEL[ch]
    else if (ch === 'ं' || ch === 'ँ') out += 'n'
    else if (/[०-९]/.test(ch)) out += ch.charCodeAt(0) - 0x966
    else if (/[a-z0-9]/i.test(ch)) out += ch
  }
  return out
}

/** One spelling per sound: aa=a, ee=i, oo=u, sh=s, w=v, z=j, no aspirates, no doubled letters. */
const norm = (word: string) =>
  (isHindi(word) ? latin(word) : word.normalize('NFKD').replace(/\p{M}/gu, ''))
    .toLowerCase()
    .replace(/chh?/g, 'C')
    .replace(/sh/g, 's')
    .replace(/ph/g, 'f')
    .replace(/ck/g, 'k')
    .replace(/q/g, 'k')
    .replace(/x/g, 'ks')
    .replace(/w/g, 'v')
    .replace(/z/g, 'j')
    .replace(/c/g, 'k')
    .replace(/C/g, 'c')
    .replace(/([bgdjkt])h/g, '$1')
    .replace(/ee|ie/g, 'i')
    .replace(/oo|ou|ue/g, 'u')
    .replace(/a+/g, 'a')
    .replace(/ai|ei/g, 'e')
    .replace(/au/g, 'o')
    .replace(/m(?=[pb])/g, 'n')
    .replace(/(.)\1+/g, (m, ch) => (/\d/.test(ch) ? m : ch))
    .replace(/y$/, 'i')
const LETTERS: [string, string][] = Object.entries({
  a: 'ए',
  b: 'बी',
  c: 'सी',
  d: 'डी',
  e: 'ई',
  f: 'एफ',
  g: 'जी',
  h: 'एच',
  i: 'आई',
  j: 'जे',
  k: 'के',
  l: 'एल',
  m: 'एम',
  n: 'एन',
  o: 'ओ',
  p: 'पी',
  q: 'क्यू',
  r: 'आर',
  s: 'एस',
  t: 'टी',
  u: 'यू',
  v: 'वी',
  w: 'डब्ल्यू',
  x: 'एक्स',
  y: 'वाई',
  z: 'जेड',
}).sort((a, b) => b[1].length - a[1].length)
/** Phones write a spoken "ABC" as "एबीसी" or "ए बी सी". Turned back into letters, but only where `name` says a record is called that. */
export function unspell(q: string, name: (s: string) => boolean) {
  const w = q.normalize('NFC').split(/(\s+)/)
  for (let i = 0; i < w.length; i += 2)
    for (let n = Math.min(w.length, i + 11); n > i; n -= 2) {
      let s = w
          .slice(i, n)
          .filter((_, j) => j % 2 === 0)
          .join(''),
        out = ''
      for (let hit; s && (hit = LETTERS.find(([, h]) => s.startsWith(h))); s = s.slice(hit[1].length)) out += hit[0]
      if (!s && out.length > 1 && name(out)) {
        w.splice(i, n - i, out.toUpperCase())
        break
      }
    }
  return w.join('')
}

/** `norm` without the inner "a", which Hindi does not write and people type differently (Rajkumar, राजकुमार). */
export const key = (word: string) => {
  const n = norm(word)
  return n.slice(0, 1) + n.slice(1).replace(/a/g, '')
}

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
show: display see view open open शो ओपन|dikhao dikha dikhana dikhaiye dikhaye dekhna dekho dekhni dikhaao dikhaiyega dekhu dekhta dekhte dekh dikhado nikalo nikaalo nikaliye nikaldo
tell: say explain speak टेल|batao bata bataiye bataye btao batana bolo bol boliye bolna bolte bataiyega batado batadena batana bataye batae sunao suna sunna suno samjhao puchna poochna bole boli boliyega बोलिए
give: गिव|do dedo dijiye de do dijiyega kardo kardijiye दीजिए दीजिये कीजिए कीजिये
want: need नीड वांट require required|chahiye chaiye chahie chahta chahti chahie chaahiye chahenge
check: चेक|jaanch
find: search सर्च फाइंड|dhundo khojo dhundho dhoondo dhundna
me: i us we मी|mujhe mujhko hum hame humein main maine humne mereko meko mujhse hume humko hamko hamen merese main
my: mine our माय|mera meri mere hamara hamari hamare apna apni apne
of: for with by at on in ऑफ about|ka ki ke ko mein par pe liye wala wale wali kaa per pe baare bare liye ne paas walon waalon
from: |se
to: |tak
the: a an द
is: are was were be been am has have had did does इज आर got get|hai hain tha thi the ho hua hui hue raha rahi rahe gaya gayi gaye kiya kiye huye huyi hun thaa raho karo karna karne karke kar karta karte karti kare karu karun karni kari karein liya lia li laga lagao lagana lagwao karwa
and: also plus एंड|aur or bhi tatha
or: ऑर|ya
list: लिस्ट|soochi suchi
not: no without dont didnt doesnt havent hasnt|nahi nahin nai bina
what: whats व्हाट वॉट|kya
which: व्हिच|kaun kaunsa kaunsi konsa konsi kis konsi kaunse konse jis jo jin kin kisme kismein sa si
who: whom whose हू|kisne kisko kiska kiski kiske kinka kinse kisse kisko kisliye kinko kiseka jisne jiska jiski jisko jinka jinke jinko jinse jisse jinhone kinhone kiskaa किससे किसका किसको किसने
when: |kab
where: |kahan kaha
why: |kyun kyu kyon
how: हाउ|kaise kaisa kaisi kese
howmuch: much many count number मच मेनी|kitna kitni kitne ginti kitnaa ketna ketne kitno
please: kindly प्लीज प्लीज़|kripya na zara jara
all: every each entire ऑल everyone everything|sab sabhi saare sara sari sabka sabhee sabko sabke sabki
full: complete whole detailed फुल clear|poora pura puri pure poori poore puraa chukta
details: detail info information profile record records डिटेल डिटेल्स इनफार्मेशन|jaankari jankari vivaran detel jaankaari jankaari
account: ledger history statement अकाउंट|hisaab hisab khata khaata lekha len-den hisaab-kitab kitab khate
total: टोटल overall altogether|kul total milakar milake
only: just|sirf keval
he: she him her his their them they it its that|uska uski uske usko usne unka unki unke unko iska iski iske isko inka inki inke wo woh yeh ye us un vah vahi wahi yah yahi vo unhone inhone isne inne usi isi unse inse
now: current currently|abhi filhal ab
today: todays टुडे टुडेज todays|aaj aj
yesterday: यस्टरडे येस्टरडे|kal
daybefore: |parso parson
this: दिस|is
last: previous past लास्ट|pichla pichle pichli pichhle guzre pichhle pichhla pichhli pichale pichali aakhri akhri aakhiri
week: weekly वीक|hafta hafte hafto saptah haftey
month: monthly मंथ|mahina mahine maheene mahinay maah mahiney mahino
year: yearly annual ईयर|saal sal varsh saalon
day: days daily डे|din dino dinon roz rozana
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
sales: sale sell sold selling sel turnover सेल सेल्स सेलिंग|bikri bikree becha bechi beche bikne bikna bikta bikte bika biki bike bikree bechaa bechne bikte bikaa bikaya बिका बिके bik bechun bech bechdi
business: बिजनेस बिज़नेस|dhandha dhanda karobar vyapar dhande haal kaamkaaj
profit: margin profits earning earnings प्रॉफिट earn earned|munafa munaafa kamai kamaai faayda fayda labh kamaya kamaye kamayi kamaaya bachat munafe
loss: लॉस|nuksan nuksaan ghata ghate
compare: comparison versus vs than difference change growth trend कंपेयर|tulna mukable mukabale farq fark
more: higher increase increased up मोर|zyada jyada jada badha badhi adhik bahut bohot
less: lower decrease decreased down|kam ghata ghati kami
best: top highest most popular बेस्ट टॉप मोस्ट|sabse achha accha bada badi बड़ा बड़ी
worst: lowest least slow|dheema
low: short shortage lo लो|thoda thodi thode
finished: out over empty zero finish आउट|khatam khtm samapt khatm khatma samaapt
left: remaining available|bacha bachi bache maujood bachaa bachaya bachti bachta padi pada pade पड़ा पड़ी पड़े
stock: inventory stok quantity qty स्टॉक स्टोक|maal samaan saman saamaan godown godam
item: items product products goods article articles aitam prodakt आइटम प्रोडक्ट|cheez chij cheezein vastu
price: rate rates mrp value ret prais प्राइस रेट वैल्यू|daam dam keemat kimat bhav daamo
cost: कॉस्ट|laagat lagat
category: categories type कैटेगरी|shreni prakar
bill: bills invoice invoices receipt बिल इनवॉइस billing|bil bilon rasid raseed bile
sent: |bheja bheje bheji
customer: customers client clients buyer buyers kastamar kastomar कस्टमर|grahak graahak grahakon graahako khariddar
supplier: suppliers vendor vendors dealer saplayar सप्लायर|vyapari
employee: employees staff worker workers team स्टाफ वर्कर एंप्लॉई|karmchari karamchari naukar karamchariyon naukro
udhaar: due dues credit outstanding owe owes unpaid pending balance ड्यू पेंडिंग बैलेंस क्रेडिट ओज|udhar baki baaki bakaya bakaaya udhari udhaari udhaaree udhare udhaare udhar-bakaya dhari dhaari kudar udaar udaari udari bakaye bakaaye baqaya uddhar uddhari atka atke phasa fasa
overdue: late ओवरड्यू|der deri
collect: recover receive received collection कलेक्शन receivable|vasool vasuli wasool lena lene mila mile aaya aaye leni vasoolna vasoolni vasulna vasuli aayi milne milna milega milenge aayega aayenge aega aaenge आए आये आया मिले
pay: paid payment payments pement पेमेंट पेड पे|diya diye bhugtan chukaya jama dia chukaye chukana chukane chuka chukao chukado chukaane दिए दिये
money: amount cash rupees rupee rs rakam मनी amounts|paisa paise rupaye rupay rupaya nakad naqad paiso paison rupaya rupiya rupye galla galle gulla
upi: online
card: 
bank: 
expense: expenses spend spent spending एक्सपेंस एक्सपेंसेस|kharcha kharch kharche kharchon kharcho kharchaa kharche kharcho
purchase: purchases order orders bought buying परचेज ऑर्डर buy|kharid kharida kharidi kharidari mangwaya kharidaa kharide mangaya mangwaye mangaye
offer: offers discount discounts coupon coupons scheme ofar ऑफर डिस्काउंट|chhoot chhut
active: running live|chalu chal
expired: ended closed
salary: wages sailri सैलरी|tankhwah tankhah vetan pagar tankha tanakhwah tankhaah
attendance: present absent leave अटेंडेंस|hajiri haziri haajri chhutti chutti chuttiyan
report: reports summary overview riport रिपोर्ट समरी|saaransh
tax: gst जीएसटी taxes
whatsapp: message messages msg vatsep व्हाट्सएप वॉट्सऐप व्हाट्सऐप मैसेज मेसेज मैसज massage msgs|sandesh
token: tokens queue waiting tokan टोकन|kataar line
qr: barcode code label labels
backup: backups baikap बैकअप
cancelled: cancel canceled|radd
vip: 
regular: loyal frequent|niyamit
new: recent latest न्यू|naya naye nayi nai taaza
inactive: dormant|purane purana
unsold: 
visit: visits came come|aata aate aati
name: names|naam
mobile: phone contact मोबाइल फोन
shop: store शॉप market bazaar bazar|dukan dukaan dukaano
help: हेल्प|madad sahayata
hello: hi hey हेलो हैलो हाय good morning evening afternoon|namaste namaskar namaskaar namastey pranam
thanks: thank थैंक थैंक्यू thankyou|dhanyavad shukriya dhanyawaad dhanyavaad shukriyaa
sir: madam boss|ji bhai bhaiya didi saab sahab bhaisahab bhaisaab yaar beta
time: hour hours busy|samay baje
one: |ek
between: |beech
add: create make ऐड entry|jodo banao likho daalo dalo likh likhdo likhna daalo daaldo chadhao darj jod joddo jodna जोड़ो जोड़ जोड़ना
change: edit update|badlo
delete: remove|hatao mitao
payable: |dena dene deni
any: some people person anyone somebody|koi kuch kuchh kisi aisa aise aisi waisa waise vaise vaisa log logon logo लोग लोगों
able: could would should will shall may do does able|sakta sakte sakti sakun paunga hota hoti hote hoga hogi honge rakha
work: working job|
soon: almost|jaldi hone hona
made: |bana bane bani banaya banaye banayi
toorder: reorder restock|mangwana mangwane mangwani mangana mangane kharidna kharidne kharidni mangwaun mangwaoon mangaun mangaoon
okay: ओके ok yes yeah yep alright fine right ओक sure correct yup|haan han haa thik theek sahi bilkul zaroor pakka
so: then well actually basically like hmm um uh uhh umm see there here you your let know|oye abe abey achanak fatafat phatafat filhal filhaal minute jaanna shayad dhyan yun toh matlab yani yaani aap tum aapko aapke tumhare tujhe yahan yaha wahan waha hi tumhara tumhari aapka aapki tera teri
times: |baar
repeat: again once pardon रिपीट अगेन|phir fir firse phirse dobara dubara dohrao wapas vapas
send: भेज sending|bhejo bhej bhejna bhejdo bhejde bhejiye bhejwao bhejdijiye
remind: reminder reminders रिमाइंडर|tagada takaza tagaada yaad
focus: focus priority priorities फोकस|dhyan dhyaan ध्यान प्राथमिकता
advice: advise suggest suggestion suggestions recommend recommendation idea ideas tip tips plan strategy better improve सजेस्ट एडवाइस आइडिया प्लान|salah salaah sujhav behtar sudhar sudhaar tareeka tarika upay
grow: growth grow expand boost ग्रो|badhana badhaana badhaun badhaoon badhane badhao badhani badhna badhega बढ़ाना बढ़ाऊँ बढ़ाने बढ़ाओ बढ़ना बढ़ाएँ बढ़ेगा badhayen badhaye बढ़ाएं बढ़ाए
future: next upcoming ahead फ्यूचर|aage aagey bhavishya agle agla agli
problem: issue wrong risk doubt question questions reason प्रॉब्लम डाउट|samasya dikkat pareshani galti sawal sawaal wajah
if: whether इफ|agar yadi
because: since therefore|kyunki kyonki isliye
buy: |loon lun loo kharidun kharidoon
season: festival winter summer wedding सीजन|tyohar tyohaar diwali holi eid shaadi garmi sardi
loan: interest emi|byaj karz karza rin
rule: file filing return returns registration licence license|niyam kanoon
mean: meaning means arth
marketing: advertise advertisement branding display|prachar vigyapan
fast: quick quickly
slow: |dheere mandi
talk: friend feel tired happy sad worried|baat baatein thak thaka pareshan dost
joke: funny story|chutkula kahani mazak
you: yourself robot ai agent assistant bot|khud
average: avg एवरेज औसत|ausat
expensive: costly costliest|mehnga mehanga mehngi mehnge
cheap: cheapest|sasta saste sasti
crowd: rush रश|bheed
without: minus excluding|nikaalkar nikaal nikaalke nikalkar
percent: percentage परसेंट प्रतिशत|pratishat
piece: pieces pcs pc kg kilo kilogram meter metre dozen|पीस किलो मीटर दर्जन darjan
stop: bye goodbye exit quit close enough nothing स्टॉप बाय|bas band ruko ruk rukjao chup rehne rahne alvida chhodo
`
type Word = { word: string; hindi: boolean }
const byNorm = new Map<string, Word>(),
  byKey = new Map<string, Word>()
for (const line of LIST.trim().split('\n')) {
  const [word, rest] = line.split(':'),
    [en, hi = ''] = rest.split('|')
  const put = (s: string, hindi: boolean) => {
    const w = { word, hindi }
    if (!byNorm.has(norm(s))) byNorm.set(norm(s), w)
    if (!byKey.has(key(s))) byKey.set(key(s), w)
  }
  put(word, false)
  en.split(' ')
    .filter(Boolean)
    .forEach(s => put(s, false))
  hi.split(' ')
    .filter(Boolean)
    .forEach(s => put(s, true))
}
// One sound, two words: these are told apart by how they are written.
const RAW: Record<string, string> = {
  nai: 'not',
  नई: 'new',
  kaam: 'work',
  काम: 'work',
  can: 'able',
  कैन: 'able',
  डू: 'able',
  हाउ: 'how',
  आई: 'me',
  ओव्स: 'udhaar',
  ओव: 'udhaar',
  bola: 'tell',
  बोला: 'tell',
  करण: '',
  मत: 'not',
  डाल: 'add',
  की: 'of',
  bhara: 'pay',
  bhar: 'pay',
  bharna: 'pay',
  भरा: 'pay',
  भर: 'pay',
  भरना: 'pay',
  नग: 'piece',
  number: 'number',
  नंबर: 'number',
  numbers: 'howmuch',
  call: 'call',
  कॉल: 'call',
  aana: 'collect',
  आना: 'collect',
  sau: 'hundred',
  सौ: 'hundred',
  saree: '',
  sarees: '',
  साड़ी: '',
  साड़ियाँ: '',
} // Khan, Bhola and Karan are names; दाल (lentils) and मत/mat differ from डाल only in script; saree is not "saari" (all); डू is "do", not "due"
const SPELLED = Object.fromEntries(Object.entries(RAW).map(([w, r]) => [w.normalize('NFC'), r]))
const exact = (token: string): Word | undefined => {
  const r = SPELLED[token.toLowerCase().normalize('NFC')]
  return r === undefined ? spelled(token) : r ? { word: r, hindi: !['able', 'how', 'me', 'number', 'call'].includes(r) } : undefined
}
const spelled = (token: string) => byNorm.get(norm(token)) ?? (isHindi(token) && key(token).length > 2 ? byKey.get(key(token)) : undefined)
/** The dictionary word for a token, or undefined. Hindi script also matches without the unwritten "a" (कितना, kitna). An "s" at the end may be a plural. */
export const known = (token: string) =>
  exact(token) ??
  (/[sस]$/i.test(token) && norm(token).length > 4 ? (exact(token.replace(/(्?स|e?s)$/i, '')) ?? exact(token.slice(0, -1))) : undefined)
/** Running costs of a shop, said without the word "expense": "bijli ka bill 500 bhara". */
export const COSTS =
  /\b(?:kira(?:ya|aya)|rent|bijli|light bill|electricity|paani|pani|water|chai|tea|nashta|khana|petrol|diesel|bhada|transport|auto|courier|recharge|internet|wifi|safai|repair|packing|mithai)\b|किराया|बिजली|पानी|चाय|नाश्ता|खाना|पेट्रोल|डीज़ल|डीजल|भाड़ा|रिचार्ज|इंटरनेट|सफ़ाई|सफाई|मरम्मत|पैकिंग|मिठाई/i
// Words a phone often gets wrong by one letter. Long ones only: a short one is too close to people's names (Uday, Munaf).
const NEAR = [...byNorm].filter(
  ([n, w]) =>
    n.length > 5 &&
    [
      'udhaar',
      'sales',
      'stock',
      'profit',
      'expense',
      'customer',
      'supplier',
      'employee',
      'item',
      'purchase',
      'salary',
      'yesterday',
    ].includes(w.word),
)
export const nearly = (token: string) => {
  const n = norm(token)
  return n.length > 5 ? NEAR.find(([x]) => distance(n, x) === 1)?.[1] : undefined
}

// Talk that comes before the real sentence: "अच्छा एक काम करो कि …", "arre bhai sun na …". "a|b" is either word, "?" may be missing. Compared by sound, so one spelling covers both scripts.
const LEAD = [
  'mera? tumse? aapse? ek chhota? chota? sa? kaam karo|kar|karna|kariye|karen|kijiye|kijiyega|tha|hai do|de|dena|dijiye|na? zara? ki?',
  'aisa|aise karo|karna|kariye|kijiye na? ki?',
  'mere? mujhe|mereko|ko|main|mai|hame|humein ye|yeh|yah? jaanna|jaanana|puchna|poochna|kehna|kahna|bolna hai|tha|chahta|chahti hu|hoon|hun? ki?',
  'yaad aaya|aa ki?',
  'ye|yeh? batao|bataiye|bata do|dijiye? ki',
  'ek minute|minat|second ruko|ruk|rukiye?',
].map(p => p.split(' ').map(x => ({ any: x.replace('?', '').split('|').map(key), skip: x.endsWith('?') })))
const NOISE = new Set(
  'achha accha acha are arre arrey aree oye abe abey sun suno suniye sunna suniyega listen look dekh dekho dekhna dekhiye bhai bhaiya yaar chal chalo chaliye matlab basically actually well so hey zara jara na to toh aur waise vaise hmm um uh umm achanak filhal filhaal fatafat phatafat ji please'
    .split(' ')
    .map(key),
)
const AGREE = new Set('haan han ha theek thik hai ok okay sahi haanji'.split(' ').map(key))
/** The sentence without its opening small talk. `names`: the shop's own names, never cut. Whole again when nothing else was said. */
export function gist(q: string, names: string[] = []) {
  const own = new Set(names.flatMap(n => n.split(/[^\p{L}\p{M}\p{N}]+/u)).map(key)),
    of = (w: string) => key(w.replace(/[^\p{L}\p{M}\p{N}]/gu, ''))
  let w = q.trim().split(/\s+/)
  for (let i = 0; i < w.length; i++)
    for (const p of LEAD) {
      let j = i
      if (p.every(x => (j < w.length && x.any.includes(of(w[j])) ? (j++, true) : x.skip)) && j - i > 1) {
        w.splice(i, j - i)
        i--
        break
      }
    }
  const cut = (...sets: Set<string>[]) => {
    const at = w.findIndex(x => own.has(of(x)) || !sets.some(s => s.has(of(x))))
    return at < 0 ? [] : w.slice(at)
  }
  const rest = cut(NOISE, AGREE),
    left = rest.length ? rest : cut(NOISE)
  return left.join(' ') || q
}
