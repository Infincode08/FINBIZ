// Signing in to the owner panel; the only route here that needs no login.
import { Router } from 'express'
import { z } from 'zod'
import { config } from '../../config'
import { db, sys } from '../../db'
import { audit, ipOf, rateLimit } from '../../guard'
import { checkPassword, checkTotp, randomToken, tokenHash } from '../../security'
import { ah, email, httpError, parse } from '../../util'
import { mfaOn } from './shared'

export const login = Router()

login.post(
  '/admin/auth/login',
  ah(async (req, res) => {
    const b = parse(
      z.object({
        email,
        password: z.string().min(1).max(128),
        totp: z
          .string()
          .regex(/^\d{6}$/)
          .optional(),
      }),
      req.body,
    )
    await rateLimit(`admin-ip:${ipOf(req)}`, 20, 900)
    await rateLimit(`admin-email:${b.email}`, 8, 900)
    const a = await db('platform_admins').whereRaw('lower(email) = ?', [b.email]).where({ status: 'active' }).first()
    if (a?.locked_until && new Date(a.locked_until) > new Date())
      throw httpError(429, 'Too many attempts. Try again in 15 minutes.', 'ACCOUNT_LOCKED')
    const ok = await checkPassword(a?.password_hash, b.password)
    if (!a || !ok) {
      if (a)
        await db('platform_admins')
          .where({ id: a.id })
          .update(
            a.failed_logins + 1 >= 5
              ? { failed_logins: 0, locked_until: new Date(Date.now() + 15 * 60000) }
              : { failed_logins: a.failed_logins + 1 },
          )
      throw httpError(401, 'Email or password is wrong', 'BAD_CREDENTIALS')
    }
    if (mfaOn(a.totp_secret)) {
      if (!b.totp) throw httpError(401, 'Enter your 6-digit authenticator code', 'MFA_REQUIRED')
      if (!checkTotp(a.totp_secret, b.totp)) throw httpError(401, 'Authenticator code is wrong', 'MFA_WRONG')
    }
    const token = randomToken()
    await db('admin_sessions').insert({
      admin_id: a.id,
      token_hash: tokenHash(token),
      ip: ipOf(req),
      user_agent: String(req.headers['user-agent'] ?? '').slice(0, 300),
      expires_at: new Date(Date.now() + config.adminSessionHours * 3600000),
    })
    await db('platform_admins').where({ id: a.id }).update({ failed_logins: 0, locked_until: null, last_login_at: db.fn.now() })
    await sys(k => audit(k, { type: 'admin', id: a.id }, 'admin.login', { ip: ipOf(req) }))
    res.json({ token, admin: { id: a.id, email: a.email, name: a.name, mfa: mfaOn(a.totp_secret) } })
  }),
)
