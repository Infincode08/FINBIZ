// The business health score: eight parts, each 0 to 100 from the shop's own records. A part without enough records is left out
// of the score and says so; nothing is guessed. Pure, so the offline demo scores the same way.
export type HealthFacts = {
  sales: { now: number; then: number } // this month so far, the same days last month
  revenue: number
  profit: number
  expenses: number // last 90 days, without GST; profit is gross
  customers: { before: number; back: number } // bought 31–120 days ago, and of them bought again in the last 30
  money: { in: number; out: number } // last 90 days: received, and paid for expenses, salaries and suppliers
  udhaar: { open: number; overdue: number }
  stock: { value: number; idle: number } // idle = unsold or slow, at cost
  staff: { days: number; present: number } // marked days in the last 30
}
export type Part = { key: string; label: string; score: number | null; why: string }
const clamp = (n: number) => Math.round(Math.max(0, Math.min(100, n)))
const pct = (a: number, b: number) => Math.round((a * 100) / b)

export function health(f: HealthFacts, lang = 'en') {
  const s = (en: string, hi: string) => (lang === 'en' ? en : hi) // Hinglish readers get the Hindi line
  const part = (key: string, label: string, ok: boolean, score: () => number, why: () => string, missing: string): Part => ({
    key,
    label,
    score: ok ? clamp(score()) : null,
    why: ok ? why() : missing,
  })
  const growth = () => ((f.sales.now - f.sales.then) * 100) / f.sales.then,
    net = () => ((f.profit - f.expenses) * 100) / f.revenue
  // Advances paid by some customers lower the open total, which must not make the late share more than all of it.
  const owed = Math.max(f.udhaar.open, f.udhaar.overdue)
  const parts = [
    // the same sales as last month score 60; a quarter more scores 100
    part(
      'growth',
      'Sales growth',
      f.sales.then > 0,
      () => 60 + growth() * 1.6,
      () =>
        s(
          `Sales are ${Math.abs(Math.round(growth()))}% ${growth() < 0 ? 'lower' : 'higher'} than the same days last month`,
          `बिक्री पिछले महीने के इन्हीं दिनों से ${Math.abs(Math.round(growth()))}% ${growth() < 0 ? 'कम' : 'ज़्यादा'} है`,
        ),
      s('Needs sales in the same days of last month', 'पिछले महीने के इन्हीं दिनों की बिक्री चाहिए'),
    ),
    part(
      'profit',
      'Profitability',
      f.revenue > 0,
      () => 40 + net() * 4,
      () =>
        net() < 0
          ? s(
              `₹${-Math.round(net())} is lost on every ₹100 sold after costs and expenses`,
              `हर ₹100 की बिक्री पर लागत और खर्च के बाद ₹${-Math.round(net())} का घाटा है`,
            )
          : s(
              `₹${Math.round(net())} of every ₹100 sold is left after costs and expenses`,
              `हर ₹100 की बिक्री पर लागत और खर्च के बाद ₹${Math.round(net())} बचते हैं`,
            ),
      s('Needs sales in the last 90 days', 'पिछले 90 दिनों की बिक्री चाहिए'),
    ),
    part(
      'customers',
      'Customer retention',
      f.customers.before >= 5,
      () => (f.customers.back * 200) / f.customers.before,
      () =>
        s(
          `${f.customers.back} of ${f.customers.before} earlier customers bought again this month`,
          `पुराने ${f.customers.before} ग्राहकों में से ${f.customers.back} इस महीने फिर आए`,
        ),
      s('Needs customers from earlier months', 'पिछले महीनों के ग्राहक चाहिए'),
    ),
    part(
      'cash',
      'Cash flow',
      f.money.in + f.money.out > 0,
      () => 50 + ((f.money.in - f.money.out) * 200) / Math.max(f.money.in, f.money.out),
      () =>
        f.money.in >= f.money.out
          ? s('More money came in than went out in 90 days', '90 दिनों में जितना पैसा गया उससे ज़्यादा आया')
          : s('More money went out than came in over 90 days', '90 दिनों में जितना पैसा आया उससे ज़्यादा गया'),
      s('Needs payments in the last 90 days', 'पिछले 90 दिनों के भुगतान चाहिए'),
    ),
    part(
      'udhaar',
      'Udhaar collection',
      f.udhaar.open > 0 || f.money.in > 0,
      () => 100 - (owed ? (f.udhaar.overdue * 100) / owed : 0),
      () =>
        f.udhaar.overdue
          ? s(
              `${pct(f.udhaar.overdue, owed)}% of pending udhaar is past its date`,
              `बाकी उधार का ${pct(f.udhaar.overdue, owed)}% तारीख निकल चुका है`,
            )
          : s('No udhaar is past its date', 'कोई उधार तारीख से पीछे नहीं'),
      s('Needs sales', 'बिक्री चाहिए'),
    ),
    part(
      'stock',
      'Stock health',
      f.stock.value > 0,
      () => 100 - (f.stock.idle * 150) / f.stock.value,
      () =>
        s(
          `${pct(f.stock.idle, f.stock.value)}% of the money in stock is not moving`,
          `स्टॉक में लगे पैसे का ${pct(f.stock.idle, f.stock.value)}% रुका हुआ है`,
        ),
      s('Needs stock with cost prices', 'लागत कीमत वाला स्टॉक चाहिए'),
    ),
    part(
      'expenses',
      'Expense control',
      f.revenue > 0,
      () => 100 - ((f.expenses * 100) / f.revenue - 10) * 3,
      () => s(`Expenses are ${pct(f.expenses, f.revenue)}% of sales`, `खर्च बिक्री का ${pct(f.expenses, f.revenue)}% है`),
      s('Needs sales in the last 90 days', 'पिछले 90 दिनों की बिक्री चाहिए'),
    ),
    part(
      'team',
      'Team attendance',
      f.staff.days >= 5,
      () => (f.staff.present * 100) / f.staff.days,
      () =>
        s(
          `Staff were present on ${pct(f.staff.present, f.staff.days)}% of marked days`,
          `दर्ज दिनों में ${pct(f.staff.present, f.staff.days)}% हाज़िरी रही`,
        ),
      s('Needs attendance to be marked', 'हाज़िरी दर्ज होनी चाहिए'),
    ),
  ]
  const known = parts.filter(p => p.score !== null)
  return { score: known.length >= 3 ? Math.round(known.reduce((s, p) => s + p.score!, 0) / known.length) : null, parts }
}
