import { Router } from 'express'
import { z } from 'zod'
import { can, must } from '../perm'
import { ensureCategory } from '../categories'
import { h, httpError, id, like, localDate, mobile, paise, parse, ymd } from '../util'

export const employees = Router()
const ROLES = ['manager', 'cashier', 'salesperson', 'helper', 'delivery', 'accountant', 'staff'] as const

/** What people are paid needs view_salary on top of manage_employees. */
const hideSalary = <T extends object>(see: boolean, e: T) => see ? e : { ...e, salary_paise: undefined, total_paid: undefined }

employees.get('/employees', h(async (req, res) => {
  await must(req, 'manage_employees')
  const k = req.db, q = k('employees as e').where('e.shop_id', req.auth.shopId)
  if (req.query.status) q.where('e.status', String(req.query.status))
  if (req.query.role) q.where('e.role', String(req.query.role))
  if (req.query.q) q.where(b => b.whereILike('e.name', like(req.query.q)).orWhere('e.mobile', 'like', like(req.query.q)))
  const rows = await q.select('e.*', k.raw('(select coalesce(sum(amount),0)::bigint from salary_payments p where p.shop_id = e.shop_id and p.employee_id = e.id) as total_paid')).orderBy('e.status').orderByRaw('lower(e.name)')
  const see = await can(req, 'view_salary')
  res.json({ employees: rows.map(r => hideSalary(see, r)), active: rows.filter(r => r.status === 'active').length })
}))

const body = z.object({
  name: z.string().trim().min(1, 'Enter the name').max(80), mobile: mobile.optional(), address: z.string().trim().max(300).optional(), role: z.enum(ROLES).default('staff'),
  joiningDate: ymd.optional(), salaryPaise: paise.default(0), salaryType: z.enum(['monthly', 'daily', 'hourly']).default('monthly'), status: z.enum(['active', 'inactive']).default('active'), notes: z.string().max(500).optional(),
})
const row = (b: z.infer<typeof body>) => ({ name: b.name, mobile: b.mobile, address: b.address, role: b.role, joining_date: b.joiningDate, salary_paise: b.salaryPaise, salary_type: b.salaryType, status: b.status, notes: b.notes })

employees.post('/employees', h(async (req, res) => {
  await must(req, 'manage_employees')
  const [e] = await req.db('employees').insert({ ...row(parse(body, req.body)), shop_id: req.auth.shopId }).returning('*')
  res.status(201).json({ employee: hideSalary(await can(req, 'view_salary'), e) })
}))
employees.get('/employees/:id', h(async (req, res) => {
  await must(req, 'manage_employees')
  const e = await req.db('employees').where({ shop_id: req.auth.shopId, id: id(req) }).first()
  if (!e) throw httpError(404, 'Employee not found', 'NOT_FOUND')
  const month = localDate(req.auth.timezone).slice(0, 7)
  const [payments, attendance] = await Promise.all([
    req.db('salary_payments').where({ shop_id: req.auth.shopId, employee_id: e.id }).orderBy('paid_on', 'desc').orderBy('id', 'desc').limit(100),
    req.db('attendance').where({ shop_id: req.auth.shopId, employee_id: e.id }).whereRaw("to_char(day, 'YYYY-MM') = ?", [month]).orderBy('day'),
  ])
  const see = await can(req, 'view_salary')
  res.json({ employee: hideSalary(see, e), payments: see ? payments : [], attendance, month })
}))
employees.put('/employees/:id', h(async (req, res) => {
  await must(req, 'manage_employees')
  const see = await can(req, 'view_salary'), { salary_paise, salary_type, ...rest } = row(parse(body, req.body))
  const [e] = await req.db('employees').where({ shop_id: req.auth.shopId, id: id(req) }).update({ ...rest, ...(see ? { salary_paise, salary_type } : {}), updated_at: req.db.fn.now() }).returning('*')
  if (!e) throw httpError(404, 'Employee not found', 'NOT_FOUND')
  res.json({ employee: hideSalary(see, e) })
}))
// "Delete" means deactivate: salary history must stay.
employees.post('/employees/:id/deactivate', h(async (req, res) => {
  await must(req, 'manage_employees')
  const [e] = await req.db('employees').where({ shop_id: req.auth.shopId, id: id(req) }).update({ status: 'inactive', updated_at: req.db.fn.now() }).returning('*')
  if (!e) throw httpError(404, 'Employee not found', 'NOT_FOUND')
  res.json({ employee: hideSalary(await can(req, 'view_salary'), e) })
}))

// Salary payment: recorded once, and mirrored as an expense so profit reports include it.
employees.post('/employees/:id/salary', h(async (req, res) => {
  await must(req, 'manage_employees'); await must(req, 'view_salary')
  const b = parse(z.object({ amountPaise: paise.refine(v => v > 0, 'Amount must be more than ₹0'), period: z.string().regex(/^\d{4}-\d{2}$/), paidOn: ymd, mode: z.enum(['cash', 'upi', 'card', 'bank', 'other']).default('cash'), note: z.string().max(200).optional() }), req.body)
  const k = req.db, sid = req.auth.shopId!
  const e = await k('employees').where({ shop_id: sid, id: id(req) }).first()
  if (!e) throw httpError(404, 'Employee not found', 'NOT_FOUND')
  const [p] = await k('salary_payments').insert({ shop_id: sid, employee_id: e.id, amount: b.amountPaise, period: b.period, paid_on: b.paidOn, mode: b.mode, note: b.note, created_by: req.auth.userId }).returning('*')
  const catId = await ensureCategory(k, sid, 'Salary')
  await k('expenses').insert({ shop_id: sid, category: 'salary', category_id: catId, title: `Salary: ${e.name} (${b.period})`, amount: b.amountPaise, mode: b.mode, spent_on: b.paidOn, salary_payment_id: p.id, created_by: req.auth.userId })
  res.status(201).json({ payment: p })
}))
employees.delete('/employees/:id/salary/:pid', h(async (req, res) => {
  await must(req, 'manage_employees'); await must(req, 'view_salary')
  const pid = id(req, 'pid')
  const n = await req.db('salary_payments').where({ shop_id: req.auth.shopId, employee_id: id(req), id: pid }).del()
  if (!n) throw httpError(404, 'Payment not found', 'NOT_FOUND')
  await req.db('expenses').where({ shop_id: req.auth.shopId, salary_payment_id: pid }).del()
  res.status(204).end()
}))

employees.put('/employees/:id/attendance', h(async (req, res) => {
  await must(req, 'manage_employees')
  const b = parse(z.object({ day: ymd, status: z.enum(['present', 'absent', 'half_day', 'leave']) }), req.body)
  if (!(await req.db('employees').where({ shop_id: req.auth.shopId, id: id(req) }).first('id'))) throw httpError(404, 'Employee not found', 'NOT_FOUND')
  await req.db('attendance').insert({ shop_id: req.auth.shopId, employee_id: id(req), ...b }).onConflict(['shop_id', 'employee_id', 'day']).merge()
  res.json({ ok: true })
}))

// Shop-level roles and what each may do (the Permissions screen).
employees.get('/permissions', h(async (req, res) => {
  res.json({ permissions: await req.db('role_permissions').where({ shop_id: req.auth.shopId }).orderBy(['role', 'permission']) })
}))
