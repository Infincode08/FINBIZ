import { Router } from 'express'
import { z } from 'zod'
import { db } from '../db'
import { requireShop } from '../auth'
import { h, parse } from '../util'
import { billNo } from '../bill'

export const shop = Router()

shop.get('/shop', h(async (req, res) => {
  const s = await db('shops').where({ id: req.auth.shopId }).first()
  const me = await db('users').where({ id: req.auth.userId }).first()
  res.json({ shop: s, me: { ...me, role: req.auth.role }, nextBillNo: billNo(s.bill_prefix, s.next_bill_seq) })
}))

shop.put('/shop', requireShop('owner'), h(async (req, res) => {
  const b = parse(z.object({
    name: z.string().min(1), address: z.string(), mobile: z.string(), city: z.string(), billFooter: z.string(), language: z.enum(['en', 'hi']),
    gstMode: z.enum(['none', 'regular', 'composition']), gstin: z.string().regex(/^(\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z])?$/, 'GSTIN looks wrong'),
    pricesIncludeGst: z.boolean(), billPrefix: z.string().max(12), nextBillSeq: z.number().int().min(1),
  }).partial(), req.body)
  const cols: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(b)) cols[k.replace(/[A-Z]/g, c => '_' + c.toLowerCase())] = v
  const [s] = await db('shops').where({ id: req.auth.shopId }).update({ ...cols, updated_at: db.fn.now() }).returning('*')
  res.json({ shop: s })
}))

// Home dashboard: today's numbers plus the auto insights.
shop.get('/dashboard', h(async (req, res) => {
  const sid = req.auth.shopId
  const day = (offset: number) => db.raw(`date_trunc('day', now()) - interval '${offset} days'`)
  const sum = (from: number, to?: number) => {
    const q = db('bills').where({ shop_id: sid, status: 'active' }).where('created_at', '>=', day(from))
    if (to !== undefined) q.where('created_at', '<', day(to))
    return q.first(db.raw('coalesce(sum(total),0)::bigint as sales'), db.raw('coalesce(sum(profit),0)::bigint as profit'), db.raw('count(*)::int as bills'),
      db.raw("coalesce(sum(total) filter (where pay_mode='cash'),0)::bigint as cash"))
  }
  const [today, week, lastWeek, udhaar, expenses, low, recent, shopRow] = await Promise.all([
    sum(0), sum(6), sum(13, 6),
    db('khata_entries').where({ shop_id: sid }).first(db.raw('coalesce(sum(amount),0)::bigint as due')),
    db('expenses').where({ shop_id: sid }).where('spent_on', '>=', db.raw('current_date')).first(db.raw('coalesce(sum(amount),0)::bigint as total')),
    db('items').where({ shop_id: sid, active: true }).whereRaw('stock <= low_stock_at').count<{ n: number }[]>('id as n'),
    db('bills').where({ shop_id: sid }).orderBy('created_at', 'desc').limit(5).select('id', 'bill_no', 'customer_name', 'total', 'pay_mode', 'status', 'created_at'),
    db('shops').where({ id: sid }).first('opening_cash'),
  ])
  const insights = []
  if (Number(low[0].n)) insights.push({ kind: 'low_stock', tone: 'warning', text: `${low[0].n} items low on stock, reorder?`, link: '/stock?filter=low' })
  if (lastWeek.sales) {
    const pct = Math.round((week.sales - lastWeek.sales) * 100 / lastWeek.sales)
    insights.push({ kind: 'trend', tone: pct < 0 ? 'danger' : 'success', text: `Sales ${pct < 0 ? 'down' : 'up'} ${Math.abs(pct)}% vs last week`, link: '/reports' })
  }
  if (udhaar.due > 0) insights.push({ kind: 'udhaar', tone: 'warning', text: `₹${Math.round(udhaar.due / 100).toLocaleString('en-IN')} udhaar to collect`, link: '/customers?segment=due' })
  res.json({ today, cashInHand: shopRow.opening_cash + today.cash - expenses.total, udhaarDue: udhaar.due, expensesToday: expenses.total, insights, recent })
}))
