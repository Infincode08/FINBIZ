// Usage: npm run admin:create -- owner@example.com 'StrongPassword1' "Your Name"
// Creates (or resets the password of) a platform owner login for the separate admin portal.
import knexLib from 'knex'
import { hashPassword, password } from '../src/security'
import 'dotenv/config'

const [email, pw, name] = process.argv.slice(2)
if (!email || !pw) {
  console.error("Usage: npm run admin:create -- <email> '<password>' [name]")
  process.exit(1)
}
const ok = password.safeParse(pw)
if (!ok.success) {
  console.error(ok.error.issues[0].message)
  process.exit(1)
}
const k = knexLib({ client: 'pg', connection: process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL })
const hash = await hashPassword(pw)
const row = await k('platform_admins').whereRaw('lower(email) = ?', [email.toLowerCase()]).first()
if (row)
  await k('platform_admins').where({ id: row.id }).update({ password_hash: hash, failed_logins: 0, locked_until: null, status: 'active' })
else await k('platform_admins').insert({ email: email.toLowerCase(), name: name ?? 'Owner', password_hash: hash })
console.log(row ? 'Password reset for' : 'Created owner login for', email)
await k.destroy()
