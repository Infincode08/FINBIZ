// Shops: overview, status, subscription, modules and their records.
import { Router } from 'express'
import { z } from 'zod'
import { MODULES } from '../../access'
import { csv } from '../../csv'
import { audit, ipOf } from '../../guard'
import { notifyShop } from '../../notify'
import { expiryThrough, grantExpiry } from '../../subscription'
import { httpError, id, like, page, parse, ymd } from '../../util'
import { A, shopStatusSql } from './shared'

export const shops = Router()

// ---------- dashboard (all live) ----------
shops.get(
  '/admin/dashboard',
  A(async (req, res, k) => {
    const [byStatus, expired, soon, pay, revenue, recent, newShops, monthly] = await Promise.all([
      k('shops').select('status').count('* as n').groupBy('status'),
      k('shops').where({ status: 'active' }).where('sub_expires_at', '<=', k.fn.now()).count<{ n: number }[]>('* as n').first(),
      k('shops')
        .where({ status: 'active' })
        .whereRaw("sub_expires_at > now() and sub_expires_at <= now() + interval '7 days'")
        .select('id', 'name', 'owner_name', 'mobile', 'sub_expires_at')
        .orderBy('sub_expires_at')
        .limit(20),
      k('payment_requests').select('status').count('* as n').sum({ amount: 'amount_paise' }).groupBy('status'),
      k('payment_requests')
        .where({ status: 'approved' })
        .first(
          k.raw('coalesce(sum(approved_amount_paise),0)::bigint as total'),
          k.raw("coalesce(sum(approved_amount_paise) filter (where reviewed_at >= date_trunc('month', now())),0)::bigint as this_month"),
        ),
      k('audit_logs as a')
        .leftJoin('shops as s', 's.id', 'a.shop_id')
        .orderBy('a.id', 'desc')
        .limit(15)
        .select('a.id', 'a.action', 'a.actor_type', 'a.created_at', 's.name as shop_name', 'a.meta'),
      k('shops').where('created_at', '>=', k.raw("now() - interval '30 days'")).count<{ n: number }[]>('* as n').first(),
      k('payment_requests')
        .where({ status: 'approved' })
        .where('reviewed_at', '>=', k.raw("date_trunc('month', now()) - interval '5 months'"))
        .select(k.raw("to_char(reviewed_at, 'YYYY-MM') as month"), k.raw('sum(approved_amount_paise)::bigint as total'))
        .groupByRaw('1')
        .orderBy('month'),
    ])
    const st = Object.fromEntries(byStatus.map(r => [r.status, Number(r.n)]))
    const total = Object.values(st).reduce((s, n) => s + n, 0)
    res.json({
      shops: {
        total,
        active: (st.active ?? 0) - Number(expired?.n ?? 0),
        pending: st.pending ?? 0,
        expired: Number(expired?.n ?? 0),
        suspended: st.suspended ?? 0,
        deactivated: st.deactivated ?? 0,
        rejected: st.rejected ?? 0,
        newLast30Days: Number(newShops?.n ?? 0),
      },
      payments: Object.fromEntries(pay.map(r => [r.status, { count: Number(r.n), amountPaise: Number(r.amount) }])),
      revenue: { totalPaise: revenue.total, thisMonthPaise: revenue.this_month, monthly },
      upcomingExpirations: soon,
      recentActivity: recent,
    })
  }),
)
shops.get(
  '/admin/shops',
  A(async (req, res, k) => {
    const { limit, offset } = page(req.query)
    const q = k('shops as s').leftJoin(
      k('shop_members as m')
        .join('users as u', 'u.id', 'm.user_id')
        .where('m.role', 'owner')
        .select('m.shop_id', 'u.email as owner_email', 'u.name as owner_user_name')
        .as('o'),
      'o.shop_id',
      's.id',
    )
    if (req.query.q)
      q.where(b =>
        b
          .whereILike('s.name', like(req.query.q))
          .orWhereILike('s.owner_name', like(req.query.q))
          .orWhereILike('o.owner_email', like(req.query.q))
          .orWhere('s.mobile', 'like', like(req.query.q))
          .orWhereILike('s.city', like(req.query.q)),
      )
    const status = String(req.query.status ?? '')
    if (status === 'expired') q.where('s.status', 'active').whereRaw('(s.sub_expires_at is null or s.sub_expires_at <= now())')
    else if (status === 'active') q.where('s.status', 'active').whereRaw('s.sub_expires_at > now()')
    else if (status) q.where('s.status', status)
    const sort =
      ({ name: 's.name', created: 's.created_at', expiry: 's.sub_expires_at', city: 's.city' } as Record<string, string>)[
        String(req.query.sort ?? 'created')
      ] ?? 's.created_at'
    const [rows, total] = await Promise.all([
      q
        .clone()
        .select(
          's.id',
          's.name',
          's.owner_name',
          's.mobile',
          's.city',
          's.business_type',
          's.status',
          's.sub_expires_at',
          's.created_at',
          'o.owner_email',
          k.raw(`${shopStatusSql} as display_status`),
          k.raw("(select count(*)::int from payment_requests p where p.shop_id = s.id and p.status = 'pending') as pending_payments"),
        )
        .orderBy(sort, req.query.dir === 'asc' ? 'asc' : 'desc')
        .orderBy('s.id')
        .limit(limit)
        .offset(offset),
      q.clone().count<{ n: number }[]>('* as n').first(),
    ])
    res.json({ shops: rows, total: Number(total?.n ?? 0) })
  }),
)

