// The journal, one account’s ledger, one entry.
import { Router } from 'express'
import { type Knex } from 'knex'
import { accountName, accountType, isAccount, ledger } from '../../books'
import { viewBranch } from '../../branch'
import { addDays } from '../../days'
import { balancesOf } from '../../journal'
import { h, httpError, id, range } from '../../util'
import { ready } from './shared'

export const journal = Router()

// ---------- journal, ledgers, drill-down ----------
export const journalQuery = (k: Knex, sid: number, from: string, to: string) =>
  k('journal_lines as l')
    .join('journal_entries as e', { 'e.shop_id': 'l.shop_id', 'e.id': 'l.entry_id' })
    .where('l.shop_id', sid)
    .whereBetween('l.day', [from, to])
export const journalCols = [
  'e.id',
  'e.entry_no',
  'l.day',
  'e.narration',
  'e.source',
  'e.source_id',
  'l.account',
  'l.debit',
  'l.credit',
  'e.reverses_id',
]
journal.get(
  '/books/journal',
  h(async (req, res) => {
    const { k, sid, heads } = await ready(req)
    const r = range(req.query, req.auth.timezone),
      offset = Math.max(0, Number(req.query.offset) || 0)
    const rows = await journalQuery(k, sid, r.from, r.to)
      .orderBy([
        { column: 'l.day', order: 'desc' },
        { column: 'e.entry_no', order: 'desc' },
        { column: 'l.id', order: 'asc' },
      ])
      .offset(offset)
      .limit(301)
      .select(journalCols)
    res.json({
      rows: rows.slice(0, 300).map((x: { account: string }) => ({ ...x, name: accountName(x.account, heads) })),
      more: rows.length > 300,
    })
  }),
)
journal.get(
  '/books/ledger/:account',
  h(async (req, res) => {
    const { k, sid, heads } = await ready(req)
    const r = range(req.query, req.auth.timezone),
      account = String(req.params.account),
      view = await viewBranch(req)
    if (!isAccount(account, heads)) throw httpError(404, 'No such account', 'NOT_FOUND')
    const branch = (q: Knex.QueryBuilder) => {
      if (view === null) q.whereNull('l.branch_id')
      else if (view !== undefined) q.where('l.branch_id', view)
    }
    const opening = (await balancesOf(k, sid, { to: addDays(r.from, -1), branch: view }))[account] ?? 0
    // shortcut: a very busy account shows the first 2,000 lines of the period; a shorter period shows the rest
    const rows = await journalQuery(k, sid, r.from, r.to)
      .where('l.account', account)
      .modify(branch)
      .orderBy(['l.day', 'e.entry_no'])
      .limit(2001)
      .select(journalCols)
    const lines = ledger(
      opening,
      rows.slice(0, 2000).map((x: { debit: number; credit: number }) => ({ ...x, amount: x.debit - x.credit })),
    )
    res.json({
      account,
      name: accountName(account, heads),
      type: accountType(account),
      opening,
      lines,
      more: rows.length > 2000,
      closing: lines.at(-1)?.balance ?? opening,
    })
  }),
)
journal.get(
  '/books/entry/:id',
  h(async (req, res) => {
    const { k, sid, heads } = await ready(req)
    const e = await k('journal_entries as e')
      .leftJoin('users as u', 'u.id', 'e.created_by')
      .where({ 'e.shop_id': sid, 'e.id': id(req) })
      .first('e.*', 'u.name as by')
    if (!e) throw httpError(404, 'Entry not found', 'NOT_FOUND')
    const lines = await k('journal_lines').where({ shop_id: sid, entry_id: e.id }).orderBy('id')
    // where to go to see the record the entry came from
    let billId: number | undefined
    if (e.source === 'bill' || e.source === 'cancel') billId = e.source_id
    if (e.source === 'return') billId = (await k('bill_returns').where({ shop_id: sid, id: e.source_id }).first('bill_id'))?.bill_id
    if (e.source === 'payment') billId = (await k('payments').where({ shop_id: sid, id: e.source_id }).first('bill_id'))?.bill_id
    res.json({
      entry: e,
      billId,
      lines: lines.map(l => ({ account: l.account, name: accountName(l.account, heads), debit: l.debit, credit: l.credit })),
    })
  }),
)
