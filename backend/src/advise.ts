// The business assistant's answers: why sales fell, why expenses rose, what to improve, how to earn more, what to do first.
// The app works every answer out from the shop's own records and writes it in fixed sentences. Pure, so the demo says the same.
export type Lang = 'en' | 'hi' | 'hinglish'
export type AdviceFacts = {
  now: { sales: number; bills: number; expenses: number; revenue: number; profit: number }
  then: { sales: number; bills: number; expenses: number; revenue: number; profit: number } // this month so far, the same days last month
  categories: { name: string; now: number; then: number }[]
  heads: { name: string; now: number; then: number }[]
  belowCost: { count: number; loss: number }
  dead: { count: number; stuck: number }
  slow: { count: number; stuck: number }
  overdue: { customers: number; amount: number }
  noCost: { count: number; sales: number }
  running: { count: number; name: string; monthly: number } // good sellers about to run out, and what they earn in a month
}
export type Advice = { id: string; rupees: number; title: string; text: string; action: { label: string; to: string } }
export type Topic = 'why_sales' | 'why_costs' | 'improve' | 'profit' | 'focus'
export const QUESTIONS: [Topic, string][] = [
  ['why_sales', 'Why did sales change?'],
  ['why_costs', 'Why are expenses rising?'],
  ['improve', 'What needs improvement?'],
  ['profit', 'How can I earn more profit?'],
  ['focus', 'What should I focus on?'],
]

const money = (p: number) => '₹' + new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Math.round(Math.abs(p) / 100))
const many = (n: number) => (n === 1 ? '1 product' : `${n} products`)
const tri = (l: Lang, en: string, hi: string, hing: string) => (l === 'hi' ? hi : l === 'hinglish' ? hing : en)

