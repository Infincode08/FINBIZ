import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import { randomUUID } from 'node:crypto'
import knexLib from 'knex'
import knexfile from '../knexfile'
import { config } from '../src/config'
import { mask, similar, type Entity } from '../src/ai/mask'
import { quick } from '../src/ai/quick'
import { dates } from '../src/ai/tools'
import { api, auth, clearLimits, closeDb, newShop, resetDb, setExpiry, type Shop } from './helpers'

const E: Entity[] = [
  { kind: 'customer', id: 1, name: 'Ramesh Sharma', mobile: '9876543210' }, { kind: 'customer', id: 2, name: 'Rajkumar Gupta', mobile: '9811111111' }, { kind: 'customer', id: 3, name: 'Rohan' },
  { kind: 'item', id: 4, name: 'Blue Cotton Kurta' }, { kind: 'supplier', id: 5, name: 'Sharma Traders' }, { kind: 'customer', id: 6, name: 'ABC' }, { kind: 'employee', id: 7, name: 'Sunita' },
]
const steps = (q: string, focus?: { kind: 'customer'; id: number }) => quick(mask(q, E), focus)?.map(s => [s.tool, s.who ?? s.filter ?? s.period ?? ''].join(' ').trim()).join(', ') ?? null

describe('masking', () => {
  test('names, mobiles and unknown words never leave: only dictionary words, dates and short numbers', () => {
    const m = mask('Ramesh Sharma, 98765 43210, Aadhaar 1234 5678 9012, Zubeida ka udhaar 500 since 2026-12-01', E)
    expect(m.text).toBe('CUSTOMER_1 PHONE_1 UNKNOWN_1 PHONE_2 UNKNOWN_2 of udhaar 500 because 2026-12-01')
    expect(m.labels.PHONE_1.found.map(e => e.id)).toEqual([1]); expect(m.labels.UNKNOWN_2.raw).toBe('Zubeida')
    expect(mask('email me at zubeida.khan@example.com or +91-98765-43210', E).text).not.toMatch(/zubeida|khan|example|\d{4}/i)
  })
  test('the same name matches across scripts and spellings; part of a name keeps every match', () => {
    for (const q of ['राजकुमार गुप्ता का हिसाब', 'Raajkumar Gupta ka hisab', 'raj kumar', 'rajkumar']) expect([q, mask(q, E).labels.CUSTOMER_1?.found[0].id ?? null]).toEqual([q, q === 'raj kumar' ? null : 2])
    expect(mask('शर्मा जी', E).labels.NAME_1.found.map(e => e.id)).toEqual([1, 5])
    expect(mask('Rehan', E).text).toBe('UNKNOWN_1'); expect(similar('Rehan', E).map(e => e.name)).toEqual(['Rohan']) // offered, never assumed
    expect(mask('Ramesh Patel ka udhaar', E).text).toBe('UNKNOWN_1 of udhaar') // not Ramesh Sharma
  })
  test('letters spoken in Hindi find a name made of letters, and nothing else changes', () => {
    for (const q of ['मेरे कस्टमर एबीसी का हिसाब दिखाओ', 'ए बी सी का हिसाब', 'एबीसी के बिल']) expect([q, mask(q, E).labels.CUSTOMER_1?.found[0].id]).toEqual([q, 6])
    expect(mask('आज के बिल', E).labels).toEqual({}); expect(mask('एसटी', E).words).toEqual(['UNKNOWN_1'])
  })
  test('replies follow the language of the question', () => {
    expect(['show today sales', 'aaj ki bikri dikhao', 'आज की बिक्री दिखाओ', 'ABC'].map(q => mask(q, E).lang)).toEqual(['en', 'hinglish', 'hi', null])
  })
})

