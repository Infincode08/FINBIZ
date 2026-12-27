import { expect, test } from 'vitest'
import { mask, type Entity } from '../src/ai/mask'
import { command, decision, draft, numberIn } from '../src/ai/act'
import { aside, chat, quick } from '../src/ai/quick'

// What shopkeepers say, as phones write it down: Hindi, English, both, and English words in Hindi letters.
// "~" is small talk; null goes to the AI. Add a line here whenever the voice agent misunderstands someone.
const E: Entity[] = [
  { kind: 'customer', id: 1, name: 'Ramesh Sharma', mobile: '9876543210' }, { kind: 'customer', id: 2, name: 'Rajkumar Gupta' }, { kind: 'customer', id: 3, name: 'Rohan' }, { kind: 'item', id: 4, name: 'Blue Cotton Kurta' },
  { kind: 'supplier', id: 5, name: 'Sharma Traders' }, { kind: 'customer', id: 6, name: 'ABC' }, { kind: 'employee', id: 7, name: 'Sunita' },
]
const understood = (q: string) => { const m = mask(q, E), c = chat(m); return c ? `~${c}` : quick(m)?.map(s => [s.tool, s.who ?? s.filter ?? s.period ?? ''].join(' ').trim()).join() ?? 'null' }

test.each(Object.entries({
  'customers due': [
    'mere ko Meri Duniya Mein Koi Jankari mere किस-किस ko Dhari leni bachi vah batao mere ko', 'Kis Kis Se udhari leni hai udhari', 'Kis Kisko bachi Hui Hai Ya FIR Aisa kudar Kis Kis per yah batao na', 'kis kis se paise lene hain',
    'किस किस से उधारी लेनी है', 'मुझे बताओ किसका कितना उधार बाकी है', 'मेरी दुकान में किस किस का उधार बचा है', 'mujhe kis kis se paisa lena hai',
    'who has not paid', 'who owes me money', 'who all have pending balance', 'whose payment is pending',
    'किससे पैसे लेने हैं', 'kitna udhaar baki hai total', 'सबका उधार दिखा दो', 'udhaar ki list dikhao',
    'market mein kitna paisa baki hai', 'kaun kaun se grahak ka udhari baki hai', 'कस्टमर का ड्यू कितना है', 'uski udhaar list batao na please',
    'kiske upar kitna bakaya hai', 'total udhari kitni bachi hui hai batao na', 'हू ओज मी मनी', 'kis kis ne udhaar liya hai',
    'भाई मुझे बताओ कौन कौन पैसे नहीं दिया', 'mera paisa kis kis ke paas atka hai', 'किसके पास मेरा पैसा बाकी है', 'list of customers with balance',
    'total udhaar batao', 'मेरा टोटल उधार कितना है', 'who should pay me', 'kitne logon ka udhaar hai',
    'उधार वाले ग्राहक दिखाओ', 'kis customer ka sabse zyada udhaar hai',
  ],
  'today': [
    'aaj ki bikri kitni hui', 'aaj kitna dhandha hua', 'aaj ka hisaab batao', 'आज का हिसाब किताब बताओ',
    'आज कितने पैसे आए', 'आज की सेल कितनी है', 'aaj dukaan ka kya haal hai', 'टुडे सेल्स',
    'today\'s collection', 'how much did I sell today', 'aaj kitna maal bika', 'मेरी दुकान का हाल बताओ',
    'how is my business today', 'aaj ki report do', 'आज टोटल कितनी बिक्री हुई है जरा बताओ', 'aaj kitni sale hui hai bhai',
    'आज दुकान में क्या हुआ', 'aaj ka total batao', 'how are sales today', 'आज का धंधा कैसा रहा',
    'aaj ka galla kitna hai', 'what did I sell today', 'आज कितना माल बेचा',
  ],
  'report profit': [
    'aaj kitni kamai hui', 'aaj kitna munafa hua', 'मुझे कितना फायदा हुआ', 'what is my profit today',
    'is mahine kitna kamaya', 'कितना प्रॉफिट हुआ इस महीने', 'kitna nuksan hua', 'aaj kitna kamaya',
    'मुनाफा बताओ', 'aaj ki kamai kitni hui', 'aaj kitna bacha',
  ],
  'report yesterday': [
    'kal kitni bikri hui thi', 'कल की सेल बता दो', 'yesterday sales please', 'कल का हिसाब दिखाओ',
  ],
  'report last_month': [
    'pichle mahine kitna becha', 'लास्ट मंथ की सेल', 'पिछले महीने की बिक्री बताना',
  ],
  'stock low': [
    'kaunsa maal khatam hone wala hai', 'कौन सा सामान कम है', 
    'low stock items', 'kis kis cheez ka stock kam hai', 'कौन कौन से आइटम कम बचे हैं', 'लो स्टॉक दिखाओ',
    'kaunsa stock khatam hone wala hai', 'कौन सा प्रोडक्ट खत्म होने वाला है',
    'which items are low', 'kam bacha hua maal',
  ],
  'advice buy': [
    'kya mangwana hai', 'कौन सा माल मंगवाना है', 'what do I need to buy', 'क्या क्या खरीदना है', 'क्या माल मंगाना है', 'which item should I buy next',
    'फ्यूचर में अगर मेरे को कोई से स्टॉक बढ़ाना होगा तो मेरे को ये बताओ कि मैं कौन-सा आइटम लूँ, कौन सा सबसे ज़्यादा बिक रहा है और किसमें मेरा सबसे ज़्यादा फ़ायदा है',
  ],
  'advice profit': ['kis item mein sabse zyada munafa hai', 'kaunsa item sabse zyada bik raha hai aur kisme sabse zyada fayda hai'],
  'advice slow': ['kaunsa maal nahi bik raha', 'कौन सा माल नहीं बिक रहा है'],
  'stock out': [
    'konsa maal khatam ho gaya hai', 'कौन सा सामान खत्म हो गया', 'which items are out of stock',
  ],
  'stock': [
    'kitna maal bacha hai dukaan mein', 'दुकान में कितना माल है', 'show my stock', 'स्टॉक कितना बचा है',
    'सारा माल दिखाओ', 'kitne item hain mere paas', 'total stock value kitni hai',
  ],
  'expenses this_month': [
    'mera kharcha kitna hua', 'इस महीने कितना खर्चा हुआ', 'show expenses', 'kharche dikhao',
    'इस महीने का कुल खर्चा',
  ],
  'expenses today': [
    'aaj kitna kharcha hua', 'आज का खर्च बताओ',
  ],
  'report top_items': [
    'sabse zyada kya bikta hai', 'सबसे ज्यादा कौन सा सामान बिकता है', 'which item sells the most', 'best selling product',
    'सबसे अच्छा बिकने वाला आइटम कौन सा है',
  ],
  'suppliers': [
    'supplier ko kitna paisa dena hai', 'सप्लायर का कितना बाकी है', 'mujhe kis kis ko paise dene hain', 'किसको पैसे देने हैं',
    'how much do I owe to suppliers',
  ],
  'customers': [
    'mere kitne customer hain', 'मेरे सारे ग्राहक दिखाओ', 'show all customers',
  ],
  'customers new': [
    'naye grahak dikhao',
  ],
  'employees': [
    'mere yahan kitne karmchari hain', 'स्टाफ की लिस्ट दिखाओ', 'sabki salary batao', 'mere staff mein kaun kaun hai',
    'कितने लोग काम करते हैं',
  ],
  'bills today': [
    'aaj kitne bill bane', 'आज के बिल दिखाओ',
  ],
  'bills unpaid': [
    'unpaid bills',
  ],
  'profile CUSTOMER_1': [
    'ramesh sharma se kitne paise lene hain', 'रमेश शर्मा का कितना बाकी है', 'abc ka hisaab bata dena', 'रोहन की पूरी जानकारी दो',
    'what is the balance of rohan', 'rohan ka khata dikhao', 'मुझे रोहन की डिटेल चाहिए', 'rohan ne kitne paise dene hain',
    'rohan pe kitna baki hai', 'tell me about rohan', 'rohan kaun hai', 'rohan',
  ],
  'null': [
    'pintoo ka udhaar kitna hai', 'राम राम', 'ramesh sharma ke pichle mahine ke bill', 'compare sales with last month',
    'delete customer ABC', 'add expense 500', 'rohan ne kal kya kharida', 'pichle hafte rohan ke bill',
    'kal aur aaj ki bikri compare karo',
  ],
  'profile UNKNOWN_1': [
    'customer pintoo ki jankari',
  ],
  'profile EMPLOYEE_1': [
    'सुनीता को कितनी सैलरी देनी है',
  ],
  'offers': [
    'कौन से ऑफर चल रहे हैं', 'koi offer hai kya',
  ],
  'purchases': [
    'purchase orders',
  ],
  'backups': [
    'last backup kab hua',
  ],
  '~hello': [
    'hello', 'नमस्ते', 'namaste ji kaise ho', 'hi how are you',
    'hello sir', 'नमस्कार', 'good morning',
  ],
  '~thanks': [
    'thank you', 'धन्यवाद', 'shukriya bhai', 'that\'s all thank you',
  ],
  '~stop': [
    'bas', 'बस ठीक है', 'band karo', 'stop',
    'ruko', 'theek hai bye', 'रहने दो', 'ठीक है धन्यवाद बंद करो',
    'nahi bas',
  ],
  '~repeat': [
    'phir se bolo', 'फिर से बताओ', 'repeat please', 'ek baar phir se batao',
    'दोबारा बोलो', 'kya bola phir se bolna', 'फिर से बोलिए',
  ],
  '~help': [
    'help', 'madad chahiye', 'aap kya kar sakte ho', 'तुम क्या क्या बता सकते हो',
    'what can you do', 'aap kaun ho',
  ],
  'report this_month': [
    'is mahine ki total sale', 'इस महीने कितनी बिक्री हुई', 'show me this month\'s sales report',
  ],
  'report this_week': [
    'is hafte kitna business hua',
  ],
  'stock ITEM_1': [
    'blue cotton kurta kitna bacha hai',
  ],
  'stock UNKNOWN_1': [
    'ब्लू कॉटन कुर्ता का रेट क्या है',
  ],
  'profile SUPPLIER_1': [
    'sharma traders ka kitna baki hai',
  ],
  'customers inactive': [
    'purane customer dikhao',
  ],
}))('%s', (want, said) => { expect(said.map(q => [q, understood(q)])).toEqual(said.map(q => [q, want])) })

