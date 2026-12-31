// Subscription payments waiting for a decision.
import { Router } from 'express'
import { z } from 'zod'
import { csv, rupees } from '../../csv'
import { audit, ipOf } from '../../guard'
import { notifyShop } from '../../notify'
import { getObject } from '../../storage'
import { grantExpiry } from '../../subscription'
import { httpError, id, like, page, paise, parse } from '../../util'
import { A } from './shared'

export const payments = Router()

// ---------- payments ----------
payments.get(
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
payments.get(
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
payments.get(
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
payments.post(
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
    await k('payment_requests').where({ id: p.id }).update({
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
payments.post(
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
payments.put(
  '/admin/payments/:id/note',
  A(async (req, res, k) => {
    const b = parse(z.object({ note: z.string().max(500) }), req.body)
    await k('payment_requests')
      .where({ id: id(req) })
      .update({ admin_note: b.note })
    res.json({ ok: true })
  }),
)
payments.get(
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
