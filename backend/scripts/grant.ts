// Re-applies least-privilege grants to the API database role after migrations: npm run db:grant
import knexLib from 'knex'
import 'dotenv/config'
import { grantApp } from '../db/migrations/20261212_006_row_level_security'

const role = process.env.APP_DB_ROLE ?? 'infincode_app'
const k = knexLib({ client: 'pg', connection: process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL })
await grantApp(k, role)
console.log('Grants applied to', role)
await k.destroy()
