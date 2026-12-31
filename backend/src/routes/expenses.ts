import { Router, raw } from 'express'
import { z } from 'zod'
import { can, must } from '../perm'
import { saveUpload } from '../storage'
import { csv, rupees } from '../csv'
import { ensureCategory } from '../categories'
import { audit } from '../guard'
import { branchOf, onBranch, viewBranch } from '../branch'
import { openDay } from '../books-lock'
import { h, httpError, id, like, localDate, paise, parse, ymd } from '../util'
import type { Request } from 'express'

export const expenses = Router()
const MODES = ['cash', 'upi', 'card', 'bank', 'other'] as const

expenses.get(
  '/expense-categories',
  h(async (req, res) => {
    res.json({ categories: await req.db('expense_categories').where({ shop_id: req.auth.shopId }).orderByRaw('lower(name)') })
  }),
)
expenses.post(
  '/expense-categories',
  h(async (req, res) => {
    await must(req, 'manage_expenses')
    const { name, kind } = parse(
      z.object({
        name: z.string().trim().min(1, 'Enter a category name').max(60),
        kind: z.enum(['direct', 'operating', 'interest', 'tax']).optional(),
      }),
      req.body,
    )
    const cid = await ensureCategory(req.db, req.auth.shopId!, name)
    if (kind) await req.db('expense_categories').where({ shop_id: req.auth.shopId, id: cid }).update({ kind })
    res.status(201).json({ category: await req.db('expense_categories').where({ id: cid }).first() })
  }),
)
expenses.delete(
  '/expense-categories/:id',
  h(async (req, res) => {
    await must(req, 'manage_expenses')
    const used = await req
      .db('expenses')
      .where({ shop_id: req.auth.shopId, category_id: id(req) })
      .first('id')
    if (used) throw httpError(409, 'This category has expenses. Move or delete them first.', 'IN_USE')
    await req
      .db('expense_categories')
      .where({ shop_id: req.auth.shopId, id: id(req) })
      .del()
    res.status(204).end()
  }),
)

// Salary payments are mirrored as expenses, so their names and amounts need view_salary here too.
async function filtered(req: Request) {
  const tz = req.auth.timezone,
    today = localDate(tz)
  const from = String(req.query.from || today.slice(0, 8) + '01'),
    to = String(req.query.to || today)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) throw httpError(400, 'Dates must be YYYY-MM-DD')
  const q = req
    .db('expenses as e')
    .leftJoin('expense_categories as c', 'c.id', 'e.category_id')
    .where('e.shop_id', req.auth.shopId)
    .whereBetween('e.spent_on', [from, to])
    .modify(onBranch(await viewBranch(req), 'e.branch_id'))
  if (req.query.q) q.where(b => b.whereILike('e.title', like(req.query.q)).orWhereILike('e.notes', like(req.query.q)))
  if (req.query.categoryId) q.where('e.category_id', Number(req.query.categoryId))
  if (req.query.mode) q.where('e.mode', String(req.query.mode))
  const salaries = await can(req, 'view_salary')
  if (!salaries) q.whereNull('e.salary_payment_id')
  return { q, from, to, salaries }
}

// List + every summary the charts need, all from the database for the chosen range.
expenses.get(
  '/expenses',
  h(async (req, res) => {
    await must(req, 'manage_expenses')
    const k = req.db,
      { q, from, to, salaries } = await filtered(req)
    const [entries, byCategory, byDay, byMonth, total] = await Promise.all([
      q
        .clone()
        .select('e.*', k.raw("coalesce(c.name, e.category, 'Uncategorised') as category_name"))
        .orderBy('e.spent_on', 'desc')
        .orderBy('e.id', 'desc')
        .limit(500),
      q
        .clone()
        .select(
          k.raw("coalesce(c.name, e.category, 'Uncategorised') as category"),
          k.raw('sum(e.amount)::bigint as total'),
          k.raw('count(*)::int as count'),
        )
        .groupByRaw('1')
        .orderBy('total', 'desc'),
      q
        .clone()
        .select(k.raw("to_char(e.spent_on, 'YYYY-MM-DD') as day"), k.raw('sum(e.amount)::bigint as total'))
        .groupByRaw('1')
        .orderBy('day'),
      k('expenses')
        .where({ shop_id: req.auth.shopId })
        .where('spent_on', '>=', k.raw("(date_trunc('month', ?::date) - interval '5 months')::date", [to]))
        .where('spent_on', '<=', to)
        .modify(m => {
          if (!salaries) m.whereNull('salary_payment_id')
        })
        .select(k.raw("to_char(spent_on, 'YYYY-MM') as month"), k.raw('sum(amount)::bigint as total'))
        .groupByRaw('1')
        .orderBy('month'),
      q.clone().first(k.raw('coalesce(sum(e.amount),0)::bigint as total'), k.raw('count(*)::int as count')),
    ])
    res.json({ from, to, total: total.total, count: total.count, entries, byCategory, byDay, byMonth })
  }),
)

expenses.get(
  '/expenses/export.csv',
  h(async (req, res) => {
    await must(req, 'export_data')
    const { q } = await filtered(req)
    const rows = await q.select('e.*', req.db.raw("coalesce(c.name, e.category, '') as category_name")).orderBy('e.spent_on')
    res.setHeader('Content-Type', 'text/csv; charset=utf-8')
    res.setHeader('Content-Disposition', 'attachment; filename="expenses.csv"')
    res.send(
      csv([
        ['Date', 'Category', 'Description', 'Amount (INR)', 'Payment method', 'Notes'],
        ...rows.map((r: Record<string, any>) => [r.spent_on, r.category_name, r.title, rupees(r.amount), r.mode, r.notes]),
      ]),
    )
  }),
)

