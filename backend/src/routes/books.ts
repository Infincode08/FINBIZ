import { Router, type Request } from 'express'
import type { Knex } from 'knex'
import { z } from 'zod'
import {
  accountName,
  accountType,
  ADJUSTMENTS,
  balanceSheet,
  isAccount,
  ledger,
  NEEDS,
  NOT_BY_HAND,
  profitAndLoss,
  trialBalance,
  type AdjustmentKind,
  type Balances,
} from '../books'
import { parseBankCsv, suggest } from '../bank'
import { openDay } from '../books-lock'
import { onBranch, viewBranch } from '../branch'
import { csv } from '../csv'
import { addDays, addMonths, monthEnd, monthsIn, periodBefore, yearEnd, yearName, yearStart } from '../days'
import { SECTIONS, stacked, type Table } from '../exports'
import { compositionTax, gstTables, halfEach, payMonths, salesGst, type GstDoc, type Tax } from '../gst'
import { audit } from '../guard'
import { balancesOf, checks, headsOf, known, monthlyBalances, sync } from '../journal'
import { can, must } from '../perm'
import { balanceTable, generalLedger, journalTable, pnlTable, trialTable } from '../statements'
import { unusual } from '../unusual'
import { h, httpError, id, localDate, paise, parse, range, ymd } from '../util'
import { xlsx } from '../xlsx'
import { branchNames } from './analysis'
import { load } from './exports'

export const books = Router()
const MODES = ['cash', 'upi', 'card', 'bank', 'other'] as const

const see = async (req: Request) => {
  await must(req, 'view_reports')
  await must(req, 'see_profit')
}
/** Only the owner (or someone given the settings permission) changes the books. */
const keep = async (req: Request) => {
  if (!(await can(req, 'manage_settings'))) throw httpError(403, 'Only the shop owner can change the accounts', 'FORBIDDEN')
}
/** Brings the journal up to date and says whether the books are open at all. */
async function ready(req: Request) {
  await see(req)
  const k = req.db,
    sid = req.auth.shopId!
  if (!(await k('books').where({ shop_id: sid }).first('id'))) throw httpError(409, 'Set up the accounts first', 'BOOKS_NOT_OPEN')
  const more = await sync(k, sid, req.auth.timezone, req.auth.userId)
  return { k, sid, more, today: localDate(req.auth.timezone), heads: await headsOf(k, sid) }
}

books.get(
  '/books',
  h(async (req, res) => {
    await see(req)
    const k = req.db,
      sid = req.auth.shopId!,
      b = await k('books').where({ shop_id: sid }).first('starts_on', 'opening', 'locked_to')
    const more = b ? await sync(k, sid, req.auth.timezone, req.auth.userId) : false
    res.json({
      open: !!b,
      startsOn: b?.starts_on,
      opening: b?.opening,
      lockedTo: b?.locked_to,
      catchingUp: more,
      heads: await headsOf(k, sid),
      canEdit: await can(req, 'manage_settings'),
    })
  }),
)
const firstOfMonth = ymd.refine(d => d.endsWith('-01'), 'Accounts start on the first day of a month')
books.get(
  '/books/known',
  h(async (req, res) => {
    await see(req)
    res.json(await known(req.db, req.auth.shopId!, parse(firstOfMonth, req.query.startsOn), req.auth.timezone))
  }),
)
books.post(
  '/books/open',
  h(async (req, res) => {
    await keep(req)
    const money = paise.default(0)
    const { startsOn, ...opening } = parse(
      z.object({
        startsOn: firstOfMonth,
        cash: money,
        bank: money,
        other: money,
        fixedAssets: money,
        loans: money,
        gstCredit: money,
        gstDue: money,
      }),
      req.body,
    )
    const k = req.db,
      sid = req.auth.shopId!
    if (startsOn > localDate(req.auth.timezone)) throw httpError(400, 'The start date cannot be in the future')
    const was = await k('books').where({ shop_id: sid }).first('starts_on', 'locked_to')
    if (was && was.starts_on !== startsOn) throw httpError(409, 'The start date of the accounts cannot be changed', 'BOOKS_OPEN')
    if (was?.locked_to) throw httpError(409, 'A year is closed, so the opening balances cannot change', 'YEAR_CLOSED')
    await k('books')
      .insert({ shop_id: sid, starts_on: startsOn, opening: JSON.stringify(opening), created_by: req.auth.userId })
      .onConflict('shop_id')
      .merge(['opening'])
    await audit(k, { type: 'user', id: req.auth.userId }, 'books.open', { shopId: sid, meta: { startsOn, ...opening } })
    res.status(201).json({ startsOn, catchingUp: await sync(k, sid, req.auth.timezone, req.auth.userId) })
  }),
)

