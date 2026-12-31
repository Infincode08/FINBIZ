// Profit and loss, balance sheet, trial balance.
import { Router } from 'express'
import { z } from 'zod'
import { balanceSheet, profitAndLoss, trialBalance } from '../../books'
import { onBranch, viewBranch } from '../../branch'
import { addDays, addMonths, monthEnd, monthsIn, periodBefore, yearEnd, yearName, yearStart } from '../../days'
import { balancesOf, checks } from '../../journal'
import { h, parse, range, ymd } from '../../util'
import { branchNames } from '../analysis'
import { ready, starts, twoBalances } from './shared'

export const statements = Router()

/** Columns: months, quarters of the financial year, financial years, or branches. */
statements.get(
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

statements.get(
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
statements.get(
  '/books/trial-balance',
  h(async (req, res) => {
    const { k, sid, heads, more, today } = await ready(req)
    const on = parse(ymd.default(today), req.query.on)
    res.json({ on, ...trialBalance(await balancesOf(k, sid, { to: on }), heads), catchingUp: more })
  }),
)
