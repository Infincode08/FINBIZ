import type { Knex } from 'knex'

// Every business table carries shop_id: one database serves many shops (SaaS), each sees only its own rows.
export async function up(knex: Knex) {
  await knex.schema.createTable('shops', t => {
    t.increments('id')
    t.string('name').notNullable()
    t.string('business_type').defaultTo('clothing')
    t.string('city'); t.string('address'); t.string('mobile', 15); t.string('logo_url')
    t.string('gstin', 15)
    t.enu('gst_mode', ['none', 'regular', 'composition']).notNullable().defaultTo('none')
    t.boolean('prices_include_gst').notNullable().defaultTo(true)
    t.string('bill_prefix').notNullable().defaultTo('B/')
    t.integer('next_bill_seq').notNullable().defaultTo(1)
    t.string('bill_footer').defaultTo('Thank you, visit again!')
    t.bigInteger('opening_cash').notNullable().defaultTo(0)
    t.string('language', 5).notNullable().defaultTo('en')
    t.enu('plan', ['free', 'basic', 'pro']).notNullable().defaultTo('free')
    t.timestamp('plan_ends_at')
    t.timestamps(true, true)
  })
  await knex.schema.createTable('users', t => {
    t.increments('id')
    t.string('mobile', 10).notNullable().unique()
    t.string('name')
    t.timestamps(true, true)
  })
  await knex.schema.createTable('shop_members', t => {
    t.increments('id')
    t.integer('shop_id').notNullable().references('shops.id').onDelete('CASCADE')
    t.integer('user_id').notNullable().references('users.id').onDelete('CASCADE')
    t.enu('role', ['owner', 'manager', 'cashier']).notNullable().defaultTo('cashier')
    t.decimal('commission_pct', 5, 2).notNullable().defaultTo(0)
    t.boolean('active').notNullable().defaultTo(true)
    t.timestamps(true, true)
    t.unique(['shop_id', 'user_id'])
  })
  // What each role may do, per shop (Permissions screen).
  await knex.schema.createTable('role_permissions', t => {
    t.increments('id')
    t.integer('shop_id').notNullable().references('shops.id').onDelete('CASCADE')
    t.enu('role', ['manager', 'cashier']).notNullable()
    t.string('permission').notNullable() // e.g. discount_above_10, cancel_bill, see_profit, edit_stock
    t.boolean('allowed').notNullable().defaultTo(false)
    t.unique(['shop_id', 'role', 'permission'])
  })
  await knex.schema.createTable('otp_codes', t => {
    t.increments('id')
    t.string('mobile', 10).notNullable().index()
    t.string('code_hash').notNullable()
    t.integer('attempts').notNullable().defaultTo(0)
    t.timestamp('expires_at').notNullable()
    t.timestamp('used_at')
    t.timestamps(true, true)
  })
}

export async function down(knex: Knex) {
  for (const t of ['otp_codes', 'role_permissions', 'shop_members', 'users', 'shops']) await knex.schema.dropTableIfExists(t)
}
