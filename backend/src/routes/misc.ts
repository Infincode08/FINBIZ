import { Router } from 'express'
import QRCode from 'qrcode'
import { z } from 'zod'
import { getObject } from '../storage'
import { must } from '../perm'
import { rateLimit } from '../guard'
import { notifyShop } from '../notify'
import { androidPush } from '../push'
import { h, httpError, id, page, parse } from '../util'

export const misc = Router()

// Private files: RLS only lets a shop see its own file rows, then the bytes stream through here.
misc.get(
  '/files/:id',
  h(async (req, res) => {
    const f = await req
      .db('files')
      .where({ id: parse(z.uuid(), req.params.id), shop_id: req.auth.shopId })
      .first()
    if (!f) throw httpError(404, 'File not found', 'NOT_FOUND')
    res.setHeader('Content-Type', f.mime)
    res.setHeader('Cache-Control', 'private, max-age=300')
    res.setHeader('Content-Disposition', 'inline')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.end(await getObject(f.storage_key))
  }),
)

// ---- product QR: payload holds only a public reference and label info, never a database secret ----
const payload = (it: { qr_code: string; name: string; sku: string | null; price_paise: number }) =>
  `INFQ1|${it.qr_code}|${it.name.replace(/\|/g, ' ').slice(0, 40)}|${it.sku ?? ''}|${Math.round(it.price_paise / 100)}`