/** Everything worth doing, the biggest amount of money first. */
export function advise(f: AdviceFacts, l: Lang): Advice[] {
  const out: Advice[] = [],
    add = (ok: boolean, a: () => Advice) => {
      if (ok) out.push(a())
    }
  const A = (
    id: string,
    rupees: number,
    title: [string, string, string],
    text: [string, string, string],
    label: string,
    to: string,
  ): Advice => ({ id, rupees, title: tri(l, ...title), text: tri(l, ...text), action: { label, to } })
  add(f.belowCost.loss > 0, () =>
    A(
      'below_cost',
      f.belowCost.loss,
      ['Stop selling below cost', 'लागत से कम पर बेचना रोकें', 'Laagat se kam par bechna rokein'],
      [
        `${many(f.belowCost.count)} sold below cost in the last 30 days, losing ${money(f.belowCost.loss)}. Raise the price.`,
        `पिछले 30 दिनों में ${f.belowCost.count} प्रोडक्ट लागत से कम पर बिके और ${money(f.belowCost.loss)} का घाटा हुआ। इनका भाव बढ़ाइए।`,
        `Pichle 30 din mein ${f.belowCost.count} product laagat se kam par bike, ${money(f.belowCost.loss)} ka ghaata hua. Inka bhav badhaiye.`,
      ],
      'See products',
      '/analysis?tab=products',
    ),
  )
  add(f.overdue.amount > 0, () =>
    A(
      'udhaar',
      f.overdue.amount,
      ['Collect overdue udhaar', 'पुराना उधार वसूलें', 'Purana udhaar vasoolein'],
      [
        `${money(f.overdue.amount)} from ${f.overdue.customers} customers is past its date. Send them reminders.`,
        `${f.overdue.customers} ग्राहकों से ${money(f.overdue.amount)} की तारीख निकल चुकी है। उन्हें याद दिलाइए।`,
        `${f.overdue.customers} customers se ${money(f.overdue.amount)} ki date nikal chuki hai. Unhe yaad dilaiye.`,
      ],
      'See who owes',
      '/customers?filter=due',
    ),
  )
  add(f.dead.stuck > 0, () =>
    A(
      'dead',
      f.dead.stuck,
      ['Clear stock that does not sell', 'न बिकने वाला माल निकालें', 'Na bikne wala maal nikaalein'],
      [
        `${money(f.dead.stuck)} is stuck in ${many(f.dead.count)} that stopped selling. Offer a discount that still covers the cost.`,
        `${f.dead.count} बंद पड़े प्रोडक्ट में ${money(f.dead.stuck)} फँसे हैं। लागत से ऊपर रहते हुए छूट देकर निकालिए।`,
        `${f.dead.count} band pade product mein ${money(f.dead.stuck)} phanse hain. Laagat se upar discount dekar nikaaliye.`,
      ],
      'See clearance ideas',
      '/analysis?tab=products',
    ),
  )
  add(f.slow.stuck > 0, () =>
    A(
      'slow',
      Math.round(f.slow.stuck / 2),
      ['Buy less of slow products', 'धीमे माल की खरीद घटाएँ', 'Dheeme maal ki khareed ghatayein'],
      [
        `More than three months of stock is lying in ${many(f.slow.count)}, worth ${money(f.slow.stuck)}. Do not reorder yet.`,
        `${f.slow.count} प्रोडक्ट का तीन महीने से ज़्यादा का स्टॉक पड़ा है, ${money(f.slow.stuck)} का। अभी और न मँगवाएँ।`,
        `${f.slow.count} product ka teen mahine se zyada stock pada hai, ${money(f.slow.stuck)} ka. Abhi aur na mangwayein.`,
      ],
      'See slow products',
      '/analysis?tab=products',
    ),
  )
  add(f.running.count > 0, () =>
    A(
      'reorder',
      f.running.monthly,
      ['Reorder your good sellers', 'बिकने वाला माल फिर मँगवाएँ', 'Bikne wala maal phir mangwayein'],
      [
        `${f.running.name} and ${f.running.count - 1} others run out within 15 days. Together they earn about ${money(f.running.monthly)} a month.`
          .replace(' and 0 others run out', ' runs out')
          .replace('Together they earn', f.running.count > 1 ? 'Together they earn' : 'It earns'),
        `${f.running.name} समेत ${f.running.count} प्रोडक्ट 15 दिन में ख़त्म होंगे। ये महीने में करीब ${money(f.running.monthly)} कमाते हैं।`,
        `${f.running.name} samet ${f.running.count} product 15 din mein khatam honge. Ye mahine mein kareeb ${money(f.running.monthly)} kamaate hain.`,
      ],
      'Make an order',
      '/purchases',
    ),
  )
  const up = [...f.heads].sort((a, b) => b.now - b.then - (a.now - a.then))[0]
  add(!!up && up.now - up.then > 0 && up.now > up.then * 1.15, () =>
    A(
      'expense_up',
      up.now - up.then,
      [`Look at ${up.name} spending`, `${up.name} का खर्च देखें`, `${up.name} ka kharcha dekhein`],
      [
        `${up.name} is ${money(up.now)} this month against ${money(up.then)} in the same days last month.`,
        `इस महीने ${up.name} पर ${money(up.now)} लगे, पिछले महीने इन्हीं दिनों में ${money(up.then)}।`,
        `Is mahine ${up.name} par ${money(up.now)} lage, pichle mahine inhi dinon mein ${money(up.then)}.`,
      ],
      'See expenses',
      '/expenses',
    ),
  )
  const down = [...f.categories].sort((a, b) => a.now - a.then - (b.now - b.then))[0]
  add(!!down && down.then - down.now > 0, () =>
    A(
      'category_down',
      down.then - down.now,
      [`Bring back ${down.name} sales`, `${down.name} की बिक्री वापस लाएँ`, `${down.name} ki bikri wapas layein`],
      [
        `${down.name} sold ${money(down.then - down.now)} less than in the same days last month. Check its stock, price and display.`,
        `${down.name} की बिक्री पिछले महीने इन्हीं दिनों से ${money(down.then - down.now)} कम है। स्टॉक, भाव और सजावट देखिए।`,
        `${down.name} ki bikri pichle mahine inhi dinon se ${money(down.then - down.now)} kam hai. Stock, bhav aur display dekhiye.`,
      ],
      'See analysis',
      '/analysis',
    ),
  )
  add(f.noCost.count > 0 && f.noCost.sales > 0, () =>
    A(
      'no_cost',
      Math.round(f.noCost.sales / 10),
      ['Add the missing cost prices', 'अधूरे खरीद भाव भरें', 'Adhoore khareed bhav bharein'],
      [
        `Cost price is missing for ${many(f.noCost.count)}, so the profit shown for ${money(f.noCost.sales)} of sales is too high.`,
        `${f.noCost.count} प्रोडक्ट का खरीद भाव नहीं है, इसलिए ${money(f.noCost.sales)} की बिक्री का मुनाफ़ा ज़्यादा दिख रहा है।`,
        `${f.noCost.count} product ka khareed bhav nahi hai, isliye ${money(f.noCost.sales)} ki bikri ka munafa zyada dikh raha hai.`,
      ],
      'Open stock',
      '/stock',
    ),
  )
  return out.sort((a, b) => b.rupees - a.rupees)
}