describe('everyday questions need no AI, in three languages', () => {
  test.each<[string, string | null]>([
    ["What are today's sales?", 'today'], ['aaj ki sale kitni hui', 'today'], ['आज की बिक्री कितनी है?', 'today'], ['aaj kitna dhandha hua', 'today'],
    ['sales this month', 'report this_month'], ['pichle mahine ki bikri', 'report last_month'], ['पिछले हफ्ते की बिक्री बताओ', 'report last_week'], ['kal ki sale batao', 'report yesterday'], ['is hafte ki bikri', 'report this_week'],
    ['profit today', 'report profit'], ['is mahine ka munafa', 'report profit'], ['मुनाफा कितना हुआ', 'report profit'],
    ['ABC customer details', 'profile CUSTOMER_1'], ['yeh mera customer ABC hai, iska pura hisaab dikhao', 'profile CUSTOMER_1'], ['रमेश शर्मा का उधार कितना है', 'profile CUSTOMER_1'], ['98765 43210 ka hisaab', 'profile PHONE_1'],
    ['blue cotton kurta ka stock', 'stock ITEM_1'], ['ब्लू कॉटन कुर्ता कितने बचे हैं', 'stock UNKNOWN_1'], ['blue cotton kurta price', 'stock ITEM_1'],
    ['sunita ki salary', 'profile EMPLOYEE_1'], ['sharma traders ko kitna dena hai', 'profile SUPPLIER_1'],
    ['low stock', 'stock low'], ['kam stock wale item', 'stock low'], ['कम स्टॉक दिखाओ', 'stock low'], ['out of stock items', 'stock out'], ['kaunsa maal khatam hai', 'stock out'],
    ['who owes me money', 'customers due'], ['kiska udhaar baki hai', 'customers due'], ['किसका उधार बाकी है', 'customers due'], ['overdue udhaar', 'customers overdue'],
    ['expenses this month', 'expenses this_month'], ['aaj ka kharcha', 'expenses today'], ['इस महीने का खर्चा', 'expenses this_month'],
    ['top selling products this month', 'report top_items'], ['sabse zyada bikne wala item', 'report top_items'], ['इस महीने सबसे ज़्यादा बिकने वाले प्रोडक्ट', 'report top_items'], ["yesterday's bills", 'bills yesterday'], ['aaj ke bill', 'bills today'],
    ['offers', 'offers'], ['staff list', 'employees'], ['supplier ko kitna dena hai', 'suppliers'], ['last backup', 'backups'], ['aaj ke token', null], ['whatsapp messages', 'whatsapp'],
    // anything with an extra meaningful word is left to the AI
    ['ramesh sharma ke pichle mahine ke bill', null], ['customers who did not pay', 'customers due'], ['compare sales with last month', null], ['ABC aur rohan ka udhaar', null], ['delete customer ABC', null], ['add expense 500', null],
  ])('%s', (q, want) => { expect(steps(q)).toBe(want) })
  test('an English product name in Hindi script is offered as a match', () => { expect(similar('ब्लू कॉटन कुर्ता', E).map(e => e.name)).toEqual(['Blue Cotton Kurta']) })
  test('"his" means the person of the last answer', () => { expect(steps('uska udhaar kitna hai', { kind: 'customer', id: 6 })).toBe('profile LAST'); expect(steps('uska udhaar kitna hai')).toBe('customers due') })
  test('periods are calendar dates of the shop', () => {
    const d = (period: any, o = {}) => { const r = dates({ period, from: null, to: null, ...o }, '2026-12-27'); return `${r.from} ${r.to}` } // a Sunday
    expect(d('this_week')).toBe('2026-12-21 2026-12-27'); expect(d('last_week')).toBe('2026-12-14 2026-12-20'); expect(d('last_month')).toBe('2026-11-01 2026-11-30'); expect(d('last_7_days')).toBe('2026-12-21 2026-12-27')
    expect(d('dates', { from: '2026-12-10', to: '2026-12-01' })).toBe('2026-12-01 2026-12-10'); expect(d('dates')).toBe('2026-12-27 2026-12-27'); expect(d(null, { from: '2026-12-05' })).toBe('2026-12-05 2026-12-27')
  })
})