misc.get(
  '/qr/items/:id',
  h(async (req, res) => {
    await must(req, 'edit_stock')
    const it = await req
      .db('items')
      .where({ shop_id: req.auth.shopId, id: id(req), active: true })
      .first()
    if (!it) throw httpError(404, 'Item not found', 'NOT_FOUND')
    const text = payload(it)
    res.json({
      itemId: it.id,
      name: it.name,
      sku: it.sku,
      pricePaise: it.price_paise,
      payload: text,
      svg: await QRCode.toString(text, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' }),
    })
  }),
)
misc.post(
  '/qr/labels',
  h(async (req, res) => {
    await must(req, 'edit_stock')
    const b = parse(z.object({ itemIds: z.array(z.number().int().positive()).min(1).max(500) }), req.body)
    const items = await req.db('items').where({ shop_id: req.auth.shopId, active: true }).whereIn('id', b.itemIds).orderBy('name')
    res.json({
      labels: await Promise.all(
        items.map(async it => ({
          itemId: it.id,
          name: it.name,
          sku: it.sku,
          pricePaise: it.price_paise,
          payload: payload(it),
          svg: await QRCode.toString(payload(it), { type: 'svg', margin: 1, errorCorrectionLevel: 'M' }),
        })),
      ),
    })
  }),
)

// ---- notifications (in-app inbox; push goes out through the jobs module) ----
misc.get(
  '/notifications',
  h(async (req, res) => {
    const { limit, offset } = page(req.query),
      k = req.db
    const q = k('notifications')
      .where({ shop_id: req.auth.shopId })
      .where(b => b.whereNull('user_id').orWhere('user_id', req.auth.userId))
    const [rows, unread] = await Promise.all([
      q.clone().orderBy('id', 'desc').limit(limit).offset(offset),
      q.clone().whereNull('read_at').count<{ n: number }[]>('* as n').first(),
    ])
    res.json({ notifications: rows, unread: Number(unread?.n ?? 0) })
  }),
)
misc.post(
  '/notifications/read',
  h(async (req, res) => {
    await req
      .db('notifications')
      .where({ shop_id: req.auth.shopId })
      .where(b => b.whereNull('user_id').orWhere('user_id', req.auth.userId))
      .whereNull('read_at')
      .update({ read_at: req.db.fn.now() })
    res.json({ ok: true })
  }),
)
misc.put(
  '/notifications/prefs',
  h(async (req, res) => {
    const prefs = parse(
      z
        .object({ sales_summary: z.boolean(), low_stock: z.boolean(), udhaar: z.boolean(), subscription: z.boolean(), push: z.boolean() })
        .partial(),
      req.body,
    )
    const [m] = await req
      .db('shop_members')
      .where({ shop_id: req.auth.shopId, user_id: req.auth.userId })
      .update({ notification_prefs: req.db.raw("coalesce(notification_prefs, '{}'::jsonb) || ?::jsonb", [JSON.stringify(prefs)]) })
      .returning('notification_prefs')
    res.json({ prefs: m.notification_prefs })
  }),
)
misc.get(
  '/notifications/prefs',
  h(async (req, res) => {
    const m = await req.db('shop_members').where({ shop_id: req.auth.shopId, user_id: req.auth.userId }).first('notification_prefs')
    res.json({ prefs: { sales_summary: true, low_stock: true, udhaar: true, subscription: true, push: true, ...m?.notification_prefs } })
  }),
)
misc.get(
  '/devices/push',
  h(async (_req, res) => {
    res.json({ android: androidPush() })
  }),
)
/** Comes within a minute, so there is time to close the app and see it arrive. */
misc.post(
  '/notifications/test',
  h(async (req, res) => {
    await rateLimit(`notify:test:${req.auth.userId}`, 5, 3600)
    await notifyShop(req.db, req.auth.shopId!, {
      kind: 'test',
      title: 'FinBiz',
      body: 'Notifications are working on this phone.',
      userId: req.auth.userId,
    })
    res.status(201).json({ ok: true })
  }),
)
misc.post(
  '/devices',
  h(async (req, res) => {
    const b = parse(z.object({ token: z.string().min(20).max(512), platform: z.enum(['android', 'ios', 'web']) }), req.body)
    await req
      .db('device_tokens')
      .insert({ shop_id: req.auth.shopId, user_id: req.auth.userId, token: b.token, platform: b.platform })
      .onConflict('token')
      .merge({ shop_id: req.auth.shopId, user_id: req.auth.userId, last_seen_at: req.db.fn.now() })
    res.status(201).json({ ok: true })
  }),
)
misc.delete(
  '/devices',
  h(async (req, res) => {
    await req
      .db('device_tokens')
      .where({ shop_id: req.auth.shopId, user_id: req.auth.userId, token: String(req.query.token ?? '') })
      .del()
    res.status(204).end()
  }),
)

// Automation rules the owner can switch (sales summary every 3 hours, low stock, udhaar reminders, backup...).
misc.get(
  '/automation',
  h(async (req, res) => {
    const [rules, log] = await Promise.all([
      req.db('automation_rules').where({ shop_id: req.auth.shopId }).orderBy('id'),
      req.db('job_runs').where({ shop_id: req.auth.shopId }).orderBy('id', 'desc').limit(30),
    ])
    res.json({ rules, log })
  }),
)
misc.put(
  '/automation/:key',
  h(async (req, res) => {
    await must(req, 'manage_settings')
    const b = parse(z.object({ enabled: z.boolean() }), req.body)
    const [r] = await req
      .db('automation_rules')
      .where({ shop_id: req.auth.shopId, key: req.params.key })
      .update({ enabled: b.enabled })
      .returning('*')
    if (!r) throw httpError(404, 'Rule not found', 'NOT_FOUND')
    res.json({ rule: r })
  }),
)

// Token queue (kept from the first version)
misc.get(
  '/tokens',
  h(async (req, res) => {
    const k = req.db,
      tz = req.auth.timezone
    const rows = await k('tokens')
      .where({ shop_id: req.auth.shopId })
      .where('day', k.raw('(now() at time zone ?)::date', [tz]))
      .orderBy('number')
    const done = rows.filter(t => t.status === 'done' && t.served_at)
    res.json({
      serving: rows.find(t => t.status === 'serving') ?? null,
      waiting: rows.filter(t => t.status === 'waiting'),
      servedToday: done.length,
      avgWaitMin: done.length ? Math.round(done.reduce((s, t) => s + (+t.served_at - +t.created_at), 0) / done.length / 60000) : 0,
      nextNumber: (rows.at(-1)?.number ?? 0) + 1,
    })
  }),
)
misc.post(
  '/tokens',
  h(async (req, res) => {
    const b = parse(
      z.object({
        customerName: z.string().max(80).optional(),
        customerMobile: z
          .string()
          .regex(/^\d{10}$/)
          .optional(),
        notify: z.boolean().default(false),
      }),
      req.body,
    )
    const k = req.db,
      tz = req.auth.timezone
    await k.raw('select pg_advisory_xact_lock(?)', [req.auth.shopId!])
    const last = await k('tokens')
      .where({ shop_id: req.auth.shopId })
      .where('day', k.raw('(now() at time zone ?)::date', [tz]))
      .max('number as n')
      .first()
    const [t] = await k('tokens')
      .insert({
        shop_id: req.auth.shopId,
        day: k.raw('(now() at time zone ?)::date', [tz]),
        number: (last?.n ?? 0) + 1,
        customer_name: b.customerName ?? null,
        customer_mobile: b.customerMobile ?? null,
        notify: b.notify,
      })
      .returning('*')
    res.status(201).json({ token: t })
  }),
)
misc.post(
  '/tokens/next',
  h(async (req, res) => {
    const k = req.db,
      tz = req.auth.timezone,
      today = k.raw('(now() at time zone ?)::date', [tz])
    await k('tokens')
      .where({ shop_id: req.auth.shopId, status: 'serving' })
      .where('day', today)
      .update({ status: 'done', served_at: k.fn.now() })
    const n = await k('tokens').where({ shop_id: req.auth.shopId, status: 'waiting' }).where('day', today).orderBy('number').first()
    if (n) await k('tokens').where({ id: n.id }).update({ status: 'serving' })
    res.json({ serving: n ?? null })
  }),
)
misc.post(
  '/tokens/:id/skip',
  h(async (req, res) => {
    await req
      .db('tokens')
      .where({ shop_id: req.auth.shopId, id: id(req) })
      .whereIn('status', ['waiting', 'serving'])
      .update({ status: 'skipped' })
    res.json({ ok: true })
  }),
)
