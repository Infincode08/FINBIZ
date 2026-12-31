import { Router } from 'express'
import { z } from 'zod'
import { config } from '../config'
import { randomToken, tokenHash } from '../security'
import { sys } from '../db'
import { audit } from '../guard'
import { h, httpError, id, parse } from '../util'
import { roles } from '../auth'

// Shop side of subscriptions: view status, history, and open the restricted payment page.
// Only the platform owner can grant or extend time (see routes/admin.ts); nothing here changes subscription state.
export const subscription = Router()

subscription.get(
  '/subscription',
  h(async (req, res) => {
    const k = req.db,
      sid = req.auth.shopId!
    const [shop, plans, events, requests, support] = await Promise.all([
      k('shops').where({ id: sid }).first('status', 'status_reason', 'sub_starts_at', 'sub_expires_at', 'grace_days', 'modules'),
      k('plans').where({ active: true }).orderBy('sort'),
      k('subscription_events').where({ shop_id: sid }).orderBy('id', 'desc').limit(30),
      k('payment_requests')
        .where({ shop_id: sid })
        .orderBy('id', 'desc')
        .limit(20)
        .select('id', 'plan_id', 'amount_paise', 'duration_days', 'utr', 'status', 'admin_note', 'created_at', 'reviewed_at'),
      sys(s => s('platform_settings').where({ key: 'support' }).first()),
    ])
    res.json({ shop, access: req.auth.access, plans, events, requests, support: support?.value ?? {} })
  }),
)

// Creates a short-lived, single-shop, revocable link to the payment page. The token is shown once and only its hash is stored.
subscription.post(
  '/subscription/payment-link',
  roles(),
  h(async (req, res) => {
    const b = parse(z.object({ planId: z.number().int().positive() }), req.body)
    const plan = await req.db('plans').where({ id: b.planId, active: true }).first()
    if (!plan) throw httpError(404, 'Plan not found', 'NOT_FOUND')
    const pending = await req
      .db('payment_requests')
      .where({ shop_id: req.auth.shopId, status: 'pending' })
      .count<{ n: number }[]>('* as n')
      .first()
    if (Number(pending?.n) >= 3) throw httpError(409, 'You already have payments waiting for verification', 'TOO_MANY_PENDING')
    await req
      .db('payment_sessions')
      .where({ shop_id: req.auth.shopId })
      .whereNull('used_at')
      .whereNull('revoked_at')
      .update({ revoked_at: req.db.fn.now() }) // one live link at a time
    const token = randomToken(),
      expires = new Date(Date.now() + config.paymentLinkMinutes * 60000)
    const [s] = await req
      .db('payment_sessions')
      .insert({
        shop_id: req.auth.shopId,
        token_hash: tokenHash(token),
        plan_id: plan.id,
        amount_paise: plan.price_paise,
        duration_days: plan.duration_days,
        created_by: req.auth.userId,
        expires_at: expires,
      })
      .returning('id')
    await audit(req.db, { type: 'user', id: req.auth.userId }, 'payment.link', {
      shopId: req.auth.shopId,
      targetType: 'payment_session',
      targetId: s.id,
    })
    res
      .status(201)
      .json({ url: `${config.apiUrl}/pay/${token}`, expiresAt: expires, amountPaise: plan.price_paise, days: plan.duration_days })
  }),
)
subscription.post(
  '/subscription/payment-link/revoke',
  roles(),
  h(async (req, res) => {
    await req
      .db('payment_sessions')
      .where({ shop_id: req.auth.shopId })
      .whereNull('used_at')
      .whereNull('revoked_at')
      .update({ revoked_at: req.db.fn.now() })
    res.json({ ok: true })
  }),
)
void id
