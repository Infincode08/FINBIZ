import { Router, raw } from 'express'
import { z } from 'zod'
import { config } from '../config'
import { sys } from '../db'
import { audit, ipOf, rateLimit } from '../guard'
import { getObject, saveUpload } from '../storage'
import { tokenHash } from '../security'
import { ah, httpError, parse } from '../util'
import { payPage } from '../paypage'

// The only unauthenticated business routes. A payment token opens exactly one shop's payment request and nothing else:
// it can show the owner's QR and amount, accept a UTR + screenshot once, and cannot read or change any shop data.
export const publicRoutes = Router()

async function session(token: string) {
  const s = await sys(k =>
    k('payment_sessions as p')
      .join('shops as s', 's.id', 'p.shop_id')
      .where('p.token_hash', tokenHash(token))
      .first('p.*', 's.name as shop_name'),
  )
  if (!s || s.revoked_at || new Date(s.expires_at) < new Date())
    throw httpError(410, 'This payment link has expired. Open the app and start again.', 'LINK_EXPIRED')
  return s
}

publicRoutes.get(
  '/pay/:token',
  ah(async (req, res) => {
    res.set({
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
      'X-Robots-Tag': 'noindex',
      'Content-Security-Policy':
        "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'",
    })
    res.send(payPage(config.appDeepLink, config.shopAppUrl))
  }),
)

publicRoutes.get(
  '/api/public/pay/:token',
  ah(async (req, res) => {
    await rateLimit(`pay-get:${ipOf(req)}`, 60, 300)
    const s = await session(String(req.params.token))
    const pay = (await sys(k => k('platform_settings').where({ key: 'payment' }).first()))?.value ?? {}
    const upi = pay.upiId
      ? `upi://pay?pa=${encodeURIComponent(pay.upiId)}&pn=${encodeURIComponent(pay.payeeName || 'INFINCODE')}&am=${(s.amount_paise / 100).toFixed(2)}&cu=INR&tn=${encodeURIComponent('INFINCODE subscription')}`
      : null
    res.set('Cache-Control', 'no-store').json({
      shopName: s.shop_name,
      amountPaise: s.amount_paise,
      days: s.duration_days,
      expiresAt: s.expires_at,
      submitted: !!s.used_at,
      payeeName: pay.payeeName ?? 'INFINCODE',
      upiId: pay.upiId ?? null,
      instructions: pay.instructions ?? '',
      hasQr: !!pay.qrFileId,
      upiLink: upi,
    })
  }),
)
publicRoutes.get(
  '/api/public/pay/:token/qr',
  ah(async (req, res) => {
    await rateLimit(`pay-qr:${ipOf(req)}`, 60, 300)
    await session(String(req.params.token))
    const pay = (await sys(k => k('platform_settings').where({ key: 'payment' }).first()))?.value
    const f = pay?.qrFileId && (await sys(k => k('files').where({ id: pay.qrFileId, kind: 'platform_qr' }).first()))
    if (!f) throw httpError(404, 'Payment QR is not set up yet', 'QR_MISSING')
    res
      .set({ 'Content-Type': f.mime, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' })
      .end(await getObject(f.storage_key))
  }),
)

publicRoutes.post(
  '/api/public/pay/:token/screenshot',
  raw({ type: '*/*', limit: '6mb' }),
  ah(async (req, res) => {
    await rateLimit(`pay-up:${ipOf(req)}`, 10, 900)
    const s = await session(String(req.params.token))
    if (s.used_at) throw httpError(409, 'Payment already submitted', 'ALREADY_SUBMITTED')
    const fileId = await sys(k => saveUpload(k, req.body, { shopId: s.shop_id, kind: 'payment_proof' }))
    res.status(201).json({ fileId })
  }),
)

publicRoutes.post(
  '/api/public/pay/:token/submit',
  ah(async (req, res) => {
    await rateLimit(`pay-sub:${ipOf(req)}`, 10, 900)
    const b = parse(
      z.object({
        utr: z
          .string()
          .trim()
          .toUpperCase()
          .regex(/^[A-Z0-9]{8,30}$/, 'UTR / reference number should be 8-30 letters and numbers'),
        screenshotFileId: z.uuid().optional(),
        note: z.string().max(300).optional(),
      }),
      req.body,
    )
    const s = await session(String(req.params.token))
    const r = await sys(async k => {
      const live = await k('payment_sessions').where({ id: s.id }).forUpdate().first()
      if (live.used_at || live.revoked_at) throw httpError(409, 'This payment was already submitted', 'ALREADY_SUBMITTED')
      if (
        b.screenshotFileId &&
        !(await k('files').where({ id: b.screenshotFileId, shop_id: s.shop_id, kind: 'payment_proof' }).first('id'))
      )
        throw httpError(400, 'Screenshot not found')
      const dup = await k('payment_requests').whereRaw('upper(utr) = ?', [b.utr]).whereNot('status', 'rejected').first('id')
      if (dup) throw httpError(409, 'This UTR was already submitted', 'DUPLICATE_UTR')
      const [pr] = await k('payment_requests')
        .insert({
          shop_id: s.shop_id,
          session_id: s.id,
          plan_id: s.plan_id,
          amount_paise: s.amount_paise,
          duration_days: s.duration_days,
          utr: b.utr,
          screenshot_file_id: b.screenshotFileId,
          shop_note: b.note,
        })
        .returning('id')
      await k('payment_sessions').where({ id: s.id }).update({ used_at: k.fn.now() })
      await audit(k, { type: 'payer', id: null }, 'payment.submitted', {
        shopId: s.shop_id,
        targetType: 'payment_request',
        targetId: pr.id,
        ip: ipOf(req),
      })
      return pr
    })
    // Nothing is activated here: the request waits as "pending" until the platform owner approves it.
    res.status(201).json({ status: 'pending', requestId: r.id, message: 'Payment submitted. It will be activated after verification.' })
  }),
)