shops.get(
  '/admin/shops/:id',
  A(async (req, res, k) => {
    const sid = id(req)
    const shop = await k('shops').where({ id: sid }).first()
    if (!shop) throw httpError(404, 'Shop not found', 'NOT_FOUND')
    const [owner, events, payments, counts, activity, team] = await Promise.all([
      k('shop_members as m')
        .join('users as u', 'u.id', 'm.user_id')
        .where({ 'm.shop_id': sid, 'm.role': 'owner' })
        .first('u.id', 'u.name', 'u.email', 'u.mobile', 'u.email_verified_at', 'u.status'),
      k('subscription_events as e')
        .leftJoin('platform_admins as a', 'a.id', 'e.admin_id')
        .where('e.shop_id', sid)
        .orderBy('e.id', 'desc')
        .limit(50)
        .select('e.*', 'a.email as admin_email'),
      k('payment_requests').where({ shop_id: sid }).orderBy('id', 'desc').limit(50),
      k
        .raw(
          `select (select count(*)::int from items where shop_id = :s and active) as items, (select count(*)::int from customers where shop_id = :s) as customers,
      (select count(*)::int from bills where shop_id = :s and status = 'active') as bills, (select coalesce(sum(total),0)::bigint from bills where shop_id = :s and status = 'active') as sales,
      (select count(*)::int from employees where shop_id = :s) as employees, (select max(created_at) from bills where shop_id = :s) as last_bill_at,
      (select max(last_seen_at) from sessions where shop_id = :s) as last_seen_at`,
          { s: sid },
        )
        .then(r => r.rows[0]),
      k('audit_logs').where({ shop_id: sid }).orderBy('id', 'desc').limit(30),
      k('shop_members as m')
        .join('users as u', 'u.id', 'm.user_id')
        .where('m.shop_id', sid)
        .select('u.name', 'u.email', 'm.role', 'm.active'),
    ])
    await audit(k, { type: 'admin', id: req.admin.id }, 'shop.view', { shopId: sid, ip: ipOf(req) })
    res.json({
      shop,
      owner,
      subscriptionEvents: events,
      payments,
      counts,
      recentActivity: activity,
      team,
      modules: MODULES.map(m => ({ module: m, enabled: shop.modules?.[m] !== false })),
    })
  }),
)

