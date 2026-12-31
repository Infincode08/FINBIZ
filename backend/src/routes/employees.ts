import { Router, type Request } from 'express'
import { z } from 'zod'
import { can, must } from '../perm'
import { audit } from '../guard'
import { ensureCategory } from '../categories'
import { monthSheet, offDay, type Rules } from '../attendance'
import { branchOf, onBranch, viewBranch } from '../branch'
import { openDay } from '../books-lock'
import { h, httpError, id, like, localDate, mobile, paise, parse, ymd } from '../util'

export const employees = Router()
const ROLES = ['manager', 'cashier', 'salesperson', 'helper', 'delivery', 'accountant', 'staff'] as const

/** What people are paid needs view_salary on top of manage_employees. */
const hideSalary = <T extends object>(see: boolean, e: T) => (see ? e : { ...e, salary_paise: undefined, total_paid: undefined })

employees.get(
  '/employees',
  h(async (req, res) => {
    await must(req, 'manage_employees')
    const k = req.db,
      q = k('employees as e')
        .where('e.shop_id', req.auth.shopId)
        .modify(onBranch(await viewBranch(req), 'e.branch_id'))
    if (req.query.status) q.where('e.status', String(req.query.status))
    if (req.query.role) q.where('e.role', String(req.query.role))
    if (req.query.q) q.where(b => b.whereILike('e.name', like(req.query.q)).orWhere('e.mobile', 'like', like(req.query.q)))
    const rows = await q
      .select(
        'e.*',
        k.raw(
          '(select coalesce(sum(amount),0)::bigint from salary_payments p where p.shop_id = e.shop_id and p.employee_id = e.id) as total_paid',
        ),
      )
      .orderBy('e.status')
      .orderByRaw('lower(e.name)')
    const see = await can(req, 'view_salary')
    res.json({
      employees: rows.map((r: { status: string }) => hideSalary(see, r)),
      active: rows.filter((r: { status: string }) => r.status === 'active').length,
    })
  }),
)

const body = z.object({
  name: z.string().trim().min(1, 'Enter the name').max(80),
  mobile: mobile.optional(),
  address: z.string().trim().max(300).optional(),
  role: z.enum(ROLES).default('staff'),
  joiningDate: ymd.optional(),
  salaryPaise: paise.default(0),
  salaryType: z.enum(['monthly', 'daily', 'hourly']).default('monthly'),
  status: z.enum(['active', 'inactive']).default('active'),
  notes: z.string().max(500).optional(),
  branchId: z.number().int().positive().nullable().optional(),
})
const row = (b: z.infer<typeof body>) => ({
  name: b.name,
  mobile: b.mobile,
  address: b.address,
  role: b.role,
  joining_date: b.joiningDate,
  salary_paise: b.salaryPaise,
  salary_type: b.salaryType,
  status: b.status,
  notes: b.notes,
})
/** The branch asked for, if it is this shop's; otherwise where the person adding works. */
async function branchCol(req: Request, asked?: number | null) {
  const here = await branchOf(req)
  if (here.pinned || asked === undefined) return here.id
  if (asked && !(await req.db('branches').where({ shop_id: req.auth.shopId, id: asked }).first('id')))
    throw httpError(400, 'Branch not found')
  return asked
}

