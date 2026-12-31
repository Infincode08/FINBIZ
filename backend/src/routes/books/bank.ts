// Matching the bank’s statement with the books.
import { Router } from 'express'
import { type Knex } from 'knex'
import { z } from 'zod'
import { parseBankCsv, suggest } from '../../bank'
import { addDays } from '../../days'
import { h, httpError, id, parse } from '../../util'
import { keep, ready } from './shared'

export const bank = Router()

// ---------- bank matching ----------
bank.post(
  '/books/bank/import',
  h(async (req, res) => {
    await keep(req)
    const { text } = parse(z.object({ text: z.string().max(900_000) }), req.body)
    const lines = parseBankCsv(text)
    if (!lines?.length)
      throw httpError(400, 'This file has no lines the app can read. It needs columns for the date and the money in or out.', 'BAD_FILE')
    if (lines.length > 3000) throw httpError(413, 'Upload at most 3,000 lines at a time')
    const k = req.db,
      sid = req.auth.shopId!,
      seen = new Map<string, number>()
    // the same statement uploaded again adds nothing; two equal lines in one statement stay two
    const rows = lines.map(l => {
      const key = `${l.day}|${l.amount}|${l.description}|${l.reference ?? ''}`,
        nth = seen.get(key) ?? 0
      seen.set(key, nth + 1)
      return { shop_id: sid, ...l, nth, created_by: req.auth.userId }
    })
    let added = 0
    for (let i = 0; i < rows.length; i += 500)
      added += (
        await k('bank_lines')
          .insert(rows.slice(i, i + 500))
          .onConflict(k.raw("(shop_id, day, amount, description, coalesce(reference,''), nth)"))
          .ignore()
          .returning('id')
      ).length
    res.status(201).json({ read: lines.length, added })
  }),
)
/** Entries on the bank account that no bank line has claimed, and that were not later corrected. */
async function unclaimed(k: Knex, sid: number, from: string, to: string) {
  const rows = await k('journal_lines as l')
    .join('journal_entries as e', { 'e.shop_id': 'l.shop_id', 'e.id': 'l.entry_id' })
    .where({ 'l.shop_id': sid, 'l.account': '1010' })
    .whereBetween('l.day', [from, to])
    .where('e.source', '<>', 'opening')
    .whereNull('e.reverses_id')
    .whereRaw('not exists (select 1 from journal_entries z where z.shop_id = e.shop_id and z.reverses_id = e.id)')
    .whereRaw('not exists (select 1 from bank_lines b where b.shop_id = l.shop_id and l.id = any(b.entries))')
    .orderBy(['l.day', 'l.id'])
    .limit(3000)
    .select('l.id', 'l.day', 'e.narration', k.raw('(l.debit - l.credit)::bigint as amount'))
  return rows as { id: number; day: string; narration: string; amount: number }[]
}
bank.get(
  '/books/bank',
  h(async (req, res) => {
    const { k, sid } = await ready(req)
    const span = await k('bank_lines')
      .where({ shop_id: sid })
      .first(k.raw('min(day) as a'), k.raw('max(day) as z'), k.raw("count(*) filter (where status = 'matched')::int as matched"))
    const open = await k('bank_lines')
      .where({ shop_id: sid, status: 'open' })
      .orderBy(['day', 'id'])
      .limit(500)
      .select('id', 'day', 'description', 'reference', 'amount')
    const book = span.a ? await unclaimed(k, sid, addDays(span.a, -5), addDays(span.z, 5)) : []
    res.json({ from: span.a, to: span.z, matched: span.matched, open, book, suggested: suggest(open, book) })
  }),
)
bank.post(
  '/books/bank/match',
  h(async (req, res) => {
    await keep(req)
    const { matches } = parse(
      z.object({
        matches: z
          .array(z.object({ lineId: z.number().int().positive(), entryIds: z.array(z.number().int().positive()).min(1).max(100) }))
          .min(1)
          .max(500),
      }),
      req.body,
    )
    const k = req.db,
      sid = req.auth.shopId!
    for (const m of matches) {
      const line = await k('bank_lines').where({ shop_id: sid, id: m.lineId, status: 'open' }).forUpdate().first()
      if (!line) throw httpError(404, 'Bank line not found, or already matched', 'NOT_FOUND')
      const free = await k('journal_lines as l')
        .where({ 'l.shop_id': sid, 'l.account': '1010' })
        .whereIn('l.id', m.entryIds)
        .whereRaw('not exists (select 1 from bank_lines b where b.shop_id = l.shop_id and l.id = any(b.entries))')
        .select(k.raw('(debit - credit)::bigint as amount'))
      const total = (free as { amount: number }[]).reduce((s, x) => s + x.amount, 0)
      if (free.length !== m.entryIds.length || total !== line.amount) throw httpError(409, 'The amounts do not match', 'MISMATCH')
      await k('bank_lines').where({ id: line.id }).update({ status: 'matched', entries: m.entryIds })
    }
    res.json({ matched: matches.length })
  }),
)
bank.post(
  '/books/bank/:id',
  h(async (req, res) => {
    await keep(req)
    const { status } = parse(z.object({ status: z.enum(['open', 'ignored']) }), req.body)
    const n = await req
      .db('bank_lines')
      .where({ shop_id: req.auth.shopId, id: id(req) })
      .update({ status, entries: [] })
    if (!n) throw httpError(404, 'Bank line not found', 'NOT_FOUND')
    res.json({ ok: true })
  }),
)