// Lifecycle: approve / reject / activate / deactivate / suspend / reactivate
const ACTIONS = {
  approve: ['pending', 'active'],
  reject: ['pending', 'rejected'],
  suspend: ['active', 'suspended'],
  reactivate: ['suspended', 'active'],
  deactivate: ['active', 'deactivated'],
  activate: ['deactivated', 'active'],
} as const
shops.post(
  '/admin/shops/:id/action',
  A(async (req, res, k) => {
    const b = parse(
      z.object({
        action: z.enum(['approve', 'reject', 'suspend', 'reactivate', 'deactivate', 'activate']),
        reason: z.string().trim().max(300).optional(),
      }),
      req.body,
    )
    const s = await k('shops')
      .where({ id: id(req) })
      .forUpdate()
      .first()
    if (!s) throw httpError(404, 'Shop not found', 'NOT_FOUND')
    const [from, to] = ACTIONS[b.action]
    if (s.status !== from && !(b.action === 'reactivate' && s.status === 'deactivated'))
      throw httpError(409, `A ${s.status} shop cannot be ${b.action}d`, 'BAD_STATUS')
    if (['reject', 'suspend', 'deactivate'].includes(b.action) && !b.reason)
      throw httpError(400, 'Write a reason (the shopkeeper can see it)', 'VALIDATION')
    await k('shops')
      .where({ id: s.id })
      .update({ status: to, status_reason: b.reason ?? null, updated_at: k.fn.now() })
    if (['reject', 'deactivate'].includes(b.action))
      await k('sessions').where({ shop_id: s.id }).whereNull('revoked_at').update({ revoked_at: k.fn.now() }) // signed out now
    await k('subscription_events').insert({
      shop_id: s.id,
      action: b.action,
      from_status: s.status,
      to_status: to,
      note: b.reason,
      admin_id: req.admin.id,
    })
    await audit(k, { type: 'admin', id: req.admin.id }, `shop.${b.action}`, { shopId: s.id, meta: { reason: b.reason }, ip: ipOf(req) })
    await notifyShop(k, s.id, {
      kind: 'subscription',
      title: `Shop ${to}`,
      body: b.reason ? `Your shop is now ${to}. Note: ${b.reason}` : `Your shop is now ${to}.`,
    })
    res.json({ status: to })
  }),
)

// Subscription: grant time (days/months), or set an exact last valid day. Works for any non-rejected shop.
shops.post(
  '/admin/shops/:id/subscription',
  A(async (req, res, k) => {
    const b = parse(
      z
        .object({
          mode: z.enum(['extend', 'set_expiry', 'expire_now']),
          days: z.number().int().min(1).max(3660).optional(),
          months: z.number().int().min(1).max(120).optional(),
          lastDay: ymd.optional(),
          note: z.string().max(300).optional(),
        })
        .refine(v => v.mode !== 'extend' || !!(v.days || v.months), 'Give days or months')
        .refine(v => v.mode !== 'set_expiry' || v.lastDay, 'Give the last valid date'),
      req.body,
    )
    const s = await k('shops')
      .where({ id: id(req) })
      .forUpdate()
      .first()
    if (!s) throw httpError(404, 'Shop not found', 'NOT_FOUND')
    if (s.status === 'rejected') throw httpError(409, 'Approve this shop first', 'BAD_STATUS')
    let to: Date
    if (b.mode === 'extend') to = (await grantExpiry(k, s, { days: b.days, months: b.months })).expiresAt
    else if (b.mode === 'set_expiry') to = await expiryThrough(k, b.lastDay!, s.timezone)
    else to = new Date()
    const activate = s.status === 'pending' && b.mode !== 'expire_now'
    await k('shops')
      .where({ id: s.id })
      .update({
        sub_expires_at: to,
        sub_starts_at: s.sub_starts_at ?? k.fn.now(),
        ...(activate ? { status: 'active' } : {}),
        updated_at: k.fn.now(),
      })
    await k('subscription_events').insert({
      shop_id: s.id,
      action: b.mode,
      from_status: s.status,
      to_status: activate ? 'active' : s.status,
      from_expires_at: s.sub_expires_at,
      to_expires_at: to,
      days: b.days ?? null,
      note: b.note,
      admin_id: req.admin.id,
    })
    await audit(k, { type: 'admin', id: req.admin.id }, `subscription.${b.mode}`, {
      shopId: s.id,
      meta: { from: s.sub_expires_at, to, days: b.days, months: b.months },
      ip: ipOf(req),
    })
    await notifyShop(k, s.id, {
      kind: 'subscription',
      title: 'Subscription updated',
      body: `Your subscription is valid until ${to.toISOString().slice(0, 10)}.`,
    })
    res.json({ expiresAt: to })
  }),
)

