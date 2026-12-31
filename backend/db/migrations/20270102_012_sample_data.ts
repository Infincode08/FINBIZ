import type { Knex } from 'knex'

/** Set while a shop holds sample data: which backup it goes back to, and the settings that were filled in for it. */
export async function up(knex: Knex) {
  await knex.schema.alterTable('shops', t => { t.jsonb('sample') })
}
export async function down(knex: Knex) {
  await knex.schema.alterTable('shops', t => { t.dropColumn('sample') })
}
