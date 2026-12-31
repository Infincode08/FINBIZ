// Entries the owner or accountant makes by hand.
import { Router } from 'express'
import { z } from 'zod'
import { type AdjustmentKind, ADJUSTMENTS, isAccount, NEEDS, NOT_BY_HAND } from '../../books'
import { openDay } from '../../books-lock'
import { viewBranch } from '../../branch'
import { audit } from '../../guard'
import { sync } from '../../journal'
import { h, httpError, id, localDate, paise, parse, ymd } from '../../util'
import { keep, MODES, ready, starts } from './shared'

export const adjustments = Router()

// ---------- adjustments the owner or accountant makes ----------
adjustments.get(
  '/books/adjustments',
  h(async (req, res) => {
    const { k, sid } = await ready(req)
    res.json({
      rows: await k('adjustments')
        .where({ shop_id: sid })
        .orderBy([
          { column: 'day', order: 'desc' },
          { column: 'id', order: 'desc' },
        ])
        .limit(300),
    })
  }),
)
const adjustment = z.object({
  kind: z.enum(Object.keys(ADJUSTMENTS) as [AdjustmentKind, ...AdjustmentKind[]]),
  day: ymd,
  amountPaise: paise.refine(v => v > 0, 'Amount must be more than ₹0').optional(),
  account: z.string().max(20).optional(),
  mode: z.enum(MODES).optional(),
  months: z.number().int().min(1).max(360).optional(),
  note: z.string().trim().max(200).default(''),
  lines: z
    .array(z.object({ account: z.string().max(20), amount: z.number().int().min(-1e13).max(1e13) }))
    .min(2)
    .max(20)
    .optional(),
})
adjustments.post(
  '/books/adjustments',
  h(async (req, res) => {
    await keep(req)
    const { k, sid, heads } = await ready(req),
      b = parse(adjustment, req.body),
      need = NEEDS[b.kind]
    if (b.day > localDate(req.auth.timezone)) throw httpError(400, 'This day has not come yet', 'FUTURE_DAY')
    if (b.day < (await starts(k, sid))) throw httpError(400, 'This day is before the accounts start')
    await openDay(req, b.day)
    if (need.head && !heads.some(x => `exp:${x.id}` === b.account)) throw httpError(400, 'Pick the expense head', 'VALIDATION')
    if (need.mode && !b.mode) throw httpError(400, 'Pick how the money was paid', 'VALIDATION')
    if (b.kind === 'manual') {
      const bad = b.lines?.find(l => !isAccount(l.account, heads) || NOT_BY_HAND.includes(l.account) || !l.amount)
      if (!b.lines || bad)
        throw httpError(
          400,
          bad && NOT_BY_HAND.includes(bad.account)
            ? 'Stock and purchase accounts change only through stock and purchases'
            : 'Each line needs an account and an amount',
          'VALIDATION',
        )
      if (b.lines.reduce((s, l) => s + l.amount, 0) !== 0) throw httpError(400, 'Debit and credit must be equal', 'UNBALANCED')
      if (!b.note) throw httpError(400, 'Write what this entry is for', 'VALIDATION')
    } else if (!b.amountPaise) throw httpError(400, 'Amount must be more than ₹0', 'VALIDATION')
    const amount = b.kind === 'manual' ? b.lines!.reduce((s, l) => s + Math.max(0, l.amount), 0) : b.amountPaise!
    const [row] = await k('adjustments')
      .insert({
        shop_id: sid,
        kind: b.kind,
        day: b.day,
        amount,
        account: need.head
          ? b.account
          : b.kind === 'gst_paid' && (await k('shops').where({ id: sid }).first('gst_mode')).gst_mode === 'composition'
            ? '6400'
            : null,
        mode: need.mode ? b.mode : null,
        months: need.months ? (b.months ?? null) : null,
        note: b.note,
        lines: b.kind === 'manual' ? JSON.stringify(b.lines) : null,
        branch_id: (await viewBranch(req)) ?? null,
        created_by: req.auth.userId,
      })
      .returning('*')
    await audit(k, { type: 'user', id: req.auth.userId }, 'adjustment.create', {
      shopId: sid,
      targetType: 'adjustment',
      targetId: row.id,
      meta: { kind: b.kind, amount, day: b.day, note: b.note },
    })
    await sync(k, sid, req.auth.timezone, req.auth.userId)
    res.status(201).json({ adjustment: row })
  }),
)
adjustments.post(
  '/books/adjustments/:id/cancel',
  h(async (req, res) => {
    await keep(req)
    const { k, sid } = await ready(req),
      a = await k('adjustments')
        .where({ shop_id: sid, id: id(req) })
        .whereNull('cancelled_on')
        .forUpdate()
        .first()
    if (!a) throw httpError(404, 'Entry not found', 'NOT_FOUND')
    await openDay(req, a.day)
    await k('adjustments')
      .where({ id: a.id })
      .update({ cancelled_on: localDate(req.auth.timezone) })
    await audit(k, { type: 'user', id: req.auth.userId }, 'adjustment.cancel', {
      shopId: sid,
      targetType: 'adjustment',
      targetId: a.id,
      meta: { kind: a.kind, amount: a.amount, day: a.day },
    })
    await sync(k, sid, req.auth.timezone, req.auth.userId)
    res.json({ ok: true })
  }),
)
