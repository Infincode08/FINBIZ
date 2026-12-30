// The business health score: eight parts, each 0 to 100 from the shop's own records. A part without enough records is left out
// of the score and says so; nothing is guessed. Pure, so the offline demo scores the same way.
export type HealthFacts = {
  sales: { now: number; then: number } // this month so far, the same days last month
  revenue: number; profit: number; expenses: number // last 90 days, without GST; profit is gross
  customers: { before: number; back: number } // bought 31–120 days ago, and of them bought again in the last 30
  money: { in: number; out: number } // last 90 days: received, and paid for expenses, salaries and suppliers
  udhaar: { open: number; overdue: number }
  stock: { value: number; idle: number } // idle = unsold or slow, at cost
  staff: { days: number; present: number } // marked days in the last 30
}
export type Part = { key: string; label: string; score: number | null; why: string }
const clamp = (n: number) => Math.round(Math.max(0, Math.min(100, n)))
const pct = (a: number, b: number) => Math.round(a * 100 / b)

export function health(f: HealthFacts) {
  const part = (key: string, label: string, ok: boolean, score: () => number, why: () => string, missing: string): Part => ({ key, label, score: ok ? clamp(score()) : null, why: ok ? why() : missing })
  const growth = () => (f.sales.now - f.sales.then) * 100 / f.sales.then, net = () => (f.profit - f.expenses) * 100 / f.revenue
  const parts = [
    // the same sales as last month score 60; a quarter more scores 100
    part('growth', 'Sales growth', f.sales.then > 0, () => 60 + growth() * 1.6, () => `Sales are ${Math.abs(Math.round(growth()))}% ${growth() < 0 ? 'lower' : 'higher'} than the same days last month`, 'Needs sales in the same days of last month'),
    part('profit', 'Profitability', f.revenue > 0, () => 40 + net() * 4, () => `${Math.round(net())} paise of every 100 sold is left after costs and expenses`, 'Needs sales in the last 90 days'),
    part('customers', 'Customer retention', f.customers.before >= 5, () => f.customers.back * 200 / f.customers.before, () => `${f.customers.back} of ${f.customers.before} earlier customers bought again this month`, 'Needs customers from earlier months'),
    part('cash', 'Cash flow', f.money.in + f.money.out > 0, () => 50 + (f.money.in - f.money.out) * 200 / Math.max(f.money.in, f.money.out), () => (f.money.in >= f.money.out ? 'More money came in than went out in 90 days' : 'More money went out than came in over 90 days'), 'Needs payments in the last 90 days'),
    part('udhaar', 'Udhaar collection', f.udhaar.open > 0 || f.money.in > 0, () => 100 - (f.udhaar.open ? f.udhaar.overdue * 100 / f.udhaar.open : 0), () => (f.udhaar.overdue ? `${pct(f.udhaar.overdue, f.udhaar.open)}% of pending udhaar is past its date` : 'No udhaar is past its date'), 'Needs sales'),
    part('stock', 'Stock health', f.stock.value > 0, () => 100 - f.stock.idle * 150 / f.stock.value, () => `${pct(f.stock.idle, f.stock.value)}% of the money in stock is not moving`, 'Needs stock with cost prices'),
    part('expenses', 'Expense control', f.revenue > 0, () => 100 - (f.expenses * 100 / f.revenue - 10) * 3, () => `Expenses are ${pct(f.expenses, f.revenue)}% of sales`, 'Needs sales in the last 90 days'),
    part('team', 'Team attendance', f.staff.days >= 5, () => f.staff.present * 100 / f.staff.days, () => `Staff were present on ${pct(f.staff.present, f.staff.days)}% of marked days`, 'Needs attendance to be marked'),
  ]
  const known = parts.filter(p => p.score !== null)
  return { score: known.length >= 3 ? Math.round(known.reduce((s, p) => s + p.score!, 0) / known.length) : null, parts }
}
