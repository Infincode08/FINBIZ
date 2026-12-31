// Monthly plan and limits, and expenses that look unusual.
import { Router } from 'express'
import { type Knex } from 'knex'
import { z } from 'zod'
import { addDays, addMonths, monthEnd } from '../../days'
import { headsOf } from '../../journal'
import { unusual } from '../../unusual'
import { h, localDate, paise, parse } from '../../util'
import { keep, see } from './shared'

export const budgets = Router()

// ---------- budgets and unusual spending ----------
async function budgetsOf(k: Knex, sid: number, month: string) {
  const [set, spent, heads] = await Promise.all([
    k('expense_budgets').where({ shop_id: sid }),
    k('expenses as e')
      .leftJoin('expense_categories as c', { 'c.shop_id': 'e.shop_id', 'c.id': 'e.category_id' })
      .where('e.shop_id', sid)
      .whereBetween('e.spent_on', [month + '-01', monthEnd(month)])
      .groupByRaw('1')
      .select(k.raw("coalesce(c.name, e.category, 'Other') as head"), k.raw('sum(e.amount)::bigint as total')),
    headsOf(k, sid),
  ])
  const limit = new Map(set.map((b: { category: string; monthly_limit: number }) => [b.category.toLowerCase(), b.monthly_limit])),
    used = new Map((spent as unknown as { head: string; total: number }[]).map(s => [s.head.toLowerCase(), s]))
  const names = [
    ...new Map(
      [...heads.filter(x => x.kind !== 'tax').map(x => x.name), ...(spent as unknown as { head: string }[]).map(s => s.head)].map(n => [
        n.toLowerCase(),
        n,
      ]),
    ).values(),
  ]
  return names
    .map(name => ({ name, limit: limit.get(name.toLowerCase()) ?? 0, spent: used.get(name.toLowerCase())?.total ?? 0 }))
    .sort((a, b) => b.spent - a.spent || b.limit - a.limit || a.name.localeCompare(b.name))
}
budgets.get(
  '/books/budgets',
  h(async (req, res) => {
    await see(req)
    const month = parse(
      z
        .string()
        .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
        .default(localDate(req.auth.timezone).slice(0, 7)),
      req.query.month,
    )
    // the owner's monthly plan for the profit & loss page is kept beside the budgets, as `plan:<line>`
    const plan = await req.db('expense_budgets').where({ shop_id: req.auth.shopId }).where('category', 'like', 'plan:%')
    res.json({
      month,
      rows: await budgetsOf(req.db, req.auth.shopId!, month),
      plan: Object.fromEntries(plan.map((p: { category: string; monthly_limit: number }) => [p.category.slice(5), p.monthly_limit])),
    })
  }),
)
budgets.put(
  '/books/budgets',
  h(async (req, res) => {
    await keep(req)
    const { budgets } = parse(
      z.object({ budgets: z.array(z.object({ name: z.string().trim().min(1).max(60), limit: paise })).max(100) }),
      req.body,
    )
    for (const b of budgets) {
      await req.db('expense_budgets').where({ shop_id: req.auth.shopId }).whereRaw('lower(category) = lower(?)', [b.name]).del()
      if (b.limit) await req.db('expense_budgets').insert({ shop_id: req.auth.shopId, category: b.name, monthly_limit: b.limit })
    }
    res.json({ ok: true })
  }),
)

async function unusualOf(k: Knex, sid: number, tz: string) {
  const today = localDate(tz),
    month = today.slice(0, 7),
    since = addMonths(month, -3) + '-01',
    recent = addDays(today, -44)
  const exp = () =>
    k('expenses as e').leftJoin('expense_categories as c', { 'c.shop_id': 'e.shop_id', 'c.id': 'e.category_id' }).where('e.shop_id', sid)
  const head = k.raw("coalesce(c.name, e.category, 'Other') as head")
  const [sums, expenses, buys, loss] = await Promise.all([
    exp()
      .where('e.spent_on', '>=', since)
      .where('e.spent_on', '<=', today)
      .groupByRaw('1, 2')
      .select(head, k.raw("to_char(e.spent_on, 'YYYY-MM') as month"), k.raw('sum(e.amount)::bigint as amount')),
    exp()
      .whereBetween('e.spent_on', [recent, today])
      .orderBy('e.id', 'desc')
      .limit(500)
      .select('e.id', 'e.spent_on as day', head, 'e.title', 'e.amount', k.raw('e.salary_payment_id is not null as salary')),
    k('purchase_lines as l')
      .join('purchases as p', { 'p.shop_id': 'l.shop_id', 'p.id': 'l.purchase_id' })
      .where('l.shop_id', sid)
      .where('l.received_qty', '>', 0)
      .whereNotNull('l.item_id')
      .where('p.bill_date', '>=', addDays(today, -180))
      .orderBy([
        { column: 'p.bill_date', order: 'desc' },
        { column: 'p.id', order: 'desc' },
      ])
      .limit(2000)
      .select('l.item_id as item', 'l.name', 'p.bill_date as day', 'l.cost_paise as unit'),
    k('bills as b')
      .join('bill_lines as l', { 'l.shop_id': 'b.shop_id', 'l.bill_id': 'b.id' })
      .where({ 'b.shop_id': sid, 'b.status': 'active' })
      .whereRaw('b.created_at >= (?::date)::timestamp at time zone ?', [addDays(today, -29), tz])
      .whereRaw('l.taxable_paise < l.cost_paise * l.qty')
      .groupBy('l.item_id', 'l.name')
      .limit(20)
      .select(
        'l.item_id as item',
        'l.name',
        k.raw('sum(l.taxable_paise)::bigint as sales'),
        k.raw('sum(l.cost_paise * l.qty)::bigint as cost'),
      ),
  ])
  const all = sums as unknown as { head: string; month: string; amount: number }[]
  return unusual({
    month: all.filter(x => x.month === month),
    earlier: all.filter(x => x.month !== month),
    expenses: expenses as never,
    buys: buys as never,
    loss: loss as never,
  })
}
budgets.get(
  '/books/unusual',
  h(async (req, res) => {
    await see(req)
    res.json({ rows: await unusualOf(req.db, req.auth.shopId!, req.auth.timezone) })
  }),
)
