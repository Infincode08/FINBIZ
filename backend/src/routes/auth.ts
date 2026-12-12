import { Router } from 'express'
import { z } from 'zod'
import { createOtp, requireAuth, sign, verifyOtp } from '../auth'
import { db } from '../db'
import { h, mobile, parse } from '../util'
import { DEFAULT_PERMISSIONS, DEFAULT_RULES } from '../defaults'

export const auth = Router()

auth.post('/auth/otp', h(async (req, res) => {
  const { mobile: m } = parse(z.object({ mobile }), req.body)
  const code = await createOtp(m)
  // shortcut: no SMS provider yet; plug MSG91/Twilio here before going live. Dev builds get the code back to test with.
  if (process.env.NODE_ENV !== 'production') return res.json({ sent: true, devCode: code })
  console.log(`[otp] ${m}: ${code}`)
  res.json({ sent: true })
}))

auth.post('/auth/verify', h(async (req, res) => {
  const b = parse(z.object({ mobile, code: z.string().regex(/^\d{6}$/, 'OTP has 6 digits') }), req.body)
  const { user, auth: a } = await verifyOtp(b.mobile, b.code)
  res.json({ token: sign(a), user, needsSetup: !a.shopId })
}))

// Shop setup wizard: creates the shop and makes the caller its owner.
auth.post('/shop', requireAuth, h(async (req, res) => {
  const b = parse(z.object({
    name: z.string().min(1), businessType: z.string().default('clothing'), city: z.string().optional(), ownerName: z.string().optional(),
    gstMode: z.enum(['none', 'regular', 'composition']).default('none'), gstin: z.string().regex(/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, 'GSTIN looks wrong').optional(),
    billPrefix: z.string().max(12).default('B/'), openingCash: z.number().int().min(0).default(0),
  }), req.body)
  if (b.gstMode !== 'none' && !b.gstin) throw Object.assign(new Error('GSTIN is needed for GST registered shops'), { status: 400 })
  const shop = await db.transaction(async trx => {
    const [s] = await trx('shops').insert({ name: b.name, business_type: b.businessType, city: b.city, gst_mode: b.gstMode, gstin: b.gstin, bill_prefix: b.billPrefix, opening_cash: b.openingCash }).returning('*')
    await trx('shop_members').insert({ shop_id: s.id, user_id: req.auth.userId, role: 'owner' })
    if (b.ownerName) await trx('users').where({ id: req.auth.userId }).update({ name: b.ownerName })
    await trx('automation_rules').insert(DEFAULT_RULES.map(r => ({ ...r, config: JSON.stringify(r.config), shop_id: s.id })))
    await trx('role_permissions').insert(DEFAULT_PERMISSIONS.map(p => ({ ...p, shop_id: s.id })))
    return s
  })
  res.status(201).json({ shop, token: sign({ userId: req.auth.userId, shopId: shop.id, role: 'owner' }) })
}))
