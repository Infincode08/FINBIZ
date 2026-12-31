import { Router, type Request } from 'express'
import { z } from 'zod'
import { db, sys } from '../db'
import { config } from '../config'
import { createSession, requireAuth, revokeUserSessions } from '../auth'
import { ah, email, httpError, mobile, parse } from '../util'
import { checkPassword, hashPassword, newPasswordPair, otpCode, password, randomToken, sameHash, tokenHash } from '../security'
import { audit, ipOf, rateLimit } from '../guard'
import { mails, sendMail } from '../mail'
import { DEFAULT_RULES } from '../defaults'
import { DEFAULT_PERMISSIONS, shopAccess } from '../access'

export const auth = Router()
type Purpose = 'reset' | 'verify_email' | 'change_email' | 'invite'
const codeHash = (purpose: string, mail: string, code: string) => tokenHash(`${purpose}:${mail}:${code}`)

/** New single-use code; older unused codes of the same purpose stop working. Returns null while in resend cooldown. */
export async function issueCode(userId: number, mail: string, purpose: Purpose, minutes = config.otpMinutes, newEmail?: string) {
  const last = await db('email_codes').where({ email: mail, purpose }).orderBy('id', 'desc').first()
  if (last && Date.now() - +new Date(last.created_at) < config.otpResendSeconds * 1000) return null
  await db('email_codes').where({ email: mail, purpose }).whereNull('used_at').update({ used_at: db.fn.now() })
  const code = otpCode()
  const target = newEmail ?? mail
  await db('email_codes').insert({
    user_id: userId,
    email: mail,
    purpose,
    new_email: newEmail,
    code_hash: codeHash(purpose, target, code),
    expires_at: new Date(Date.now() + minutes * 60000),
  })
  return code
}

/** Checks a code on the server: right account, not expired, not used, limited tries. Marks it used on success. */
async function useCode(mail: string, purposes: Purpose[], code: string) {
  const row = await db('email_codes')
    .where({ email: mail })
    .whereIn('purpose', purposes)
    .whereNull('used_at')
    .where('expires_at', '>', db.fn.now())
    .orderBy('id', 'desc')
    .first()
  if (!row) throw httpError(400, 'This code is wrong or has expired. Request a new one.', 'CODE_INVALID')
  if (row.attempts >= config.otpMaxAttempts) {
    await db('email_codes').where({ id: row.id }).update({ used_at: db.fn.now() })
    throw httpError(400, 'Too many wrong tries. Request a new code.', 'CODE_LOCKED')
  }
  if (!sameHash(codeHash(row.purpose, row.new_email ?? mail, code), row.code_hash)) {
    await db('email_codes').where({ id: row.id }).increment('attempts', 1)
    throw httpError(400, `Wrong code. ${config.otpMaxAttempts - row.attempts - 1} tries left.`, 'CODE_WRONG')
  }
  await db('email_codes').where({ id: row.id }).update({ used_at: db.fn.now() })
  return row
}

async function loginPayload(userId: number, req: Request, remember: boolean) {
  const { user, member } = await sys(async k => ({
    user: await k('users').where({ id: userId }).first('id', 'name', 'email', 'mobile', 'language'),
    member: await k('shop_members as m')
      .join('shops as s', 's.id', 'm.shop_id')
      .where({ 'm.user_id': userId, 'm.active': true })
      .first('m.shop_id', 'm.role', 's.name as shop_name', 's.status as shop_status', 's.sub_expires_at', 's.grace_days'),
  }))
  const token = await createSession(userId, member?.shop_id ?? null, remember, req)
  return {
    token,
    user,
    shop: member ? { id: member.shop_id, name: member.shop_name, role: member.role, access: shopAccess(member) } : null,
  }
}

// ---------- registration ----------
const registerBody = z
  .object({
    shopName: z.string().trim().min(2, 'Enter the shop name').max(100),
    ownerName: z.string().trim().min(2, 'Enter your name').max(80),
    email,
    mobile,
    password,
    confirmPassword: z.string(),
    businessType: z.string().trim().max(40).optional(),
    city: z.string().trim().max(60).optional(),
  })
  .refine(b => b.password === b.confirmPassword, { message: 'Passwords do not match', path: ['confirmPassword'] })

