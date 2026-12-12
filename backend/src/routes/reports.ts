import { Router } from 'express'
import { db } from '../db'
import { must } from '../perm'
import { h, range } from '../util'

export const reports = Router()

// Reports & P&L: sales − cost of goods = gross profit − expenses = net profit.
reports.get('/reports', h(async (req, res) => {
  await must(req, 'see_profit')
  const { from, to } = range(req.query), sid = req.auth.shopId
  const bills = () => db('bills').where({ 'bills.shop_id': sid, 'bills.status': 'active' }).whereRaw('bills.created_at::date between ? and ?', [from, to])
  const [totals, expenses, daily, byCategory, topItems, hours, byStaff] = await Promise.all([
    bills().first(...['total', 'cost', 'profit', 'cgst', 'sgst', 'igst', 'taxable', 'discount'].map(c => db.raw(`coalesce(sum(${c}),0)::bigint as ${c}`)), db.raw('count(*)::int as bills')),
    db('expenses').where({ shop_id: sid }).whereBetween('spent_on', [from, to]).first(db.raw('coalesce(sum(amount),0)::bigint as total')),
    bills().select(db.raw('bills.created_at::date as day'), db.raw('sum(total)::bigint as sales'), db.raw('sum(profit)::bigint as profit')).groupByRaw('1').orderBy('day'),
    bills().join('bill_lines as l', 'l.bill_id', 'bills.id').leftJoin('items as i', 'i.id', 'l.item_id')
      .select(db.raw("coalesce(i.category,'Other') as category"), db.raw('sum(l.price_paise * l.qty)::bigint as sales')).groupByRaw('1').orderBy('sales', 'desc'),
    bills().join('bill_lines as l', 'l.bill_id', 'bills.id').select('l.name', db.raw('sum(l.qty)::int as qty'), db.raw('sum((l.price_paise - l.cost_paise) * l.qty)::bigint as profit'),
      db.raw('sum(l.price_paise * l.qty)::bigint as sales')).groupBy('l.name').orderBy('profit', 'desc').limit(5),
    bills().select(db.raw("extract(hour from bills.created_at)::int as hour"), db.raw('count(*)::int as bills')).groupByRaw('1').orderBy('hour'),
    bills().leftJoin('users as u', 'u.id', 'bills.created_by').select(db.raw("coalesce(u.name, u.mobile, 'Unknown') as staff"), db.raw('sum(bills.total)::bigint as sales'), db.raw('sum(bills.profit)::bigint as profit')).groupByRaw('1'),
  ])
  res.json({ from, to, sales: totals.total, costOfGoods: totals.cost, grossProfit: totals.profit, expenses: expenses.total, netProfit: totals.profit - expenses.total,
    gst: { cgst: totals.cgst, sgst: totals.sgst, igst: totals.igst, taxable: totals.taxable }, bills: totals.bills, daily, byCategory, topItems, hours, byStaff })
}))
