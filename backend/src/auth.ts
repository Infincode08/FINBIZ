import crypto from 'node:crypto'
import jwt from 'jsonwebtoken'
import type { NextFunction, Request, Response } from 'express'
import { db } from './db'

const SECRET = process.env.JWT_SECRET ?? (process.env.NODE_ENV === 'production' ? '' : 'dev-only-secret')
if (!SECRET) throw new Error('JWT_SECRET must be set in production')

export type Auth = { userId: number; shopId?: number; role?: 'owner' | 'manager' | 'cashier' }
declare global { namespace Express { interface Request { auth: Auth } } }

const hash = (s: string) => crypto.createHash('sha256').update(s).digest('hex')
export const sign = (a: Auth) => jwt.sign(a, SECRET, { expiresIn: '30d' })

/** Creates a 6-digit OTP for the mobile. Returns the code only so the caller can SMS it (or show it in dev). */
export async function createOtp(mobile: string) {
  const recent = await db('otp_codes').where({ mobile }).where('created_at', '>', db.raw("now() - interval '10 minutes'")).count<{ count: number }[]>('id as count')
  if (Number(recent[0].count) >= 5) throw httpError(429, 'Too many OTP requests. Try again in 10 minutes.')
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0')
  await db('otp_codes').insert({ mobile, code_hash: hash(code), expires_at: db.raw("now() + interval '5 minutes'") })
  return code
}

export async function verifyOtp(mobile: string, code: string) {
  const row = await db('otp_codes').where({ mobile }).whereNull('used_at').where('expires_at', '>', db.fn.now()).orderBy('id', 'desc').first()
  if (!row || row.attempts >= 5) throw httpError(401, 'OTP expired. Please request a new one.')
  if (row.code_hash !== hash(code)) { await db('otp_codes').where({ id: row.id }).increment('attempts', 1); throw httpError(401, 'Wrong OTP') }
  await db('otp_codes').where({ id: row.id }).update({ used_at: db.fn.now() })
  let user = await db('users').where({ mobile }).first()
  if (!user) [user] = await db('users').insert({ mobile }).returning('*')
  const member = await db('shop_members').where({ user_id: user.id, active: true }).orderBy('id').first()
  return { user, auth: { userId: user.id, shopId: member?.shop_id, role: member?.role } as Auth }
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const token = req.headers.authorization?.replace(/^Bearer /, '')
  try { req.auth = jwt.verify(token ?? '', SECRET) as Auth; next() }
  catch { res.status(401).json({ error: 'Please log in again' }) }
}

/** Needs a shop (after setup). Optional roles limit who may call it. */
export const requireShop = (...roles: Auth['role'][]) => (req: Request, res: Response, next: NextFunction) => {
  if (!req.auth.shopId) return res.status(403).json({ error: 'Set up your shop first' })
  if (roles.length && !roles.includes(req.auth.role)) return res.status(403).json({ error: 'You do not have permission for this' })
  next()
}

export const httpError = (status: number, message: string) => Object.assign(new Error(message), { status })
