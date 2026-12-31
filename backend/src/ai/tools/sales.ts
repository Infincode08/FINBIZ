// Answers about sales, bills and offers.
import { rs } from '../../bill'
import { localDate } from '../../util'
import { billRow, byMode, dates, day, NotFound, one, pick, plus, resolve, type Tools, tri, when } from './shared'

export const salesTools = {
  async today(_s, c) {
    const x = await c.get('/dashboard'),
      money = c.asked?.some(w => w === 'money' || w === 'collect') && !c.asked.includes('sales'),
      sum = x.received.reduce((t: number, r: any) => t + r.total, 0)
    return {
      say: money
        ? tri(
            c.lang,
            `${rs(sum)} came in today. ${byMode(x.received)}`,
            `आज ${rs(sum)} आए। ${byMode(x.received)}`,
            `Aaj ${rs(sum)} aaye. ${byMode(x.received)}`,
          ).trim()
        : tri(
            c.lang,
            `Today's sales are ${rs(x.today.sales)} from ${x.today.bills} bills.`,
            `आज की बिक्री ${rs(x.today.sales)} है, ${x.today.bills} बिल से।`,
            `Aaj ki bikri ${rs(x.today.sales)} hai, ${x.today.bills} bill se.`,
          ),
      card: {
        title: 'Today',
        link: '/',
        stats: [
          { label: 'Sales', paise: x.today.sales },
          { label: 'Bills', text: x.today.bills },
          ...(x.today.profit === undefined ? [] : [{ label: 'Profit', paise: x.today.profit }]),
          { label: 'Cash received', paise: x.cashToday },
          ...(x.expensesToday === undefined ? [] : [{ label: 'Expenses', paise: x.expensesToday }]),
          { label: 'Total udhaar', paise: x.udhaarDue, tone: x.udhaarDue > 0 ? 'red' : 'green' },
          { label: 'Low stock items', text: x.lowStock, tone: x.lowStock ? 'amber' : undefined },
        ],
        rows: [],
      },
    }
  },
  async report(s, c) {
    const r = dates(s, localDate(c.tz)),
      w = when(r, c),
      W = w[0].toUpperCase() + w.slice(1),
      f = pick(
        s.filter,
        ['summary', 'profit', 'top_items', 'categories', 'payments', 'gst', 'compare', 'item', 'average', 'hours', 'days'],
        'summary',
      )
    const x = await c.get(`/reports?from=${r.from}&to=${r.to}${s.who ? '&top=500' : ''}`),
      base = { title: 'Report', name: `${day(r.from, c)}${r.from === r.to ? '' : ' - ' + day(r.to, c)}`, link: '/reports' }
    if (s.who) {
      // how much of one product or category sold
      const l = resolve(c, s.who, ['category', 'item']),
        cat = l.find(e => e.kind === 'category'),
        name = cat?.name ?? (l.length === 1 ? l[0].name : (c.labels[s.who]?.raw ?? ''))
      const names = new Set(l.filter(e => e.kind === 'item').map(e => e.name)),
        hits = x.topItems.filter((i: any) => names.has(i.name)),
        sum = (k: string) => hits.reduce((t: number, i: any) => t + i[k], 0)
      if (cat) {
        const y = x.byCategory.find((i: any) => i.category === cat.name)
        return {
          say: tri(
            c.lang,
            `${name} sales ${w}: ${rs(y?.sales ?? 0)}.`,
            `${W} ${name} की बिक्री ${rs(y?.sales ?? 0)}।`,
            `${W} ${name} ki bikri ${rs(y?.sales ?? 0)}.`,
          ),
          card: {
            ...base,
            name,
            stats: [
              { label: 'Sales', paise: y?.sales ?? 0 },
              { label: 'Profit', paise: y?.profit ?? 0 },
            ],
            rows: [],
          },
        }
      }
      return {
        focus: l.length === 1 ? { kind: 'item', id: l[0].id } : undefined,
        say: hits.length
          ? tri(
              c.lang,
              `${name} ${w}: ${sum('qty')} sold for ${rs(sum('sales'))}, profit ${rs(sum('profit'))}.`,
              `${W} ${name} के ${sum('qty')} पीस बिके, ${rs(sum('sales'))} के। मुनाफ़ा ${rs(sum('profit'))}।`,
              `${W} ${name} ke ${sum('qty')} piece bike, ${rs(sum('sales'))} ke. Munafa ${rs(sum('profit'))}.`,
            )
          : tri(c.lang, `${name} did not sell ${w}.`, `${W} ${name} नहीं बिका।`, `${W} ${name} nahi bika.`),
        card: {
          ...base,
          name,
          stats: [
            { label: 'Sales', paise: sum('sales') },
            { label: 'Profit', paise: sum('profit') },
          ],
          rows: hits.slice(0, 10).map((i: any) => ({ title: i.name, sub: `× ${i.qty}`, paise: i.sales })),
        },
      }
    }
    if (f === 'average') {
      const a = x.bills ? Math.round(x.billed / x.bills) : 0
      return {
        say: tri(
          c.lang,
          `The average bill ${w} is ${rs(a)}, from ${x.bills} bills.`,
          `${W} औसत बिल ${rs(a)} का है, ${x.bills} बिल से।`,
          `${W} average bill ${rs(a)} ka hai, ${x.bills} bill se.`,
        ),
        card: {
          ...base,
          stats: [
            { label: 'Sales', paise: x.billed },
            { label: 'Bills', text: x.bills },
          ],
          rows: [],
        },
      }
    }
    if ((f === 'hours' && x.hours.length) || (f === 'days' && x.daily.length)) {
      const clock = (h: number) => `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`,
        slot = (h: number) => `${clock(h)} - ${clock((h + 1) % 24)}`
      if (f === 'hours') {
        const l = [...x.hours].sort((a: any, b: any) => b.bills - a.bills)
        return {
          say: tri(
            c.lang,
            `You are busiest from ${slot(l[0].hour)}, ${l[0].bills} bills ${w}.`,
            `सबसे ज़्यादा भीड़ ${slot(l[0].hour)} के बीच रहती है, ${w} ${l[0].bills} बिल।`,
            `Sabse zyada bheed ${slot(l[0].hour)} ke beech rehti hai, ${w} ${l[0].bills} bill.`,
          ),
          card: { ...base, stats: [], rows: l.slice(0, 5).map((i: any) => ({ title: slot(i.hour), text: i.bills })) },
        }
      }
      const l = [...x.daily].sort((a: any, b: any) => b.sales - a.sales)
      return {
        say: tri(
          c.lang,
          `The best day ${w} was ${day(l[0].day, c)}, with sales of ${rs(l[0].sales)}.`,
          `${W} सबसे ज़्यादा बिक्री ${day(l[0].day, c)} को हुई, ${rs(l[0].sales)}।`,
          `${W} sabse zyada bikri ${day(l[0].day, c)} ko hui, ${rs(l[0].sales)}.`,
        ),
        card: { ...base, stats: [], rows: l.slice(0, 7).map((i: any) => ({ title: day(i.day, c), sub: `× ${i.bills}`, paise: i.sales })) },
      }
    }
    if (f === 'top_items') {
      const l = [...x.topItems].sort((a, b) => b.qty - a.qty)
      return {
        say: l.length
          ? tri(
              c.lang,
              `Best seller ${w}: ${l[0].name}, ${l[0].qty} sold.`,
              `${W} सबसे ज़्यादा बिका: ${l[0].name}, ${l[0].qty} पीस।`,
              `${W} sabse zyada bika: ${l[0].name}, ${l[0].qty} piece.`,
            )
          : tri(c.lang, `No sales ${w}.`, `${W} कोई बिक्री नहीं हुई।`, `${W} koi bikri nahi hui.`),
        card: {
          ...base,
          title: 'Best sellers',
          stats: [],
          rows: l.slice(0, 10).map(i => ({ title: i.name, sub: `× ${i.qty}`, paise: i.sales })),
        },
      }
    }
    if (f === 'compare') {
      const n = Math.round((+new Date(r.to) - +new Date(r.from)) / 86400000) + 1,
        to = plus(r.from, -1),
        from = plus(to, 1 - n)
      const y = await c.get(`/reports?from=${from}&to=${to}`),
        diff = x.billed - y.billed,
        pct = y.billed ? ` (${diff > 0 ? '+' : ''}${Math.round((diff * 100) / y.billed)}%)` : ''
      const before = from === to ? day(from, c) : `${day(from, c)} - ${day(to, c)}`
      return {
        say: tri(
          c.lang,
          `Sales ${w}: ${rs(x.billed)}. Before that (${before}): ${rs(y.billed)}. Difference ${rs(diff)}${pct}.`,
          `${W} बिक्री ${rs(x.billed)}। उससे पहले (${before}) ${rs(y.billed)}। अंतर ${rs(diff)}${pct}।`,
          `${W} bikri ${rs(x.billed)}. Usse pehle (${before}) ${rs(y.billed)}. Farq ${rs(diff)}${pct}.`,
        ),
        card: {
          ...base,
          stats: [
            { label: 'Sales', paise: x.billed },
            { label: 'Sales before', paise: y.billed },
            { label: 'Net profit', paise: x.netProfit },
            { label: 'Net profit before', paise: y.netProfit },
            { label: 'Bills', text: x.bills },
            { label: 'Bills before', text: y.bills },
          ],
          rows: [],
        },
      }
    }
    const rows =
      f === 'categories'
        ? x.byCategory.map((i: any) => ({ title: i.category, paise: i.sales }))
        : f === 'payments'
          ? x.paymentsReceived.map((p: any) => ({
              title: p.mode === 'upi' ? 'UPI' : p.mode[0].toUpperCase() + p.mode.slice(1),
              sub: p.kind,
              paise: p.total,
            }))
          : []
    return {
      say:
        f === 'profit'
          ? tri(
              c.lang,
              `Net profit ${w}: ${rs(x.netProfit)}, after ${rs(x.expenses)} expenses.`,
              `${W} शुद्ध मुनाफ़ा ${rs(x.netProfit)} है, ${rs(x.expenses)} खर्च निकालकर।`,
              `${W} net profit ${rs(x.netProfit)} hai, ${rs(x.expenses)} kharcha nikaalkar.`,
            )
          : f === 'gst'
            ? tri(
                c.lang,
                `GST billed ${w}: ${rs(x.gst.cgst + x.gst.sgst + x.gst.igst)}.`,
                `${W} बिलों में GST ${rs(x.gst.cgst + x.gst.sgst + x.gst.igst)}।`,
                `${W} bills mein GST ${rs(x.gst.cgst + x.gst.sgst + x.gst.igst)}.`,
              )
            : f === 'payments'
              ? (() => {
                  const sum = x.paymentsReceived.reduce((t: number, p: any) => t + p.total, 0)
                  return tri(
                    c.lang,
                    `${rs(sum)} came in ${w}. ${byMode(x.paymentsReceived)}`,
                    `${W} ${rs(sum)} आए। ${byMode(x.paymentsReceived)}`,
                    `${W} ${rs(sum)} aaye. ${byMode(x.paymentsReceived)}`,
                  ).trim()
                })()
              : f === 'categories' && x.byCategory[0]
                ? tri(
                    c.lang,
                    `${x.byCategory[0].category} sells the most ${w}: ${rs(x.byCategory[0].sales)}.`,
                    `${W} सबसे ज़्यादा ${x.byCategory[0].category} बिका, ${rs(x.byCategory[0].sales)}।`,
                    `${W} sabse zyada ${x.byCategory[0].category} bika, ${rs(x.byCategory[0].sales)}.`,
                  )
                : tri(
                    c.lang,
                    `Sales ${w}: ${rs(x.billed)} from ${x.bills} bills.`,
                    `${W} बिक्री ${rs(x.billed)}, ${x.bills} बिल से।`,
                    `${W} bikri ${rs(x.billed)}, ${x.bills} bill se.`,
                  ),
      card: {
        ...base,
        rows,
        stats:
          f === 'gst'
            ? [
                { label: 'Taxable', paise: x.gst.taxable },
                { label: 'CGST', paise: x.gst.cgst },
                { label: 'SGST', paise: x.gst.sgst },
                { label: 'IGST', paise: x.gst.igst },
              ]
            : [
                { label: 'Sales', paise: x.billed },
                { label: 'Bills', text: x.bills },
                { label: 'Gross profit', paise: x.grossProfit },
                { label: 'Expenses', paise: x.expenses },
                { label: 'Net profit', paise: x.netProfit, tone: x.netProfit < 0 ? 'red' : 'green' },
              ],
      },
    }
  },
  async bills(s, c) {
    const e = s.who ? one(c, s.who, ['customer']) : undefined,
      f = pick(s.filter, ['unpaid', 'partial', 'paid', 'cancelled', 'last', 'biggest', 'all'], 'all')
    if (f === 'last' || f === 'biggest') {
      const r = dates(s, localDate(c.tz), 'this_month'),
        { bills: all } = await c.get(
          `/bills?status=active&limit=${f === 'last' ? 1 : 200}${f === 'last' ? '' : `&from=${r.from}&to=${r.to}`}${e ? `&customerId=${e.id}` : ''}`,
        ) // shortcut: the biggest of the latest 200 bills in the period
      const l = [...all].sort((a: any, b: any) => (f === 'last' ? 0 : b.total - a.total)),
        t = l[0],
        name = t?.customer_name || tri(c.lang, 'a walk-in customer', 'बिना नाम के ग्राहक', 'bina naam ke customer'),
        w = when(r, c)
      return {
        focus: t?.customer_id ? { kind: 'customer', id: t.customer_id } : undefined,
        say: !t
          ? tri(c.lang, 'There is no bill.', 'कोई बिल नहीं है।', 'Koi bill nahi hai.')
          : f === 'last'
            ? tri(
                c.lang,
                `The last bill was for ${name}: ${rs(t.total)}, on ${day(t.created_at, c)}.`,
                `आख़िरी बिल ${name} का था: ${rs(t.total)}, ${day(t.created_at, c)}।`,
                `Aakhri bill ${name} ka tha: ${rs(t.total)}, ${day(t.created_at, c)}.`,
              )
            : tri(
                c.lang,
                `The biggest bill ${w} was for ${name}: ${rs(t.total)}.`,
                `${w} सबसे बड़ा बिल ${name} का था: ${rs(t.total)}।`,
                `${w} sabse bada bill ${name} ka tha: ${rs(t.total)}.`,
              ),
        card: { title: 'Bills', link: '/bills', stats: [], rows: l.slice(0, 5).map((b: any) => billRow(b, c)) },
      }
    }
    const r = s.period || s.from || s.to ? dates(s, localDate(c.tz)) : undefined,
      q = new URLSearchParams({ limit: '10' })
    if (e) q.set('customerId', String(e.id))
    if (r) {
      q.set('from', r.from)
      q.set('to', r.to)
    }
    if (f === 'cancelled') {
      q.set('status', f)
      q.set('limit', '200')
    } else if (f !== 'all') {
      q.set('payStatus', f)
      q.set('status', 'active')
    }
    const x = await c.get(`/bills?${q}`),
      w = r ? ' ' + when(r, c) : '',
      of = e ? `${e.name}: ` : ''
    if (f === 'unpaid') {
      // to a shopkeeper a part-paid bill is still unpaid
      q.set('payStatus', 'partial')
      const y = await c.get(`/bills?${q}`)
      x.bills = [...x.bills, ...y.bills].sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at))
      for (const k of ['count', 'total', 'outstanding']) x.summary[k] += y.summary[k]
    }
    const n = f === 'cancelled' ? x.bills.length : x.summary.count
    const money = f === 'cancelled' ? '' : `, ${rs(x.summary.total)}`
    return {
      focus: e && { kind: e.kind, id: e.id },
      say: `${of}${tri(c.lang, `${n} ${f === 'all' ? '' : f + ' '}bills${w}${money}.`, `${w.trim()} ${n} बिल${money}।`, `${w.trim()} ${n} bill${money}.`).trim()}`,
      card: {
        title: 'Bills',
        name: e?.name,
        link: e ? `/customers/${e.id}` : '/bills',
        stats:
          f !== 'cancelled'
            ? [
                { label: 'Total', paise: x.summary.total },
                { label: 'Due', paise: x.summary.outstanding, tone: x.summary.outstanding ? 'red' : 'green' },
              ]
            : [],
        total: n,
        rows: x.bills.slice(0, 10).map((b: any) => billRow(b, c, !e)),
      },
    }
  },
  async bill(s, c) {
    const raw = c.labels[s.who ?? '']?.raw ?? s.who ?? ''
    if (!/\d/.test(raw)) throw new NotFound(raw)
    const { bills } = await c.get(`/bills?limit=200&q=${encodeURIComponent(raw)}`)
    const hits = bills.filter(
      (b: any) => b.bill_no.toLowerCase() === raw.toLowerCase() || b.bill_no.replace(/^.*?0*(\d+)$/, '$1') === raw.replace(/^0+/, ''),
    )
    if (!hits.length) throw new NotFound(raw)
    if (hits.length > 1)
      return {
        say: tri(c.lang, `${hits.length} bills match ${raw}.`, `${raw} से ${hits.length} बिल मिले।`, `${raw} se ${hits.length} bill mile.`),
        card: { title: 'Bills', link: '/bills', stats: [], rows: hits.slice(0, 10).map((b: any) => billRow(b, c)) },
      }
    const { bill: b, lines } = await c.get(`/bills/${hits[0].id}`),
      due = b.status === 'cancelled' ? 0 : b.total - (b.returned ?? 0) - b.amount_paid
    return {
      focus: b.customer_id ? { kind: 'customer', id: b.customer_id } : undefined,
      say:
        b.status === 'cancelled'
          ? tri(c.lang, `Bill ${b.bill_no} was cancelled.`, `बिल ${b.bill_no} रद्द है।`, `Bill ${b.bill_no} cancel hai.`)
          : tri(
              c.lang,
              `Bill ${b.bill_no}: ${rs(b.total)}, ${due > 0 ? `${rs(due)} due` : 'fully paid'}.`,
              `बिल ${b.bill_no}: ${rs(b.total)}, ${due > 0 ? `${rs(due)} बाकी` : 'पूरा भुगतान हो गया'}।`,
              `Bill ${b.bill_no}: ${rs(b.total)}, ${due > 0 ? `${rs(due)} baaki` : 'poora paid'}.`,
            ),
      card: {
        title: 'Bill',
        name: b.bill_no,
        link: `/bills/${b.id}`,
        stats: [
          { label: 'Total', paise: b.total },
          { label: 'Due', paise: due, tone: due > 0 ? 'red' : 'green' },
          { label: 'Customer', text: b.customer_name || '-' },
          { label: 'Date', text: day(b.created_at, c) },
        ],
        rows: lines.map((l: any) => ({ title: l.name, sub: `× ${l.qty}`, paise: l.total_paise ?? l.taxable_paise })),
      },
    }
  },
  async offers(s, c) {
    const { offers } = await c.get('/offers'),
      on = offers.filter((o: any) => o.state === 'active'),
      l = s.filter === 'all' ? offers : on
    return {
      say: tri(c.lang, `${on.length} offers are running.`, `${on.length} ऑफ़र चालू हैं।`, `${on.length} offer chalu hain.`),
      card: {
        title: 'Offers',
        link: '/offers',
        stats: [],
        total: l.length,
        rows: l.slice(0, 10).map((o: any) => ({
          title: o.name,
          sub: o.code ?? undefined,
          text: `× ${o.used}`,
          tone: o.state === 'active' ? 'green' : undefined,
        })),
      },
    }
  },
  async tokens(_s, c) {
    const x = await c.get('/tokens')
    return {
      say: tri(
        c.lang,
        `${x.waiting.length} waiting, ${x.servedToday} served today.`,
        `${x.waiting.length} इंतज़ार में, आज ${x.servedToday} हो गए।`,
        `${x.waiting.length} waiting, aaj ${x.servedToday} ho gaye.`,
      ),
      card: {
        title: 'Tokens',
        stats: [
          { label: 'Now serving', text: x.serving?.number ?? '-' },
          { label: 'Waiting', text: x.waiting.length },
          { label: 'Served today', text: x.servedToday },
        ],
        rows: x.waiting.slice(0, 10).map((t: any) => ({ title: `#${t.number}`, sub: t.customer_name ?? undefined })),
      },
    }
  },
} satisfies Partial<Tools>
