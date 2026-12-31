import type { Request } from 'express'
import type { Knex } from 'knex'
import { httpError } from './util'

/** null = the main shop. A person tied to a branch always works there; anyone else works where their phone is set (X-Branch). */
export async function branchOf(req: Request): Promise<{ id: number | null; pinned: boolean }> {
  const r = req as unknown as { _branch?: { id: number | null; pinned: boolean } }
  if (r._branch) return r._branch
  const asked = Number(req.headers['x-branch']) || 0
  const [m, b] = await Promise.all([
    req.db('shop_members').where({ shop_id: req.auth.shopId, user_id: req.auth.userId }).first('branch_id'),
    asked ? req.db('branches').where({ shop_id: req.auth.shopId, id: asked, active: true }).first('id') : undefined,
  ])
  return (r._branch = m?.branch_id ? { id: m.branch_id, pinned: true } : { id: b?.id ?? null, pinned: false })
}
/** Which branch a list or report covers: ?branch=main, ?branch=<id>, or everything (undefined). A tied person sees only theirs. */
export async function viewBranch(req: Request): Promise<number | null | undefined> {
  const b = await branchOf(req),
    q = req.query.branch
  if (b.pinned) return b.id
  if (!q || q === 'all') return undefined
  if (q === 'main') return null
  if (!/^\d{1,9}$/.test(String(q))) throw httpError(400, 'Branch not found')
  return Number(q)
}
export const onBranch =
  (view: number | null | undefined, col = 'branch_id') =>
  (q: Knex.QueryBuilder) => {
    if (view === null) q.whereNull(col)
    else if (view !== undefined) q.where(col, view)
  }

/** SQL for the pieces of item `i` in one branch. The main shop holds whatever the other branches do not. */
export const stockIn = (branch: number | null, any: boolean) =>
  !any
    ? 'i.stock'
    : branch
      ? `coalesce((select qty from branch_stock z where z.shop_id = i.shop_id and z.item_id = i.id and z.branch_id = ${Number(branch)}), 0)`
      : 'i.stock - coalesce((select sum(qty) from branch_stock z where z.shop_id = i.shop_id and z.item_id = i.id), 0)::int'
export const hasBranches = async (k: Knex, sid: number) => !!(await k('branches').where({ shop_id: sid }).first('id'))
/** The stock expression for where this person works now. */
export const myStock = async (req: Request) => {
  const b = await branchOf(req)
  return stockIn(b.id, await hasBranches(req.db, req.auth.shopId!))
}
