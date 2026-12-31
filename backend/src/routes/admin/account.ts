// The signed-in admin’s own account.
import { Router } from 'express'
import { z } from 'zod'
import { db } from '../../db'
import { checkPassword, checkTotp, hashPassword, newTotpSecret, password } from '../../security'
import { ah, httpError, parse } from '../../util'
import { mfaOn } from './shared'

export const account = Router()

account.post(
  '/admin/auth/logout',
  ah(async (req, res) => {
    await db('admin_sessions')
      .where({ id: (req as unknown as { adminSession: number }).adminSession })
      .update({ revoked_at: db.fn.now() })
    res.json({ ok: true })
  }),
)
account.get(
  '/admin/me',
  ah(async (req, res) => {
    const a = await db('platform_admins').where({ id: req.admin.id }).first('id', 'email', 'name', 'totp_secret')
    res.json({ admin: { id: a.id, email: a.email, name: a.name, mfa: mfaOn(a.totp_secret) } })
  }),
)
account.post(
  '/admin/auth/password',
  ah(async (req, res) => {
    const b = parse(z.object({ currentPassword: z.string().min(1), password }), req.body)
    const a = await db('platform_admins').where({ id: req.admin.id }).first()
    if (!(await checkPassword(a.password_hash, b.currentPassword))) throw httpError(400, 'Current password is wrong')
    await db('platform_admins')
      .where({ id: a.id })
      .update({ password_hash: await hashPassword(b.password) })
    await db('admin_sessions')
      .where({ admin_id: a.id })
      .whereNot({ id: (req as unknown as { adminSession: number }).adminSession })
      .update({ revoked_at: db.fn.now() })
    res.json({ ok: true })
  }),
)
// MFA: start returns a secret to add to an authenticator app; confirm with a code to switch it on.
account.post(
  '/admin/auth/mfa/start',
  ah(async (req, res) => {
    const secret = newTotpSecret()
    const n = await db('platform_admins')
      .where({ id: req.admin.id })
      .whereRaw("coalesce(totp_secret, 'pending:') like 'pending:%'")
      .update({ totp_secret: 'pending:' + secret })
    if (!n) throw httpError(409, 'Two-step sign in is already on', 'MFA_ON')
    res.json({ secret, otpauth: `otpauth://totp/INFINCODE:${encodeURIComponent(req.admin.email)}?secret=${secret}&issuer=INFINCODE` })
  }),
)
account.post(
  '/admin/auth/mfa/confirm',
  ah(async (req, res) => {
    const { code } = parse(z.object({ code: z.string().regex(/^\d{6}$/) }), req.body)
    const a = await db('platform_admins').where({ id: req.admin.id }).first('totp_secret')
    const secret = a?.totp_secret?.startsWith('pending:') ? a.totp_secret.slice(8) : null
    if (!secret || !checkTotp(secret, code)) throw httpError(400, 'Code is wrong. Try the newest code.')
    await db('platform_admins').where({ id: req.admin.id }).update({ totp_secret: secret })
    res.json({ ok: true })
  }),
)
