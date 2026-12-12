import type { Knex } from 'knex'

// Money is stored in paise (bigint) so totals are exact.
export async function up(knex: Knex) {
  await knex.schema.createTable('suppliers', t => {
    t.increments('id')
    t.integer('shop_id').notNullable().references('shops.id').onDelete('CASCADE')
    t.string('name').notNullable(); t.string('mobile', 10); t.string('address')
    t.timestamps(true, true)
  })
  await knex.schema.createTable('items', t => {
    t.increments('id')
    t.integer('shop_id').notNullable().references('shops.id').onDelete('CASCADE')
    t.string('name').notNullable()
    t.string('category'); t.string('brand'); t.string('barcode'); t.string('hsn', 8); t.string('photo_url')
    t.string('size'); t.string('color')
    t.decimal('gst_rate', 5, 2).notNullable().defaultTo(5)
    t.bigInteger('cost_paise').notNullable().defaultTo(0)
    t.bigInteger('mrp_paise').notNullable().defaultTo(0)
    t.bigInteger('price_paise').notNullable()
    t.integer('stock').notNullable().defaultTo(0)
    t.integer('low_stock_at').notNullable().defaultTo(3)
    t.integer('supplier_id').references('suppliers.id').onDelete('SET NULL')
    t.boolean('active').notNullable().defaultTo(true)
    t.timestamps(true, true)
    t.index(['shop_id', 'name']); t.index(['shop_id', 'barcode'])
  })
  await knex.schema.createTable('customers', t => {
    t.increments('id')
    t.integer('shop_id').notNullable().references('shops.id').onDelete('CASCADE')
    t.string('name').notNullable(); t.string('mobile', 10).notNullable()
    t.date('birthday'); t.date('anniversary')
    t.integer('loyalty_points').notNullable().defaultTo(0)
    t.boolean('udhaar_reminders').notNullable().defaultTo(true)
    t.timestamps(true, true)
    t.unique(['shop_id', 'mobile'])
  })
}

export async function down(knex: Knex) {
  for (const t of ['customers', 'items', 'suppliers']) await knex.schema.dropTableIfExists(t)
}
