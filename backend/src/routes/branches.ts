import { Router } from 'express'
import { z } from 'zod'
import { roles } from '../auth'
import { audit } from '../guard'
import { can, must } from '../perm'
import { branchOf, stockIn } from '../branch'
import { moveStock } from '../stock'
import { h, httpError, id, parse } from '../util'

// More than one shop under one owner and one GSTIN. The first shop is "main" and has no row here.
export const branches = Router()
const body = z.object({ name: z.string().trim().min(1, 'Enter a name').max(60), address: z.string().trim().max(300).optional() })

branches.get(
  '/branches',
  h(async (req, res) => {
    const k = req.db,
      sid = req.auth.shopId!,
      here = await branchOf(req)
    const s = await k('shops').where({ id: sid }).first('main_branch')
    const rows = await k('branches').where({ shop_id: sid }).orderBy(['id']).select('id', 'name', 'address', 'active')
    res.json({
      main: s.main_branch ?? 'Main shop',
      here: here.id,
      pinned: here.pinned,
      branches: here.pinned ? rows.filter(b => b.id === here.id) : rows,
    })
  }),
)
branches.post(
  '/branches',
  roles(),
  h(async (req, res) => {
    const [b] = await req
      .db('branches')
      .insert({ ...parse(body, req.body), shop_id: req.auth.shopId })
      .returning(['id', 'name', 'address', 'active'])
    await audit(req.db, { type: 'user', id: req.auth.userId }, 'branch.create', {
      shopId: req.auth.shopId,
      targetType: 'branch',
      targetId: b.id,
      meta: { name: b.name },
    })
    res.status(201).json({ branch: b })
  }),
)
branches.put(
  '/branches/main',
  roles(),
  h(async (req, res) => {
    const { name } = parse(body.pick({ name: true }), req.body)
    await req.db('shops').where({ id: req.auth.shopId }).update({ main_branch: name })
    res.json({ main: name })
  }),
)
branches.put(
  '/branches/:id',
  roles(),
  h(async (req, res) => {
    const b = parse(body.partial().extend({ active: z.boolean().optional() }), req.body),
      k = req.db,
      sid = req.auth.shopId!,
      bid = id(req)
    if (b.active === false && (await k('branch_stock').where({ shop_id: sid, branch_id: bid }).whereNot({ qty: 0 }).first('id')))
      throw httpError(409, 'Move the stock of this branch to another branch first', 'HAS_STOCK')
    const [row] = await k('branches').where({ shop_id: sid, id: bid }).update(b).returning(['id', 'name', 'address', 'active'])
    if (!row) throw httpError(404, 'Branch not found', 'NOT_FOUND')
    if (b.active === false) await k('shop_members').where({ shop_id: sid, branch_id: bid }).update({ branch_id: null })
    res.json({ branch: row })
  }),
)

/** Stock carried from one branch to another: out of one, into the other, worth the same. */
branches.post(
  '/branches/transfer',
  h(async (req, res) => {
    await must(req, 'edit_stock')
    const where = z.number().int().positive().nullable()
    const b = parse(
      z
        .object({
          from: where,
          to: where,
          note: z.string().trim().max(200).optional(),
          lines: z
            .array(z.object({ itemId: z.number().int().positive(), qty: z.number().int().positive().max(1e6) }))
            .min(1, 'Add at least one product')
            .max(200),
        })
        .refine(v => v.from !== v.to, 'Pick two different branches'),
      req.body,
    )
    const k = req.db,
      sid = req.auth.shopId!,
      here = await branchOf(req)
    if (here.pinned && b.from !== here.id) throw httpError(403, 'You can only send stock from your own branch', 'FORBIDDEN')
    const names = new Map<number | null, string>([
      [null, (await k('shops').where({ id: sid }).first('main_branch')).main_branch ?? 'Main shop'],
    ])
    for (const x of await k('branches').where({ shop_id: sid, active: true })) names.set(x.id, x.name)
    if (!names.has(b.from) || !names.has(b.to)) throw httpError(400, 'Branch not found')
    for (const l of b.lines) {
      await k('items').where({ shop_id: sid, id: l.itemId }).forUpdate().first('id') // two transfers of one product wait for each other
      const it = await k('items as i')
        .where({ 'i.shop_id': sid, 'i.id': l.itemId })
        .first('i.name', k.raw(`${stockIn(b.from, true)} as qty`))
      if (!it) throw httpError(400, 'Some products were not found', 'ITEM_NOT_FOUND')
      if (it.qty < l.qty) throw httpError(409, `Only ${it.qty} of ${it.name} in stock at ${names.get(b.from)}`, 'INSUFFICIENT_STOCK')
      const move = {
        shopId: sid,
        itemId: l.itemId,
        reason: 'transfer',
        userId: req.auth.userId,
        note: [`${names.get(b.from)} → ${names.get(b.to)}`, b.note].filter(Boolean).join(' · '),
      }
      await moveStock(k, { ...move, change: -l.qty, branchId: b.from })
      await moveStock(k, { ...move, change: l.qty, branchId: b.to })
    }
    res.status(201).json({ ok: true })
  }),
)

// ---------- who changed what ----------
const SHOWN = [
  'expense.update',
  'expense.delete',
  'salary.delete',
  'item.update',
  'bill.cancel',
  'bill.return',
  'purchase.return',
  'supplier_payment.delete',
  'attendance.change',
  'books.open',
  'books.close',
  'books.reopen',
  'adjustment.create',
  'adjustment.cancel',
]
branches.get(
  '/history',
  roles(),
  h(async (req, res) => {
    const k = req.db,
      before = Number(req.query.before) || null
    const rows = await k('audit_logs as a')
      .leftJoin('users as u', 'u.id', 'a.actor_id')
      .where('a.shop_id', req.auth.shopId)
      .whereIn('a.action', SHOWN)
      .modify(q => {
        if (before) q.where('a.id', '<', before)
        if (req.query.kind) q.where('a.action', 'like', `${String(req.query.kind).replace(/[^a-z_]/g, '')}.%`)
      })
      .orderBy('a.id', 'desc')
      .limit(50)
      .select('a.id', 'a.action', 'a.target_id', 'a.meta', 'a.created_at', 'u.name as by')
    res.json({ rows, more: rows.length === 50, salary: await can(req, 'view_salary') })
  }),
)
