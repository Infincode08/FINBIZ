import 'dotenv/config'
import type { Knex } from 'knex'

// Migrations run as the database owner (MIGRATION_DATABASE_URL); the API itself connects with DATABASE_URL as a
// restricted role so Row Level Security applies to it. Locally both may point at the same server.
const config: Knex.Config = {
  client: 'pg',
  connection:
    process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/business_manager',
  migrations: { directory: './db/migrations', extension: 'ts' },
  seeds: { directory: './db/seeds', extension: 'ts' },
}
export default config
