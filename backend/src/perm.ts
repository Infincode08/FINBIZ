import type { Request } from 'express'
import { db } from './db'
import type { PERMISSIONS } from './defaults'

/** Owner can do everything; managers and cashiers follow the shop's Permissions screen. */
export async function can(req: Request, permission: (typeof PERMISSIONS)[number]) {
  if (req.auth.role === 'owner') return true
  const row = await db('role_permissions').where({ shop_id: req.auth.shopId, role: req.auth.role, permission }).first()
  return !!row?.allowed
}
export async function must(req: Request, permission: (typeof PERMISSIONS)[number]) {
  if (!(await can(req, permission))) throw Object.assign(new Error('You do not have permission for this'), { status: 403 })
}
