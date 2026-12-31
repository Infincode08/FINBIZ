// Closing a year, and the files for the CA.
import { type Request, Router } from 'express'
import { z } from 'zod'
import { type Balances, balanceSheet, profitAndLoss, trialBalance } from '../../books'
import { csv } from '../../csv'
import { addDays, yearEnd, yearName, yearStart } from '../../days'
import { SECTIONS, stacked, type Table } from '../../exports'
import { gstTables } from '../../gst'
import { audit } from '../../guard'
import { balancesOf, checks } from '../../journal'
import { must } from '../../perm'
import { balanceTable, generalLedger, journalTable, pnlTable, trialTable } from '../../statements'
import { h, httpError, parse, range, ymd } from '../../util'
import { xlsx } from '../../xlsx'
import { load } from '../exports'
import { gstOf } from './gst'
import { journalCols, journalQuery } from './journal'
import { keep, ready, starts, twoBalances } from './shared'

export const years = Router()

// ---------- closing a financial year ----------
years.get(
  '/books/years',
  h(async (req, res) => {
    const { k, sid, today } = await ready(req)
    const closed = await k('year_closings').where({ shop_id: sid }).whereNull('reopened_at').orderBy('to_day'),
      start = await starts(k, sid)
    const years = []
    for (let y = yearStart(start); y <= today; y = addDays(yearEnd(y), 1)) {
      const to = yearEnd(y),
        c = closed.find((x: { to_day: string }) => x.to_day === to)
      years.push({ name: yearName(y), from: y < start ? start : y, to, over: to < today, closed: !!c, summary: c?.summary })
    }
    res.json({ years: years.reverse() })
  }),
)
/** What should be looked at before a year is closed. */
async function checklist(req: Request, from: string, to: string) {
  const { k, sid, today } = await ready(req)
  const [b, ck, bank, costless, tax, dep] = await Promise.all([
    balancesOf(k, sid, { to }),
    checks(k, sid),
    k('bank_lines').where({ shop_id: sid, status: 'open' }).whereBetween('day', [from, to]).first(k.raw('count(*)::int as n')),
    k('items').where({ shop_id: sid, active: true, cost_paise: 0 }).where('stock', '>', 0).first(k.raw('count(*)::int as n')),
    k('adjustments').where({ shop_id: sid, kind: 'tax' }).whereBetween('day', [from, to]).whereNull('cancelled_on').first('id'),
    k('adjustments')
      .where({ shop_id: sid })
      .whereIn('kind', ['depreciation', 'amortisation', 'asset'])
      .whereNull('cancelled_on')
      .first('id'),
  ])
  const t = trialBalance(b, [])
  return [
    { label: 'The year is over', ok: to < today, must: true },
    { label: 'Trial balance: debit equals credit', ok: t.equal, must: true },
    { label: 'Stock, udhaar and supplier dues agree with the books', ok: !ck.stock && !ck.customers && !ck.suppliers },
    { label: 'Bank statement lines are matched', ok: !bank.n, count: bank.n },
    { label: 'Every product in stock has a cost price', ok: !costless.n, count: costless.n },
    { label: 'Depreciation is entered for machines and furniture', ok: !!dep || !(b['1400'] ?? 0) },
    { label: 'Income tax from your CA is entered', ok: !!tax },
  ]
}
const yearBody = z.object({ to: ymd.refine(d => d.endsWith('-03-31'), 'A financial year ends on 31 March') })
years.get(
  '/books/years/:to/checklist',
  h(async (req, res) => {
    const { to } = parse(yearBody, req.params)
    res.json({ checks: await checklist(req, yearStart(to), to) })
  }),
)
years.post(
  '/books/close',
  h(async (req, res) => {
    await keep(req)
    const { to } = parse(yearBody, req.body)
    const { k, sid, heads, more } = await ready(req)
    if (more) throw httpError(409, 'The accounts are still being brought up to date. Try again in a minute.', 'CATCHING_UP')
    const start = await starts(k, sid),
      from = yearStart(to) < start ? start : yearStart(to)
    if (to < start) throw httpError(400, 'The accounts did not exist in that year')
    if ((await checklist(req, from, to)).some(c => c.must && !c.ok)) throw httpError(409, 'This year cannot be closed yet', 'NOT_READY')
    const [before, period] = await twoBalances(k, sid, from, to),
      p = profitAndLoss(before, period, heads)
    await k('year_closings').where({ shop_id: sid, to_day: to }).whereNull('reopened_at').update({ reopened_at: k.fn.now() })
    await k('year_closings').insert({
      shop_id: sid,
      from_day: from,
      to_day: to,
      summary: JSON.stringify({ revenue: p.revenue, profit: p.pat }),
      created_by: req.auth.userId,
    })
    await k('books').where({ shop_id: sid }).whereRaw('locked_to is null or locked_to < ?', [to]).update({ locked_to: to })
    await audit(k, { type: 'user', id: req.auth.userId }, 'books.close', { shopId: sid, meta: { year: yearName(to), profit: p.pat } })
    res.status(201).json({ lockedTo: to })
  }),
)
years.post(
  '/books/reopen',
  h(async (req, res) => {
    if (req.auth.role !== 'owner') throw httpError(403, 'Only the shop owner can reopen a closed year', 'FORBIDDEN')
    const { to } = parse(yearBody, req.body)
    const { k, sid } = await ready(req)
    const n = await k('year_closings')
      .where({ shop_id: sid })
      .where('to_day', '>=', to)
      .whereNull('reopened_at')
      .update({ reopened_at: k.fn.now() })
    if (!n) throw httpError(404, 'That year is not closed', 'NOT_FOUND')
    const left = await k('year_closings').where({ shop_id: sid }).whereNull('reopened_at').max('to_day as d').first()
    await k('books')
      .where({ shop_id: sid })
      .update({ locked_to: left?.d ?? null })
    await audit(k, { type: 'user', id: req.auth.userId }, 'books.reopen', { shopId: sid, meta: { year: yearName(to) } })
    res.json({ lockedTo: left?.d ?? null })
  }),
)

