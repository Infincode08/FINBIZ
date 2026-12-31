import { Router } from 'express'
import { z } from 'zod'
import { hideProfit, must } from '../perm'
import { payCustomer } from '../ledger'
import { h, httpError, id, like, mobile, page, paise, parse, ymd } from '../util'

export const customers = Router()
const MODES = ['cash', 'upi', 'card', 'bank', 'other'] as const

const stats = (k: import('knex').Knex, sid: number) =>
  k('customers as c')
    .where('c.shop_id', sid)
    .select(
      'c.*',
      k.raw("(select count(*)::int from bills b where b.customer_id = c.id and b.status = 'active') as visits"),
      k.raw("(select coalesce(sum(total - returned),0)::bigint from bills b where b.customer_id = c.id and b.status = 'active') as spent"),
      k.raw('(select max(created_at) from bills b where b.customer_id = c.id) as last_visit'),
      k.raw(
        '(select coalesce(sum(amount),0)::bigint from khata_entries e where e.shop_id = c.shop_id and e.customer_id = c.id) as balance',
      ),
      k.raw(
        "(select min(coalesce(due_date, (b.created_at at time zone 'Asia/Kolkata')::date + 30)) from bills b where b.customer_id = c.id and b.status = 'active' and b.total - b.returned > b.amount_paid) as oldest_due",
      ),
    )

// Segments: due (udhaar), overdue, vip (₹25k+), regular (5+ visits), new (30 days), inactive (no bill in 60 days)
customers.get(
  '/customers',
  h(async (req, res) => {
    const k = req.db,
      sid = req.auth.shopId!,
      { limit, offset } = page(req.query)
    const q = k.from(stats(k, sid).as('s'))
    if (req.query.q) q.where(b => b.whereILike('name', like(req.query.q)).orWhere('mobile', 'like', like(req.query.q)))
    const seg = req.query.segment
    if (seg === 'due') q.where('balance', '>', 0)
    if (seg === 'overdue') q.where('balance', '>', 0).whereRaw('oldest_due < current_date')
    if (seg === 'vip') q.where('spent', '>=', 2500000)
    if (seg === 'regular') q.where('visits', '>=', 5)
    if (seg === 'new') q.whereRaw("created_at > now() - interval '30 days'")
    if (seg === 'inactive') q.whereRaw("last_visit < now() - interval '60 days'")
    const [rows, totals, found] = await Promise.all([
      q
        .clone()
        .orderByRaw(
          req.query.sort === 'spent' ? 'spent desc' : req.query.sort === 'balance' ? 'balance desc' : 'last_visit desc nulls last',
        )
        .orderBy('id')
        .limit(limit)
        .offset(offset),
      k
        .from(stats(k, sid).as('s'))
        .first(k.raw('count(*)::int as customers'), k.raw('coalesce(sum(greatest(balance,0)),0)::bigint as udhaar')),
      q.clone().count<{ n: number }[]>('* as n').first(),
    ])
    res.json({ customers: rows, totals, total: Number(found?.n ?? 0) })
  }),
)

const body = z.object({
  name: z.string().trim().min(1, 'Enter the name').max(80),
  mobile,
  whatsapp: mobile.or(z.literal('')).optional(),
  email: z.string().trim().max(254).optional(),
  address: z.string().trim().max(300).optional(),
  birthday: ymd.nullish(),
  anniversary: ymd.nullish(),
  udhaarReminders: z.boolean().optional(),
  whatsappOptIn: z.boolean().optional(),
})
const row = (b: z.infer<typeof body>) => ({
  name: b.name,
  mobile: b.mobile,
  whatsapp: b.whatsapp || null,
  email: b.email || null,
  address: b.address || null,
  birthday: b.birthday ?? null,
  anniversary: b.anniversary ?? null,
  udhaar_reminders: b.udhaarReminders,
  whatsapp_opt_in: b.whatsappOptIn,
})
const clean = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined))

customers.post(
  '/customers',
  h(async (req, res) => {
    await must(req, 'manage_customers')
    const b = parse(body, req.body)
    const dup = await req.db('customers').where({ shop_id: req.auth.shopId, mobile: b.mobile }).first('id', 'name')
    if (dup) throw httpError(409, `${dup.name} already has this mobile number`, 'DUPLICATE', { customerId: dup.id })
    const [c] = await req
      .db('customers')
      .insert({ ...clean(row(b)), shop_id: req.auth.shopId })
      .returning('*')
    res.status(201).json({ customer: c })
  }),
)

customers.get(
  '/customers/:id',
  h(async (req, res) => {
    const c = await stats(req.db, req.auth.shopId!).where('c.id', id(req)).first()
    if (!c) throw httpError(404, 'Customer not found', 'NOT_FOUND')
    const [ledger, bills] = await Promise.all([
      req.db('khata_entries').where({ shop_id: req.auth.shopId, customer_id: c.id }).orderBy('id', 'asc'),
      req.db('bills').where({ shop_id: req.auth.shopId, customer_id: c.id }).orderBy('created_at', 'desc').limit(50),
    ])
    let run = 0
    res.json({
      customer: c,
      ledger: ledger.map(e => ({ ...e, balance: (run += e.amount) })).reverse(),
      bills: await Promise.all(bills.map(b => hideProfit(req, b))),
    })
  }),
)

customers.put(
  '/customers/:id',
  h(async (req, res) => {
    await must(req, 'manage_customers')
    const b = parse(body, req.body)
    const dup = await req
      .db('customers')
      .where({ shop_id: req.auth.shopId, mobile: b.mobile })
      .whereNot({ id: id(req) })
      .first('name')
    if (dup) throw httpError(409, `${dup.name} already has this mobile number`, 'DUPLICATE')
    const [c] = await req
      .db('customers')
      .where({ shop_id: req.auth.shopId, id: id(req) })
      .update({ ...clean(row(b)), updated_at: req.db.fn.now() })
      .returning('*')
    if (!c) throw httpError(404, 'Customer not found', 'NOT_FOUND')
    res.json({ customer: c })
  }),
)

customers.post(
  '/customers/:id/payments',
  h(async (req, res) => {
    await must(req, 'record_payment')
    const b = parse(
      z.object({
        amountPaise: paise.refine(v => v > 0, 'Amount must be more than ₹0'),
        mode: z.enum(MODES),
        reference: z.string().max(60).optional(),
      }),
      req.body,
    )
    const c = await req
      .db('customers')
      .where({ shop_id: req.auth.shopId, id: id(req) })
      .first('id')
    if (!c) throw httpError(404, 'Customer not found', 'NOT_FOUND')
    res
      .status(201)
      .json(
        await payCustomer(req.db, {
          shopId: req.auth.shopId!,
          customerId: c.id,
          amount: b.amountPaise,
          mode: b.mode,
          userId: req.auth.userId,
          reference: b.reference,
        }),
      )
  }),
)

// Udhaar overview: who owes what, oldest first, overdue flagged.
customers.get(
  '/khata/overdue',
  h(async (req, res) => {
    const rows = await stats(req.db, req.auth.shopId!)
      .whereRaw('true')
      .then(r => r)
    const due = rows.filter(r => r.balance > 0).sort((a, b) => String(a.oldest_due ?? '9').localeCompare(String(b.oldest_due ?? '9')))
    const today = new Date().toISOString().slice(0, 10)
    res.json({
      customers: due.map(r => ({ ...r, overdue: !!r.oldest_due && r.oldest_due < today })),
      totalDue: due.reduce((s, r) => s + r.balance, 0),
    })
  }),
)