employees.post(
  '/employees',
  h(async (req, res) => {
    await must(req, 'manage_employees')
    const b = parse(body, req.body)
    const [e] = await req
      .db('employees')
      .insert({ ...row(b), branch_id: await branchCol(req, b.branchId), shop_id: req.auth.shopId })
      .returning('*')
    res.status(201).json({ employee: hideSalary(await can(req, 'view_salary'), e) })
  }),
)
employees.get(
  '/employees/:id',
  h(async (req, res) => {
    await must(req, 'manage_employees')
    const e = await req
      .db('employees')
      .where({ shop_id: req.auth.shopId, id: id(req) })
      .first()
    if (!e) throw httpError(404, 'Employee not found', 'NOT_FOUND')
    const month = monthOf(req),
      sid = req.auth.shopId!
    const [payments, attendance, rules, changes, paid] = await Promise.all([
      req.db('salary_payments').where({ shop_id: sid, employee_id: e.id }).orderBy('paid_on', 'desc').orderBy('id', 'desc').limit(100),
      req.db('attendance').where({ shop_id: sid, employee_id: e.id }).whereBetween('day', monthEnds(month)).orderBy('day'),
      rulesOf(req),
      req
        .db('audit_logs as a')
        .leftJoin('users as u', 'u.id', 'a.actor_id')
        .where({ 'a.shop_id': sid, 'a.action': 'attendance.change', 'a.target_id': String(e.id) })
        .orderBy('a.id', 'desc')
        .limit(20)
        .select('a.meta', 'a.created_at', 'u.name as by'),
      req
        .db('salary_payments')
        .where({ shop_id: sid, employee_id: e.id, period: month })
        .first(req.db.raw('coalesce(sum(amount),0)::bigint as n')),
    ])
    const see = await can(req, 'view_salary'),
      { due, ...totals } = monthSheet(e, month, attendance, rules, localDate(req.auth.timezone))
    res.json({
      employee: hideSalary(see, e),
      payments: see ? payments : [],
      attendance,
      month,
      rules,
      changes: changes.map(c => ({ ...c.meta, by: c.by, at: c.created_at })),
      sheet: { ...totals, ...(see && { due, paid: paid.n }) },
    })
  }),
)
employees.put(
  '/employees/:id',
  h(async (req, res) => {
    await must(req, 'manage_employees')
    const see = await can(req, 'view_salary'),
      b = parse(body, req.body),
      { salary_paise, salary_type, ...rest } = row(b)
    const [e] = await req
      .db('employees')
      .where({ shop_id: req.auth.shopId, id: id(req) })
      .update({
        ...rest,
        ...(see ? { salary_paise, salary_type } : {}),
        ...(b.branchId !== undefined && { branch_id: await branchCol(req, b.branchId) }),
        updated_at: req.db.fn.now(),
      })
      .returning('*')
    if (!e) throw httpError(404, 'Employee not found', 'NOT_FOUND')
    res.json({ employee: hideSalary(see, e) })
  }),
)
// "Delete" means deactivate: salary history must stay.
employees.post(
  '/employees/:id/deactivate',
  h(async (req, res) => {
    await must(req, 'manage_employees')
    const [e] = await req
      .db('employees')
      .where({ shop_id: req.auth.shopId, id: id(req) })
      .update({ status: 'inactive', updated_at: req.db.fn.now() })
      .returning('*')
    if (!e) throw httpError(404, 'Employee not found', 'NOT_FOUND')
    res.json({ employee: hideSalary(await can(req, 'view_salary'), e) })
  }),
)

// Salary payment: recorded once, and mirrored as an expense so profit reports include it.
employees.post(
  '/employees/:id/salary',
  h(async (req, res) => {
    await must(req, 'manage_employees')
    await must(req, 'view_salary')
    const b = parse(
      z.object({
        amountPaise: paise.refine(v => v > 0, 'Amount must be more than ₹0'),
        period: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
        paidOn: ymd,
        mode: z.enum(['cash', 'upi', 'card', 'bank', 'other']).default('cash'),
        note: z.string().max(200).optional(),
      }),
      req.body,
    )
    const k = req.db,
      sid = req.auth.shopId!
    const e = await k('employees')
      .where({ shop_id: sid, id: id(req) })
      .first()
    if (!e) throw httpError(404, 'Employee not found', 'NOT_FOUND')
    await openDay(req, b.paidOn)
    const [p] = await k('salary_payments')
      .insert({
        shop_id: sid,
        employee_id: e.id,
        amount: b.amountPaise,
        period: b.period,
        paid_on: b.paidOn,
        mode: b.mode,
        note: b.note,
        created_by: req.auth.userId,
      })
      .returning('*')
    const catId = await ensureCategory(k, sid, 'Salary')
    await k('expenses').insert({
      shop_id: sid,
      category: 'salary',
      category_id: catId,
      title: `Salary: ${e.name} (${b.period})`,
      amount: b.amountPaise,
      mode: b.mode,
      spent_on: b.paidOn,
      salary_payment_id: p.id,
      branch_id: e.branch_id,
      created_by: req.auth.userId,
    })
    res.status(201).json({ payment: p })
  }),
)
employees.delete(
  '/employees/:id/salary/:pid',
  h(async (req, res) => {
    await must(req, 'manage_employees')
    await must(req, 'view_salary')
    const pid = id(req, 'pid')
    const p = await req
      .db('salary_payments')
      .where({ shop_id: req.auth.shopId, employee_id: id(req), id: pid })
      .first()
    if (!p) throw httpError(404, 'Payment not found', 'NOT_FOUND')
    await openDay(req, p.paid_on)
    await req.db('salary_payments').where({ id: pid }).del()
    await audit(req.db, { type: 'user', id: req.auth.userId }, 'salary.delete', {
      shopId: req.auth.shopId,
      targetType: 'employee',
      targetId: p.employee_id,
      meta: { from: { amount: p.amount, mode: p.mode, day: p.paid_on } },
    })
    await req.db('expenses').where({ shop_id: req.auth.shopId, salary_payment_id: pid }).del()
    res.status(204).end()
  }),
)

