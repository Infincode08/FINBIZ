import { Router } from 'express'
import { z } from 'zod'
import { h, httpError, parse } from '../../util'

export const drafts = Router()

// ---------- persistent billing drafts (kept on the server so they survive app restarts and sync across devices) ----------
drafts.get(
  '/drafts',
  h(async (req, res) => {
    res.json({
      drafts: await req.db('bill_drafts').where({ shop_id: req.auth.shopId, user_id: req.auth.userId }).orderBy('updated_at', 'desc'),
    })
  }),
)
drafts.put(
  '/drafts/:id',
  h(async (req, res) => {
    const did = parse(z.uuid(), req.params.id)
    const b = parse(z.object({ label: z.string().max(80).optional(), data: z.record(z.string(), z.unknown()) }), req.body)
    if (JSON.stringify(b.data).length > 200_000) throw httpError(413, 'Draft is too large')
    const cnt = await req
      .db('bill_drafts')
      .where({ shop_id: req.auth.shopId, user_id: req.auth.userId })
      .whereNot({ id: did })
      .count<{ n: number }[]>('* as n')
      .first()
    if (Number(cnt?.n) >= 20) throw httpError(409, 'You have 20 open drafts. Finish or delete one first.', 'TOO_MANY_DRAFTS')
    // A draft id that already belongs to another shop trips Row Level Security on the upsert (SQLSTATE 42501): answer 404, not 500.
    const [d] = await req
      .db('bill_drafts')
      .insert({ id: did, shop_id: req.auth.shopId, user_id: req.auth.userId, label: b.label, data: JSON.stringify(b.data) })
      .onConflict('id')
      .merge({ label: b.label, data: JSON.stringify(b.data), updated_at: req.db.fn.now() })
      .where('bill_drafts.user_id', req.auth.userId)
      .returning('*')
      .catch((e: { code?: string }) => {
        if (e.code === '42501') throw httpError(404, 'Draft not found', 'NOT_FOUND')
        throw e
      })
    if (!d) throw httpError(404, 'Draft not found', 'NOT_FOUND')
    res.json({ draft: d })
  }),
)
drafts.delete(
  '/drafts/:id',
  h(async (req, res) => {
    await req
      .db('bill_drafts')
      .where({ shop_id: req.auth.shopId, user_id: req.auth.userId, id: parse(z.uuid(), req.params.id) })
      .del()
    res.status(204).end()
  }),
)