auth.post(
  '/auth/register',
  ah(async (req, res) => {
    await rateLimit(`register:${ipOf(req)}`, 10, 3600)
    const b = parse(registerBody, req.body)
    const existing = await db('users').whereRaw('lower(email) = ?', [b.email]).first()
    if (existing) {
      // Same answer as a new sign-up, so the form cannot be used to find out who has an account.
      await sendMail(b.email, ...mails.alreadyRegistered()).catch(e => console.error('mail', e))
      return res.status(202).json({ next: 'verify_email', email: b.email })
    }
    const passwordHash = await hashPassword(b.password)
    const userId = await sys(async k => {
      const settings = (await k('platform_settings').where({ key: 'subscription' }).first())?.value ?? {}
      const trial = Number(settings.trialDays) > 0
      const [u] = await k('users')
        .insert({ email: b.email, mobile: b.mobile, name: b.ownerName, password_hash: passwordHash, password_changed_at: k.fn.now() })
        .returning('id')
      const [s] = await k('shops')
        .insert({
          name: b.shopName,
          owner_name: b.ownerName,
          email: b.email,
          mobile: b.mobile,
          whatsapp: b.mobile,
          business_type: b.businessType ?? 'general',
          city: b.city,
          status: trial ? 'active' : 'pending',
          sub_starts_at: trial ? k.fn.now() : null,
          sub_expires_at: trial
            ? k.raw("(date_trunc('day', now() at time zone 'Asia/Kolkata') + make_interval(days => ?)) at time zone 'Asia/Kolkata'", [
                Number(settings.trialDays) + 1,
              ])
            : null,
        })
        .returning('id')
      await k('shop_members').insert({ shop_id: s.id, user_id: u.id, role: 'owner' })
      await k('role_permissions').insert(DEFAULT_PERMISSIONS.map(p => ({ ...p, shop_id: s.id })))
      await k('automation_rules').insert(DEFAULT_RULES.map(r => ({ ...r, config: JSON.stringify(r.config), shop_id: s.id })))
      await k('subscription_events').insert({
        shop_id: s.id,
        action: trial ? 'trial_started' : 'registered',
        to_status: trial ? 'active' : 'pending',
        note: trial ? `${settings.trialDays}-day trial` : null,
      })
      await audit(k, { type: 'user', id: u.id }, 'shop.register', { shopId: s.id, ip: ipOf(req) })
      return u.id as number
    })
    const code = await issueCode(userId, b.email, 'verify_email')
    await sendMail(b.email, ...mails.verify(code!))
    res.status(202).json({ next: 'verify_email', email: b.email })
  }),
)

auth.post(
  '/auth/verify-email',
  ah(async (req, res) => {
    await rateLimit(`verify:${ipOf(req)}`, 30, 900)
    const b = parse(
      z.object({ email, code: z.string().regex(/^\d{6}$/, 'The code has 6 digits'), remember: z.boolean().default(false) }),
      req.body,
    )
    const row = await useCode(b.email, ['verify_email'], b.code)
    await db('users').where({ id: row.user_id }).update({ email_verified_at: db.fn.now() })
    if (config.testMode) {
      // test deployments skip the owner's payment approval
      await sys(async k => {
        const sids = await k('shop_members').where({ user_id: row.user_id }).pluck('shop_id')
        await k('shops')
          .whereIn('id', sids)
          .where({ status: 'pending' })
          .update({
            status: 'active',
            sub_starts_at: k.fn.now(),
            sub_expires_at: k.raw(`now() + interval '${Math.max(1, Math.floor(config.testActivateDays))} days'`),
          })
      })
    }
    res.json(await loginPayload(row.user_id, req, b.remember))
  }),
)

auth.post(
  '/auth/resend-verification',
  ah(async (req, res) => {
    await rateLimit(`resend:${ipOf(req)}`, 10, 900)
    const b = parse(z.object({ email }), req.body)
    const u = await db('users').whereRaw('lower(email) = ?', [b.email]).whereNull('email_verified_at').first()
    if (u) {
      const code = await issueCode(u.id, b.email, 'verify_email')
      if (code) await sendMail(b.email, ...mails.verify(code))
    }
    res.json({ sent: true })
  }),
)

