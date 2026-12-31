import { Router } from 'express'
import { must } from '../perm'
import { csv, rupees } from '../csv'
import { costsIn, linesIn, salesIn } from '../sales'
import { onBranch, viewBranch } from '../branch'
import { h, inRange, range } from '../util'

export const reports = Router()

// P&L from real records. Revenue = active bills (net of discounts, before GST). COGS = cost captured on each bill line when sold.
// Gross profit = revenue − COGS − direct expenses − stock lost. Net profit = gross profit − other expenses (salaries too) − udhaar given up + round-off,
// the same as the profit and loss account before the entries an accountant makes. Purchases are stock, not an expense, until sold.
reports.get(
  '/reports',
  h(async (req, res) => {
    await must(req, 'view_reports')
    await must(req, 'see_profit')
    const k = req.db,
      sid = req.auth.shopId!,
      r = range(req.query, req.auth.timezone),
      view = await viewBranch(req)
    const bills = () => salesIn(k, sid, r, view),
      lines = () => linesIn(k, sid, r, view),
      costs = () => costsIn(k, sid, r, view)
    const day = (col: string) => k.raw(`to_char(${col} at time zone ?, 'YYYY-MM-DD') as day`, [r.tz])
    const [totals, kinds, costDaily, daily, byCategory, topItems, hours, payments, purchases, inventory, credit, byExpCat] =
      await Promise.all([
        bills().first(
          ...['total', 'cost', 'profit', 'cgst', 'sgst', 'igst', 'taxable', 'discount', 'returned', 'round_off'].map(c =>
            k.raw(`coalesce(sum(${c}),0)::bigint as ${c}`),
          ),
          k.raw('coalesce(sum(n),0)::int as bills'),
        ),
        costs().select('kind', k.raw('sum(amount)::bigint as total')).groupBy('kind'),
        costs()
          .select(
            'day',
            k.raw("coalesce(sum(amount) filter (where kind in ('direct', 'lost')),0)::bigint as direct"),
            k.raw("coalesce(sum(amount) filter (where kind not in ('direct', 'lost')),0)::bigint as expenses"),
          )
          .groupBy('day'),
        bills()
          .select(day('at'), k.raw('sum(total)::bigint as sales'), k.raw('sum(profit)::bigint as profit'), k.raw('sum(n)::int as bills'))
          .groupByRaw('1')
          .orderBy('day'),
        lines()
          .leftJoin('items as i', 'i.id', 'x.item_id')
          .select(
            k.raw("coalesce(i.category,'Other') as category"),
            k.raw('sum(x.sales)::bigint as sales'),
            k.raw('sum(x.sales - x.cost)::bigint as profit'),
          )
          .groupByRaw('1')
          .orderBy('sales', 'desc'),
        lines()
          .select(
            'name',
            k.raw('sum(qty)::int as qty'),
            k.raw('sum(sales)::bigint as sales'),
            k.raw('sum(sales - cost)::bigint as profit'),
            k.raw('case when sum(sales) = 0 then 0 else round(sum(sales - cost) * 1000.0 / sum(sales)) / 10 end as margin_pct'),
          )
          .groupBy('name')
          .orderBy('profit', 'desc')
          .limit(Math.min(Math.max(Number(req.query.top) || 20, 1), 500)),
        bills()
          .select(k.raw('extract(hour from at at time zone ?)::int as hour', [r.tz]), k.raw('sum(n)::int as bills'))
          .groupByRaw('1')
          .orderBy('hour'),
        k('payments')
          .where({ shop_id: sid })
          .whereNot({ kind: 'writeoff' })
          .where(inRange(k, 'received_at', r))
          .select('mode', 'kind', k.raw('sum(amount)::bigint as total'))
          .groupBy('mode', 'kind'),
        k('purchase_receipts')
          .where({ shop_id: sid })
          .whereBetween('received_on', [r.from, r.to])
          .modify(onBranch(view))
          .first(k.raw('coalesce(sum(total),0)::bigint as total')),
        k('items')
          .where({ shop_id: sid, active: true })
          .first(
            k.raw('coalesce(sum(greatest(stock,0) * cost_paise),0)::bigint as at_cost'),
            k.raw('coalesce(sum(greatest(stock,0) * price_paise),0)::bigint as at_price'),
          ),
        k('khata_entries').where({ shop_id: sid }).first(k.raw('coalesce(sum(amount),0)::bigint as outstanding')),
        costs()
          .whereNot('kind', 'lost')
          .select('head as category', k.raw('sum(amount)::bigint as total'))
          .groupBy('head')
          .orderBy('total', 'desc'),
      ])
    const cost = (kind: string): number => (kinds as unknown as { kind: string; total: number }[]).find(x => x.kind === kind)?.total ?? 0
    const directExpenses = cost('direct'),
      stockLoss = cost('lost'),
      badDebts = cost('bad_debt'),
      expenses = cost('expense') + badDebts,
      grossProfit = totals.profit - directExpenses - stockLoss
    const costOf = new Map((costDaily as unknown as { day: string; direct: number; expenses: number }[]).map(e => [e.day, e]))
    res.json({
      from: r.from,
      to: r.to,
      timezone: r.tz,
      bills: totals.bills,
      revenue: totals.taxable, // sales before GST, after discounts
      billed: totals.total, // what customers were billed, including GST
      costOfGoods: totals.cost,
      directExpenses,
      stockLoss,
      grossProfit,
      expenses,
      badDebts,
      roundOff: totals.round_off,
      netProfit: grossProfit - expenses + totals.round_off,
      gst: { cgst: totals.cgst, sgst: totals.sgst, igst: totals.igst, taxable: totals.taxable },
      discounts: totals.discount,
      returns: totals.returned,
      purchasesReceived: purchases.total,
      inventoryValue: { atCost: inventory.at_cost, atPrice: inventory.at_price },
      creditOutstanding: credit.outstanding,
      paymentsReceived: payments,
      daily: daily.map(d => ({ ...d, profit: d.profit - (costOf.get(d.day)?.direct ?? 0), expenses: costOf.get(d.day)?.expenses ?? 0 })),
      byCategory,
      topItems,
      hours,
      expensesByCategory: byExpCat,
    })
  }),
)

reports.get(
  '/reports/sales.csv',
  h(async (req, res) => {
    await must(req, 'export_data')
    const k = req.db,
      r = range(req.query, req.auth.timezone)
    const rows = await k('bills')
      .where({ shop_id: req.auth.shopId })
      .where(inRange(k, 'created_at', r))
      .orderBy('created_at')
    res.setHeader('Content-Type', 'text/csv; charset=utf-8')
    res.setHeader('Content-Disposition', 'attachment; filename="sales.csv"')
    res.send(
      csv([
        [
          'Bill no',
          'Date',
          'Customer',
          'Mobile',
          'Status',
          'Payment',
          'Subtotal',
          'Discount',
          'Taxable',
          'CGST',
          'SGST',
          'IGST',
          'Total',
          'Paid',
          'Due',
        ],
        ...rows.map(b => [
          b.bill_no,
          new Date(b.created_at).toISOString(),
          b.customer_name,
          b.customer_mobile,
          b.status,
          b.payment_status,
          rupees(b.subtotal),
          rupees(b.discount),
          rupees(b.taxable),
          rupees(b.cgst),
          rupees(b.sgst),
          rupees(b.igst),
          rupees(b.total),
          rupees(b.amount_paid),
          rupees(b.total - b.returned - b.amount_paid),
        ]),
      ]),
    )
  }),
)