// ---------- files for the CA ----------
/** Every paper of a period as tables: the app draws the PDF from them, and the server writes the Excel file. */
async function caPack(req: Request): Promise<{ from: string; to: string; tables: Table[] }> {
  const { k, sid, heads, today } = await ready(req)
  await must(req, 'export_data')
  const r = range(req.query, req.auth.timezone),
    start = await starts(k, sid),
    from = r.from < start ? start : r.from,
    to = r.to > today ? today : r.to
  if (from > to) throw httpError(400, 'These dates are before the accounts start')
  const [before, period, all, year, opening, lines, g] = await Promise.all([
    balancesOf(k, sid, { to: addDays(from, -1) }),
    balancesOf(k, sid, { from, to }),
    balancesOf(k, sid, { to }),
    balancesOf(k, sid, { from: yearStart(to), to }),
    balancesOf(k, sid, { to: addDays(from, -1) }),
    // shortcut: a file holds at most 40,000 journal lines; pick a shorter period for more
    journalQuery(k, sid, from, to).orderBy(['l.day', 'e.entry_no', 'l.id']).limit(40001).select(journalCols),
    gstOf(k, sid, { from, to, tz: r.tz }),
  ])
  if (lines.length > 40000) throw httpError(413, 'Too many entries for one file. Pick a shorter period, such as a quarter.', 'TOO_LARGE')
  return {
    from,
    to,
    tables: [
      pnlTable(profitAndLoss(before, period, heads)),
      balanceTable(balanceSheet(all, year)),
      trialTable(trialBalance(all as Balances, heads)),
      ...gstTables(g.sales, g, g.result, g.output, g.itc, g.brought),
      generalLedger(opening, lines, heads),
      journalTable(lines, heads),
    ],
  }
}
years.get(
  '/books/ca-pack',
  h(async (req, res) => {
    res.json(await caPack(req))
  }),
)
years.get(
  '/books/ca-pack.:ext',
  h(async (req, res) => {
    const ext = parse(z.enum(['xlsx', 'csv']), req.params.ext),
      p = await caPack(req),
      name = `ca-pack-${p.from}-to-${p.to}.${ext}`
    await audit(req.db, { type: 'user', id: req.auth.userId }, 'data.export', { shopId: req.auth.shopId, meta: { file: name } })
    res.setHeader('Content-Disposition', `attachment; filename="${name}"`)
    res.type(ext).send(ext === 'csv' ? csv(stacked(p.tables, [['Period', p.from, 'to', p.to]])) : Buffer.from(xlsx(p.tables)))
  }),
)
/** Every module in one Excel file, a sheet each. */
years.get(
  '/export/all.xlsx',
  h(async (req, res) => {
    await must(req, 'export_data')
    const r = range(req.query, req.auth.timezone),
      tables = await load(
        req,
        SECTIONS.map(s => s.key),
        r,
      )
    if (!tables.length) throw httpError(403, 'You do not have permission for this', 'FORBIDDEN')
    await audit(req.db, { type: 'user', id: req.auth.userId }, 'data.export', {
      shopId: req.auth.shopId,
      meta: { file: 'all.xlsx', from: r.from, to: r.to },
    })
    res.setHeader('Content-Disposition', `attachment; filename="all-${r.from}-to-${r.to}.xlsx"`)
    res.type('xlsx').send(Buffer.from(xlsx(tables)))
  }),
)