async function categoryId(req: Request, b: { categoryId?: number; categoryName?: string }) {
  if (b.categoryId) {
    if (!(await req.db('expense_categories').where({ shop_id: req.auth.shopId, id: b.categoryId }).first('id')))
      throw httpError(400, 'Category not found')
    return b.categoryId
  }
  if (b.categoryName) {
    return ensureCategory(req.db, req.auth.shopId!, b.categoryName)
  }
  throw httpError(400, 'Pick or create a category', 'VALIDATION')
}
const body = z.object({
  categoryId: z.number().int().positive().optional(),
  categoryName: z.string().trim().min(1).max(60).optional(),
  title: z.string().trim().min(1, 'Enter a description').max(200),
  amountPaise: paise.refine(v => v > 0, 'Amount must be more than ₹0'),
  mode: z.enum(MODES).default('cash'),
  spentOn: ymd,
  notes: z.string().max(500).optional(),
  attachmentFileId: z.uuid().optional(),
})

expenses.post(
  '/expenses',
  h(async (req, res) => {
    await must(req, 'manage_expenses')
    const b = parse(body, req.body)
    await openDay(req, b.spentOn)
    const cid = await categoryId(req, b)
    const [e] = await req
      .db('expenses')
      .insert({
        shop_id: req.auth.shopId,
        category: 'custom',
        category_id: cid,
        title: b.title,
        amount: b.amountPaise,
        mode: b.mode,
        spent_on: b.spentOn,
        notes: b.notes,
        attachment_file_id: b.attachmentFileId,
        branch_id: (await branchOf(req)).id,
        created_by: req.auth.userId,
      })
      .returning('*')
    res.status(201).json({ expense: e })
  }),
)
/** What the edit history keeps of an expense. */
const brief = (e: Record<string, unknown>) => ({
  title: e.title,
  amount: e.amount,
  mode: e.mode,
  day: e.spent_on,
  categoryId: e.category_id,
})
expenses.put(
  '/expenses/:id',
  h(async (req, res) => {
    await must(req, 'manage_expenses')
    const b = parse(body, req.body),
      cid = await categoryId(req, b)
    const was = await req
      .db('expenses')
      .where({ shop_id: req.auth.shopId, id: id(req) })
      .whereNull('salary_payment_id')
      .forUpdate()
      .first()
    if (!was) throw httpError(404, 'Expense not found, or it is a salary payment (cancel it from Employees)', 'NOT_FOUND')
    await openDay(req, was.spent_on, b.spentOn)
    const [e] = await req
      .db('expenses')
      .where({ id: was.id })
      .update({
        category_id: cid,
        title: b.title,
        amount: b.amountPaise,
        mode: b.mode,
        spent_on: b.spentOn,
        notes: b.notes,
        attachment_file_id: b.attachmentFileId,
        updated_at: req.db.fn.now(),
      })
      .returning('*')
    await audit(req.db, { type: 'user', id: req.auth.userId }, 'expense.update', {
      shopId: req.auth.shopId,
      targetType: 'expense',
      targetId: was.id,
      meta: { from: brief(was), to: brief(e) },
    })
    res.json({ expense: e })
  }),
)
expenses.delete(
  '/expenses/:id',
  h(async (req, res) => {
    await must(req, 'manage_expenses')
    const was = await req
      .db('expenses')
      .where({ shop_id: req.auth.shopId, id: id(req) })
      .whereNull('salary_payment_id')
      .forUpdate()
      .first()
    if (!was) throw httpError(404, 'Expense not found, or it is a salary payment (cancel it from Employees)', 'NOT_FOUND')
    await openDay(req, was.spent_on)
    await req.db('expenses').where({ id: was.id }).del()
    await audit(req.db, { type: 'user', id: req.auth.userId }, 'expense.delete', {
      shopId: req.auth.shopId,
      targetType: 'expense',
      targetId: was.id,
      meta: { from: brief(was) },
    })
    res.status(204).end()
  }),
)
expenses.post(
  '/expenses/attachment',
  raw({ type: '*/*', limit: '6mb' }),
  h(async (req, res) => {
    await must(req, 'manage_expenses')
    res
      .status(201)
      .json({
        fileId: await saveUpload(req.db, req.body, { shopId: req.auth.shopId!, kind: 'receipt', userId: req.auth.userId, allowPdf: true }),
      })
  }),
)

// Recurring expenses (rent etc.): created automatically each month by the scheduler.
expenses.get(
  '/expenses/recurring',
  h(async (req, res) => {
    await must(req, 'manage_expenses')
    res.json({ recurring: await req.db('recurring_expenses').where({ shop_id: req.auth.shopId }).orderBy('day_of_month') })
  }),
)
expenses.post(
  '/expenses/recurring',
  h(async (req, res) => {
    await must(req, 'manage_expenses')
    const b = parse(
      z.object({
        categoryName: z.string().trim().min(1).max(60),
        title: z.string().trim().min(1).max(200),
        amountPaise: paise.refine(v => v > 0),
        dayOfMonth: z.number().int().min(1).max(28),
      }),
      req.body,
    )
    const [r] = await req
      .db('recurring_expenses')
      .insert({ shop_id: req.auth.shopId, category: b.categoryName, title: b.title, amount: b.amountPaise, day_of_month: b.dayOfMonth })
      .returning('*')
    res.status(201).json({ recurring: r })
  }),
)
expenses.delete(
  '/expenses/recurring/:id',
  h(async (req, res) => {
    await must(req, 'manage_expenses')
    await req
      .db('recurring_expenses')
      .where({ shop_id: req.auth.shopId, id: id(req) })
      .del()
    res.status(204).end()
  }),
)
