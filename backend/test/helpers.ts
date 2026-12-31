import knexLib from 'knex'
import request from 'supertest'
import { vi } from 'vitest'
import { randomUUID } from 'node:crypto'
import { app } from '../src/app'
import { db } from '../src/db'
import knexfile from '../knexfile'
import { grantApp } from '../db/migrations/20261212_006_row_level_security'
import { hashPassword } from '../src/security'

export const api = () => request(app)
export const PW = 'Sup3rSecret!'

/** Fresh schema, all migrations, app-role grants. Runs as the migration (owner) role. */
export async function resetDb() {
  const owner = knexLib({ ...knexfile, connection: process.env.MIGRATION_DATABASE_URL })
  await owner.raw('drop schema public cascade')
  await owner.raw('create schema public')
  await owner.raw('grant usage on schema public to public')
  await owner.migrate.latest()
  await grantApp(owner, 'infincode_app')
  await owner.destroy()
}
export const closeDb = () => db.destroy()
export const lastMail = async (to: string) =>
  (await db('email_outbox').where({ to }).orderBy('id', 'desc').first())?.body as string | undefined
/** For mails sent after the response (team invites, email change): waits until one has arrived. */
export const waitMail = (to: string) =>
  vi.waitFor(
    async () => {
      const m = await lastMail(to)
      if (!m) throw new Error(`no mail to ${to}`)
      return m
    },
    { timeout: 5000 },
  )
export const codeFrom = (body?: string) => body?.match(/\b(\d{6})\b/)?.[1] as string

export type Shop = { token: string; email: string; shopId: number; userId: number }
let n = 0
/** Registers a shop through the real API, verifies the email with the mailed code, and logs in. */
export async function clearLimits() {
  const o = knexLib({ ...knexfile, connection: process.env.MIGRATION_DATABASE_URL })
  await o('rate_limits').del()
  await o.destroy()
}
export async function newShop(opts: { activateDays?: number; name?: string; pending?: boolean } = {}): Promise<Shop> {
  await clearLimits() // every test IP is 127.0.0.1; limits are tested explicitly where they matter
  const i = ++n,
    email = `owner${i}-${randomUUID().slice(0, 6)}@example.com`
  await api()
    .post('/api/auth/register')
    .send({
      shopName: opts.name ?? `Shop ${i}`,
      ownerName: `Owner ${i}`,
      email,
      mobile: `98${String(10000000 + i).slice(-8)}`,
      password: PW,
      confirmPassword: PW,
    })
    .expect(202)
  const v = await api()
    .post('/api/auth/verify-email')
    .send({ email, code: codeFrom(await lastMail(email)) })
    .expect(200)
  const shopId = v.body.shop.id as number
  if (!opts.pending) {
    // activate through the owner's own mechanism: direct SQL stands in for an approved payment in tests that are not about payments
    const o = knexLib({ ...knexfile, connection: process.env.MIGRATION_DATABASE_URL })
    await o('shops')
      .where({ id: shopId })
      .update({
        modules: JSON.stringify({ team: true }),
        status: 'active',
        sub_starts_at: o.fn.now(),
        sub_expires_at: o.raw(`now() + interval '${opts.activateDays ?? 30} days'`),
      })
    await o.destroy()
  }
  return { token: v.body.token, email, shopId, userId: v.body.user.id }
}
export const auth = (t: string) => ({ Authorization: `Bearer ${t}` })

export async function newAdmin(email = 'boss@infincode.test', pw = PW) {
  await db.raw("select set_config('app.bypass_rls','on',false)")
  await db('platform_admins')
    .insert({ email, name: 'Boss', password_hash: await hashPassword(pw) })
    .onConflict(db.raw('(lower(email))'))
    .ignore()
  const r = await api().post('/api/admin/auth/login').send({ email, password: pw }).expect(200)
  return r.body.token as string
}
export async function setExpiry(shopId: number, sql: string) {
  const o = knexLib({ ...knexfile, connection: process.env.MIGRATION_DATABASE_URL })
  await o('shops')
    .where({ id: shopId })
    .update({ sub_expires_at: o.raw(sql) })
  await o.destroy()
}
