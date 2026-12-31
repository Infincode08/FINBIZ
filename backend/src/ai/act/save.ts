// Saves a confirmed draft through the normal routes.
import { rs } from '../../bill'
import { localDate } from '../../util'
import { type Lang } from '../mask'
import { type Ctx, tri } from '../tools'
import { type Draft } from './draft'
import { billOf, type Send } from './propose'
import { west } from './words'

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
