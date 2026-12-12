import 'dotenv/config'
import type { Knex } from 'knex'

const config: Knex.Config = {
  client: 'pg',
  connection: process.env.DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/business_manager',
  migrations: { directory: './db/migrations', extension: 'ts' },
  seeds: { directory: './db/seeds', extension: 'ts' },
}
export default config
