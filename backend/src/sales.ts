import type { Knex } from 'knex'
import { LOST } from './books'
import { onBranch } from './branch'
import { inRange } from './util'

type R = { from: string; to: string; tz: string }
type View = number | null | undefined
/** A bill cancelled later still sold on its own day; the cancellation is a minus on the day it happened, as in the accounts and the GST papers. */
const sold =
  (t = '') =>
  (q: Knex.QueryBuilder) => {
    q.where(w => w.where(`${t}status`, 'active').orWhereNotNull(`${t}cancelled_at`))
  }
/** Bills of a period, and cancelled bills and part returns of that period with a minus sign. Every sales figure in the app is a sum over these rows. */
export const salesIn = (k: Knex, sid: number, r: R, view?: View) =>
  k.from(
    k('bills')
      .where({ shop_id: sid })
      .modify(sold())
      .where(inRange(k, 'created_at', r))
      .modify(onBranch(view))
      .select(
        'created_at as at',
        'branch_id',
        k.raw("case when status = 'active' then 1 else 0 end as n"),
        'total',
        'taxable',
        'cost',
        'profit',
        'cgst',
        'sgst',
        'igst',
        'discount',
        'round_off',
        k.raw('0::bigint as returned'),
      )
      .unionAll([
        k('bills')
          .where({ shop_id: sid, status: 'cancelled' })
          .where(inRange(k, 'cancelled_at', r))
          .modify(onBranch(view))
          .select(
            'cancelled_at',
            'branch_id',
            k.raw('0'),
            ...['total', 'taxable', 'cost', 'profit', 'cgst', 'sgst', 'igst', 'discount', 'round_off'].map(c => k.raw(`-${c}`)),
            k.raw('0'),
          ),
        k('bill_returns')
          .where({ shop_id: sid })
          .where(inRange(k, 'created_at', r))
          .modify(onBranch(view))
          .select(
            'created_at',
            'branch_id',
            k.raw('0'),
            k.raw('-total'),
            k.raw('-taxable'),
            k.raw('-cost'),
            k.raw('cost - taxable'),
            k.raw('-cgst'),
            k.raw('-sgst'),
            k.raw('-igst'),
            k.raw('0'),
            k.raw('-round_off'),
            'total',
          ),
      ])
      .as('x'),
  )

/** The same for single items sold. */
export const linesIn = (k: Knex, sid: number, r: R, view?: View) => {
  const bills = () =>
    k('bills as b')
      .join('bill_lines as l', { 'l.shop_id': 'b.shop_id', 'l.bill_id': 'b.id' })
      .where('b.shop_id', sid)
      .modify(onBranch(view, 'b.branch_id'))
  return k.from(
    bills()
      .modify(sold('b.'))
      .where(inRange(k, 'b.created_at', r))
      .select(
        'b.created_at as at',
        'b.branch_id',
        'l.item_id',
        'l.name',
        'l.hsn',
        'l.gst_rate',
        'l.qty',
        'l.taxable_paise as sales',
        k.raw('l.cost_paise * l.qty as cost'),
      )
      .unionAll([
        bills()
          .where('b.status', 'cancelled')
          .where(inRange(k, 'b.cancelled_at', r))
          .select(
            'b.cancelled_at',
            'b.branch_id',
            'l.item_id',
            'l.name',
            'l.hsn',
            'l.gst_rate',
            k.raw('-l.qty'),
            k.raw('-l.taxable_paise'),
            k.raw('-l.cost_paise * l.qty'),
          ),
        k('bill_returns as b')
          .join('bill_return_lines as l', { 'l.shop_id': 'b.shop_id', 'l.return_id': 'b.id' })
          .where('b.shop_id', sid)
          .where(inRange(k, 'b.created_at', r))
          .modify(onBranch(view, 'b.branch_id'))
          .select(
            'b.created_at',
            'b.branch_id',
            'l.item_id',
            'l.name',
            'l.hsn',
            'l.gst_rate',
            k.raw('-l.qty'),
            k.raw('-l.taxable_paise'),
            k.raw('case when l.restocked then -l.cost_paise * l.qty else 0 end'),
          ),
      ])
      .as('x'),
  )
}

/** What a period cost besides the goods sold, by the place it has in the profit and loss account: `direct` (material, labour, packaging) and `lost`
 * (goods damaged, stolen or miscounted) come off gross profit, `expense` and `bad_debt` (udhaar given up) off net profit. */
export const costsIn = (k: Knex, sid: number, r: R, view?: View) => {
  const day = 'coalesce(m.day, (m.created_at at time zone ?)::date)'
  return k.from(
    k('expenses as e')
      .leftJoin('expense_categories as c', { 'c.shop_id': 'e.shop_id', 'c.id': 'e.category_id' })
      .where('e.shop_id', sid)
      .whereBetween('e.spent_on', [r.from, r.to])
      .modify(onBranch(view, 'e.branch_id'))
      .select(
        'e.spent_on as day',
        'e.branch_id',
        k.raw("case when c.kind = 'direct' then 'direct' else 'expense' end as kind"),
        k.raw("coalesce(c.name, e.category, 'Other') as head"),
        'e.amount',
      )
      .unionAll([
        k('stock_movements as m')
          .where('m.shop_id', sid)
          .whereIn('m.reason', LOST)
          .whereRaw(`${day} between ?::date and ?::date`, [r.tz, r.from, r.to])
          .modify(onBranch(view, 'm.branch_id'))
          .select(k.raw(day, [r.tz]), 'm.branch_id', k.raw("'lost'"), k.raw("'Stock lost'"), k.raw('-m.value')),
        k('payments as p')
          .leftJoin('bills as b', { 'b.shop_id': 'p.shop_id', 'b.id': 'p.bill_id' })
          .where({ 'p.shop_id': sid, 'p.kind': 'writeoff' })
          .where(inRange(k, 'p.received_at', r))
          .modify(onBranch(view, 'b.branch_id'))
          .select(
            k.raw('(p.received_at at time zone ?)::date', [r.tz]),
            'b.branch_id',
            k.raw("'bad_debt'"),
            k.raw("'Bad debts'"),
            'p.amount',
          ),
      ])
      .as('x'),
  )
}
