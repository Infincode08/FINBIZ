// Sign-in codes to pass on, and who did what.
import { Router } from 'express'
import { config } from '../../config'
import { like, page } from '../../util'
import { A } from './shared'

export const logs = Router()

/** Codes people are waiting for, when the server has no email service: the owner passes them on by phone or WhatsApp. */
logs.get(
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
logs.get(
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
