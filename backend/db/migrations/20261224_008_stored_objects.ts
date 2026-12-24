import type { Knex } from 'knex'

// Files for STORAGE_DRIVER=db: hosts without a lasting disk (Render free) lose local files on every restart.
export const up = async (knex: Knex) => {
  await knex.schema.createTable('stored_objects', t => { t.string('key', 300).primary(); t.binary('body').notNullable(); t.timestamp('created_at').notNullable().defaultTo(knex.fn.now()) })
}
export const down = (knex: Knex) => knex.schema.dropTable('stored_objects')
