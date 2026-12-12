import { Router } from 'express'
import { z } from 'zod'
import { db } from '../db'
import { requireShop } from '../auth'
import { PERMISSIONS } from '../defaults'
import { h, id, mobile, parse } from '../util'

export const staff = Router()

staff.get('/staff', h(async (req, res) => {
  const rows = await db('shop_members as m').join('users as u', 'u.id', 'm.user_id').where({ 'm.shop_id': req.auth.shopId, 'm.active': true })
    .select('u.id', 'u.name', 'u.mobile', 'm.role', 'm.commission_pct',
      db.raw("(select status from attendance a where a.user_id = u.id and a.shop_id = m.shop_id and a.day = current_date) as today"),
      db.raw("(select coalesce(sum(total),0)::bigint from bills b where b.created_by = u.id and b.shop_id = m.shop_id and b.status = 'active' and b.created_at >= date_trunc('day', now())) as sales_today"))
    .orderByRaw("case m.role when 'owner' then 0 when 'manager' then 1 else 2 end")
  res.json({ staff: rows, present: rows.filter(r => r.today === 'present').length })
}))

staff.post('/staff', requireShop('owner'), h(async (req, res) => {
  const b = parse(z.object({ name: z.string().min(1), mobile, role: z.enum(['manager', 'cashier']), commissionPct: z.number().min(0).max(100).default(0) }), req.body)
  const [u] = await db('users').insert({ mobile: b.mobile, name: b.name }).onConflict('mobile').merge({ name: b.name }).returning('*')
  await db('shop_members').insert({ shop_id: req.auth.shopId, user_id: u.id, role: b.role, commission_pct: b.commissionPct }).onConflict(['shop_id', 'user_id']).merge({ role: b.role, active: true, commission_pct: b.commissionPct })
  res.status(201).json({ user: u })
}))

staff.get('/staff/:id', h(async (req, res) => {
  const uid = id(req)
  const m = await db('shop_members as m').join('users as u', 'u.id', 'm.user_id').where({ 'm.shop_id': req.auth.shopId, 'm.user_id': uid }).first('u.*', 'm.role', 'm.commission_pct')
  if (!m) return res.status(404).json({ error: 'Staff not found' })
  const [att, month] = await Promise.all([
    db('attendance').where({ shop_id: req.auth.shopId, user_id: uid }).where('day', '>=', db.raw("date_trunc('month', now())")).orderBy('day'),
    db('bills').where({ shop_id: req.auth.shopId, created_by: uid, status: 'active' }).where('created_at', '>=', db.raw("date_trunc('month', now())"))
      .first(db.raw('coalesce(sum(total),0)::bigint as sales'), db.raw('count(*)::int as bills'), db.raw('coalesce(sum(discount),0)::bigint as discounts')),
  ])
  res.json({ staff: m, attendance: att, month: { ...month, commission: Math.round(month.sales * m.commission_pct / 100) } })
}))

staff.put('/staff/:id/attendance', requireShop('owner', 'manager'), h(async (req, res) => {
  const b = parse(z.object({ day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), status: z.enum(['present', 'absent', 'half_day']) }), req.body)
  await db('attendance').insert({ shop_id: req.auth.shopId, user_id: id(req), ...b }).onConflict(['shop_id', 'user_id', 'day']).merge()
  res.json({ ok: true })
}))

staff.get('/permissions', h(async (req, res) => {
  res.json({ permissions: await db('role_permissions').where({ shop_id: req.auth.shopId }).orderBy(['role', 'permission']) })
}))
staff.put('/permissions', requireShop('owner'), h(async (req, res) => {
  const { permissions } = parse(z.object({ permissions: z.array(z.object({ role: z.enum(['manager', 'cashier']), permission: z.enum(PERMISSIONS), allowed: z.boolean() })) }), req.body)
  for (const p of permissions) await db('role_permissions').insert({ ...p, shop_id: req.auth.shopId }).onConflict(['shop_id', 'role', 'permission']).merge()
  res.json({ ok: true })
}))
