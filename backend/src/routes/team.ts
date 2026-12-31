import { Router } from 'express'
import { z } from 'zod'
import { PERMISSIONS } from '../access'
import { roles } from '../auth'
import { audit } from '../guard'
import { mails, sendMail } from '../mail'
import { config } from '../config'
import { sys } from '../db'
import { otpCode, tokenHash } from '../security'
import { email, h, httpError, id, parse } from '../util'

// App logins for people who work in the shop (manager / cashier / staff). Only the shop owner manages them.
export const team = Router()

/** Team logins come with plans above ₹1,000 (3 and 12 months today). The latest approved payment decides; `modules.team: true`
 * set by INFINCODE turns it on without one. */
export const TEAM_MIN_PAISE = 100000
export async function teamOn(k: import('knex').Knex, shopId: number, modules?: Record<string, boolean> | null) {
  if (modules?.team === true) return true
  const p = await k('payment_requests')
    .where({ shop_id: shopId, status: 'approved' })
    .orderBy('reviewed_at', 'desc')
    .first('approved_amount_paise')
  return Number(p?.approved_amount_paise ?? 0) >= TEAM_MIN_PAISE
}
async function needTeamPlan(req: import('express').Request) {
  const s = await req.db('shops').where({ id: req.auth.shopId }).first('modules')
  if (!(await teamOn(req.db, req.auth.shopId!, s?.modules)))
    throw httpError(403, 'Team and permissions come with a plan above ₹1,000. Upgrade in Subscription.', 'PLAN_REQUIRED')
}

team.get(
  '/team',
  roles(),
  h(async (req, res) => {
    await needTeamPlan(req)
    res.json({
      members: await req
        .db('shop_members as m')
        .join('users as u', 'u.id', 'm.user_id')
        .where('m.shop_id', req.auth.shopId)
        .select('u.id', 'u.name', 'u.email', 'u.mobile', 'u.status', 'm.role', 'm.active', 'm.branch_id')
        .orderByRaw("case m.role when 'owner' then 0 when 'manager' then 1 else 2 end"),
    })
  }),
)

team.post(
  '/team',
  roles(),
  h(async (req, res) => {
    await needTeamPlan(req)
    const b = parse(z.object({ name: z.string().trim().min(1).max(80), email, role: z.enum(['manager', 'cashier', 'staff']) }), req.body)
    const exists = await sys(k => k('users').whereRaw('lower(email) = ?', [b.email]).first('id'))
    if (exists) throw httpError(409, 'This email already has an account. Use a different email for this person.', 'EMAIL_TAKEN')
    const code = otpCode()
    const u = await sys(async k => {
      const [u] = await k('users').insert({ email: b.email, name: b.name, email_verified_at: k.fn.now() }).returning('id')
      await k('shop_members').insert({ shop_id: req.auth.shopId, user_id: u.id, role: b.role })
      await k('email_codes').insert({
        user_id: u.id,
        email: b.email,
        purpose: 'invite',
        code_hash: tokenHash(`invite:${b.email}:${code}`),
        expires_at: new Date(Date.now() + 48 * 3600000),
      })
      return u
    })
    await audit(req.db, { type: 'user', id: req.auth.userId }, 'team.invite', {
      shopId: req.auth.shopId,
      targetType: 'user',
      targetId: u.id,
      meta: { role: b.role },
    })
    req.after.push(() => sendMail(b.email, ...mails.invite(code, req.auth.shopName ?? 'your shop')))
    res.status(201).json({ userId: u.id, invited: true, expiresInHours: 48, setupAt: config.shopAppUrl })
  }),
)

team.put(
  '/team/:id',
  roles(),
  h(async (req, res) => {
    await needTeamPlan(req)
    const b = parse(
        z.object({
          role: z.enum(['manager', 'cashier', 'staff']).optional(),
          active: z.boolean().optional(),
          branchId: z.number().int().positive().nullable().optional(),
        }),
        req.body,
      ),
      uid = id(req)
    if (uid === req.auth.userId) throw httpError(400, 'You cannot change your own access')
    const { branchId, ...rest } = b
    if (branchId && !(await req.db('branches').where({ shop_id: req.auth.shopId, id: branchId, active: true }).first('id')))
      throw httpError(400, 'Branch not found')
    const [m] = await req
      .db('shop_members')
      .where({ shop_id: req.auth.shopId, user_id: uid })
      .whereNot({ role: 'owner' })
      .update({ ...rest, ...(branchId !== undefined && { branch_id: branchId }) })
      .returning('*')
    if (!m) throw httpError(404, 'Team member not found', 'NOT_FOUND')
    if (b.active === false) await sys(k => k('sessions').where({ user_id: uid }).whereNull('revoked_at').update({ revoked_at: k.fn.now() })) // locked out at once
    await audit(req.db, { type: 'user', id: req.auth.userId }, 'team.update', {
      shopId: req.auth.shopId,
      targetType: 'user',
      targetId: uid,
      meta: b,
    })
    res.json({ member: m })
  }),
)

team.put(
  '/permissions',
  roles(),
  h(async (req, res) => {
    await needTeamPlan(req)
    const { permissions } = parse(
      z.object({
        permissions: z
          .array(z.object({ role: z.enum(['manager', 'cashier', 'staff']), permission: z.enum(PERMISSIONS), allowed: z.boolean() }))
          .max(100),
      }),
      req.body,
    )
    for (const p of permissions)
      await req
        .db('role_permissions')
        .insert({ ...p, shop_id: req.auth.shopId })
        .onConflict(['shop_id', 'role', 'permission'])
        .merge()
    await audit(req.db, { type: 'user', id: req.auth.userId }, 'permissions.update', {
      shopId: req.auth.shopId,
      meta: { count: permissions.length },
    })
    res.json({ ok: true })
  }),
)
