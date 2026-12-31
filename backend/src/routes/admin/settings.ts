// Prices, payment details and other platform settings.
import { raw, Router } from 'express'
import { z } from 'zod'
import { audit, ipOf } from '../../guard'
import { saveUpload } from '../../storage'
import { httpError, id, paise, parse } from '../../util'
import { A } from './shared'

export const settings = Router()

// ---------- platform settings ----------
settings.get(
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
settings.put(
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
settings.post(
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
settings.put(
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
settings.post(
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
