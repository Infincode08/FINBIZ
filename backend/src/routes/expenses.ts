import { Router } from 'express'
import { z } from 'zod'
import { db } from '../db'
import { h, id, paise, parse } from '../util'

export const expenses = Router()
const CATS = ['rent', 'salary', 'electricity', 'transport', 'tea_snacks', 'other'] as const

expenses.get('/expenses', h(async (req, res) => {
  const month = String(req.query.month ?? new Date().toISOString().slice(0, 7))
  if (!/^\d{4}-\d{2}$/.test(month)) return res.status(400).json({ error: 'month must be YYYY-MM' })
  const sid = req.auth.shopId, start = `${month}-01`
  const inMonth = () => db('expenses').where({ shop_id: sid }).where('spent_on', '>=', start).where('spent_on', '<', db.raw(`(?::date + interval '1 month')`, [start]))
  const [entries, byCategory, budgets, recurring, prev] = await Promise.all([
    inMonth().orderBy('spent_on', 'desc'),
    inMonth().select('category', db.raw('sum(amount)::bigint as total')).groupBy('category'),
    db('expense_budgets').where({ shop_id: sid }),
    db('recurring_expenses').where({ shop_id: sid }).orderBy('day_of_month'),
    db('expenses').where({ shop_id: sid }).where('spent_on', '>=', db.raw(`(?::date - interval '1 month')`, [start])).where('spent_on', '<', start).first(db.raw('coalesce(sum(amount),0)::bigint as total')),
  ])
  const total = byCategory.reduce((s, c) => s + c.total, 0)
  res.json({ month, total, previousMonthTotal: prev.total, byCategory, entries, recurring,
    budgets: budgets.map(b => ({ ...b, spent: byCategory.find(c => c.category === b.category)?.total ?? 0 })) })
}))

const body = z.object({ category: z.enum(CATS), title: z.string().min(1), amountPaise: paise.refine(v => v > 0), mode: z.enum(['cash', 'upi', 'card']).default('cash'), spentOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), receiptUrl: z.string().optional() })
expenses.post('/expenses', h(async (req, res) => {
  const b = parse(body, req.body)
  const [e] = await db('expenses').insert({ shop_id: req.auth.shopId, category: b.category, title: b.title, amount: b.amountPaise, mode: b.mode, spent_on: b.spentOn, receipt_url: b.receiptUrl }).returning('*')
  res.status(201).json({ expense: e })
}))
expenses.delete('/expenses/:id', h(async (req, res) => { await db('expenses').where({ shop_id: req.auth.shopId, id: id(req) }).del(); res.status(204).end() }))

expenses.put('/expenses/budgets', h(async (req, res) => {
  const { budgets } = parse(z.object({ budgets: z.array(z.object({ category: z.enum(CATS), monthlyLimitPaise: paise })) }), req.body)
  for (const b of budgets) await db('expense_budgets').insert({ shop_id: req.auth.shopId, category: b.category, monthly_limit: b.monthlyLimitPaise }).onConflict(['shop_id', 'category']).merge()
  res.json({ ok: true })
}))
expenses.post('/expenses/recurring', h(async (req, res) => {
  const b = parse(z.object({ category: z.enum(CATS), title: z.string().min(1), amountPaise: paise, dayOfMonth: z.number().int().min(1).max(28) }), req.body)
  const [r] = await db('recurring_expenses').insert({ shop_id: req.auth.shopId, category: b.category, title: b.title, amount: b.amountPaise, day_of_month: b.dayOfMonth }).returning('*')
  res.status(201).json({ recurring: r })
}))