test('a name that sounds like a common word stays a name, and a person who is not on record is not answered with everybody', () => {
  for (const name of ['Khan', 'Yash', 'Bhola', 'Uday', 'Karan', 'करण', 'Munaf']) expect(mask(`${name} ka hisaab`, []).words[0]).toBe('UNKNOWN_1')
  expect(understood('Rehan ka udhaar')).toBe('null'); expect(understood('kisko batao Rehan')).toBe('null') // close to Rohan: the AI or the person decides
})

test('talk between people in the shop is not taken for a question', () => {
  const asides = ['हाँ यार वो बताना', 'haan yaar woh batana', 'what do you want to know', 'ठीक है', 'हाँ हाँ', 'हेलो हाँ बोलो भाई', 'भाई एक चाय ले आओ', 'आज मौसम कितना अच्छा है', 'kal main ghar gaya tha', 'अरे सुनो यहाँ आओ', 'paani dena zara',
    'वो कस्टमर को ठंडा पानी पिला दो जल्दी', 'aap baithiye main abhi aata hoon', 'no no leave it', 'खाना खाया क्या', 'पाँच मिनट रुको मैं आ रहा हूँ', 'come here please', 'लाल वाला दिखाओ इनको', 'bhaiya thoda kam karo na', 'दो सौ रुपये दे दो', 'क्या चाहिए आपको']
  expect(asides.filter(q => !aside(mask(q, E), { kind: 'customer', id: 6 }))).toEqual([])
  const questions = ['aaj kya hua', 'aaj ki bikri', 'rohan', 'Rehan ka udhaar', 'pintoo ka udhaar kitna hai', 'phir se bolo', 'bas', 'kis kis se paise lene hain', 'uska hisaab batao', 'compare sales with last month', 'who owes me money', 'show my stock', 'टुडे सेल्स शो मी', 'हाउ मच प्रॉफिट टुडे', 'शो मी ऑल कस्टमर्स', 'व्हिच आइटम्स आर लो इन स्टॉक', 'kisne paise diye', 'रोहन को कॉल करना है', 'sabse zyada udhaar kiska', 'गुड मॉर्निंग', 'pichle mahine ka hisaab compare karo']
  expect(questions.filter(q => aside(mask(q, E)))).toEqual([])
})

