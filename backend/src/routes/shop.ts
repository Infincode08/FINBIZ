import { Router, raw } from 'express'
import { z } from 'zod'
import { roles } from '../auth'
import { can } from '../perm'
import { saveUpload } from '../storage'
import { audit } from '../guard'
import { h, httpError, inRange, localDate, mobile, parse, email } from '../util'
import { billNo } from '../bill'
import { costsIn, salesIn } from '../sales'
import { onBranch, viewBranch } from '../branch'

export const shop = Router()
const GSTIN = /^(\d{2})[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/

shop.get(
  '/shop',
  h(async (req, res) => {
    const s = await req.db('shops').where({ id: req.auth.shopId }).first()
    res.json({ shop: s, nextBillNo: billNo(s.bill_prefix, s.next_bill_seq) })
  }),
)

// Onboarding and settings: profile, GST and invoice options. Only the shop owner (or manage_settings) may change them.
const shopBody = z
  .object({
    name: z.string().trim().min(2).max(100),
    ownerName: z.string().trim().max(80),
    email: email.or(z.literal('')),
    mobile,
    whatsapp: mobile.or(z.literal('')),
    address: z.string().trim().max(300),
    city: z.string().trim().max(60),
    businessType: z.string().trim().max(40),
    language: z.enum(['en', 'hi']),
    gstMode: z.enum(['none', 'regular', 'composition']),
    gstin: z
      .string()
      .trim()
      .toUpperCase()
      .refine(v => v === '' || GSTIN.test(v), 'GSTIN format looks wrong (15 characters, e.g. 08AABCS1429B1Z5)'),
    pricesIncludeGst: z.boolean(),
    billPrefix: z
      .string()
      .trim()
      .max(12)
      .regex(/^[A-Za-z0-9/\-]*$/, 'Use letters, numbers, / or -'),
    nextBillSeq: z.number().int().min(1),
    billFooter: z.string().max(200),
    invoiceTerms: z.string().max(1000),
    invoiceSize: z.enum(['a4', '80mm', '58mm']),
    allowNegativeStock: z.boolean(),
    timezone: z.string().max(40),
  })
  .partial()

shop.put(
  '/shop',
  h(async (req, res) => {
    if (!(await can(req, 'manage_settings'))) throw httpError(403, 'Only the shop owner can change shop settings', 'FORBIDDEN')
    const b = parse(shopBody, req.body)
    const cur = await req.db('shops').where({ id: req.auth.shopId }).first()
    const gstMode = b.gstMode ?? cur.gst_mode,
      gstin = b.gstin ?? cur.gstin ?? ''
    if (gstMode !== 'none' && !gstin)
      throw httpError(400, 'GSTIN is needed for a GST-registered shop', 'VALIDATION', { fields: [{ path: 'gstin', message: 'Required' }] })
    if (b.timezone && !Intl.supportedValuesOf('timeZone').includes(b.timezone)) throw httpError(400, 'Unknown time zone')
    if (b.nextBillSeq && b.nextBillSeq < cur.next_bill_seq && (b.billPrefix ?? cur.bill_prefix) === cur.bill_prefix)
      throw httpError(400, 'Bill number can only move forward, or change the prefix')
    const cols: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(b)) cols[k.replace(/[A-Z]/g, c => '_' + c.toLowerCase())] = v === '' ? null : v
    if (b.gstin !== undefined) cols.state_code = gstin ? gstin.slice(0, 2) : null
    const [s] = await req
      .db('shops')
      .where({ id: req.auth.shopId })
      .update({ ...cols, updated_at: req.db.fn.now() })
      .returning('*')
    await audit(req.db, { type: 'user', id: req.auth.userId }, 'shop.settings', {
      shopId: req.auth.shopId,
      meta: { fields: Object.keys(b) },
    })
    res.json({ shop: s })
  }),
)

