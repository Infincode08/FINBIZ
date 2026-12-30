import { Router, type Request } from 'express'
import type { Knex } from 'knex'
import { moduleOn, type Permission } from '../access'
import { csv } from '../csv'
import { SECTIONS, stacked, table, type Table } from '../exports'
import { audit } from '../guard'
import { can, must } from '../perm'
import { h, httpError, inRange, range } from '../util'

export const exportsRouter = Router()
type R = ReturnType<typeof range>

/** The rows behind each section, for one shop and period. Joins name the shop on both sides so the indexes are used. */
const LOAD: Record<string, (k: Knex, sid: number, r: R, salaries: boolean) => PromiseLike<Record<string, any>[]>> = {
  bills: (k, sid, r) => k('bills').where({ shop_id: sid }).where(inRange(k, 'created_at', r)).orderBy('created_at').select('*', at(k, 'created_at', r)),
  bill_items: (k, sid, r) => k('bills as b').join('bill_lines as l', { 'l.shop_id': 'b.shop_id', 'l.bill_id': 'b.id' }).where('b.shop_id', sid).where(inRange(k, 'b.created_at', r)).orderBy(['b.created_at', 'l.id']).select('l.*', 'b.bill_no', 'b.status', at(k, 'b.created_at', r)),
  payments: (k, sid, r) => k('payments as p').leftJoin('bills as b', { 'b.shop_id': 'p.shop_id', 'b.id': 'p.bill_id' }).leftJoin('customers as c', { 'c.shop_id': 'p.shop_id', 'c.id': 'p.customer_id' }).where('p.shop_id', sid).where(inRange(k, 'p.received_at', r)).orderBy(['p.received_at', 'p.id']).select('p.*', 'b.bill_no', k.raw('coalesce(c.name, b.customer_name) as customer_name'), at(k, 'p.received_at', r)),
  stock: (k, sid) => k('items as i').leftJoin('suppliers as s', { 's.shop_id': 'i.shop_id', 's.id': 'i.supplier_id' }).where({ 'i.shop_id': sid, 'i.active': true }).orderByRaw('lower(i.name)').select('i.*', 's.name as supplier_name'),
  stock_history: (k, sid, r) => k('stock_movements as m').join('items as i', { 'i.shop_id': 'm.shop_id', 'i.id': 'm.item_id' }).where('m.shop_id', sid).where(inRange(k, 'm.created_at', r)).orderBy('m.id').select('m.*', 'i.name', at(k, 'm.created_at', r)),
  customers: (k, sid, r) => k('customers as c').leftJoin(k('bills').where({ shop_id: sid, status: 'active' }).groupBy('customer_id').select('customer_id', k.raw('count(*)::int as visits'), k.raw('sum(total)::bigint as spent')).as('b'), 'b.customer_id', 'c.id')
    .leftJoin(k('khata_entries').where({ shop_id: sid }).groupBy('customer_id').select('customer_id', k.raw('sum(amount)::bigint as balance')).as('e'), 'e.customer_id', 'c.id')
    .where('c.shop_id', sid).orderByRaw('lower(c.name)').select('c.*', k.raw('coalesce(b.visits,0) as visits'), k.raw('coalesce(b.spent,0) as spent'), k.raw('coalesce(e.balance,0) as balance'), at(k, 'c.created_at', r)),
  udhaar: (k, sid, r) => k('khata_entries as e').join('customers as c', { 'c.shop_id': 'e.shop_id', 'c.id': 'e.customer_id' }).where('e.shop_id', sid).where(inRange(k, 'e.created_at', r)).orderBy('e.id').select('e.*', 'c.name as customer_name', 'c.mobile as customer_mobile', at(k, 'e.created_at', r)),
  purchases: (k, sid, r) => k('purchases as p').leftJoin('suppliers as s', { 's.shop_id': 'p.shop_id', 's.id': 'p.supplier_id' }).where('p.shop_id', sid).whereBetween('p.bill_date', [r.from, r.to]).orderBy(['p.bill_date', 'p.id']).select('p.*', 's.name as supplier_name', 's.mobile as supplier_mobile'),
  purchase_items: (k, sid, r) => k('purchases as p').join('purchase_lines as l', { 'l.shop_id': 'p.shop_id', 'l.purchase_id': 'p.id' }).leftJoin('suppliers as s', { 's.shop_id': 'p.shop_id', 's.id': 'p.supplier_id' }).where('p.shop_id', sid).whereBetween('p.bill_date', [r.from, r.to]).orderBy(['p.bill_date', 'l.id']).select('l.*', 'p.po_no', 'p.bill_date', 's.name as supplier_name'),
  suppliers: (k, sid) => k('suppliers as s').where('s.shop_id', sid).orderByRaw('lower(s.name)').select('s.*', k.raw("(select coalesce(sum(total - paid),0)::bigint from purchases p where p.shop_id = s.shop_id and p.supplier_id = s.id and p.status in ('received','partial')) as owed")),
  expenses: (k, sid, r, salaries) => k('expenses as e').leftJoin('expense_categories as c', { 'c.shop_id': 'e.shop_id', 'c.id': 'e.category_id' }).where('e.shop_id', sid).whereBetween('e.spent_on', [r.from, r.to]).modify(q => { if (!salaries) q.whereNull('e.salary_payment_id') }).orderBy(['e.spent_on', 'e.id']).select('e.*', k.raw("coalesce(c.name, e.category, '') as category_name")),
  employees: (k, sid) => k('employees').where({ shop_id: sid }).orderBy('status').orderByRaw('lower(name)'),
  salaries: (k, sid, r) => k('salary_payments as p').join('employees as e', { 'e.shop_id': 'p.shop_id', 'e.id': 'p.employee_id' }).where('p.shop_id', sid).whereBetween('p.paid_on', [r.from, r.to]).orderBy(['p.paid_on', 'p.id']).select('p.*', 'e.name'),
  attendance: (k, sid, r) => k('attendance as a').join('employees as e', { 'e.shop_id': 'a.shop_id', 'e.id': 'a.employee_id' }).where('a.shop_id', sid).whereBetween('a.day', [r.from, r.to]).orderBy(['a.day', 'e.name']).select('a.*', 'e.name'),
  offers: (k, sid, r) => k('offers as o').leftJoin(k('bills').where({ shop_id: sid, status: 'active' }).whereNotNull('offer_id').groupBy('offer_id').select('offer_id', k.raw('count(*)::int as used'), k.raw('sum(total)::bigint as earned')).as('b'), 'b.offer_id', 'o.id')
    .where('o.shop_id', sid).orderBy('o.id').select('o.*', k.raw('coalesce(b.used,0) as used'), k.raw('coalesce(b.earned,0) as earned'), k.raw("to_char(o.starts_at at time zone ?, 'YYYY-MM-DD') as starts", [r.tz]), k.raw("to_char(o.ends_at at time zone ?, 'YYYY-MM-DD') as ends", [r.tz])),
}
const at = (k: Knex, col: string, r: R) => k.raw(`to_char(${col} at time zone ?, 'YYYY-MM-DD HH24:MI') as at`, [r.tz])