const WHICH: Record<Topic, string[] | null> = {
  why_sales: ['category_down', 'reorder'],
  why_costs: ['expense_up'],
  improve: ['below_cost', 'udhaar', 'dead', 'slow', 'no_cost', 'expense_up', 'category_down'],
  profit: ['below_cost', 'expense_up', 'dead', 'reorder', 'udhaar'],
  focus: null,
}
/** A direct answer to one question, with the things to do about it (at most three for "what should I focus on"). */
export function answer(f: AdviceFacts, topic: Topic, l: Lang): { say: string; actions: Advice[] } {
  const all = advise(f, l),
    ids = WHICH[topic],
    actions = (ids ? all.filter(a => ids.includes(a.id)) : all).slice(0, 3)
  const d = f.now.sales - f.then.sales,
    e = f.now.expenses - f.then.expenses,
    avg = (x: AdviceFacts['now']) => (x.bills ? x.sales / x.bills : 0)
  let say = ''
  if (topic === 'why_sales') {
    if (!f.then.sales)
      say = tri(
        l,
        'There are no sales in the same days of last month to compare with yet.',
        'तुलना के लिए पिछले महीने के इन दिनों की बिक्री अभी नहीं है।',
        'Compare karne ke liye pichle mahine ke in dinon ki bikri abhi nahi hai.',
      )
    else {
      // Sales are bills times the average bill: whichever moved more is the bigger reason.
      const fromBills = (f.now.bills - f.then.bills) * avg(f.then),
        fromSize = d - fromBills,
        bills = Math.abs(fromBills) >= Math.abs(fromSize)
      const down = d < 0
      // A month typed in by hand has no bills to compare with, so only the difference is said.
      say = !f.then.bills
        ? tri(
            l,
            `Sales are ${money(d)} ${down ? 'lower' : 'higher'} than in the same days last month.`,
            `बिक्री पिछले महीने इन्हीं दिनों से ${money(d)} ${down ? 'कम' : 'ज़्यादा'} है।`,
            `Bikri pichle mahine inhi dinon se ${money(d)} ${down ? 'kam' : 'zyada'} hai.`,
          )
        : tri(
            l,
            `Sales are ${money(d)} ${down ? 'lower' : 'higher'} than in the same days last month. ${bills ? `Mainly the number of bills ${f.now.bills < f.then.bills ? 'fell' : 'rose'}, from ${f.then.bills} to ${f.now.bills}.` : `Mainly the average bill ${avg(f.now) < avg(f.then) ? 'got smaller' : 'got bigger'}, from ${money(avg(f.then))} to ${money(avg(f.now))}.`}`,
            `बिक्री पिछले महीने इन्हीं दिनों से ${money(d)} ${down ? 'कम' : 'ज़्यादा'} है। ${bills ? `मुख्य वजह: बिल ${f.then.bills} से ${f.now.bills} हो गए।` : `मुख्य वजह: औसत बिल ${money(avg(f.then))} से ${money(avg(f.now))} हो गया।`}`,
            `Bikri pichle mahine inhi dinon se ${money(d)} ${down ? 'kam' : 'zyada'} hai. ${bills ? `Mukhya wajah: bill ${f.then.bills} se ${f.now.bills} ho gaye.` : `Mukhya wajah: average bill ${money(avg(f.then))} se ${money(avg(f.now))} ho gaya.`}`,
          )
    }
  } else if (topic === 'why_costs') {
    const top = f.heads
      .map(h => ({ ...h, d: h.now - h.then }))
      .filter(h => h.d > 0)
      .sort((a, b) => b.d - a.d)
      .slice(0, 3)
    say =
      e <= 0
        ? tri(
            l,
            `Expenses have not risen: ${money(f.now.expenses)} this month against ${money(f.then.expenses)} in the same days last month.`,
            `खर्च बढ़ा नहीं है: इस महीने ${money(f.now.expenses)}, पिछले महीने इन्हीं दिनों में ${money(f.then.expenses)}।`,
            `Kharcha badha nahi hai: is mahine ${money(f.now.expenses)}, pichle mahine inhi dinon mein ${money(f.then.expenses)}.`,
          )
        : tri(
            l,
            `Expenses are ${money(e)} higher than in the same days last month. The biggest rises: ${top.map(h => `${h.name} ${money(h.d)}`).join(', ')}.`,
            `खर्च पिछले महीने इन्हीं दिनों से ${money(e)} ज़्यादा है। सबसे ज़्यादा बढ़े: ${top.map(h => `${h.name} ${money(h.d)}`).join(', ')}।`,
            `Kharcha pichle mahine inhi dinon se ${money(e)} zyada hai. Sabse zyada badhe: ${top.map(h => `${h.name} ${money(h.d)}`).join(', ')}.`,
          )
  } else if (!actions.length)
    say = tri(
      l,
      'Nothing stands out right now. Keep marking sales, expenses and stock, and ask again in a few days.',
      'अभी कोई बड़ी बात नहीं दिख रही। बिक्री, खर्च और स्टॉक भरते रहिए और कुछ दिन बाद पूछिए।',
      'Abhi koi badi baat nahi dikh rahi. Bikri, kharcha aur stock bharte rahiye aur kuch din baad poochiye.',
    )
  else say = tri(l, `Start with this: ${actions[0].text}`, `सबसे पहले: ${actions[0].text}`, `Sabse pehle: ${actions[0].text}`)
  return { say, actions }
}

/** The same figures without any customer or product name, the only thing that may go to an outside AI. */
export const totalsOnly = (f: AdviceFacts) => ({
  thisMonthSoFar: rupeesOf(f.now),
  sameDaysLastMonth: rupeesOf(f.then),
  productsSoldBelowCost: f.belowCost.count,
  lossFromThem: f.belowCost.loss / 100,
  deadStockValue: f.dead.stuck / 100,
  slowStockValue: f.slow.stuck / 100,
  overdueUdhaar: f.overdue.amount / 100,
  goodSellersRunningOut: f.running.count,
})
const rupeesOf = (x: AdviceFacts['now']) => ({
  sales: x.sales / 100,
  bills: x.bills,
  expenses: x.expenses / 100,
  profitBeforeExpenses: x.profit / 100,
})
