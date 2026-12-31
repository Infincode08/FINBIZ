import { Router, type Request } from 'express'
import type { Knex } from 'knex'
import { z } from 'zod'
import { overall, products, sumOf, type DayRow } from '../analysis'
import { hasBranches, stockIn, viewBranch } from '../branch'
import { addDays, sameDay, yearStart } from '../days'
import { can, must } from '../perm'
import { costsIn, linesIn, salesIn } from '../sales'
import { h, httpError, localDate, paise, parse, range } from '../util'

export const analysis = Router()
const allowed = async (req: Request) => {
  await must(req, 'view_reports')
  await must(req, 'see_profit')
}

export async function branchNames(k: Knex, sid: number) {
  const [s, b] = await Promise.all([
    k('shops').where({ id: sid }).first('main_branch'),
    k('branches').where({ shop_id: sid }).orderBy('id').select('id', 'name'),
  ])
  return [{ id: null as number | null, name: (s.main_branch ?? 'Main shop') as string }, ...(b as { id: number; name: string }[])]
}
const NONE = { sales: 0, revenue: 0, bills: 0, profit: 0, expenses: 0, round: 0 }
/** What each day cost besides the goods sold, in the place the accounts give it. */
async function costRows(k: Knex, sid: number, from: string, to: string, tz: string, view?: number | null): Promise<DayRow[]> {
  const rows = await costsIn(k, sid, { from, to, tz }, view)
    .select(
      'day',
      'branch_id as branch',
      k.raw("coalesce(sum(amount) filter (where kind in ('direct', 'lost')),0)::bigint as direct"),
      k.raw("coalesce(sum(amount) filter (where kind not in ('direct', 'lost')),0)::bigint as expenses"),
    )
    .groupByRaw('1, 2')
  return (rows as unknown as { day: string; branch: number | null; direct: number; expenses: number }[]).map(r => ({
    ...NONE,
    day: r.day,
    branch: r.branch,
    profit: -r.direct,
    expenses: r.expenses,
  }))
}
/** Sales, profit and expenses of every day since `from`, for each branch. */
export async function dayRows(k: Knex, sid: number, from: string, to: string, tz: string, view?: number | null): Promise<DayRow[]> {
  const [sales, spent] = await Promise.all([
    salesIn(k, sid, { from, to, tz }, view)
      .select(
        k.raw("to_char(at at time zone ?, 'YYYY-MM-DD') as day", [tz]),
        'branch_id as branch',
        ...['total as sales', 'taxable as revenue', 'n as bills', 'profit as profit', 'round_off as round'].map(c =>
          k.raw(`sum(${c.split(' as ')[0]})::bigint as ${c.split(' as ')[1]}`),
        ),
      )
      .groupByRaw('1, 2'),
    costRows(k, sid, from, to, tz, view),
  ])
  return [...sales.map(r => ({ ...r, expenses: 0 })), ...spent]
}

export async function overallOf(req: Request, view?: number | null) {
  const k = req.db,
    sid = req.auth.shopId!,
    tz = req.auth.timezone,
    today = localDate(tz),
    start = yearStart(sameDay(today, -12)),
    m0 = today.slice(0, 8) + '01',
    y = addDays(today, -1)
  const [rows, so, spentY, hand, branches, khata, stock, moved] = await Promise.all([
    dayRows(k, sid, start, today, tz, view),
    salesIn(k, sid, { from: y, to: y, tz }, view)
      .where('at', '<=', k.raw("now() - interval '1 day'"))
      .first(
        k.raw('coalesce(sum(total),0)::bigint as sales'),
        k.raw('coalesce(sum(taxable),0)::bigint as revenue'),
        k.raw('coalesce(sum(n),0)::int as bills'),
        k.raw('coalesce(sum(profit),0)::bigint as profit'),
        k.raw('coalesce(sum(round_off),0)::bigint as round'),
      ),
    costRows(k, sid, y, y, tz, view),
    k('monthly_history').where({ shop_id: sid }).orderBy('month').select('month', 'sales', 'expenses'),
    branchNames(k, sid),
    k('khata_entries')
      .where({ shop_id: sid })
      .first(
        k.raw('coalesce(sum(amount),0)::bigint as now'),
        k.raw('coalesce(sum(amount) filter (where created_at < (?::date)::timestamp at time zone ?),0)::bigint as start', [m0, tz]),
      ),
    k('items as i')
      .where({ 'i.shop_id': sid, 'i.active': true })
      .first(
        k.raw(
          `coalesce(sum(greatest(${stockIn(view ?? null, view !== undefined && (await hasBranches(k, sid)))},0) * i.cost_paise),0)::bigint as now`,
        ),
      ),
    k('stock_movements')
      .where({ shop_id: sid })
      .whereRaw('created_at >= (?::date)::timestamp at time zone ?', [m0, tz])
      .first(k.raw('coalesce(sum(value),0)::bigint as value')),
  ])
  const data = overall({
    today,
    rows,
    hand: view === undefined ? hand : [],
    yesterday: sumOf([...spentY, { ...NONE, ...so, day: y, branch: null }], [], y, y),
    branches: view === undefined ? branches : [],
  })
  // The change is only known for the whole shop: goods moved between branches would look like bought or sold.
  return {
    ...data,
    hand,
    udhaar: { now: khata.now, start: khata.start },
    stock: { now: stock.now, start: view === undefined ? stock.now - moved.value : null },
  }
}
analysis.get(
  '/analysis/overall',
  h(async (req, res) => {
    await allowed(req)
    res.json(await overallOf(req, await viewBranch(req)))
  }),
)

