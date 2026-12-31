// What a draft would do, shown before anything is saved.
import { rs } from '../../bill'
import { localDate } from '../../util'
import { manualLink } from '../../whatsapp'
import { type Lang } from '../mask'
import { type Card, type Ctx, day, owedSalary, tri } from '../tools'
import { type Draft } from './draft'

export type Send = (path: string, body: object, method?: string) => Promise<any>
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
export const billOf = (d: Draft, l: Lang) => ({
  idempotencyKey: d.id,
  lines: d.lines!.map(y => (y.id ? { itemId: y.id, qty: y.qty } : { name: LINE(l), pricePaise: y.paise, qty: 1 })),
  payMode: d.mode ?? 'cash',
  ...(d.udhaar && { amountPaidPaise: 0 }),
  ...(d.who && { customerId: d.who }),
})
