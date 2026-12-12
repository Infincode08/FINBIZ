import { Router } from 'express'
import { must } from '../perm'
import { csv, rupees } from '../csv'
import { h, inRange, range } from '../util'

export const reports = Router()

// P&L from real records. Revenue = active bills (net of discounts, before GST). COGS = cost captured on each bill line when sold.
// Gross profit = revenue − COGS. Net profit = gross profit − expenses (salary payments are expenses). Purchases are stock, not an expense, until sold.
reports.get('/reports', h(async (req, res) => {
  await must(req, 'view_reports'); await must(req, 'see_profit')
  const k = req.db, sid = req.auth.shopId!, r = range(req.query, req.auth.timezone)
  const bills = () => k('bills').where({ 'bills.shop_id': sid, 'bills.status': 'active' }).where(inRange(k, 'bills.created_at', r))
  const day = (col: string) => k.raw(`to_char(${col} at time zone ?, 'YYYY-MM-DD') as day`, [r.tz])
  const [totals, expenses, expDaily, daily, byCategory, topItems, hours, payments, purchases, inventory, credit, byExpCat] = await Promise.all([
    bills().first(...['total', 'cost', 'profit', 'cgst', 'sgst', 'igst', 'taxable', 'discount'].map(c => k.raw(`coalesce(sum(${c}),0)::bigint as ${c}`)), k.raw('count(*)::int as bills')),
    k('expenses').where({ shop_id: sid }).whereBetween('spent_on', [r.from, r.to]).first(k.raw('coalesce(sum(amount),0)::bigint as total')),
    k('expenses').where({ shop_id: sid }).whereBetween('spent_on', [r.from, r.to]).select(k.raw("to_char(spent_on,'YYYY-MM-DD') as day"), k.raw('sum(amount)::bigint as expenses')).groupByRaw('1'),
    bills().select(day('bills.created_at'), k.raw('sum(total)::bigint as sales'), k.raw('sum(profit)::bigint as profit'), k.raw('count(*)::int as bills')).groupByRaw('1').orderBy('day'),
    bills().join('bill_lines as l', 'l.bill_id', 'bills.id').leftJoin('items as i', 'i.id', 'l.item_id').select(k.raw("coalesce(i.category,'Other') as category"),
      k.raw('sum(l.price_paise * l.qty - l.discount_paise)::bigint as sales'), k.raw('sum((l.price_paise - l.cost_paise) * l.qty - l.discount_paise)::bigint as profit')).groupByRaw('1').orderBy('sales', 'desc'),
    bills().join('bill_lines as l', 'l.bill_id', 'bills.id').select('l.name', k.raw('sum(l.qty)::int as qty'), k.raw('sum(l.price_paise * l.qty - l.discount_paise)::bigint as sales'),
      k.raw('sum((l.price_paise - l.cost_paise) * l.qty - l.discount_paise)::bigint as profit'),
      k.raw('case when sum(l.price_paise * l.qty - l.discount_paise) = 0 then 0 else round(sum((l.price_paise - l.cost_paise) * l.qty - l.discount_paise) * 1000.0 / sum(l.price_paise * l.qty - l.discount_paise)) / 10 end as margin_pct')).groupBy('l.name').orderBy('profit', 'desc').limit(20),
    bills().select(k.raw('extract(hour from bills.created_at at time zone ?)::int as hour', [r.tz]), k.raw('count(*)::int as bills')).groupByRaw('1').orderBy('hour'),
    k('payments').where({ shop_id: sid }).where(inRange(k, 'received_at', r)).select('mode', 'kind', k.raw('sum(amount)::bigint as total')).groupBy('mode', 'kind'),
    k('purchases').where({ shop_id: sid }).whereIn('status', ['received', 'partial']).whereBetween('bill_date', [r.from, r.to]).first(k.raw('coalesce(sum(total),0)::bigint as total')),
    k('items').where({ shop_id: sid, active: true }).first(k.raw('coalesce(sum(greatest(stock,0) * cost_paise),0)::bigint as at_cost'), k.raw('coalesce(sum(greatest(stock,0) * price_paise),0)::bigint as at_price')),
    k('khata_entries').where({ shop_id: sid }).first(k.raw('coalesce(sum(amount),0)::bigint as outstanding')),
    k('expenses as e').leftJoin('expense_categories as c', 'c.id', 'e.category_id').where('e.shop_id', sid).whereBetween('e.spent_on', [r.from, r.to]).select(k.raw("coalesce(c.name, e.category, 'Other') as category"), k.raw('sum(e.amount)::bigint as total')).groupByRaw('1').orderBy('total', 'desc'),
  ])
  const grossProfit = totals.profit
  const expMap = new Map(expDaily.map(e => [e.day, e.expenses]))
  res.json({
    from: r.from, to: r.to, timezone: r.tz, bills: totals.bills,
    revenue: totals.taxable, // sales before GST, after discounts
    billed: totals.total, // what customers were billed, including GST
    costOfGoods: totals.cost, grossProfit, expenses: expenses.total, netProfit: grossProfit - expenses.total,
    gst: { cgst: totals.cgst, sgst: totals.sgst, igst: totals.igst, taxable: totals.taxable }, discounts: totals.discount,
    purchasesReceived: purchases.total, inventoryValue: { atCost: inventory.at_cost, atPrice: inventory.at_price }, creditOutstanding: credit.outstanding,
    paymentsReceived: payments, daily: daily.map(d => ({ ...d, expenses: expMap.get(d.day) ?? 0 })), byCategory, topItems, hours, expensesByCategory: byExpCat,
  })
}))

reports.get('/reports/sales.csv', h(async (req, res) => {
  await must(req, 'export_data')
  const k = req.db, r = range(req.query, req.auth.timezone)
  const rows = await k('bills').where({ shop_id: req.auth.shopId }).where(inRange(k, 'created_at', r)).orderBy('created_at')
  res.setHeader('Content-Type', 'text/csv; charset=utf-8'); res.setHeader('Content-Disposition', 'attachment; filename="sales.csv"')
  res.send(csv([['Bill no', 'Date', 'Customer', 'Mobile', 'Status', 'Payment', 'Subtotal', 'Discount', 'Taxable', 'CGST', 'SGST', 'IGST', 'Total', 'Paid', 'Due'],
    ...rows.map(b => [b.bill_no, new Date(b.created_at).toISOString(), b.customer_name, b.customer_mobile, b.status, b.payment_status, rupees(b.subtotal), rupees(b.discount), rupees(b.taxable), rupees(b.cgst), rupees(b.sgst), rupees(b.igst), rupees(b.total), rupees(b.amount_paid), rupees(b.total - b.amount_paid)])]))
}))
