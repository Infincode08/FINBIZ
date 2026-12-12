import { Router } from 'express'
import { z } from 'zod'
import { db } from '../db'
import { h, id, paise, parse } from '../util'

export const customers = Router()

const stats = (sid: number) => db('customers as c').where('c.shop_id', sid).select('c.*',
  db.raw("(select count(*)::int from bills b where b.customer_id = c.id and b.status = 'active') as visits"),
  db.raw("(select coalesce(sum(total),0)::bigint from bills b where b.customer_id = c.id and b.status = 'active') as spent"),
  db.raw('(select max(created_at) from bills b where b.customer_id = c.id) as last_visit'),
  db.raw('(select coalesce(sum(amount),0)::bigint from khata_entries k where k.customer_id = c.id) as balance'))

// Segments: due (udhaar), vip (top spenders, ₹25k+), regular (5+ visits), new (first 30 days), inactive (no bill in 60 days)
customers.get('/customers', h(async (req, res) => {
  let q = db.from(stats(req.auth.shopId!).as('s')).orderBy('last_visit', 'desc', 'last')
  if (req.query.q) q = q.where(b => b.whereILike('name', `%${req.query.q}%`).orWhere('mobile', 'like', `%${req.query.q}%`))
  const seg = req.query.segment
  if (seg === 'due') q.where('balance', '>', 0)
  if (seg === 'vip') q.where('spent', '>=', 2500000)
  if (seg === 'regular') q.where('visits', '>=', 5)
  if (seg === 'new') q.where('created_at', '>', db.raw("now() - interval '30 days'"))
  if (seg === 'inactive') q.where('last_visit', '<', db.raw("now() - interval '60 days'"))
  const rows = await q
  const totals = await db.from(stats(req.auth.shopId!).as('s')).first(db.raw('count(*)::int as customers'), db.raw('coalesce(sum(greatest(balance,0)),0)::bigint as udhaar'))
  res.json({ customers: rows, totals })
}))

customers.get('/customers/:id', h(async (req, res) => {
  const c = await stats(req.auth.shopId!).where('c.id', id(req)).first()
  if (!c) return res.status(404).json({ error: 'Customer not found' })
  const [ledger, bills] = await Promise.all([
    db('khata_entries').where({ customer_id: c.id }).orderBy('created_at', 'asc'),
    db('bills').where({ customer_id: c.id }).orderBy('created_at', 'desc').limit(50),
  ])
  let run = 0
  res.json({ customer: c, ledger: ledger.map(e => ({ ...e, balance: (run += e.amount) })).reverse(), bills })
}))

customers.put('/customers/:id', h(async (req, res) => {
  const b = parse(z.object({ name: z.string().min(1), birthday: z.string().nullable(), anniversary: z.string().nullable(), udhaarReminders: z.boolean() }).partial(), req.body)
  const [c] = await db('customers').where({ shop_id: req.auth.shopId, id: id(req) })
    .update({ name: b.name, birthday: b.birthday, anniversary: b.anniversary, udhaar_reminders: b.udhaarReminders, updated_at: db.fn.now() }).returning('*')
  if (!c) return res.status(404).json({ error: 'Customer not found' })
  res.json({ customer: c })
}))

customers.post('/customers/:id/payments', h(async (req, res) => {
  const b = parse(z.object({ amountPaise: paise.refine(v => v > 0, 'Amount must be more than ₹0'), mode: z.enum(['cash', 'upi', 'card']) }), req.body)
  const c = await db('customers').where({ shop_id: req.auth.shopId, id: id(req) }).first()
  if (!c) return res.status(404).json({ error: 'Customer not found' })
  const [e] = await db('khata_entries').insert({ shop_id: req.auth.shopId, customer_id: c.id, amount: -b.amountPaise, mode: b.mode, note: `Payment received (${b.mode.toUpperCase()})` }).returning('*')
  res.status(201).json({ entry: e })
}))