/** Every section this person may have: module switched on, and the permission its screen needs. */
export async function load(req: Request, keys: string[], r: R): Promise<Table[]> {
  const out: Table[] = []
  const allowed = new Map<Permission, boolean>()
  for (const s of SECTIONS.filter(x => keys.includes(x.key))) {
    for (const p of [s.perm, 'view_salary', 'see_profit'] as const) if (p) allowed.set(p, await can(req, p))
    if (!moduleOn(req.auth.modules, s.module) || (s.perm && !allowed.get(s.perm))) continue
    // shortcut: the whole period is held in memory; stream it if a shop ever has more than about 200,000 lines in one file
    out.push(table(s, await LOAD[s.key](req.db, req.auth.shopId!, r, !!allowed.get('view_salary')), p => !!allowed.get(p)))
  }
  return out
}

exportsRouter.get('/export/:file.csv', h(async (req, res) => {
  await must(req, 'export_data')
  const r = range(req.query, req.auth.timezone), what = String(req.params.file)
  if (what !== 'all' && !SECTIONS.some(s => s.key === what)) throw httpError(404, 'No such export', 'NOT_FOUND')
  const tables = await load(req, what === 'all' ? SECTIONS.map(s => s.key) : [what], r)
  if (!tables.length) throw httpError(403, 'You do not have permission for this', 'FORBIDDEN')
  const shop = await req.db('shops').where({ id: req.auth.shopId }).first('name')
  await audit(req.db, { type: 'user', id: req.auth.userId }, 'data.export', { shopId: req.auth.shopId, meta: { file: what, from: r.from, to: r.to } })
  res.setHeader('Content-Type', 'text/csv; charset=utf-8'); res.setHeader('Content-Disposition', `attachment; filename="${what}-${r.from}-to-${r.to}.csv"`)
  res.send(csv(what === 'all' ? stacked(tables, [[shop.name], ['From', r.from, 'To', r.to]]) : stacked(tables)))
}))
