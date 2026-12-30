import type { Knex } from 'knex'
import { onBranch } from './branch'
import { inRange } from './util'

type R = { from: string; to: string; tz: string }
type View = number | null | undefined
/** Bills of a period, and part returns of that period with a minus sign. Every sales figure in the app is a sum over these rows. */
export const salesIn = (k: Knex, sid: number, r: R, view?: View) => k.from(
  k('bills').where({ shop_id: sid, status: 'active' }).where(inRange(k, 'created_at', r)).modify(onBranch(view))
    .select('created_at as at', 'branch_id', k.raw('1 as n'), 'total', 'taxable', 'cost', 'profit', 'cgst', 'sgst', 'igst', 'discount', k.raw('0::bigint as returned'))
    .unionAll(k('bill_returns').where({ shop_id: sid }).where(inRange(k, 'created_at', r)).modify(onBranch(view))
      .select('created_at', 'branch_id', k.raw('0'), k.raw('-total'), k.raw('-taxable'), k.raw('-cost'), k.raw('cost - taxable'), k.raw('-cgst'), k.raw('-sgst'), k.raw('-igst'), k.raw('0'), 'total')).as('x'))

/** The same for single items sold. */
export const linesIn = (k: Knex, sid: number, r: R, view?: View) => k.from(
  k('bills as b').join('bill_lines as l', { 'l.shop_id': 'b.shop_id', 'l.bill_id': 'b.id' }).where({ 'b.shop_id': sid, 'b.status': 'active' }).where(inRange(k, 'b.created_at', r)).modify(onBranch(view, 'b.branch_id'))
    .select('b.created_at as at', 'b.branch_id', 'l.item_id', 'l.name', 'l.hsn', 'l.gst_rate', 'l.qty', 'l.taxable_paise as sales', k.raw('l.cost_paise * l.qty as cost'))
    .unionAll(k('bill_returns as b').join('bill_return_lines as l', { 'l.shop_id': 'b.shop_id', 'l.return_id': 'b.id' }).where('b.shop_id', sid).where(inRange(k, 'b.created_at', r)).modify(onBranch(view, 'b.branch_id'))
      .select('b.created_at', 'b.branch_id', 'l.item_id', 'l.name', 'l.hsn', 'l.gst_rate', k.raw('-l.qty'), k.raw('-l.taxable_paise'), k.raw('case when l.restocked then -l.cost_paise * l.qty else 0 end'))).as('x'))
