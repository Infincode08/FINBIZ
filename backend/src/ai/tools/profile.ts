// Everything about one customer, product, supplier or employee.
import { rs } from '../../bill'
import { localDate } from '../../util'
import { type Kind } from '../mask'
import { type Step } from '../models'
import { type Answer, billRow, type Ctx, day, one, owedSalary, purchaseRow, tri } from './shared'

export async function profile(s: Step, c: Ctx): Promise<Answer> {
  const all: Kind[] = ['customer', 'item', 'supplier', 'employee']
  const e = one(c, s.who, all.includes(s.filter as Kind) ? [s.filter as Kind] : all),
    n = e.name,
    focus = { kind: e.kind, id: e.id }
  if (e.kind === 'customer') {
    const { customer: x, ledger, bills } = await c.get(`/customers/${e.id}`)
    const due = x.balance > 0,
      q = new Set(c.asked)
    const has = (...w: string[]) => w.some(x => q.has(x)),
      nothing = tri(c.lang, `${n} has not bought anything yet.`, `${n} ने अभी तक कुछ नहीं ख़रीदा है।`, `${n} ne abhi tak kuch nahi kharida hai.`)
    let one: string | undefined // a single thing was asked
    if (has('number', 'mobile'))
      one = tri(c.lang, `${n}'s number is ${x.mobile}.`, `${n} का नंबर ${x.mobile} है।`, `${n} ka number ${x.mobile} hai.`)
    else if (has('when', 'last') && has('pay')) {
      const p = ledger.find((l: any) => l.amount < 0)
      one = p
        ? tri(
            c.lang,
            `${n} last paid ${rs(-p.amount)} on ${day(p.created_at, c)}.`,
            `${n} ने पिछली बार ${day(p.created_at, c)} को ${rs(-p.amount)} दिए थे।`,
            `${n} ne pichhli baar ${day(p.created_at, c)} ko ${rs(-p.amount)} diye the.`,
          )
        : tri(
            c.lang,
            `${n} has not paid any udhaar yet.`,
            `${n} ने अभी तक उधार का कोई पैसा नहीं दिया है।`,
            `${n} ne abhi tak udhaar ka koi paisa nahi diya hai.`,
          )
    } else if (has('when', 'last', 'visit', 'purchase') && !has('udhaar')) {
      const b = bills.find((b: any) => b.status === 'active'),
        lines =
          b &&
          (await c.get(`/bills/${b.id}`)).lines
            .slice(0, 4)
            .map((l: any) => `${l.name} × ${l.qty}`)
            .join(', ')
      one = b
        ? tri(
            c.lang,
            `${n} last came on ${day(b.created_at, c)} and bought ${lines} for ${rs(b.total)}.`,
            `${n} पिछली बार ${day(b.created_at, c)} को आए थे: ${lines}, कुल ${rs(b.total)}।`,
            `${n} pichhli baar ${day(b.created_at, c)} ko aaye the: ${lines}, kul ${rs(b.total)}.`,
          )
        : nothing
    }
    const onlyDue = (q.has('udhaar') || q.has('pay') || q.has('collect')) && !['details', 'account', 'report', 'all'].some(w => q.has(w)) // answer what was asked; the card has the rest
    return {
      focus,
      owes: due ? x.balance : undefined,
      say:
        one ??
        (onlyDue
          ? due
            ? tri(c.lang, `${n} owes you ${rs(x.balance)}.`, `${n} पर ${rs(x.balance)} उधार है।`, `${n} par ${rs(x.balance)} udhaar hai.`)
            : tri(c.lang, `${n} owes you nothing.`, `${n} पर कोई उधार नहीं है।`, `${n} par koi udhaar nahi hai.`)
          : tri(
              c.lang,
              `${n} ${x.visits ? `has spent ${rs(x.spent)} in ${x.visits} ${x.visits === 1 ? 'visit' : 'visits'}` : 'has not bought anything yet'}. ${due ? `Udhaar is ${rs(x.balance)}.` : 'No udhaar.'}`,
              `${n} ने ${x.visits ? `${x.visits} बार में ${rs(x.spent)} की ख़रीदारी की है` : 'अभी तक कुछ नहीं ख़रीदा है'}। ${due ? `उधार ${rs(x.balance)} है।` : 'कोई उधार नहीं है।'}`,
              `${n} ne ${x.visits ? `${x.visits} baar mein ${rs(x.spent)} ki kharidari ki hai` : 'abhi tak kuch nahi kharida hai'}. ${due ? `Udhaar ${rs(x.balance)} hai.` : 'Koi udhaar nahi hai.'}`,
            )),
      card: {
        title: 'Customer',
        name: n,
        link: `/customers/${e.id}`,
        stats: [
          { label: 'Udhaar', paise: Math.max(x.balance, 0), tone: due ? 'red' : 'green' },
          { label: 'Total spent', paise: x.spent },
          { label: 'Visits', text: x.visits },
          { label: 'Last visit', text: day(x.last_visit, c) || '-' },
          { label: 'Mobile', text: x.mobile ?? '-' },
          ...(due && x.oldest_due
            ? [
                {
                  label: 'Oldest due date',
                  text: day(x.oldest_due, c),
                  tone: x.oldest_due < localDate(c.tz) ? ('red' as const) : undefined,
                },
              ]
            : []),
        ],
        rows: [
          ...bills.slice(0, 5).map((b: any) => billRow(b, c, false)),
          ...ledger
            .filter((l: any) => l.amount < 0 && l.mode !== 'bill')
            .slice(0, 5)
            .map((l: any) => ({ title: 'Payment received', sub: day(l.created_at, c), paise: -l.amount, tone: 'green' as const })),
        ],
      },
    }
  }
  if (e.kind === 'item') {
    const { item: x } = await c.get(`/items/${e.id}`),
      q = new Set(c.asked),
      cost = x.cost_paise !== undefined
    const one =
      q.has('profit') && cost
        ? tri(
            c.lang,
            `You earn ${rs(x.profit_paise)} on each ${n}, ${x.margin_pct}%.`,
            `एक ${n} पर ${rs(x.profit_paise)} बचते हैं, ${x.margin_pct}%।`,
            `Ek ${n} par ${rs(x.profit_paise)} bachte hain, ${x.margin_pct}%.`,
          )
        : (q.has('cost') || q.has('purchase')) && cost
          ? tri(
              c.lang,
              `${n} costs you ${rs(x.cost_paise)}.`,
              `${n} आपको ${rs(x.cost_paise)} का पड़ता है।`,
              `${n} aapko ${rs(x.cost_paise)} ka padta hai.`,
            )
          : q.has('price')
            ? tri(
                c.lang,
                `${n} sells for ${rs(x.price_paise)}.`,
                `${n} का भाव ${rs(x.price_paise)} है।`,
                `${n} ka bhav ${rs(x.price_paise)} hai.`,
              )
            : undefined
    return {
      focus,
      say:
        one ??
        tri(
          c.lang,
          `${n}: ${x.stock} left in stock, selling price ${rs(x.price_paise)}.`,
          `${n}: स्टॉक में ${x.stock} बचे हैं, बिक्री भाव ${rs(x.price_paise)} है।`,
          `${n}: stock mein ${x.stock} bache hain, selling price ${rs(x.price_paise)} hai.`,
        ),
      card: {
        title: 'Product',
        name: n,
        link: `/stock/${e.id}`,
        stats: [
          { label: 'In stock', text: x.stock, tone: x.stock <= 0 ? 'red' : x.stock <= x.low_stock_at ? 'amber' : 'green' },
          { label: 'Selling price', paise: x.price_paise },
          ...(x.cost_paise === undefined
            ? []
            : [
                { label: 'Cost price', paise: x.cost_paise },
                { label: 'Profit per piece', paise: x.profit_paise },
              ]),
          ...(x.category ? [{ label: 'Category', text: x.category }] : []),
          ...(x.sku ? [{ label: 'SKU', text: x.sku }] : []),
        ],
        rows: [],
      },
    }
  }
  if (e.kind === 'supplier') {
    const [{ suppliers }, { purchases }] = await Promise.all([c.get('/suppliers'), c.get(`/purchases?supplierId=${e.id}`)])
    const x = suppliers.find((r: any) => r.id === e.id) ?? {}
    const q = new Set(c.asked),
      latest = purchases[0],
      just =
        q.has('number') || q.has('mobile')
          ? x.mobile
            ? tri(c.lang, `${n}'s number is ${x.mobile}.`, `${n} का नंबर ${x.mobile} है।`, `${n} ka number ${x.mobile} hai.`)
            : undefined
          : (q.has('last') || q.has('when')) && latest
            ? tri(
                c.lang,
                `The last order from ${n} was on ${day(latest.bill_date, c)}, ${rs(latest.total)}.`,
                `${n} से पिछला माल ${day(latest.bill_date, c)} को आया था, ${rs(latest.total)} का।`,
                `${n} se pichhla maal ${day(latest.bill_date, c)} ko aaya tha, ${rs(latest.total)} ka.`,
              )
            : undefined
    return {
      focus,
      say:
        just ??
        tri(
          c.lang,
          `You owe ${n} ${rs(x.owed ?? 0)}. ${purchases.length} orders so far.`,
          `${n} को ${rs(x.owed ?? 0)} देने हैं। अब तक ${purchases.length} ऑर्डर।`,
          `${n} ko ${rs(x.owed ?? 0)} dene hain. Ab tak ${purchases.length} order.`,
        ),
      card: {
        title: 'Supplier',
        name: n,
        link: '/purchases',
        stats: [
          { label: 'You owe', paise: x.owed ?? 0, tone: x.owed ? 'red' : 'green' },
          { label: 'Mobile', text: x.mobile || '-' },
          { label: 'Last purchase', text: day(x.last_purchase, c) || '-' },
        ],
        rows: purchases.slice(0, 10).map((p: any) => purchaseRow(p, c, false)),
        total: purchases.length,
      },
    }
  }
  const { employee: x, payments, attendance } = await c.get(`/employees/${e.id}`)
  const present = attendance.reduce((t: number, a: any) => t + (a.status === 'present' ? 1 : a.status === 'half_day' ? 0.5 : 0), 0)
  const q = new Set(c.asked),
    left = owedSalary(x, payments, localDate(c.tz)),
    just =
      (q.has('salary') || q.has('pay') || q.has('payable')) && x.salary_paise !== undefined
        ? (q.has('udhaar') || q.has('left') || q.has('payable')) && left !== undefined
          ? tri(
              c.lang,
              `${rs(left)} of ${n}'s salary is left to pay this month.`,
              `${n} की इस महीने की ${rs(left)} सैलरी देनी बाकी है।`,
              `${n} ki is mahine ki ${rs(left)} salary deni baki hai.`,
            )
          : tri(
              c.lang,
              `${n}'s salary is ${rs(x.salary_paise)}${x.salary_type === 'monthly' ? ' a month' : ''}.`,
              `${n} की सैलरी ${rs(x.salary_paise)}${x.salary_type === 'monthly' ? ' महीना' : ''} है।`,
              `${n} ki salary ${rs(x.salary_paise)}${x.salary_type === 'monthly' ? ' mahina' : ''} hai.`,
            )
        : (q.has('number') || q.has('mobile')) && x.mobile
          ? tri(c.lang, `${n}'s number is ${x.mobile}.`, `${n} का नंबर ${x.mobile} है।`, `${n} ka number ${x.mobile} hai.`)
          : undefined
  return {
    focus,
    say:
      just ??
      tri(
        c.lang,
        `${n}: present ${present} days this month.`,
        `${n}: इस महीने ${present} दिन हाज़िर।`,
        `${n}: is mahine ${present} din haazir.`,
      ),
    card: {
      title: 'Employee',
      name: n,
      link: '/employees',
      stats: [
        { label: 'Present this month', text: present },
        ...(x.salary_paise === undefined ? [] : [{ label: 'Salary', paise: x.salary_paise }]),
        { label: 'Mobile', text: x.mobile || '-' },
      ],
      rows: payments.slice(0, 10).map((p: any) => ({ title: 'Salary paid', sub: day(p.paid_on, c), paise: p.amount })),
      total: payments.length,
    },
  }
}