// ---------- login ----------
auth.post(
  '/auth/login',
  ah(async (req, res) => {
    const b = parse(
      z.object({ email, password: z.string().min(1, 'Enter your password').max(128), remember: z.boolean().default(false) }),
      req.body,
    )
    await rateLimit(`login-ip:${ipOf(req)}`, 30, 900)
    await rateLimit(`login-email:${b.email}`, 10, 900)
    const u = await db('users').whereRaw('lower(email) = ?', [b.email]).first()
    if (u?.locked_until && new Date(u.locked_until) > new Date())
      throw httpError(429, 'Too many wrong passwords. Try again in 15 minutes or reset your password.', 'ACCOUNT_LOCKED')
    const ok = await checkPassword(u?.password_hash, b.password)
    if (!u || !ok) {
      if (u) {
        const fails = u.failed_logins + 1
        await db('users')
          .where({ id: u.id })
          .update(fails >= 5 ? { failed_logins: 0, locked_until: new Date(Date.now() + 15 * 60000) } : { failed_logins: fails })
      }
      throw httpError(401, 'Email or password is wrong', 'BAD_CREDENTIALS')
    }
    if (u.status !== 'active')
      throw httpError(403, 'This account is disabled. Contact your shop owner or INFINCODE support.', 'ACCOUNT_DISABLED')
    await db('users').where({ id: u.id }).update({ failed_logins: 0, locked_until: null })
    if (!u.email_verified_at) {
      const code = await issueCode(u.id, b.email, 'verify_email')
      if (code) await sendMail(b.email, ...mails.verify(code))
      throw httpError(403, 'Verify your email first. We sent you a code.', 'EMAIL_NOT_VERIFIED', { email: b.email })
    }
    const out = await loginPayload(u.id, req, b.remember)
    await sys(k => audit(k, { type: 'user', id: u.id }, 'login', { shopId: out.shop?.id, ip: ipOf(req) }))
    res.json(out)
  }),
)

auth.post(
  '/auth/logout',
  requireAuth,
  ah(async (req, res) => {
    await db('sessions').where({ id: req.auth.sessionId }).update({ revoked_at: db.fn.now() })
    res.json({ ok: true })
  }),
)
auth.post(
  '/auth/logout-all',
  requireAuth,
  ah(async (req, res) => {
    await revokeUserSessions(req.auth.userId)
    res.json({ ok: true })
  }),
)

// ---------- forgot password: email OTP → reset token → new password ----------
const GENERIC = { sent: true, message: 'If this email has an account, we sent a 6-digit code to it.' }
auth.post(
  '/auth/forgot',
  ah(async (req, res) => {
    const b = parse(z.object({ email }), req.body)
    await rateLimit(`forgot-ip:${ipOf(req)}`, 10, 900)
    await rateLimit(`forgot-email:${b.email}`, 5, 3600)
    const u = await db('users').whereRaw('lower(email) = ?', [b.email]).where({ status: 'active' }).first()
    if (u) {
      const code = await issueCode(u.id, b.email, 'reset') // null during cooldown: same reply either way
      if (code)
        await sendMail(b.email, ...mails.reset(code)).catch(e => {
          console.error('reset mail failed', e)
          throw httpError(503, 'We could not send the email right now. Try again shortly.', 'EMAIL_FAILED')
        })
    }
    res.json(GENERIC)
  }),
)

auth.post(
  '/auth/forgot/verify',
  ah(async (req, res) => {
    await rateLimit(`otp-ip:${ipOf(req)}`, 30, 900)
    const b = parse(z.object({ email, code: z.string().regex(/^\d{6}$/, 'The code has 6 digits') }), req.body)
    const row = await useCode(b.email, ['reset', 'invite'], b.code)
    const resetToken = randomToken()
    await db('email_codes')
      .where({ id: row.id })
      .update({ reset_token_hash: tokenHash(resetToken), reset_token_expires_at: new Date(Date.now() + 10 * 60000) })
    res.json({ resetToken, expiresInMinutes: 10 })
  }),
)

auth.post(
  '/auth/reset',
  ah(async (req, res) => {
    await rateLimit(`reset-ip:${ipOf(req)}`, 20, 900)
    const b = parse(newPasswordPair.and(z.object({ resetToken: z.string().min(20).max(100) })), req.body)
    const row = await db('email_codes')
      .where({ reset_token_hash: tokenHash(b.resetToken) })
      .where('reset_token_expires_at', '>', db.fn.now())
      .first()
    if (!row) throw httpError(400, 'This reset link has expired. Start again.', 'RESET_EXPIRED')
    const hash = await hashPassword(b.password)
    await db.transaction(async k => {
      await k('users')
        .where({ id: row.user_id })
        .update({
          password_hash: hash,
          password_changed_at: k.fn.now(),
          failed_logins: 0,
          locked_until: null,
          email_verified_at: k.raw('coalesce(email_verified_at, now())'),
        })
      // every outstanding code and reset token for this account dies, and every session is signed out
      await k('email_codes')
        .where({ user_id: row.user_id })
        .update({ used_at: k.raw('coalesce(used_at, now())'), reset_token_hash: null })
      await k('sessions').where({ user_id: row.user_id }).whereNull('revoked_at').update({ revoked_at: k.fn.now() })
    })
    await sys(k => audit(k, { type: 'user', id: row.user_id }, 'password.reset', { ip: ipOf(req) }))
    await sendMail(row.email, ...mails.passwordChanged()).catch(e => console.error('mail', e))
    res.json({ ok: true })
  }),
)
