import { Router, raw, type NextFunction, type Request, type Response } from 'express'
import { z } from 'zod'
import type { Knex } from 'knex'
import { config } from '../config'
import { db, sys } from '../db'
import { MODULES } from '../access'
import { audit, ipOf, rateLimit } from '../guard'
import { checkPassword, checkTotp, hashPassword, newTotpSecret, password, randomToken, tokenHash } from '../security'
import { getObject, saveUpload } from '../storage'
import { grantExpiry, expiryThrough } from '../subscription'
import { csv, rupees } from '../csv'
import { afterCommit, ah, email, httpError, id, like, page, paise, parse, ymd } from '../util'
import { notifyShop } from '../notify'

// Platform-owner API. Separate login, separate session table, separate allowed origins. A shopkeeper token is not
// accepted here (different table), and every handler below uses sys() only after requireAdmin has passed.
export const admin = Router()
declare global {
  namespace Express {
    interface Request {
      admin: { id: number; email: string; name: string | null }
    }
  }
}

async function requireAdmin(req: Request, res: Response, next: NextFunction) {
  try {
    const t = req.headers.authorization?.match(/^Bearer ([\w-]{20,100})$/)?.[1]
    const s =
      t &&
      (await db('admin_sessions as s')
        .join('platform_admins as a', 'a.id', 's.admin_id')
        .where('s.token_hash', tokenHash(t))
        .whereNull('s.revoked_at')
        .where('s.expires_at', '>', db.fn.now())
        .where('a.status', 'active')
        .first('a.id', 'a.email', 'a.name', 's.id as sid'))
    if (!s) return res.status(401).json({ error: 'Please log in again', code: 'SESSION_INVALID' })
    req.admin = { id: s.id, email: s.email, name: s.name }
    ;(req as unknown as { adminSession: number }).adminSession = s.sid
    next()
  } catch (e) {
    next(e)
  }
}
const A = (fn: (req: Request, res: Response, k: Knex.Transaction) => Promise<unknown>) =>
  ah((req, res) => afterCommit(res, () => sys(k => fn(req, res, k))))

