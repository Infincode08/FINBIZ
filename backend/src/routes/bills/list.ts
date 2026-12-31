// Finding and reading bills.
import { Router } from 'express'
import { onBranch, viewBranch } from '../../branch'
import { can } from '../../perm'
import { h, httpError, id, inRange, like, page } from '../../util'

export const list = Router()

list.get(
  '/bills',
  h(async (req, res) => {
    const k = req.db,
      sid = req.auth.shopId!,
      { limit, offset } = page(req.query)
    const q = k('bills')
      .where({ shop_id: sid })
      .modify(onBranch(await viewBranch(req)))
    if (req.query.from || req.query.to) {
      const from = String(req.query.from || req.query.to),
        to = String(req.query.to || req.query.from)
      q.where(inRange(k, 'created_at', { from, to, tz: req.auth.timezone }))
    }
    if (req.query.q)
      q.where(b =>
        b
          .whereILike('bill_no', like(req.query.q))
          .orWhereILike('customer_name', like(req.query.q))
          .orWhere('customer_mobile', 'like', like(req.query.q)),
      )
    if (req.query.status) q.where('status', String(req.query.status))
    if (req.query.payStatus) q.where('payment_status', String(req.query.payStatus))
    if (req.query.payMode) q.where('pay_mode', String(req.query.payMode))
    if (req.query.customerId) q.where('customer_id', Number(req.query.customerId))
    // Joins and subqueries name the shop too: the indexes start with shop_id, and RLS alone does not let Postgres use them.
    const [rows, agg] = await Promise.all([
      q
        .clone()
        .select(
          'bills.*',
          k.raw('(select count(*)::int from bill_lines l where l.shop_id = bills.shop_id and l.bill_id = bills.id) as item_count'),
        )
        .orderBy('created_at', 'desc')
        .orderBy('id', 'desc')
        .limit(limit)
        .offset(offset),
      q
        .clone()
        .where('status', 'active')
        .first(
          k.raw('count(*)::int as count'),
          k.raw('coalesce(sum(total - returned),0)::bigint as total'),
          k.raw(
            'coalesce(sum(profit - case when returned = 0 then 0 else (select sum(r.taxable - r.cost) from bill_returns r where r.shop_id = bills.shop_id and r.bill_id = bills.id) end),0)::bigint as profit',
          ),
          k.raw('coalesce(sum(total - returned - amount_paid),0)::bigint as outstanding'),
        ),
    ])
    const showProfit = await can(req, 'see_profit')
    res.json({
      bills: showProfit ? rows : rows.map(({ profit, cost, ...r }: Record<string, unknown>) => r),
      summary: { ...agg, profit: showProfit ? agg.profit : undefined },
    })
  }),
)

list.get(
  '/bills/:id',
  h(async (req, res) => {
    const bill = await req
      .db('bills')
      .where({ shop_id: req.auth.shopId, id: id(req) })
      .first()
    if (!bill) throw httpError(404, 'Bill not found', 'NOT_FOUND')
    const [lines, shop, payments, returns] = await Promise.all([
      req.db('bill_lines').where({ shop_id: req.auth.shopId, bill_id: bill.id }).orderBy('id'),
      req
        .db('shops')
        .where({ id: req.auth.shopId })
        .first(
          'name',
          'address',
          'city',
          'mobile',
          'gstin',
          'gst_mode',
          'bill_footer',
          'invoice_terms',
          'invoice_size',
          'logo_url',
          'state_code',
        ),
      req.db('payments').where({ shop_id: req.auth.shopId, bill_id: bill.id }).orderBy('id'),
      req
        .db('bill_returns as r')
        .where({ 'r.shop_id': req.auth.shopId, bill_id: bill.id })
        .orderBy('r.id')
        .select(
          'r.id',
          'r.note_no',
          'r.reason',
          'r.total',
          'r.off_udhaar',
          'r.refund',
          'r.mode',
          'r.created_at',
          req.db.raw(
            "(select coalesce(json_agg(json_build_object('name', l.name, 'qty', l.qty, 'restocked', l.restocked) order by l.id), '[]') from bill_return_lines l where l.shop_id = r.shop_id and l.return_id = r.id) as lines",
          ),
        ),
    ])
    const showProfit = await can(req, 'see_profit')
    res.json({
      bill: showProfit ? bill : { ...bill, profit: undefined, cost: undefined },
      lines: showProfit ? lines : lines.map(l => ({ ...l, cost_paise: undefined })),
      shop,
      payments,
      returns,
    })
  }),
)