shops.put(
  '/admin/shops/:id/modules',
  A(async (req, res, k) => {
    const b = parse(z.partialRecord(z.enum(MODULES), z.boolean()), req.body)
    const s = await k('shops')
      .where({ id: id(req) })
      .forUpdate()
      .first('id', 'modules')
    if (!s) throw httpError(404, 'Shop not found', 'NOT_FOUND')
    const modules = { ...s.modules, ...b }
    await k('shops')
      .where({ id: s.id })
      .update({ modules: JSON.stringify(modules), updated_at: k.fn.now() })
    await audit(k, { type: 'admin', id: req.admin.id }, 'shop.modules', { shopId: s.id, meta: b, ip: ipOf(req) })
    res.json({ modules })
  }),
)

// ---------- data inspection (read-only, every look is audited) ----------
const RESOURCES: Record<string, { table: string; order: string; cols: string[] }> = {
  items: {
    table: 'items',
    order: 'name',
    cols: ['id', 'name', 'sku', 'barcode', 'category', 'cost_paise', 'price_paise', 'stock', 'active'],
  },
  customers: { table: 'customers', order: 'name', cols: ['id', 'name', 'mobile', 'whatsapp', 'email', 'created_at'] },
  bills: {
    table: 'bills',
    order: 'created_at desc',
    cols: ['id', 'bill_no', 'customer_name', 'customer_mobile', 'status', 'payment_status', 'total', 'amount_paid', 'created_at'],
  },
  expenses: { table: 'expenses', order: 'spent_on desc', cols: ['id', 'title', 'amount', 'mode', 'spent_on'] },
  employees: { table: 'employees', order: 'name', cols: ['id', 'name', 'mobile', 'role', 'salary_paise', 'status'] },
  purchases: { table: 'purchases', order: 'created_at desc', cols: ['id', 'po_no', 'status', 'total', 'paid', 'bill_date'] },
  payments: { table: 'payments', order: 'received_at desc', cols: ['id', 'amount', 'mode', 'kind', 'received_at'] },
}
shops.get(
  '/admin/shops/:id/data/:resource',
  A(async (req, res, k) => {
    const r = RESOURCES[req.params.resource as string]
    if (!r) throw httpError(404, 'Unknown resource', 'NOT_FOUND')
    const { limit, offset } = page(req.query),
      sid = id(req)
    const q = k(r.table).where({ shop_id: sid })
    const [rows, total] = await Promise.all([
      q.clone().select(r.cols).orderByRaw(r.order).limit(limit).offset(offset),
      q.clone().count<{ n: number }[]>('* as n').first(),
    ])
    await audit(k, { type: 'admin', id: req.admin.id }, 'shop.data.view', {
      shopId: sid,
      targetType: req.params.resource as string,
      ip: ipOf(req),
    })
    if (req.query.format === 'csv') {
      const all = await q.clone().select(r.cols).orderByRaw(r.order).limit(20000)
      await audit(k, { type: 'admin', id: req.admin.id }, 'shop.data.export', {
        shopId: sid,
        targetType: req.params.resource as string,
        meta: { rows: all.length },
        ip: ipOf(req),
      })
      res.setHeader('Content-Type', 'text/csv; charset=utf-8')
      res.setHeader('Content-Disposition', `attachment; filename="shop${sid}-${req.params.resource}.csv"`)
      return void res.send(csv([r.cols, ...all.map(x => r.cols.map(c => (x as Record<string, string | number>)[c]))]))
    }
    res.json({ rows, total: Number(total?.n ?? 0) })
  }),
)
