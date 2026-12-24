import type { Request } from 'express'
import type { Permission } from './access'
import { httpError } from './util'

/** Shop owner can do everything; other roles follow the shop's Permissions screen. Cached per request. */
export async function can(req: Request, permission: Permission) {
  if (req.auth.role === 'owner') return true
  const cache = ((req as unknown as { _perm?: Map<string, boolean> })._perm ??= new Map())
  if (!cache.has(permission)) {
    const row = await req.db('role_permissions').where({ shop_id: req.auth.shopId, role: req.auth.role, permission }).first()
    cache.set(permission, !!row?.allowed)
  }
  return cache.get(permission)!
}
/** Cost and profit are only for roles with see_profit: every answer that carries a bill or its totals goes through here. */
export async function hideProfit<T extends object>(req: Request, row: T): Promise<T> {
  return (await can(req, 'see_profit')) ? row : { ...row, cost: undefined, profit: undefined }
}
export async function must(req: Request, permission: Permission) {
  if (!(await can(req, permission))) throw httpError(403, 'You do not have permission for this', 'FORBIDDEN', { permission })
}
