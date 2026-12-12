import { Router } from 'express'
import { z } from 'zod'
import { db } from '../db'
import { h, id, mobile, parse } from '../util'

export const tokens = Router()
const today = () => db.raw('current_date')

tokens.get('/tokens', h(async (req, res) => {
  const rows = await db('tokens').where({ shop_id: req.auth.shopId }).where('day', today()).orderBy('number')
  const done = rows.filter(t => t.status === 'done' && t.served_at)
  const avgWait = done.length ? Math.round(done.reduce((s, t) => s + (+t.served_at - +t.created_at), 0) / done.length / 60000) : 0
  const last = rows.at(-1)?.number ?? 0
  res.json({ serving: rows.find(t => t.status === 'serving') ?? null, waiting: rows.filter(t => t.status === 'waiting'), servedToday: done.length, avgWaitMin: avgWait, nextNumber: last + 1 })
}))

tokens.post('/tokens', h(async (req, res) => {
  const b = parse(z.object({ customerName: z.string().optional(), customerMobile: mobile.optional(), notify: z.boolean().default(false) }), req.body)
  const t = await db.transaction(async trx => {
    await trx.raw('select pg_advisory_xact_lock(?)', [req.auth.shopId!]) // one token number per shop per day
    const last = await trx('tokens').where({ shop_id: req.auth.shopId }).where('day', trx.raw('current_date')).max('number as n').first()
    const [row] = await trx('tokens').insert({ shop_id: req.auth.shopId, day: trx.raw('current_date'), number: (last?.n ?? 0) + 1, customer_name: b.customerName ?? null, customer_mobile: b.customerMobile ?? null, notify: b.notify }).returning('*')
    return row
  })
  res.status(201).json({ token: t })
}))

// Next: finish the current token and call the next waiting one.
tokens.post('/tokens/next', h(async (req, res) => {
  const next = await db.transaction(async trx => {
    await trx('tokens').where({ shop_id: req.auth.shopId, status: 'serving' }).where('day', trx.raw('current_date')).update({ status: 'done', served_at: trx.fn.now() })
    const n = await trx('tokens').where({ shop_id: req.auth.shopId, status: 'waiting' }).where('day', trx.raw('current_date')).orderBy('number').first()
    if (n) await trx('tokens').where({ id: n.id }).update({ status: 'serving' })
    return n ?? null
  })
  res.json({ serving: next })
}))

tokens.post('/tokens/:id/skip', h(async (req, res) => {
  await db('tokens').where({ shop_id: req.auth.shopId, id: id(req) }).whereIn('status', ['waiting', 'serving']).update({ status: 'skipped' })
  res.json({ ok: true })
}))
