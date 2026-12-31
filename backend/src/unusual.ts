import { daysBetween } from './days'
// Things worth a second look. Pure; amounts in paise.
export type Finding = {
  kind: 'head_up' | 'twice' | 'dearer' | 'below_cost'
  name: string
  amount: number
  usual?: number
  day?: string
  id?: number
  ids?: number[]
}

export function unusual(o: {
  month: { head: string; amount: number }[]
  earlier: { head: string; month: string; amount: number }[]
  expenses: { id: number; day: string; head: string; title: string; amount: number; salary: boolean }[]
  buys: { item: number; name: string; day: string; unit: number }[] // newest first
  loss: { item: number | null; name: string; sales: number; cost: number }[]
}): Finding[] {
  const out: Finding[] = []
  for (const h of o.month) {
    const past = o.earlier.filter(e => e.head === h.head)
    if (past.length < 2) continue
    const usual = Math.round(past.reduce((s, e) => s + e.amount, 0) / past.length)
    if (h.amount > usual * 1.5 && h.amount - usual >= 50000) out.push({ kind: 'head_up', name: h.head, amount: h.amount, usual })
  }
  const e = o.expenses.filter(x => !x.salary)
  e.forEach((a, i) => {
    const b = e.slice(i + 1).find(x => x.amount === a.amount && x.head === a.head && Math.abs(daysBetween(a.day, x.day)) <= 3)
    if (b) out.push({ kind: 'twice', name: a.title, amount: a.amount, day: a.day, ids: [a.id, b.id] })
  })
  const seen = new Set<number>()
  o.buys.forEach((b, i) => {
    if (seen.has(b.item)) return
    seen.add(b.item)
    const last = o.buys.slice(i + 1).find(x => x.item === b.item && x.unit !== b.unit) ?? null
    if (last && last.unit > 0 && b.unit >= last.unit * 1.15)
      out.push({ kind: 'dearer', name: b.name, amount: b.unit, usual: last.unit, day: b.day, id: b.item })
  })
  for (const l of o.loss)
    if (l.cost > 0 && l.sales < l.cost) out.push({ kind: 'below_cost', name: l.name, amount: l.cost - l.sales, id: l.item ?? undefined })
  return out
}