export async function productsOf(req: Request, r: { from: string; to: string; tz: string }, view?: number | null) {
  const k = req.db,
    sid = req.auth.shopId!,
    today = localDate(r.tz),
    m = { from: addDays(today, -59), to: today, tz: r.tz }
  const [shop, items, sold, recent, by, names, any] = await Promise.all([
    k('shops').where({ id: sid }).first('analysis', 'gst_mode', 'prices_include_gst'),
    k('items as i')
      .where('i.shop_id', sid)
      .select(
        'i.*',
        k.raw("to_char(i.created_at at time zone ?, 'YYYY-MM-DD') as created", [r.tz]),
        k.raw(
          "(select to_char(max(m.created_at) at time zone ?, 'YYYY-MM-DD') from stock_movements m where m.shop_id = i.shop_id and m.item_id = i.id and m.reason = 'sale') as last_sold",
          [r.tz],
        ),
        k.raw(`${stockIn(view ?? null, view !== undefined && (await hasBranches(k, sid)))} as here`),
      ),
    linesIn(k, sid, r, view)
      .select(
        'item_id',
        k.raw('case when item_id is null then name end as custom'),
        k.raw('sum(qty)::int as qty'),
        k.raw('sum(sales)::bigint as sales'),
        k.raw('sum(cost)::bigint as cost'),
      )
      .groupByRaw('1, 2'),
    linesIn(k, sid, m, view)
      .whereNotNull('item_id')
      .select(
        'item_id',
        k.raw('sum(qty) filter (where at >= (?::date)::timestamp at time zone ?)::int as last', [addDays(today, -29), r.tz]),
        k.raw('sum(qty) filter (where at < (?::date)::timestamp at time zone ?)::int as before', [addDays(today, -29), r.tz]),
      )
      .groupBy('item_id'),
    linesIn(k, sid, r)
      .select(
        'branch_id',
        k.raw('sum(qty)::int as qty'),
        k.raw('sum(sales)::bigint as sales'),
        k.raw('sum(sales - cost)::bigint as profit'),
      )
      .groupBy('branch_id'),
    branchNames(k, sid),
    hasBranches(k, sid),
  ])
  const S = new Map(sold.filter(x => x.item_id).map(x => [x.item_id, x])),
    R = new Map(recent.map(x => [x.item_id, x]))
  const rows = [
    ...items
      .filter(i => i.active || S.has(i.id))
      .map(i => ({
        id: i.id,
        name: i.name,
        category: i.category || 'Other',
        stock: i.here,
        cost: i.cost_paise,
        price: i.price_paise,
        gst: Number(i.gst_rate),
        created: i.created,
        active: i.active,
        qty: S.get(i.id)?.qty ?? 0,
        sales: S.get(i.id)?.sales ?? 0,
        costOf: S.get(i.id)?.cost ?? 0,
        last30: R.get(i.id)?.last ?? 0,
        before30: R.get(i.id)?.before ?? 0,
        lastSold: i.last_sold,
      })),
    ...sold
      .filter(x => !x.item_id)
      .map(x => ({
        id: null,
        name: x.custom,
        category: 'Other',
        stock: 0,
        cost: 0,
        price: 0,
        gst: 0,
        created: r.from,
        active: false,
        qty: x.qty,
        sales: x.sales,
        costOf: x.cost,
        last30: 0,
        before30: 0,
        lastSold: null,
      })),
  ]
  return {
    from: r.from,
    to: r.to,
    ...products(rows, {
      today,
      limits: shop.analysis,
      priceHasGst: shop.gst_mode === 'regular' && shop.prices_include_gst,
      branches: any
        ? by.map(b => ({ name: names.find(n => n.id === b.branch_id)?.name ?? '', qty: b.qty, sales: b.sales, profit: b.profit }))
        : [],
    }),
  }
}
analysis.get(
  '/analysis/products',
  h(async (req, res) => {
    await allowed(req)
    res.json(await productsOf(req, range(req.query, req.auth.timezone), await viewBranch(req)))
  }),
)

analysis.put(
  '/analysis/settings',
  h(async (req, res) => {
    if (!(await can(req, 'manage_settings'))) throw httpError(403, 'Only the shop owner can change this', 'FORBIDDEN')
    const b = parse(z.object({ deadDays: z.number().int().min(15).max(365), slowDays: z.number().int().min(15).max(730) }), req.body)
    await req
      .db('shops')
      .where({ id: req.auth.shopId })
      .update({ analysis: JSON.stringify(b) })
    res.json(b)
  }),
)
// Sales of the time before this app, typed in by the owner, so that the first year has something to be compared with.
analysis.put(
  '/analysis/history',
  h(async (req, res) => {
    if (!(await can(req, 'manage_settings'))) throw httpError(403, 'Only the shop owner can change this', 'FORBIDDEN')
    const { months } = parse(
      z.object({
        months: z
          .array(z.object({ month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/), sales: paise, expenses: paise }))
          .max(36)
          .refine(l => new Set(l.map(x => x.month)).size === l.length, 'The same month is there twice'),
      }),
      req.body,
    )
    await req.db('monthly_history').where({ shop_id: req.auth.shopId }).del()
    const keep = months.filter(m => m.sales || m.expenses)
    if (keep.length) await req.db('monthly_history').insert(keep.map(m => ({ ...m, shop_id: req.auth.shopId })))
    res.json({ months: keep })
  }),
)
