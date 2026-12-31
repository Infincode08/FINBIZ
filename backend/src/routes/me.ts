import { Router } from 'express'
import { z } from 'zod'
import { PERMISSIONS, MODULES, moduleOn } from '../access'
import { can } from '../perm'
import { checkPassword, hashPassword, newPasswordPair } from '../security'
import { audit, ipOf, rateLimit } from '../guard'
import { mails, sendMail } from '../mail'
import { issueCode } from './auth'
import { email, h, httpError, id, mobile, parse } from '../util'
import { db } from '../db'
import { TEAM_MIN_PAISE, teamOn } from './team'
import { config } from '../config'
import { sameHash, tokenHash } from '../security'

export const me = Router()

// Everything the app needs after login: who I am, my shop, what I may do, and the subscription state.
me.get(
  '/me',
  h(async (req, res) => {
    const [user, shop] = await Promise.all([
      req.db('users').where({ id: req.auth.userId }).first('id', 'name', 'email', 'mobile', 'language', 'email_verified_at'),
      req.db('shops').where({ id: req.auth.shopId }).first(),
    ])
    const permissions = Object.fromEntries(await Promise.all(PERMISSIONS.map(async p => [p, await can(req, p)])))
    const modules = Object.fromEntries(MODULES.map(m => [m, moduleOn(shop.modules, m)]))
    const team = { on: await teamOn(req.db, req.auth.shopId!, shop.modules), minPaise: TEAM_MIN_PAISE }
    res.json({ user, role: req.auth.role, shop, permissions, modules, team, access: req.auth.access })
  }),
)

me.put(
  '/me',
  h(async (req, res) => {
    const b = parse(z.object({ name: z.string().trim().min(1).max(80), mobile, language: z.enum(['en', 'hi']) }).partial(), req.body)
    const [u] = await req
      .db('users')
      .where({ id: req.auth.userId })
      .update({ name: b.name, mobile: b.mobile, language: b.language, updated_at: req.db.fn.now() })
      .returning(['id', 'name', 'email', 'mobile', 'language'])
    res.json({ user: u })
  }),
)

me.post(
  '/me/password',
  h(async (req, res) => {
    await rateLimit(`pwchange:${req.auth.userId}`, 10, 900)
    const b = parse(newPasswordPair.and(z.object({ currentPassword: z.string().min(1) })), req.body)
    const u = await req.db('users').where({ id: req.auth.userId }).first()
    if (!(await checkPassword(u.password_hash, b.currentPassword))) throw httpError(400, 'Current password is wrong', 'BAD_CREDENTIALS')
    await req
      .db('users')
      .where({ id: u.id })
      .update({ password_hash: await hashPassword(b.password), password_changed_at: req.db.fn.now() })
    await req
      .db('sessions')
      .where({ user_id: u.id })
      .whereNot({ id: req.auth.sessionId })
      .whereNull('revoked_at')
      .update({ revoked_at: req.db.fn.now() })
    await audit(req.db, { type: 'user', id: u.id }, 'password.change', { shopId: req.auth.shopId, ip: ipOf(req) })
    req.after.push(() => sendMail(u.email, ...mails.passwordChanged()))
    res.json({ ok: true, otherSessionsSignedOut: true })
  }),
)

// Email change: confirm the password, then prove the new address with a code sent to it.
me.post(
  '/me/email',
  h(async (req, res) => {
    await rateLimit(`emailchange:${req.auth.userId}`, 5, 3600)
    const b = parse(z.object({ newEmail: email, password: z.string().min(1) }), req.body)
    const u = await req.db('users').where({ id: req.auth.userId }).first()
    if (!(await checkPassword(u.password_hash, b.password))) throw httpError(400, 'Password is wrong', 'BAD_CREDENTIALS')
    if (await req.db('users').whereRaw('lower(email) = ?', [b.newEmail]).first())
      throw httpError(409, 'This email is already used by another account', 'EMAIL_TAKEN')
    const code = await issueCode(u.id, u.email.toLowerCase(), 'change_email', config.otpMinutes, b.newEmail)
    if (!code) throw httpError(429, `Wait ${config.otpResendSeconds} seconds before asking for another code`, 'RESEND_COOLDOWN')
    req.after.push(() => sendMail(b.newEmail, ...mails.changeEmail(code)))
    res.json({ sent: true })
  }),
)
me.post(
  '/me/email/verify',
  h(async (req, res) => {
    const b = parse(z.object({ code: z.string().regex(/^\d{6}$/) }), req.body)
    const row = await db('email_codes')
      .where({ user_id: req.auth.userId, purpose: 'change_email' })
      .whereNull('used_at')
      .where('expires_at', '>', db.fn.now())
      .orderBy('id', 'desc')
      .first()
    if (!row || row.attempts >= config.otpMaxAttempts) throw httpError(400, 'This code is wrong or has expired', 'CODE_INVALID')
    if (!sameHash(tokenHash(`change_email:${row.new_email}:${b.code}`), row.code_hash)) {
      await db('email_codes').where({ id: row.id }).increment('attempts', 1)
      throw httpError(400, 'Wrong code', 'CODE_WRONG')
    }
    await db('email_codes').where({ id: row.id }).update({ used_at: db.fn.now() })
    await req.db('users').where({ id: req.auth.userId }).update({ email: row.new_email, email_verified_at: req.db.fn.now() })
    await audit(req.db, { type: 'user', id: req.auth.userId }, 'email.change', {
      shopId: req.auth.shopId,
      meta: { from: row.email, to: row.new_email },
    })
    res.json({ ok: true, email: row.new_email })
  }),
)

me.get(
  '/me/sessions',
  h(async (req, res) => {
    const rows = await req
      .db('sessions')
      .where({ user_id: req.auth.userId })
      .whereNull('revoked_at')
      .where('expires_at', '>', req.db.fn.now())
      .orderBy('last_seen_at', 'desc')
      .select('id', 'created_at', 'last_seen_at', 'expires_at', 'ip', 'user_agent')
    res.json({ sessions: rows.map(s => ({ ...s, current: Number(s.id) === req.auth.sessionId })) })
  }),
)
me.delete(
  '/me/sessions/:id',
  h(async (req, res) => {
    await req
      .db('sessions')
      .where({ user_id: req.auth.userId, id: id(req) })
      .update({ revoked_at: req.db.fn.now() })
    res.json({ ok: true })
  }),
)
