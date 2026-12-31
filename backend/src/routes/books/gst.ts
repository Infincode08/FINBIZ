// GST for a period: what was charged, what can be claimed, what is due.
import { Router } from 'express'
import { type Knex } from 'knex'
import { addDays } from '../../days'
import { compositionTax, type GstDoc, gstTables, halfEach, payMonths, salesGst, type Tax } from '../../gst'
import { h, range } from '../../util'
import { see } from './shared'

export const gst = Router()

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
export async function gstOf(k: Knex, sid: number, r: { from: string; to: string; tz: string }) {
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
gst.get(
  '/books/gst',
  h(async (req, res) => {
    await see(req)
    const r = range(req.query, req.auth.timezone),
      g = await gstOf(req.db, req.auth.shopId!, r)
    res.json({ from: r.from, to: r.to, ...g, tables: gstTables(g.sales, g, g.result, g.output, g.itc, g.brought) })
  }),
)