// ---------- attendance ----------
const monthOf = (req: Request) => {
  const m = String(req.query.month || localDate(req.auth.timezone).slice(0, 7))
  if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(m)) throw httpError(400, 'Month must be YYYY-MM')
  return m
}
const monthEnds = (m: string): [string, string] => [
  `${m}-01`,
  new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5)), 0)).toISOString().slice(0, 10),
]
async function rulesOf(req: Request): Promise<Rules> {
  const [s, holidays] = await Promise.all([
    req.db('shops').where({ id: req.auth.shopId }).first('weekly_off', 'paid_leaves'),
    req.db('holidays').where({ shop_id: req.auth.shopId }).orderBy('day').select('day', 'name'),
  ])
  return { weeklyOff: s.weekly_off, paidLeaves: s.paid_leaves, holidays }
}
const time = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must be HH:MM')
  .nullable()
const markBody = z.object({ status: z.enum(['present', 'absent', 'half_day', 'leave']), inTime: time.optional(), outTime: time.optional() })

/** Marks one day. A changed mark is written to the activity log with what it was before. */
async function mark(req: Request, day: string, marks: (z.infer<typeof markBody> & { employeeId: number })[]) {
  const k = req.db,
    sid = req.auth.shopId!,
    ids = marks.map(m => m.employeeId)
  if (day > localDate(req.auth.timezone)) throw httpError(400, 'This day has not come yet', 'FUTURE_DAY')
  if ((await k('employees').where({ shop_id: sid }).whereIn('id', ids).select('id')).length !== new Set(ids).size)
    throw httpError(404, 'Employee not found', 'NOT_FOUND')
  const old = new Map(
    (await k('attendance').where({ shop_id: sid, day }).whereIn('employee_id', ids).forUpdate()).map(a => [a.employee_id, a]),
  )
  for (const m of marks) {
    const was = old.get(m.employeeId),
      works = m.status === 'present' || m.status === 'half_day'
    const row = {
      status: m.status,
      in_time: works ? (m.inTime === undefined ? (was?.in_time ?? null) : m.inTime) : null,
      out_time: works ? (m.outTime === undefined ? (was?.out_time ?? null) : m.outTime) : null,
    }
    if (was && was.status === row.status && was.in_time === row.in_time && was.out_time === row.out_time) continue
    await k('attendance')
      .insert({ shop_id: sid, employee_id: m.employeeId, day, ...row, marked_by: req.auth.userId, updated_at: k.fn.now() })
      .onConflict(['shop_id', 'employee_id', 'day'])
      .merge()
    if (was)
      await audit(k, { type: 'user', id: req.auth.userId }, 'attendance.change', {
        shopId: sid,
        targetType: 'employee',
        targetId: m.employeeId,
        meta: {
          day,
          from: { status: was.status, in: was.in_time, out: was.out_time },
          to: { status: row.status, in: row.in_time, out: row.out_time },
        },
      })
  }
}
employees.put(
  '/employees/:id/attendance',
  h(async (req, res) => {
    await must(req, 'manage_employees')
    const { day, ...m } = parse(markBody.extend({ day: ymd }), req.body)
    await mark(req, day, [{ ...m, employeeId: id(req) }])
    res.json({ ok: true })
  }),
)
employees.get(
  '/attendance',
  h(async (req, res) => {
    await must(req, 'manage_employees')
    const day = req.query.day ? parse(ymd, req.query.day) : localDate(req.auth.timezone),
      sid = req.auth.shopId
    const [rows, rules] = await Promise.all([
      // someone who has left still shows on the days they were marked
      req
        .db('employees as e')
        .leftJoin('attendance as a', j => j.on('a.shop_id', 'e.shop_id').andOn('a.employee_id', 'e.id').andOnVal('a.day', day))
        .where('e.shop_id', sid)
        .where(b => b.where('e.status', 'active').orWhereNotNull('a.id'))
        .where(b => b.whereNull('e.joining_date').orWhere('e.joining_date', '<=', day).orWhereNotNull('a.id'))
        .orderByRaw('lower(e.name)')
        .select('e.id', 'e.name', 'e.role', 'a.status', 'a.in_time', 'a.out_time'),
      rulesOf(req),
    ])
    res.json({ day, today: localDate(req.auth.timezone), off: offDay(day, rules), employees: rows })
  }),
)
employees.put(
  '/attendance',
  h(async (req, res) => {
    await must(req, 'manage_employees')
    const b = parse(
      z.object({
        day: ymd,
        marks: z
          .array(markBody.extend({ employeeId: z.number().int().positive() }))
          .min(1)
          .max(500),
      }),
      req.body,
    )
    await mark(req, b.day, b.marks)
    res.json({ ok: true })
  }),
)
employees.get(
  '/attendance/month',
  h(async (req, res) => {
    await must(req, 'manage_employees')
    const k = req.db,
      sid = req.auth.shopId,
      month = monthOf(req),
      today = localDate(req.auth.timezone)
    const [emps, marks, paid, rules, see] = await Promise.all([
      k('employees').where({ shop_id: sid }).orderByRaw('lower(name)'),
      k('attendance').where({ shop_id: sid }).whereBetween('day', monthEnds(month)),
      k('salary_payments')
        .where({ shop_id: sid, period: month })
        .groupBy('employee_id')
        .select('employee_id', k.raw('sum(amount)::bigint as n')),
      rulesOf(req),
      can(req, 'view_salary'),
    ])
    const by = Object.groupBy(marks, m => m.employee_id)
    res.json({
      month,
      employees: emps
        .filter(e => e.status === 'active' || by[e.id])
        .map(e => {
          const { due, ...totals } = monthSheet(e, month, by[e.id] ?? [], rules, today)
          return {
            id: e.id,
            name: e.name,
            role: e.role,
            ...totals,
            ...(see && { due, paid: paid.find(p => p.employee_id === e.id)?.n ?? 0 }),
          }
        }),
    })
  }),
)
employees.get(
  '/attendance/rules',
  h(async (req, res) => {
    await must(req, 'manage_employees')
    const r = await req.db('automation_rules').where({ shop_id: req.auth.shopId, key: 'attendance' }).first()
    res.json({ ...(await rulesOf(req)), reminderHour: r?.enabled ? (r.config.hour ?? 11) : null })
  }),
)
employees.put(
  '/attendance/rules',
  h(async (req, res) => {
    await must(req, 'manage_settings')
    const b = parse(
      z.object({
        weeklyOff: z.number().int().min(0).max(6).nullable(),
        paidLeaves: z.number().int().min(0).max(31),
        reminderHour: z.number().int().min(0).max(23).nullable(),
        holidays: z
          .array(z.object({ day: ymd, name: z.string().trim().min(1, 'Enter the holiday name').max(60) }))
          .max(200)
          .refine(l => new Set(l.map(x => x.day)).size === l.length, 'The same day is there twice'),
      }),
      req.body,
    )
    const k = req.db,
      sid = req.auth.shopId!
    await k('shops').where({ id: sid }).update({ weekly_off: b.weeklyOff, paid_leaves: b.paidLeaves })
    await k('holidays').where({ shop_id: sid }).del()
    if (b.holidays.length) await k('holidays').insert(b.holidays.map(x => ({ ...x, shop_id: sid })))
    await k('automation_rules')
      .insert({
        shop_id: sid,
        key: 'attendance',
        schedule: `daily ${String(b.reminderHour ?? 11).padStart(2, '0')}:00`,
        enabled: b.reminderHour !== null,
        config: JSON.stringify({ hour: b.reminderHour ?? 11 }),
      })
      .onConflict(['shop_id', 'key'])
      .merge()
    await audit(k, { type: 'user', id: req.auth.userId }, 'attendance.rules', { shopId: sid, meta: b })
    res.json({ ok: true })
  }),
)

// Shop-level roles and what each may do (the Permissions screen).
employees.get(
  '/permissions',
  h(async (req, res) => {
    res.json({ permissions: await req.db('role_permissions').where({ shop_id: req.auth.shopId }).orderBy(['role', 'permission']) })
  }),
)