test('English spoken to a phone that writes Hindi letters is understood, and answered in English', () => {
  const said: [string, string][] = [['टुडे सेल्स शो मी', 'today'], ['हाउ मच प्रॉफिट टुडे', 'report profit'], ['हू ओव्स मी मनी', 'customers due'], ['व्हाट आर माय एक्सपेंसेस दिस मंथ', 'expenses this_month'], ['टॉप सेलिंग प्रोडक्ट्स', 'report top_items'], ['लास्ट मंथ सेल्स', 'report last_month'], ['व्हिच आइटम्स आर लो इन स्टॉक', 'stock low'], ['शो मी यस्टरडे बिल्स', 'bills yesterday'], ['व्हाट कैन यू डू', '~help']]
  expect(said.map(([q]) => [q, understood(q)])).toEqual(said)
  expect(['टुडे सेल्स शो मी', 'हाउ मच प्रॉफिट टुडे', 'आज की सेल'].map(q => mask(q, E).lang)).toEqual(['en', 'en', 'hi'])
})

// An order never becomes work by itself: this only checks what the draft would say.
const order = (q: string) => {
  const m = mask(q, E), focus = { kind: 'customer' as const, id: 6 }, c = command(m, q, focus)
  if (!c) return null
  const { id: _, on: _on, lang: _lang, ...d } = draft(c, m, q, { get: async () => ({}), tz: 'Asia/Kolkata', lang: 'hi', entities: E, picks: {}, labels: m.labels, focus })
  return JSON.parse(JSON.stringify(d))
}
test.each<[string, object | null]>([
  ['एबीसी को एक मैसेज डालो व्हाट्सएप पे कि एबीसी आप मेरा उधार चुका दो', { do: 'whatsapp', who: 6, reminder: true, offer: false }],
  ['Rohan ko WhatsApp pe message daalo ki Rohan aap mera udhaar chuka do', { do: 'whatsapp', who: 3, reminder: true, offer: false }],
  ['Rohan ko message bhejo ki dukaan kal band rahegi', { do: 'whatsapp', who: 3, reminder: false, text: 'dukaan kal band rahegi', offer: false }],
  ['Rohan ko Diwali ki badhai ka message bhejo', { do: 'whatsapp', who: 3, reminder: false, offer: false }], ['उसको मैसेज भेज दो', { do: 'whatsapp', who: 6, reminder: false, offer: false }],
  ['रोहन को बोलो कि चाय ले आए', { do: 'whatsapp', who: 3, reminder: false, text: 'चाय ले आए', offer: true }], // perhaps said to somebody in the shop
  ['Rohan ko message mat bhejo', null], ['Rohan ko kitne message bheje', null], ['whatsapp messages', null],
  ['Rohan ne 500 diye', { do: 'payment', who: 3, paise: 50000, mode: 'cash' }], ['रोहन से 1,500 रुपये मिले यूपीआई से', { do: 'payment', who: 3, paise: 150000, mode: 'upi' }], ['रोहन ने पाँच सौ रुपये दिए', { do: 'payment', who: 3, paise: 50000, mode: 'cash' }],
  ['Rohan ko 500 diye', null], ['Rohan ne kitne diye', null], ['Rohan ne 2 din pehle paise diye', null],
  ['चाय का 200 खर्च लिखो', { do: 'expense', paise: 20000, mode: 'cash', title: 'चाय' }], ['is mahine 500 se zyada kharcha', null],
  ['नया ग्राहक जोड़ो सुरेश नंबर 98123 45678', { do: 'customer', name: 'सुरेश', mobile: '9812345678' }], ['naye customer dikhao', null],
  ['Blue Cotton Kurta ke 10 piece stock mein jodo', { do: 'stock', who: 4, qty: 10 }], ['Blue Cotton Kurta ke 5 piece kam kar do', { do: 'stock', who: 4, qty: -5 }], ['Blue Cotton Kurta ka stock', null],
])('order: %s', (q, want) => { expect(order(q)).toEqual(want) })

test('amounts are read as people say them, and a number that is not certain is asked for', () => {
  expect(['1,500', '2.5 हज़ार', 'डेढ़ सौ', 'do hazaar paanch sau', 'ढाई हज़ार', 'साढ़े तीन सौ', 'ek kharcha 200', '५००', 'सत्रह सौ', '500 aur 600', 'kuch nahi'].map(numberIn)).toEqual([1500, 2500, 150, 2500, 2500, 350, 200, 500, null, null, null])
})
test('only a clear answer counts as yes', () => {
  const says = (want: string | null, l: string[]) => expect(l.map(q => [q, decision(mask(q, E), q)])).toEqual(l.map(q => [q, want]))
  says('yes', ['haan', 'हाँ भेज दो', 'kar do', 'ठीक है', 'haan ji likh do', 'yes please', 'ok send it', 'हाँ कर दीजिए'])
  says('no', ['nahi', 'नहीं रहने दो', 'mat bhejo', 'मत भेजो', 'cancel', 'no', 'ruko']); says(null, ['haan yaar kal aana', 'nahi 600', 'aaj ki bikri', 'Rohan', 'haan bolo'])
})
