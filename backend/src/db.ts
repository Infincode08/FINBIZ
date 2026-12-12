import knexLib, { type Knex } from 'knex'
import pg from 'pg'
import { config } from './config'

// Postgres returns bigint/numeric as strings; our paise values fit safely in JS numbers.
pg.types.setTypeParser(20, v => Number(v))
pg.types.setTypeParser(1700, v => Number(v))
pg.types.setTypeParser(1082, v => v) // date columns stay 'YYYY-MM-DD' (no timezone shift)

/** Pool for the API. Connects as the restricted app role, so Row Level Security applies to every query. */
export const db = knexLib({ client: 'pg', connection: config.databaseUrl, pool: { min: 0, max: config.dbPoolMax } })

/** Runs fn in a transaction scoped to one shop: RLS hides every other shop's rows. */
export async function inShop<T>(shopId: number, fn: (trx: Knex.Transaction) => Promise<T>): Promise<T> {
  return db.transaction(async trx => {
    await trx.raw("select set_config('app.shop_id', ?, true)", [String(shopId)])
    return fn(trx)
  })
}

/** Platform-wide access for the owner portal, auth and background jobs only. Never call this from a shop route. */
export async function sys<T>(fn: (trx: Knex.Transaction) => Promise<T>): Promise<T> {
  return db.transaction(async trx => {
    await trx.raw("select set_config('app.bypass_rls', 'on', true)")
    return fn(trx)
  })
}

/** Refuses to run the API as a superuser or a role that bypasses RLS (that would switch tenant isolation off). */
export async function checkDbRole() {
  const { rows } = await db.raw('select current_user as name, rolsuper, rolbypassrls from pg_roles where rolname = current_user')
  const r = rows[0]
  if (r.rolsuper || r.rolbypassrls) {
    const msg = `Database role "${r.name}" bypasses Row Level Security. Set DATABASE_URL to the restricted app role (see docs/DEPLOYMENT.md).`
    if (process.env.NODE_ENV === 'production') throw new Error(msg)
    console.warn('WARNING: ' + msg)
  }
}