// ---------- profit and loss ----------
const starts = async (k: Knex, sid: number) => (await k('books').where({ shop_id: sid }).first('starts_on')).starts_on as string
/** Balances of a period and everything before it. The opening balances are written on the evening before the accounts start, so a period that
 * begins earlier is counted from their start: otherwise the owner's stock and money of that day would look earned in it. */
async function twoBalances(k: Knex, sid: number, from: string, to: string, branch?: number | null) {
  const start = await starts(k, sid),
    day = from < start ? start : from
  return Promise.all([balancesOf(k, sid, { to: addDays(day, -1), branch }), balancesOf(k, sid, { from: day, to, branch })])
}

async function pnlOf(req: Request, from: string, to: string, branch?: number | null) {
  const { k, sid, heads, more } = await ready(req)
  const [before, period] = await twoBalances(k, sid, from, to, branch)
  return { ...profitAndLoss(before, period, heads), from, to, catchingUp: more }
}
/** Columns: months, quarters of the financial year, financial years, or branches. */
books.get(
  '/books/pnl',
  h(async (req, res) => {
    const { k, sid, heads, more, today } = await ready(req)
    const r = range(req.query, req.auth.timezone),
      view = await viewBranch(req),
      by = parse(z.enum(['month', 'quarter', 'year', 'branch', 'none']).default('none'), req.query.by)
    const start = await starts(k, sid)
    const column = async (label: string, from: string, to: string, branch = view) => {
      const [b, p] = await twoBalances(k, sid, from, to, branch)
      return { label, from, to, ...profitAndLoss(b, p, heads) }
    }
    // For the arrows. A stretch that began before the accounts did is only partly known, so it is not compared.
    const [thenFrom, thenTo] = periodBefore(r.from, r.to)
    // columns start where the accounts do: a very old From date must not ask for thousands of empty quarters
    const lo = r.from < start ? start : r.from
    const main = await column('', r.from, r.to),
      then = thenFrom >= start ? await column('', thenFrom, thenTo) : null
    let columns: Awaited<ReturnType<typeof column>>[] = []
    if (by === 'month')
      for (const m of monthsIn(lo, r.to).slice(-24))
        columns.push(await column(m, m + '-01' < r.from ? r.from : m + '-01', monthEnd(m) > r.to ? r.to : monthEnd(m)))
    if (by === 'quarter')
      for (let q = yearStart(lo).slice(0, 7); q + '-01' <= r.to; q = addMonths(q, 3)) {
        const from = q + '-01',
          to = monthEnd(addMonths(q, 2))
        if (to >= r.from)
          columns.push(
            await column(
              `Q${((Number(q.slice(5)) + 8) % 12) / 3 + 1} ${yearName(from)}`,
              from < r.from ? r.from : from,
              to > r.to ? r.to : to,
            ),
          )
      }
    if (by === 'year')
      for (let y = yearStart(lo); y <= r.to; y = addDays(yearEnd(y), 1))
        columns.push(await column(yearName(y), y < r.from ? r.from : y, yearEnd(y) > r.to ? r.to : yearEnd(y)))
    if (by === 'branch') for (const b of await branchNames(k, sid)) columns.push(await column(b.name, r.from, r.to, b.id))
    // how much of the period's sales has no cost price, which makes profit look higher than it is
    const costless = await k('bills as b')
      .join('bill_lines as l', { 'l.shop_id': 'b.shop_id', 'l.bill_id': 'b.id' })
      .where({ 'b.shop_id': sid, 'b.status': 'active', 'l.cost_paise': 0 })
      .modify(onBranch(view, 'b.branch_id'))
      .whereRaw('(b.created_at at time zone ?)::date between ?::date and ?::date', [r.tz, r.from, r.to])
      .first(k.raw('coalesce(sum(l.taxable_paise),0)::bigint as n'))
    res.json({
      ...main,
      previous: then && { from: then.from, to: then.to, rows: then.rows, revenue: then.revenue, pat: then.pat },
      columns,
      salesWithoutCost: costless.n,
      startsOn: start,
      today,
      catchingUp: more,
    })
  }),
)

books.get(
  '/books/balance-sheet',
  h(async (req, res) => {
    const { k, sid, more, today } = await ready(req)
    const on = parse(ymd.default(today), req.query.on)
    const [all, year, check] = await Promise.all([
      balancesOf(k, sid, { to: on }),
      balancesOf(k, sid, { from: yearStart(on), to: on }),
      checks(k, sid),
    ])
    res.json({ on, ...balanceSheet(all, year), checks: check, catchingUp: more })
  }),
)
books.get(
  '/books/trial-balance',
  h(async (req, res) => {
    const { k, sid, heads, more, today } = await ready(req)
    const on = parse(ymd.default(today), req.query.on)
    res.json({ on, ...trialBalance(await balancesOf(k, sid, { to: on }), heads), catchingUp: more })
  }),
)

