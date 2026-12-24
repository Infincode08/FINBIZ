import type { Knex } from 'knex'

// Opening a bill lists its payments; without this it reads every payment the shop ever took.
export const up = (knex: Knex) => knex.schema.alterTable('payments', t => { t.index(['shop_id', 'bill_id']) })
export const down = (knex: Knex) => knex.schema.alterTable('payments', t => { t.dropIndex(['shop_id', 'bill_id']) })