// ---------- owner authentication ----------
// A secret still marked pending: was never confirmed with a code, so it must not guard (or block) the login.
const mfaOn = (secret: string | null) => !!secret && !secret.startsWith('pending:')
admin.post(
  '/admin/auth/login',
  ah(async (req, res) => {
    const b = parse(
      z.object({
        email,
        password: z.string().min(1).max(128),
        totp: z
          .string()
          .regex(/^\d{6}$/)
          .optional(),
      }),
      req.body,
    )
    await rateLimit(`admin-ip:${ipOf(req)}`, 20, 900)
    await rateLimit(`admin-email:${b.email}`, 8, 900)
    const a = await db('platform_admins').whereRaw('lower(email) = ?', [b.email]).where({ status: 'active' }).first()
    if (a?.locked_until && new Date(a.locked_until) > new Date())
      throw httpError(429, 'Too many attempts. Try again in 15 minutes.', 'ACCOUNT_LOCKED')
    const ok = await checkPassword(a?.password_hash, b.password)
    if (!a || !ok) {
      if (a)
        await db('platform_admins')
          .where({ id: a.id })
          .update(
            a.failed_logins + 1 >= 5
              ? { failed_logins: 0, locked_until: new Date(Date.now() + 15 * 60000) }
              : { failed_logins: a.failed_logins + 1 },
          )
      throw httpError(401, 'Email or password is wrong', 'BAD_CREDENTIALS')
    }
    if (mfaOn(a.totp_secret)) {
      if (!b.totp) throw httpError(401, 'Enter your 6-digit authenticator code', 'MFA_REQUIRED')
      if (!checkTotp(a.totp_secret, b.totp)) throw httpError(401, 'Authenticator code is wrong', 'MFA_WRONG')
    }
    const token = randomToken()
    await db('admin_sessions').insert({
      admin_id: a.id,
      token_hash: tokenHash(token),
      ip: ipOf(req),
      user_agent: String(req.headers['user-agent'] ?? '').slice(0, 300),
      expires_at: new Date(Date.now() + config.adminSessionHours * 3600000),
    })
    await db('platform_admins').where({ id: a.id }).update({ failed_logins: 0, locked_until: null, last_login_at: db.fn.now() })
    await sys(k => audit(k, { type: 'admin', id: a.id }, 'admin.login', { ip: ipOf(req) }))
    res.json({ token, admin: { id: a.id, email: a.email, name: a.name, mfa: mfaOn(a.totp_secret) } })
  }),
)
admin.use('/admin', requireAdmin)
admin.post(
  '/admin/auth/logout',
  ah(async (req, res) => {
    await db('admin_sessions')
      .where({ id: (req as unknown as { adminSession: number }).adminSession })
      .update({ revoked_at: db.fn.now() })
    res.json({ ok: true })
  }),
)
admin.get(
  '/admin/me',
  ah(async (req, res) => {
    const a = await db('platform_admins').where({ id: req.admin.id }).first('id', 'email', 'name', 'totp_secret')
    res.json({ admin: { id: a.id, email: a.email, name: a.name, mfa: mfaOn(a.totp_secret) } })
  }),
)
admin.post(
  '/admin/auth/password',
  ah(async (req, res) => {
    const b = parse(z.object({ currentPassword: z.string().min(1), password }), req.body)
    const a = await db('platform_admins').where({ id: req.admin.id }).first()
    if (!(await checkPassword(a.password_hash, b.currentPassword))) throw httpError(400, 'Current password is wrong')
    await db('platform_admins')
      .where({ id: a.id })
      .update({ password_hash: await hashPassword(b.password) })
    await db('admin_sessions')
      .where({ admin_id: a.id })
      .whereNot({ id: (req as unknown as { adminSession: number }).adminSession })
      .update({ revoked_at: db.fn.now() })
    res.json({ ok: true })
  }),
)
// MFA: start returns a secret to add to an authenticator app; confirm with a code to switch it on.
admin.post(
  '/admin/auth/mfa/start',
  ah(async (req, res) => {
    const secret = newTotpSecret()
    const n = await db('platform_admins')
      .where({ id: req.admin.id })
      .whereRaw("coalesce(totp_secret, 'pending:') like 'pending:%'")
      .update({ totp_secret: 'pending:' + secret })
    if (!n) throw httpError(409, 'Two-step sign in is already on', 'MFA_ON')
    res.json({ secret, otpauth: `otpauth://totp/INFINCODE:${encodeURIComponent(req.admin.email)}?secret=${secret}&issuer=INFINCODE` })
  }),
)
admin.post(
  '/admin/auth/mfa/confirm',
  ah(async (req, res) => {
    const { code } = parse(z.object({ code: z.string().regex(/^\d{6}$/) }), req.body)
    const a = await db('platform_admins').where({ id: req.admin.id }).first('totp_secret')
    const secret = a?.totp_secret?.startsWith('pending:') ? a.totp_secret.slice(8) : null
    if (!secret || !checkTotp(secret, code)) throw httpError(400, 'Code is wrong. Try the newest code.')
    await db('platform_admins').where({ id: req.admin.id }).update({ totp_secret: secret })
    res.json({ ok: true })
  }),
)

