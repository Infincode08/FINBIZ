import type { NextFunction, Request, Response } from 'express'
import { db } from './db'
import { config } from './config'
import { randomToken, tokenHash } from './security'
import { moduleOf, moduleOn, shopAccess, WRITE_ALWAYS, type Access } from './access'
import { ipOf } from './guard'

export type Role = 'owner' | 'manager' | 'cashier' | 'staff'
export type Auth = {
  userId: number
  sessionId: number
  shopId?: number
  role?: Role
  email: string
  name: string | null
  language: string
  shopName?: string
  timezone: string
  access: Access
  modules: Record<string, boolean>
}
declare global {
  namespace Express {
    interface Request {
      auth: Auth
    }
  }
}

/** Opaque, revocable session token: only its keyed hash is stored. */
export async function createSession(userId: number, shopId: number | null, remember: boolean, req: Request) {
  const token = randomToken()
  const ms = remember ? config.rememberDays * 86400000 : config.sessionHours * 3600000
  await db('sessions').insert({
    user_id: userId,
    shop_id: shopId,
    token_hash: tokenHash(token),
    remember,
    ip: ipOf(req),
    user_agent: String(req.headers['user-agent'] ?? '').slice(0, 300),
    expires_at: new Date(Date.now() + ms),
  })
  return token
}
export const revokeUserSessions = (userId: number, exceptSessionId?: number) =>
  db('sessions')
    .where({ user_id: userId })
    .whereNull('revoked_at')
    .modify(q => {
      if (exceptSessionId) q.whereNot('id', exceptSessionId)
    })
    .update({ revoked_at: db.fn.now() })

const bearer = (req: Request) => req.headers.authorization?.match(/^Bearer ([\w-]{20,100})$/)?.[1]

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  try {
    const token = bearer(req)
    const s = token && (await db.raw('select * from app_session(?)', [tokenHash(token)])).rows[0]
    if (!s || s.user_status !== 'active' || (s.shop_id && !s.member_active))
      return res.status(401).json({ error: 'Please log in again', code: 'SESSION_INVALID' })
    req.auth = {
      userId: s.user_id,
      sessionId: Number(s.session_id),
      shopId: s.shop_id ?? undefined,
      role: s.role ?? undefined,
      email: s.user_email,
      name: s.user_name,
      language: s.language,
      shopName: s.shop_name,
      timezone: s.timezone ?? 'Asia/Kolkata',
      modules: s.modules ?? {},
      access: s.shop_id ? shopAccess(s) : { level: 'blocked', reason: 'no_subscription', expiresAt: null, daysLeft: null },
    }
    // A kept sign-in slides: it ends only after rememberDays without opening the app.
    if (Date.now() - +new Date(s.last_seen_at) > 10 * 60000)
      db('sessions')
        .where({ id: s.session_id })
        .update({
          last_seen_at: db.fn.now(),
          expires_at: db.raw('case when remember then now() + make_interval(days => ?) else expires_at end', [config.rememberDays]),
        })
        .catch(() => {})
    next()
  } catch (e) {
    next(e)
  }
}

/**
 * Enforced on every shop API call, on the server: needs a shop, the module switched on by the platform owner,
 * and a live subscription for any write. Expired or suspended shops keep read-only access to their history.
 */
export function requireShop(req: Request, res: Response, next: NextFunction) {
  const a = req.auth,
    path = req.path
  if (!a.shopId) return res.status(403).json({ error: 'Your account is not linked to a shop', code: 'NO_SHOP' })
  if (WRITE_ALWAYS.test(path)) return next()
  if (a.access.level === 'blocked')
    return res
      .status(403)
      .json({ error: 'This shop has been deactivated. Contact INFINCODE support.', code: 'SHOP_BLOCKED', access: a.access })
  const m = moduleOf(path)
  if (m && !moduleOn(a.modules, m))
    return res.status(403).json({ error: 'This feature is not enabled for your shop', code: 'MODULE_DISABLED', module: m })
  if (req.method !== 'GET' && req.method !== 'HEAD' && a.access.level !== 'full') {
    const msg =
      a.access.reason === 'pending_approval'
        ? 'Your shop is waiting for approval. You can renew from the Subscription page.'
        : a.access.reason === 'suspended'
          ? 'Your shop is suspended. You can still view and export your records.'
          : 'Your subscription has ended. Renew to create bills and make changes; your records stay readable.'
    return res.status(402).json({ error: msg, code: 'READ_ONLY', access: a.access })
  }
  next()
}

/** Shop owner or an explicit role list. */
export const roles =
  (...allowed: Role[]) =>
  (req: Request, res: Response, next: NextFunction) =>
    req.auth.role === 'owner' || allowed.includes(req.auth.role!)
      ? next()
      : res.status(403).json({ error: 'You do not have permission for this', code: 'FORBIDDEN' })
