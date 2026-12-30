import type { Knex } from 'knex'

/** Row-level security for a new shop table: the same rule as in 006. */
export const tenant = async (knex: Knex, table: string) => {
  const own = "current_setting('app.bypass_rls', true) = 'on' or shop_id = nullif(current_setting('app.shop_id', true), '')::int"
  await knex.raw(`alter table ${table} enable row level security`)
  await knex.raw(`create policy tenant_isolation on ${table} using (${own}) with check (${own})`)
}

// Attendance for the whole shop: in and out times, who marked it, weekly off, holidays, paid leaves and a reminder.
export async function up(knex: Knex) {
  await knex.schema.alterTable('attendance', t => {
    t.string('in_time', 5); t.string('out_time', 5) // HH:MM in the shop's time
    t.integer('marked_by').references('users.id').onDelete('SET NULL')
    t.timestamp('updated_at').notNullable().defaultTo(knex.fn.now())
    t.index(['shop_id', 'day'])
  })
  await knex.schema.alterTable('shops', t => {
    t.smallint('weekly_off') // 0 = Sunday … 6 = Saturday, null = open every day
    t.smallint('paid_leaves').notNullable().defaultTo(0) // per employee per month
  })
  await knex.schema.createTable('holidays', t => {
    t.increments('id')
    t.integer('shop_id').notNullable().references('shops.id').onDelete('CASCADE')
    t.date('day').notNullable(); t.string('name', 60).notNullable()
    t.unique(['shop_id', 'day'])
  })
  await tenant(knex, 'holidays')
  await knex.raw(`insert into automation_rules (shop_id, key, schedule, enabled, config) select id, 'attendance', 'daily 11:00', true, '{"hour":11}' from shops on conflict do nothing`)
}
export async function down(knex: Knex) {
  await knex('automation_rules').where({ key: 'attendance' }).del()
  await knex.schema.dropTable('holidays')
  await knex.schema.alterTable('shops', t => { t.dropColumns('weekly_off', 'paid_leaves') })
  await knex.schema.alterTable('attendance', t => { t.dropIndex(['shop_id', 'day']); t.dropColumns('in_time', 'out_time', 'marked_by', 'updated_at') })
}