describe('POST /ai/ask', () => {
  let S: Shop, H: { Authorization: string }
  const sent: { url: string; body: string }[] = []
  let reply: (url: string, model: string) => { status?: number; plan?: unknown; text?: string }
  const realFetch = globalThis.fetch
  const ask = (question: string, extra: object = {}, h = H) => api().post('/api/ai/ask').set(h).send({ question, ...extra })
  const step = (o: object) => ({ plan: { steps: [{ tool: 'today', who: null, filter: null, period: null, from: null, to: null, ...o }] } })

  beforeAll(async () => {
    await resetDb(); S = await newShop({ name: 'Ask Shop' }); H = auth(S.token)
    vi.stubGlobal('fetch', async (url: string, init: any) => {
      if (String(url).startsWith('http://127.0.0.1')) return realFetch(url, init)
      const body = JSON.parse(init.body); sent.push({ url, body: init.body })
      const r = reply(url, body.model ?? url), text = r.text ?? JSON.stringify(r.plan)
      return new Response(JSON.stringify(url.includes('groq') ? { choices: [{ message: { content: text } }] } : { candidates: [{ content: { parts: [{ text }] } }] }), { status: r.status ?? 200 })
    })
    const cust = async (name: string, mobile: string) => (await api().post('/api/customers').set(H).send({ name, mobile }).expect(201)).body.customer.id
    const abc = await cust('Zubeida Khan', '9876543210'); await cust('Ramesh Sharma', '9811111111'); await cust('Ramesh Gupta', '9822222222')
    const it = (await api().post('/api/items').set(H).send({ name: 'Blue Kurta', category: 'Kurta', pricePaise: 100000, costPaise: 60000, initialStock: 10, lowStockAt: 2 }).expect(201)).body.item
    await api().post('/api/bills').set(H).send({ idempotencyKey: randomUUID(), payMode: 'cash', amountPaidPaise: 0, customerId: abc, lines: [{ itemId: it.id, qty: 2 }] }).expect(201)
  })
  beforeEach(async () => { await clearLimits(); sent.length = 0; Object.assign(config.ai, { groqKey: 'g', geminiKey: 'm', textProvider: 'groq', voiceProvider: 'gemini', textDaily: 20, voiceDaily: 25, hearShopDaily: 8, hearDaily: 90, groqDaily: 90, geminiDaily: 450 }); reply = () => step({}) })
  afterAll(async () => { vi.unstubAllGlobals(); Object.assign(config.ai, { groqKey: undefined, geminiKey: undefined }); await closeDb() })

  test('a customer question answers from the database, without an AI call', async () => {
    const r = (await ask('zubeida khan ka pura hisaab dikhao').expect(200)).body
    expect(r.text).toBe('Zubeida Khan ne 1 baar mein ₹2,000 ki kharidari ki hai. Udhaar ₹2,000 hai.')
    expect(r.cards[0]).toMatchObject({ title: 'Customer', name: 'Zubeida Khan' }); expect(r.focus.kind).toBe('customer'); expect(r.left).toBe(20); expect(sent).toHaveLength(0)
    expect((await ask('uska udhaar', { focus: r.focus }).expect(200)).body.cards[0].name).toBe('Zubeida Khan')
  })
  test('what a provider receives holds no name, mobile or record', async () => {
    reply = () => step({ tool: 'bills', who: 'CUSTOMER_1', period: 'this_month' })
    const r = (await ask('Zubeida Khan 9876543210 ke is mahine ke bill, Pintu ke saath compare').expect(200)).body
    expect(r.text).toContain('Zubeida Khan: is mahine 1 bill, ₹2,000'); expect(sent).toHaveLength(1)
    expect(sent[0].body).not.toMatch(/zubeida|khan|987654|pintu|kurta|₹/i); expect(sent[0].body).toContain('CUSTOMER_1 PHONE_1'); expect(r.left).toBe(19)
  })
  test('several matches: the person picks, and picking costs no second AI call', async () => {
    const r = (await ask('ramesh ka udhaar').expect(200)).body
    expect(r.choice.options.map((o: any) => [o.name, o.hint])).toEqual([['Ramesh Sharma', '••1111'], ['Ramesh Gupta', '••2222']])
    const p = (await ask('ramesh ka udhaar', { plan: r.plan, picks: { [r.choice.label]: r.choice.options[1].id } }).expect(200)).body
    expect(p.cards[0].name).toBe('Ramesh Gupta'); expect(sent).toHaveLength(0)
    expect((await ask('customer Zubela Khaan details').expect(200)).body.choice.options[0].name).toBe('Zubeida Khan') // spelled differently: asks, never assumes
    expect((await ask('customer Pintoo details').expect(200)).body.text).toContain('could not find "Pintoo"')
  })
  test.each(['report', 'customers', 'bills', 'stock', 'expenses', 'purchases', 'suppliers', 'offers', 'employees', 'whatsapp', 'tokens', 'qr', 'backups', 'today'])('tool %s works on a small shop, in every language', async tool => {
    for (const q of ['compare', 'compare karo mahina', 'तुलना']) {
      reply = () => step({ tool }); const r = (await ask(`${q} ${tool.length} between`).expect(200)).body
      expect(r.text.length).toBeGreaterThan(5); expect(r.text).not.toMatch(/undefined|NaN|null/); expect(r.cards).toHaveLength(1)
    }
  })
  test('report and list filters read real figures', async () => {
    const say = async (o: object) => { reply = () => step(o); const r = await ask(`compare ${sent.length + 100} ${Math.floor(Math.random() * 1e5)}`).expect(200); return r.body.text }
    expect(await say({ tool: 'report', filter: 'compare', period: 'today' })).toContain('Sales today: ₹2,000')
    expect(await say({ tool: 'report', filter: 'top_items', period: 'today' })).toBe('Best seller today: Blue Kurta, 2 sold.')
    expect(await say({ tool: 'report', filter: 'profit', period: 'today' })).toBe('Net profit today: ₹800, after ₹0 expenses.')
    expect(await say({ tool: 'bills', filter: 'unpaid' })).toBe('1 unpaid bills, ₹2,000.')
    expect(await say({ tool: 'bill', who: '1' })).toMatch(/^Bill .*0001: ₹2,000, ₹2,000 due\.$/)
    expect(await say({ tool: 'customers', filter: 'due' })).toBe('1 customer owes ₹2,000.')
    expect(await say({ tool: 'profile', who: 'CUSTOMER_9' })).toBe('Please say the name too.') // a label the AI made up
    reply = () => step({ tool: 'stock', who: 'CATEGORY_1', filter: 'all' }); expect((await ask('kurta stock compare').expect(200)).body.text).toMatch(/8 piece/)
  })
  test('a failing model falls back to the next, then to the other provider; nobody left gives the question back', async () => {
    reply = url => url.includes('groq') ? { status: 429 } : step({}); await ask('compare 1').expect(200)
    expect(sent.map(s => (s.url.includes('groq') ? 'groq' : 'gemini'))).toEqual(['groq', 'groq', 'gemini'])
    reply = () => ({ text: '{"steps":[{"tool":"drop_table"}]}' }); const r = await ask('compare 2').expect(503); expect(r.body.code).toBe('AI_BUSY')
    expect((await api().get('/api/ai/status').set(H).expect(200)).body).toEqual({ on: true, left: 19, daily: 20, voiceLeft: 25, hear: true })
  })
  test('the daily limit of the shop and of each model holds; quick questions still work; a repeat is free', async () => {
    config.ai.textDaily = 1; await ask('compare 3').expect(200); await ask('compare 3').expect(200); expect(sent).toHaveLength(1)
    expect((await ask('compare 4').expect(429)).body.code).toBe('AI_LIMIT'); await ask('aaj ki sale').expect(200)
    config.ai.textDaily = 20; config.ai.groqDaily = 0; config.ai.geminiDaily = 0; await ask('compare 5').expect(503); expect(sent).toHaveLength(1)
  })
  test('voice uses its own provider and its own daily count, and never answers Hindi in English letters', async () => {
    const r = (await ask('compare 6 mahina', { mode: 'voice' }).expect(200)).body
    expect(sent.map(s => s.url.includes('googleapis'))).toEqual([true]); expect(r.left).toBe(24); expect(r.lang).toBe('hi')
    const st = (await api().get('/api/ai/status').set(H).expect(200)).body; expect([st.left, st.voiceLeft]).toEqual([20, 24])
    expect((await ask('zubeida khan ka hisaab', { mode: 'voice' }).expect(200)).body.text).toContain('की ख़रीदारी')
    config.ai.voiceDaily = 1; expect((await ask('compare 7', { mode: 'voice' }).expect(429)).body.code).toBe('AI_LIMIT'); await ask('compare 7').expect(200)
  })
  test('voice: the best of what the phone may have heard is answered, and small talk needs no AI', async () => {
    const say = async (question: string, alternatives: string[] = []) => (await ask(question, { mode: 'voice', alternatives }).expect(200)).body
    expect(await say('Kis Kis Se udhari leni hai udhari')).toMatchObject({ lang: 'hi', text: '1 ग्राहक पर ₹2,000 उधार है। Zubeida Khan ₹2,000।' })
    const r = await say('जुबेर का कान', ['जुबेदा खान का हिसाब', 'जुबैदा का']); expect([r.heard, r.cards[0].name]).toEqual(['जुबेदा खान का हिसाब', 'Zubeida Khan'])
    expect((await say('नमस्ते')).chat).toBe('hello'); expect((await say('bas theek hai')).chat).toBe('stop'); expect(await say('हाँ यार वो बताना')).toMatchObject({ chat: 'aside', text: '', left: 25 }); expect(sent).toHaveLength(0)
    reply = () => ({ plan: { steps: [] } }); expect((await say('compare 8 दुकान')).text).toContain('समझ नहीं पाया')
  })
  test('listen again: the recording goes to Groq only, is counted, and is given back when it fails', async () => {
    const stub = globalThis.fetch, got: { url: string; form: FormData }[] = []
    let answer = () => new Response(JSON.stringify({ text: ' आज की बिक्री ' }))
    vi.stubGlobal('fetch', async (url: string, init: any) => { got.push({ url, form: init.body }); return answer() })
    const hear = (type = 'audio/webm;codecs=opus', body = Buffer.from('sound'), h = H) => api().post('/api/ai/hear?lang=hi').set(h).set('Content-Type', type).send(body)
    expect((await hear().expect(200)).body).toEqual({ text: 'आज की बिक्री' })
    expect(got.map(g => g.url)).toEqual(['https://api.groq.com/openai/v1/audio/transcriptions']); expect(got[0].form.get('language')).toBe('hi'); expect((got[0].form.get('file') as File).name).toBe('question.webm')
    await hear('text/plain').expect(400); await hear('audio/webm', Buffer.alloc(1100000)).expect(413); expect(got).toHaveLength(1)
    config.ai.hearShopDaily = 2; answer = () => new Response('', { status: 500 }); await hear().expect(503) // given back
    answer = () => new Response(JSON.stringify({ text: '' })); expect((await hear().expect(422)).body.code).toBe('NO_SPEECH')
    expect((await hear().expect(429)).body.code).toBe('AI_LIMIT'); await api().post('/api/ai/hear').set('Content-Type', 'audio/webm').send(Buffer.from('x')).expect(401)
    config.ai.groqKey = undefined; await hear().expect(503); vi.stubGlobal('fetch', stub)
  })
  test('deleting is never done, whatever the AI plans', async () => {
    reply = () => ({ plan: { steps: [], act: 'delete', act_who: 'CUSTOMER_1', say: 'Open the customer and delete it there.' } })
    expect((await ask('delete customer Zubeida Khan').expect(200)).body).toMatchObject({ text: 'Open the customer and delete it there.', cards: [] })
  })
  describe('work for the owner', () => {
    const say = async (q: string, o: object = {}) => (await ask(q, { mode: 'voice', ...o }).expect(200)).body
    const balance = async () => { const l = (await api().get('/api/customers?q=Zubeida').set(H).expect(200)).body.customers; return l[0].balance }
    test('"message her to pay" writes a reminder and opens WhatsApp, instead of repeating the udhaar', async () => {
      const due = await say('जुबेदा खान का कितना उधार है'); expect(due.text).toBe('Zubeida Khan पर ₹2,000 उधार है।\nWhatsApp पर याद दिला दूँ?'); expect(due.draft).toMatchObject({ do: 'whatsapp', offer: true })
      for (const r of [await say('जुबेदा खान को एक मैसेज डालो व्हाट्सएप पे कि आप मेरा उधार चुका दो'), await say('हाँ', { draft: due.draft, focus: due.focus })]) {
        expect(r.text).toContain('WhatsApp खोल रहा हूँ'); expect(r.draft).toBe(null); expect(r.open).toMatch(/^https:\/\/wa\.me\/919876543210\?text=/); expect(decodeURIComponent(r.open)).toContain('₹2,000 उधार बाकी है'); expect(decodeURIComponent(r.open)).toContain('Ask Shop')
      }
      expect((await say('नहीं', { draft: due.draft })).text).toContain('नहीं किया'); expect(sent).toHaveLength(0)
      expect((await say('जुबेदा खान को मैसेज भेजो')).text).toContain('क्या लिखूँ'); expect((await ask('ramesh ko message bhejo ki dukaan band hai').expect(200)).body.choice.options).toHaveLength(2)
    })
    test('a payment: nothing is saved before the yes, a correction changes it, and a second yes does not save it twice', async () => {
      const a = await say('Zubeida Khan ne 500 diye'); expect(a).toMatchObject({ ready: true, draft: { do: 'payment', paise: 50000 } }); expect(a.text).toContain('लिख दूँ'); expect(await balance()).toBe(200000)
      const b = await say('nahi 300', { draft: a.draft }); expect(b.draft).toMatchObject({ id: a.draft.id, paise: 30000 })
      await say('हाँ यार वो बताना', { draft: b.draft }); await say('aaj ki bikri', { draft: b.draft }); expect(await balance()).toBe(200000)
      const c = await say('haan likh do', { draft: b.draft }); expect(c.text).toContain('₹1,700 बाकी है'); expect(c.draft ?? null).toBe(null)
      expect((await ask('x', { decide: 'yes', draft: b.draft }).expect(200)).body.text).toContain('पहले ही हो चुका'); expect(await balance()).toBe(170000)
      const d = await say('Zubeida Khan ne paise diye', { mode: 'text', plan: { steps: [], act: { do: 'payment', who: 'CUSTOMER_1' } } }); expect(d.ready).toBe(false); expect(d.text).toContain('kitne rupaye')
      expect((await say('200', { draft: d.draft })).draft).toMatchObject({ paise: 20000 })
    })
    test('an expense, a new customer and stock; what the app refuses is told, and can be tried again', async () => {
      const yes = async (q: string) => { const r = await say(q); expect(r.ready).toBe(true); return say('haan', { draft: r.draft }) }
      await yes('चाय का 200 खर्च लिखो'); expect((await api().get('/api/expenses').set(H).expect(200)).body.entries[0]).toMatchObject({ title: 'चाय', amount: 20000 })
      const n = await say('naya customer jodo'); expect(n.text).toContain('नाम'); const o = await say('Suresh Patel', { draft: n.draft }); expect(o.text).toContain('मोबाइल'); const q = await say('98123 45678', { draft: o.draft }); expect(q.ready).toBe(true); await say('haan', { draft: q.draft })
      expect((await api().get('/api/customers?q=Suresh').set(H).expect(200)).body.customers[0]).toMatchObject({ name: 'Suresh Patel', mobile: '9812345678' })
      expect((await yes('Blue Kurta ke 10 piece stock mein jodo')).text).toContain('18'); const r = await yes('Blue Kurta ke 90 piece kam kar do'); expect(r.text).toContain('नहीं हो पाया'); expect(r.draft.qty).toBe(-90)
      expect((await say('nahi 10', { draft: r.draft })).draft.qty).toBe(-10)
    })
    test('another shop\'s customer cannot be reached through a made-up draft', async () => {
      const o = auth((await newShop()).token), id = (await api().get('/api/customers?q=Zubeida').set(H)).body.customers[0].id
      const r = (await ask('haan', { draft: { id: randomUUID(), do: 'payment', who: id, paise: 100 } }, o).expect(200)).body; expect(r.text).toMatch(/ab nahi hai|no longer/); expect(JSON.stringify(r)).not.toContain('Zubeida'); expect(await balance()).toBe(170000)
    })
  })
  test('an order put in unusual words is understood by the AI, and still only drafted', async () => {
    reply = () => ({ plan: { steps: [], act: 'payment', act_who: 'CUSTOMER_1', say: null } })
    const r = (await ask('Zubeida Khan 700 settle').expect(200)).body; expect(r).toMatchObject({ ready: true, draft: { do: 'payment', paise: 70000 } }); expect(sent).toHaveLength(1)
  })
  test('advice comes from what sold and what is left', async () => {
    const r = (await ask('फ्यूचर में स्टॉक बढ़ाना हो तो कौन सा आइटम लूँ, कौन सा सबसे ज़्यादा बिक रहा है और किसमें सबसे ज़्यादा फ़ायदा है', { mode: 'voice' }).expect(200)).body
    expect(r.text).toContain('Blue Kurta सबसे ज़्यादा बिका, 2 पीस, और सबसे ज़्यादा मुनाफ़ा भी इसी से हुआ, ₹800'); expect(r.text).toContain('जल्दी नहीं है')
    await api().post(`/api/items/${(await api().get('/api/items').set(H)).body.items[0].id}/adjust`).set(H).send({ change: -18, note: 'sold out' }).expect(200)
    const s = (await ask('kya mangwana hai').expect(200)).body; expect(s.text).toContain('Pehle Blue Kurta mangwaiye, woh khatam ho gaya hai. Kareeb 2 piece'); expect(s.cards[0].rows[0]).toMatchObject({ title: 'Blue Kurta', text: '+2' }); expect(sent).toHaveLength(0)
  })
  test('talk: the AI answers in its own words, knows what was said before, and still gets no names', async () => {
    reply = () => ({ plan: { steps: [], act: null, say: 'UNKNOWN_1 के लिए डिस्प्ले आगे रखिए।' } })
    const r = (await ask('मेरा बिज़नेस कैसे बढ़ाऊँ पिंटू', { mode: 'voice', before: ['Zubeida Khan ka udhaar', 'uske bill'] }).expect(200)).body; expect(r.text).toBe('पिंटू के लिए डिस्प्ले आगे रखिए।')
    expect(sent[0].body).toContain('Before: CUSTOMER_1 of udhaar'); expect(sent[0].body).not.toMatch(/zubeida|khan|पिंटू/i)
  })
  test('another shop, a switched-off module, an expired shop, a cashier and missing keys', async () => {
    const other = await newShop(), oh = auth(other.token)
    expect((await ask('customer Zubeida Khan details', {}, oh).expect(200)).body.text).toContain('could not find')
    await ask('compare', { plan: [{ tool: 'profile', who: 'CUSTOMER_1' }], picks: { CUSTOMER_1: 'customer:1' } }, oh).expect(200).then(r => expect(JSON.stringify(r.body)).not.toContain('Zubeida'))
    const o = knexLib({ ...knexfile, connection: process.env.MIGRATION_DATABASE_URL })
    await o('shops').where({ id: S.shopId }).update({ modules: JSON.stringify({ expenses: false, team: true }) }); expect((await ask('expenses today').expect(200)).body.text).toBe('This part is switched off for your shop.')
    await o('shops').where({ id: S.shopId }).update({ modules: JSON.stringify({ team: true }) })
    await setExpiry(S.shopId, "now() - interval '1 day'"); await ask('today sales').expect(200); await setExpiry(S.shopId, "now() + interval '9 days'")
    await o('shop_members').where({ shop_id: S.shopId }).update({ role: 'cashier' }); await ask('today sales').expect(403); await api().get('/api/ai/status').set(H).expect(403)
    await o('shop_members').where({ shop_id: S.shopId }).update({ role: 'owner' }); await o.destroy()
    Object.assign(config.ai, { groqKey: undefined, geminiKey: undefined }); expect((await api().get('/api/ai/status').set(H).expect(200)).body.on).toBe(false); await ask('today sales').expect(503)
  })
})