shop.post(
  '/shop/logo',
  roles(),
  raw({ type: '*/*', limit: '6mb' }),
  h(async (req, res) => {
    const fileId = await saveUpload(req.db, req.body, { shopId: req.auth.shopId!, kind: 'logo', userId: req.auth.userId })
    await req
      .db('shops')
      .where({ id: req.auth.shopId })
      .update({ logo_url: `/api/files/${fileId}` })
    res.status(201).json({ fileId, url: `/api/files/${fileId}` })
  }),
)

// Home dashboard: today's real numbers for this shop, in its own time zone.
shop.get(
  '/dashboard',
  h(async (req, res) => {
    const k = req.db,
      sid = req.auth.shopId!,
      tz = req.auth.timezone,
      today = localDate(tz)
    const day = { from: today, to: today, tz }
    const weekAgo = localDate(tz, new Date(Date.now() - 6 * 86400000)),
      twoWeeks = localDate(tz, new Date(Date.now() - 13 * 86400000)),
      lastWeekEnd = localDate(tz, new Date(Date.now() - 7 * 86400000)),
      view = await viewBranch(req)
    const sales = (r: typeof day) =>
      salesIn(k, sid, r, view).first(
        k.raw('coalesce(sum(total),0)::bigint as sales'),
        k.raw('coalesce(sum(profit),0)::bigint as profit'),
        k.raw('coalesce(sum(n),0)::int as bills'),
      )
    const [t, direct, week, lastWeek, received, udhaar, expenses, low, recent] = await Promise.all([
      sales(day),
      costsIn(k, sid, day, view).whereIn('kind', ['direct', 'lost']).first(k.raw('coalesce(sum(amount),0)::bigint as n')),
      sales({ from: weekAgo, to: today, tz }),
      sales({ from: twoWeeks, to: lastWeekEnd, tz }).where('at', '<=', k.raw("now() - interval '7 days'")), // today is not over, so the week before stops at the same time of day
      k('payments')
        .where({ shop_id: sid })
        .whereNot({ kind: 'writeoff' })
        .where(inRange(k, 'received_at', day))
        .select('mode', k.raw('sum(amount)::bigint as total'))
        .groupBy('mode'),
      k('khata_entries').where({ shop_id: sid }).first(k.raw('coalesce(sum(amount),0)::bigint as due')),
      k('expenses')
        .where({ shop_id: sid, spent_on: today })
        .modify(onBranch(view))
        .first(k.raw('coalesce(sum(amount),0)::bigint as total')),
      k('items').where({ shop_id: sid, active: true }).whereRaw('stock <= low_stock_at').first(k.raw('count(*)::int as n')),
      k('bills')
        .where({ shop_id: sid })
        .modify(onBranch(view))
        .orderBy('created_at', 'desc')
        .limit(5)
        .select('id', 'bill_no', 'customer_name', 'total', 'pay_mode', 'payment_status', 'status', 'created_at'),
    ])
    const showProfit = await can(req, 'see_profit'),
      showExpenses = await can(req, 'manage_expenses')
    const insights = []
    if (low.n) insights.push({ kind: 'low_stock', tone: 'warning', count: low.n, link: '/stock?filter=low' })
    if (lastWeek.sales)
      insights.push({
        kind: 'trend',
        tone: week.sales < lastWeek.sales ? 'danger' : 'success',
        pct: Math.round(((week.sales - lastWeek.sales) * 100) / lastWeek.sales),
        link: '/reports',
      })
    if (udhaar.due > 0) insights.push({ kind: 'udhaar', tone: 'warning', amount: udhaar.due, link: '/customers?segment=due' })
    const cashToday = received.find(r => r.mode === 'cash')?.total ?? 0
    res.json({
      today: { ...t, profit: showProfit ? t.profit - direct.n : undefined },
      received,
      cashToday,
      udhaarDue: udhaar.due,
      expensesToday: showExpenses ? expenses.total : undefined,
      lowStock: low.n,
      insights,
      recent,
      access: req.auth.access,
    })
  }),
)