// ---------- journal, ledgers, drill-down ----------
const journalQuery = (k: Knex, sid: number, from: string, to: string) =>
  k('journal_lines as l')
    .join('journal_entries as e', { 'e.shop_id': 'l.shop_id', 'e.id': 'l.entry_id' })
    .where('l.shop_id', sid)
    .whereBetween('l.day', [from, to])
const journalCols = [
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
books.get(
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
books.get(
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
books.get(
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

// ---------- adjustments the owner or accountant makes ----------
books.get(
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
books.post(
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
books.post(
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

// ---------- GST ----------
/** GST on sales and input credit, month by month. */
async function gstMonths(k: Knex, sid: number, r: { from: string; to: string; tz: string }): Promise<{ output: Tax; input: Tax }[]> {
  const at = (t: string, col: string, s: string, more = '') =>
    `select to_char(${col} at time zone :tz, 'YYYY-MM') as month, ${s}cgst as oc, ${s}sgst as os, ${s}igst as oi, 0 as ic, 0 as "is", 0 as ii from ${t} where shop_id = :sid and (${col} at time zone :tz)::date between :from and :to ${more}`
  const on = (t: string, col: string, s: string) =>
    `select to_char(${col}, 'YYYY-MM'), 0, 0, 0, ${s}cgst, ${s}sgst, ${s}igst from ${t} where shop_id = :sid and itc and ${col} between :from and :to`
  const { rows } = await k.raw(
    `select ${['oc', 'os', 'oi', 'ic', '"is"', 'ii'].map(c => `sum(${c})::bigint as ${c}`).join(', ')} from (${[at('bills', 'created_at', ''), at('bills', 'cancelled_at', '-', "and status = 'cancelled'"), at('bill_returns', 'created_at', '-'), on('purchase_receipts', 'received_on', ''), on('purchase_returns', 'day', '-')].join(' union all ')}) x group by month order by month`,
    { sid, tz: r.tz, from: r.from, to: r.to },
  )
  return rows.map((x: Record<string, number>) => ({
    output: { cgst: x.oc, sgst: x.os, igst: x.oi },
    input: { cgst: x.ic, sgst: x.is, igst: x.ii },
  }))
}
/** Input credit left over on the evening before a day. The accounts' opening credit stands for everything before they start. */
async function broughtTo(k: Knex, sid: number, day: string, tz: string) {
  const b = await k('books').where({ shop_id: sid }).first('starts_on', 'opening'),
    known = b && b.starts_on <= day
  return payMonths(
    await gstMonths(k, sid, { from: known ? b.starts_on : '2000-01-01', to: addDays(day, -1), tz }),
    halfEach(known ? (b.opening.gstCredit ?? 0) : 0),
  ).carry
}
async function gstOf(k: Knex, sid: number, r: { from: string; to: string; tz: string }) {
  const inR = (col: string) => k.raw(`(${col} at time zone ?)::date between ?::date and ?::date`, [r.tz, r.from, r.to])
  const lines = (t: string, key: string, cols: string) =>
    k.raw(
      `(select coalesce(json_agg(json_build_object(${cols}) order by l.id), '[]') from ${t} l where l.shop_id = d.shop_id and l.${key} = d.id) as lines`,
    )
  const sold = () =>
    k('bills as d')
      .where('d.shop_id', sid)
      .select(
        'd.cgst',
        'd.sgst',
        'd.igst',
        'd.total',
        'd.round_off',
        lines('bill_lines', 'bill_id', "'hsn', l.hsn, 'gst_rate', l.gst_rate, 'qty', l.qty, 'taxable_paise', l.taxable_paise"),
      )
  const sum = (t: string, col: string) =>
    k(t)
      .where({ shop_id: sid })
      .whereBetween(col, [r.from, r.to])
      .first(
        ...['taxable', 'cgst', 'sgst', 'igst', 'total'].map(c => k.raw(`coalesce(sum(${c}),0)::bigint as ${c}`)),
        ...['cgst', 'sgst', 'igst'].map(c => k.raw(`coalesce(sum(${c}) filter (where itc),0)::bigint as itc_${c}`)),
      )
  const [bills, cancelled, returns, bought, returned, shop] = await Promise.all([
    sold().where(inR('d.created_at')),
    sold().where('d.status', 'cancelled').where(inR('d.cancelled_at')),
    k('bill_returns as d')
      .where('d.shop_id', sid)
      .where(inR('d.created_at'))
      .select(
        'd.cgst',
        'd.sgst',
        'd.igst',
        'd.total',
        'd.round_off',
        lines('bill_return_lines', 'return_id', "'hsn', l.hsn, 'gst_rate', l.gst_rate, 'qty', l.qty, 'taxable_paise', l.taxable_paise"),
      ),
    sum('purchase_receipts', 'received_on'),
    sum('purchase_returns', 'day'),
    k('shops').where({ id: sid }).first('gst_mode', 'gstin', 'name'),
  ])
  const [brought, months, lost] = await Promise.all([
    broughtTo(k, sid, r.from, r.tz),
    gstMonths(k, sid, r),
    k('stock_movements as m')
      .join('items as i', { 'i.shop_id': 'm.shop_id', 'i.id': 'm.item_id' })
      .where('m.shop_id', sid)
      .whereIn('m.reason', ['damage', 'theft', 'own_use'])
      .whereRaw('coalesce(m.day, (m.created_at at time zone ?)::date) between ?::date and ?::date', [r.tz, r.from, r.to])
      .first(k.raw('coalesce(round(sum(-m.value * i.gst_rate / 100)),0)::bigint as n')),
  ])
  const signed = (rows: unknown[], sign: 1 | -1) => (rows as Omit<GstDoc, 'sign'>[]).map(d => ({ ...d, sign }))
  const sales = salesGst([...signed(bills, 1), ...signed(cancelled, -1), ...signed(returns, -1)])
  const output: Tax = { cgst: sales.total.cgst, sgst: sales.total.sgst, igst: sales.total.igst }
  const itc: Tax = {
    cgst: bought.itc_cgst - returned.itc_cgst,
    sgst: bought.itc_sgst - returned.itc_sgst,
    igst: bought.itc_igst - returned.itc_igst,
  }
  return {
    mode: shop.gst_mode as string,
    gstin: shop.gstin as string | null,
    sales,
    bought,
    returned,
    output,
    itc,
    brought,
    result: payMonths(months, brought),
    turnover: sales.total.taxable,
    composition: shop.gst_mode === 'composition' ? compositionTax(sales.total.taxable) : 0,
    // section 17(5): no credit for goods lost, destroyed or used by the owner. An estimate from cost and GST rate; the purchase bill has the exact figure.
    giveBack: shop.gst_mode === 'regular' ? Math.max(0, lost.n) : 0,
  }
}
books.get(
  '/books/gst',
  h(async (req, res) => {
    await see(req)
    const r = range(req.query, req.auth.timezone),
      g = await gstOf(req.db, req.auth.shopId!, r)
    res.json({ from: r.from, to: r.to, ...g, tables: gstTables(g.sales, g, g.result, g.output, g.itc, g.brought) })
  }),
)

// ---------- bank matching ----------
books.post(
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
books.get(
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
books.post(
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
books.post(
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

// ---------- budgets and unusual spending ----------
async function budgetsOf(k: Knex, sid: number, month: string) {
  const [set, spent, heads] = await Promise.all([
    k('expense_budgets').where({ shop_id: sid }),
    k('expenses as e')
      .leftJoin('expense_categories as c', { 'c.shop_id': 'e.shop_id', 'c.id': 'e.category_id' })
      .where('e.shop_id', sid)
      .whereBetween('e.spent_on', [month + '-01', monthEnd(month)])
      .groupByRaw('1')
      .select(k.raw("coalesce(c.name, e.category, 'Other') as head"), k.raw('sum(e.amount)::bigint as total')),
    headsOf(k, sid),
  ])
  const limit = new Map(set.map((b: { category: string; monthly_limit: number }) => [b.category.toLowerCase(), b.monthly_limit])),
    used = new Map((spent as unknown as { head: string; total: number }[]).map(s => [s.head.toLowerCase(), s]))
  const names = [
    ...new Map(
      [...heads.filter(x => x.kind !== 'tax').map(x => x.name), ...(spent as unknown as { head: string }[]).map(s => s.head)].map(n => [
        n.toLowerCase(),
        n,
      ]),
    ).values(),
  ]
  return names
    .map(name => ({ name, limit: limit.get(name.toLowerCase()) ?? 0, spent: used.get(name.toLowerCase())?.total ?? 0 }))
    .sort((a, b) => b.spent - a.spent || b.limit - a.limit || a.name.localeCompare(b.name))
}
books.get(
  '/books/budgets',
  h(async (req, res) => {
    await see(req)
    const month = parse(
      z
        .string()
        .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
        .default(localDate(req.auth.timezone).slice(0, 7)),
      req.query.month,
    )
    // the owner's monthly plan for the profit & loss page is kept beside the budgets, as `plan:<line>`
    const plan = await req.db('expense_budgets').where({ shop_id: req.auth.shopId }).where('category', 'like', 'plan:%')
    res.json({
      month,
      rows: await budgetsOf(req.db, req.auth.shopId!, month),
      plan: Object.fromEntries(plan.map((p: { category: string; monthly_limit: number }) => [p.category.slice(5), p.monthly_limit])),
    })
  }),
)
books.put(
  '/books/budgets',
  h(async (req, res) => {
    await keep(req)
    const { budgets } = parse(
      z.object({ budgets: z.array(z.object({ name: z.string().trim().min(1).max(60), limit: paise })).max(100) }),
      req.body,
    )
    for (const b of budgets) {
      await req.db('expense_budgets').where({ shop_id: req.auth.shopId }).whereRaw('lower(category) = lower(?)', [b.name]).del()
      if (b.limit) await req.db('expense_budgets').insert({ shop_id: req.auth.shopId, category: b.name, monthly_limit: b.limit })
    }
    res.json({ ok: true })
  }),
)

async function unusualOf(k: Knex, sid: number, tz: string) {
  const today = localDate(tz),
    month = today.slice(0, 7),
    since = addMonths(month, -3) + '-01',
    recent = addDays(today, -44)
  const exp = () =>
    k('expenses as e').leftJoin('expense_categories as c', { 'c.shop_id': 'e.shop_id', 'c.id': 'e.category_id' }).where('e.shop_id', sid)
  const head = k.raw("coalesce(c.name, e.category, 'Other') as head")
  const [sums, expenses, buys, loss] = await Promise.all([
    exp()
      .where('e.spent_on', '>=', since)
      .where('e.spent_on', '<=', today)
      .groupByRaw('1, 2')
      .select(head, k.raw("to_char(e.spent_on, 'YYYY-MM') as month"), k.raw('sum(e.amount)::bigint as amount')),
    exp()
      .whereBetween('e.spent_on', [recent, today])
      .orderBy('e.id', 'desc')
      .limit(500)
      .select('e.id', 'e.spent_on as day', head, 'e.title', 'e.amount', k.raw('e.salary_payment_id is not null as salary')),
    k('purchase_lines as l')
      .join('purchases as p', { 'p.shop_id': 'l.shop_id', 'p.id': 'l.purchase_id' })
      .where('l.shop_id', sid)
      .where('l.received_qty', '>', 0)
      .whereNotNull('l.item_id')
      .where('p.bill_date', '>=', addDays(today, -180))
      .orderBy([
        { column: 'p.bill_date', order: 'desc' },
        { column: 'p.id', order: 'desc' },
      ])
      .limit(2000)
      .select('l.item_id as item', 'l.name', 'p.bill_date as day', 'l.cost_paise as unit'),
    k('bills as b')
      .join('bill_lines as l', { 'l.shop_id': 'b.shop_id', 'l.bill_id': 'b.id' })
      .where({ 'b.shop_id': sid, 'b.status': 'active' })
      .whereRaw('b.created_at >= (?::date)::timestamp at time zone ?', [addDays(today, -29), tz])
      .whereRaw('l.taxable_paise < l.cost_paise * l.qty')
      .groupBy('l.item_id', 'l.name')
      .limit(20)
      .select(
        'l.item_id as item',
        'l.name',
        k.raw('sum(l.taxable_paise)::bigint as sales'),
        k.raw('sum(l.cost_paise * l.qty)::bigint as cost'),
      ),
  ])
  const all = sums as unknown as { head: string; month: string; amount: number }[]
  return unusual({
    month: all.filter(x => x.month === month),
    earlier: all.filter(x => x.month !== month),
    expenses: expenses as never,
    buys: buys as never,
    loss: loss as never,
  })
}
books.get(
  '/books/unusual',
  h(async (req, res) => {
    await see(req)
    res.json({ rows: await unusualOf(req.db, req.auth.shopId!, req.auth.timezone) })
  }),
)

// ---------- closing a financial year ----------
books.get(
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
books.get(
  '/books/years/:to/checklist',
  h(async (req, res) => {
    const { to } = parse(yearBody, req.params)
    res.json({ checks: await checklist(req, yearStart(to), to) })
  }),
)
books.post(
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
books.post(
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
books.get(
  '/books/ca-pack',
  h(async (req, res) => {
    res.json(await caPack(req))
  }),
)
books.get(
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
books.get(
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
