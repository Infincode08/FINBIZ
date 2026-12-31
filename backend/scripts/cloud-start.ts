// One-command start for a hosted deployment (Render, Railway, Fly...). The host gives ONE database URL (the owner).
// This script: runs migrations as the owner, creates the restricted role the API must use (so Row Level Security applies),
// then starts the API connected as that role. Safe to run on every boot.
import knexLib from 'knex'
import { createHash } from 'node:crypto'

const ownerUrl = process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL
if (!ownerUrl) throw new Error('DATABASE_URL is not set')
const role = process.env.APP_DB_ROLE ?? 'infincode_app'
// The role password is derived from SECRET_KEY, so no second secret has to be configured.
const pw =
  process.env.APP_DB_PASSWORD ??
  createHash('sha256')
    .update('app-role:' + (process.env.SECRET_KEY ?? ''))
    .digest('hex')
    .slice(0, 32)

const { default: knexfile } = await import('../knexfile')
const owner = knexLib({ ...knexfile, connection: ownerUrl })
await owner.migrate.latest()
await owner.raw(`do $$ begin
  if not exists (select 1 from pg_roles where rolname = '${role}') then create role ${role} login nosuperuser nobypassrls; end if; end $$`)
const u = new URL(ownerUrl)
u.password = pw
// Supabase's pooler addresses a user as "<role>.<project-ref>"; keep the suffix when the owner login has one.
const suffix = decodeURIComponent(u.username).split('.').slice(1).join('.')
u.username = suffix ? `${role}.${suffix}` : role
// Set the password only when it does not already work: every ALTER gives it a new salt, and Supabase's pooler keeps
// the old one for a while, so resetting it on each boot made the API's first connections fail and crash the server.
const probe = knexLib({ ...knexfile, connection: u.toString(), pool: { min: 0, max: 1 } })
const works = await probe.raw('select 1').then(
  () => true,
  () => false,
)
await probe.destroy()
if (!works) await owner.raw(`alter role ${role} with login password '${pw}'`)
const dbName = (await owner.raw('select current_database() as n')).rows[0].n
await owner.raw(`grant connect on database "${dbName}" to ${role}`)
const { grantApp } = await import('../db/migrations/20261212_006_row_level_security')
await grantApp(owner, role)
await owner.destroy()

process.env.DATABASE_URL = u.toString()
process.env.NODE_ENV ??= 'production'
await import('../src/server')