// ---------- dashboard (all live) ----------
admin.get(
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

// ---------- shopkeeper directory ----------
const shopStatusSql =
  "case when s.status = 'active' and (s.sub_expires_at is null or s.sub_expires_at <= now()) then 'expired' else s.status end"
admin.get(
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

admin.get(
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
admin.post(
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
admin.post(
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

admin.put(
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
admin.get(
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

// ---------- payments ----------
admin.get(
  '/admin/payments',
  A(async (req, res, k) => {
    const { limit, offset } = page(req.query)
    const q = k('payment_requests as p').join('shops as s', 's.id', 'p.shop_id')
    if (req.query.status) q.where('p.status', String(req.query.status))
    if (req.query.q) q.where(b => b.whereILike('p.utr', like(req.query.q)).orWhereILike('s.name', like(req.query.q)))
    const [rows, total] = await Promise.all([
      q
        .clone()
        .select('p.*', 's.name as shop_name', 's.mobile as shop_mobile', 's.sub_expires_at')
        .orderByRaw("(p.status = 'pending') desc")
        .orderBy('p.id', 'desc')
        .limit(limit)
        .offset(offset),
      q.clone().count<{ n: number }[]>('* as n').first(),
    ])
    res.json({ payments: rows, total: Number(total?.n ?? 0) })
  }),
)
admin.get(
  '/admin/payments/:id',
  A(async (req, res, k) => {
    const p = await k('payment_requests as p')
      .join('shops as s', 's.id', 'p.shop_id')
      .where('p.id', id(req))
      .first('p.*', 's.name as shop_name', 's.owner_name', 's.mobile as shop_mobile', 's.sub_expires_at', 's.status as shop_status')
    if (!p) throw httpError(404, 'Payment not found', 'NOT_FOUND')
    res.json({ payment: p, screenshotUrl: p.screenshot_file_id ? `/api/admin/files/${p.screenshot_file_id}` : null })
  }),
)
admin.get(
  '/admin/files/:id',
  A(async (req, res, k) => {
    const f = await k('files')
      .where({ id: parse(z.uuid(), req.params.id) })
      .first()
    if (!f) throw httpError(404, 'File not found', 'NOT_FOUND')
    await audit(k, { type: 'admin', id: req.admin.id }, 'file.view', {
      shopId: f.shop_id,
      targetType: 'file',
      targetId: f.id,
      ip: ipOf(req),
    })
    res
      .set({
        'Content-Type': f.mime,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
        'Content-Disposition': 'inline',
      })
      .end(await getObject(f.storage_key))
  }),
)

// Approve = verified in the owner's bank. Only now does the subscription start or extend (in the same transaction).
admin.post(
  '/admin/payments/:id/approve',
  A(async (req, res, k) => {
    const b = parse(
      z.object({
        amountPaise: paise.refine(v => v > 0, 'Enter the amount you received'),
        days: z.number().int().min(1).max(3660).optional(),
        note: z.string().max(300).optional(),
      }),
      req.body,
    )
    const p = await k('payment_requests')
      .where({ id: id(req) })
      .forUpdate()
      .first()
    if (!p) throw httpError(404, 'Payment not found', 'NOT_FOUND')
    if (p.status !== 'pending') throw httpError(409, `This payment is already ${p.status}`, 'BAD_STATUS')
    const s = await k('shops').where({ id: p.shop_id }).forUpdate().first()
    if (['rejected', 'deactivated'].includes(s.status)) throw httpError(409, `The shop is ${s.status}. Reactivate it first.`, 'BAD_STATUS')
    const days = b.days ?? p.duration_days
    const g = await grantExpiry(k, s, { days })
    await k('shops')
      .where({ id: s.id })
      .update({
        sub_expires_at: g.expiresAt,
        sub_starts_at: g.restartedFromToday || !s.sub_starts_at ? k.fn.now() : s.sub_starts_at,
        status: s.status === 'pending' ? 'active' : s.status,
        updated_at: k.fn.now(),
      })
    await k('payment_requests')
      .where({ id: p.id })
      .update({
        status: 'approved',
        approved_amount_paise: b.amountPaise,
        approved_days: days,
        admin_note: b.note,
        reviewed_by: req.admin.id,
        reviewed_at: k.fn.now(),
      })
    await k('subscription_events').insert({
      shop_id: s.id,
      action: 'payment_approved',
      from_status: s.status,
      to_status: s.status === 'pending' ? 'active' : s.status,
      from_expires_at: s.sub_expires_at,
      to_expires_at: g.expiresAt,
      days,
      payment_request_id: p.id,
      note: b.note,
      admin_id: req.admin.id,
    })
    await audit(k, { type: 'admin', id: req.admin.id }, 'payment.approve', {
      shopId: s.id,
      targetType: 'payment_request',
      targetId: p.id,
      meta: { utr: p.utr, amountPaise: b.amountPaise, days },
      ip: ipOf(req),
    })
    await notifyShop(k, s.id, {
      kind: 'subscription',
      title: 'Payment approved',
      body: `Your subscription is active until ${g.expiresAt.toISOString().slice(0, 10)}.`,
    })
    res.json({ expiresAt: g.expiresAt })
  }),
)
admin.post(
  '/admin/payments/:id/reject',
  A(async (req, res, k) => {
    const b = parse(z.object({ note: z.string().trim().min(3, 'Write the reason').max(300) }), req.body)
    const p = await k('payment_requests')
      .where({ id: id(req) })
      .forUpdate()
      .first()
    if (!p) throw httpError(404, 'Payment not found', 'NOT_FOUND')
    if (p.status !== 'pending') throw httpError(409, `This payment is already ${p.status}`, 'BAD_STATUS')
    await k('payment_requests')
      .where({ id: p.id })
      .update({ status: 'rejected', admin_note: b.note, reviewed_by: req.admin.id, reviewed_at: k.fn.now() })
    await k('subscription_events').insert({
      shop_id: p.shop_id,
      action: 'payment_rejected',
      note: b.note,
      admin_id: req.admin.id,
      payment_request_id: p.id,
    })
    await audit(k, { type: 'admin', id: req.admin.id }, 'payment.reject', {
      shopId: p.shop_id,
      targetType: 'payment_request',
      targetId: p.id,
      meta: { utr: p.utr, note: b.note },
      ip: ipOf(req),
    })
    await notifyShop(k, p.shop_id, {
      kind: 'subscription',
      title: 'Payment rejected',
      body: `We could not verify your payment (${p.utr}). Reason: ${b.note}`,
    })
    res.json({ ok: true })
  }),
)
admin.put(
  '/admin/payments/:id/note',
  A(async (req, res, k) => {
    const b = parse(z.object({ note: z.string().max(500) }), req.body)
    await k('payment_requests')
      .where({ id: id(req) })
      .update({ admin_note: b.note })
    res.json({ ok: true })
  }),
)
admin.get(
  '/admin/payments.csv',
  A(async (req, res, k) => {
    const rows = await k('payment_requests as p')
      .join('shops as s', 's.id', 'p.shop_id')
      .orderBy('p.id', 'desc')
      .limit(20000)
      .select('p.*', 's.name as shop_name')
    await audit(k, { type: 'admin', id: req.admin.id }, 'payments.export', { meta: { rows: rows.length }, ip: ipOf(req) })
    res.setHeader('Content-Type', 'text/csv; charset=utf-8')
    res.setHeader('Content-Disposition', 'attachment; filename="payments.csv"')
    res.send(
      csv([
        ['ID', 'Shop', 'UTR', 'Requested INR', 'Approved INR', 'Days', 'Status', 'Submitted', 'Reviewed', 'Note'],
        ...rows.map(p => [
          p.id,
          p.shop_name,
          p.utr,
          rupees(p.amount_paise),
          p.approved_amount_paise == null ? '' : rupees(p.approved_amount_paise),
          p.approved_days ?? p.duration_days,
          p.status,
          new Date(p.created_at).toISOString(),
          p.reviewed_at ? new Date(p.reviewed_at).toISOString() : '',
          p.admin_note,
        ]),
      ]),
    )
  }),
)

// ---------- platform settings ----------
admin.get(
  '/admin/settings',
  A(async (req, res, k) => {
    const [settings, plans] = await Promise.all([k('platform_settings').select('key', 'value'), k('plans').orderBy('sort')])
    res.json({ settings: Object.fromEntries(settings.map(s => [s.key, s.value])), plans })
  }),
)
const SETTINGS = {
  payment: z.object({
    upiId: z
      .string()
      .trim()
      .max(80)
      .regex(/^([\w.\-]{2,}@[\w]{2,})?$/, 'UPI ID looks wrong (name@bank)'),
    payeeName: z.string().trim().min(1).max(80),
    instructions: z.string().max(500).default(''),
  }),
  subscription: z.object({ trialDays: z.number().int().min(0).max(60) }),
  support: z.object({
    email: z.string().max(254).default(''),
    phone: z.string().max(20).default(''),
    whatsapp: z.string().max(20).default(''),
  }),
}
admin.put(
  '/admin/settings/:key',
  A(async (req, res, k) => {
    const key = req.params.key as keyof typeof SETTINGS
    if (!SETTINGS[key]) throw httpError(404, 'Unknown setting', 'NOT_FOUND')
    const cur = (await k('platform_settings').where({ key }).first())?.value ?? {}
    const value = { ...cur, ...parse(SETTINGS[key], req.body) }
    await k('platform_settings')
      .insert({ key, value: JSON.stringify(value), updated_by: req.admin.id })
      .onConflict('key')
      .merge({ value: JSON.stringify(value), updated_by: req.admin.id, updated_at: k.fn.now() })
    await audit(k, { type: 'admin', id: req.admin.id }, 'settings.update', { targetType: 'setting', targetId: key, ip: ipOf(req) })
    res.json({ value })
  }),
)
admin.post(
  '/admin/settings/payment/qr',
  raw({ type: '*/*', limit: '6mb' }),
  A(async (req, res, k) => {
    const fileId = await saveUpload(k, req.body, { shopId: null, kind: 'platform_qr' })
    const cur = (await k('platform_settings').where({ key: 'payment' }).first())?.value ?? {}
    await k('platform_settings')
      .where({ key: 'payment' })
      .update({ value: JSON.stringify({ ...cur, qrFileId: fileId }), updated_by: req.admin.id, updated_at: k.fn.now() })
    await audit(k, { type: 'admin', id: req.admin.id }, 'settings.payment_qr', { targetId: fileId, ip: ipOf(req) })
    res.status(201).json({ fileId, url: `/api/admin/files/${fileId}` })
  }),
)
admin.put(
  '/admin/plans/:id',
  A(async (req, res, k) => {
    const b = parse(
      z.object({
        name: z.string().trim().min(1).max(40),
        durationDays: z.number().int().min(1).max(3660),
        pricePaise: paise.refine(v => v > 0),
        active: z.boolean(),
      }),
      req.body,
    )
    const [p] = await k('plans')
      .where({ id: id(req) })
      .update({ name: b.name, duration_days: b.durationDays, price_paise: b.pricePaise, active: b.active })
      .returning('*')
    if (!p) throw httpError(404, 'Plan not found', 'NOT_FOUND')
    await audit(k, { type: 'admin', id: req.admin.id }, 'plan.update', { targetType: 'plan', targetId: p.id, ip: ipOf(req) })
    res.json({ plan: p })
  }),
)
admin.post(
  '/admin/plans',
  A(async (req, res, k) => {
    const b = parse(
      z.object({
        code: z.string().regex(/^[a-z0-9_-]{2,30}$/),
        name: z.string().trim().min(1).max(40),
        durationDays: z.number().int().min(1).max(3660),
        pricePaise: paise.refine(v => v > 0),
      }),
      req.body,
    )
    const [p] = await k('plans')
      .insert({ code: b.code, name: b.name, duration_days: b.durationDays, price_paise: b.pricePaise, sort: 10 })
      .returning('*')
    res.status(201).json({ plan: p })
  }),
)

/** Codes people are waiting for, when the server has no email service: the owner passes them on by phone or WhatsApp. */
admin.get(
  '/admin/codes',
  A(async (_req, res, k) => {
    if (!config.ownerCodes) return res.json({ enabled: false, codes: [] })
    const rows = await k('email_outbox').where('created_at', '>', k.raw("now() - interval '2 days'")).orderBy('id', 'desc').limit(200)
    const seen = new Set<string>(),
      codes = []
    for (const r of rows) {
      const code = r.body.match(/\b(\d{6})\b/)?.[1],
        minutes = /^You're invited/.test(r.subject) ? 48 * 60 : config.otpMinutes,
        until = new Date(+new Date(r.created_at) + minutes * 60000)
      if (!code || seen.has(r.to + r.subject) || until < new Date()) continue // a newer code replaces the older one
      seen.add(r.to + r.subject)
      codes.push({ id: r.id, email: r.to, reason: r.subject, code, createdAt: r.created_at, validUntil: until })
    }
    res.json({ enabled: true, codes })
  }),
)
admin.get(
  '/admin/audit',
  A(async (req, res, k) => {
    const { limit, offset } = page(req.query)
    const q = k('audit_logs as a').leftJoin('shops as s', 's.id', 'a.shop_id')
    if (req.query.shopId) q.where('a.shop_id', Number(req.query.shopId))
    if (req.query.action) q.whereILike('a.action', like(req.query.action))
    if (req.query.actor) q.where('a.actor_type', String(req.query.actor))
    const [rows, total] = await Promise.all([
      q.clone().select('a.*', 's.name as shop_name').orderBy('a.id', 'desc').limit(limit).offset(offset),
      q.clone().count<{ n: number }[]>('* as n').first(),
    ])
    res.json({ logs: rows, total: Number(total?.n ?? 0) })
  }),
)
