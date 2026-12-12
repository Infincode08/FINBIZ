import type { Knex } from 'knex'

export async function up(knex: Knex) {
  await knex.schema.createTable('offers', t => {
    t.increments('id')
    t.integer('shop_id').notNullable().references('shops.id').onDelete('CASCADE')
    t.string('name').notNullable()
    t.string('code') // coupon code, optional
    t.enu('type', ['pct', 'flat', 'bxgy', 'combo', 'loyalty']).notNullable()
    t.decimal('value', 10, 2).notNullable().defaultTo(0) // % or ₹ depending on type
    t.integer('buy_qty'); t.integer('get_qty')
    t.bigInteger('min_bill_paise').notNullable().defaultTo(0)
    t.bigInteger('max_discount_paise')
    t.enu('applies_to', ['all', 'category', 'items']).notNullable().defaultTo('all')
    t.string('category'); t.specificType('item_ids', 'integer[]')
    t.string('segment').notNullable().defaultTo('all') // all, vip, regular, inactive_60d
    t.integer('limit_per_customer')
    t.timestamp('starts_at'); t.timestamp('ends_at')
    t.boolean('active').notNullable().defaultTo(true)
    t.timestamps(true, true)
    t.unique(['shop_id', 'code'])
  })
  await knex.schema.createTable('bills', t => {
    t.increments('id')
    t.integer('shop_id').notNullable().references('shops.id').onDelete('CASCADE')
    t.string('bill_no').notNullable()
    t.integer('customer_id').references('customers.id').onDelete('SET NULL')
    t.string('customer_name'); t.string('customer_mobile', 10)
    t.enu('pay_mode', ['cash', 'upi', 'card', 'udhaar']).notNullable()
    t.enu('status', ['active', 'cancelled', 'returned']).notNullable().defaultTo('active')
    t.boolean('inter_state').notNullable().defaultTo(false)
    t.integer('token_no')
    t.integer('offer_id').references('offers.id').onDelete('SET NULL')
    for (const c of ['subtotal', 'discount', 'taxable', 'cgst', 'sgst', 'igst', 'round_off', 'total', 'cost', 'profit']) t.bigInteger(c).notNullable().defaultTo(0)
    t.integer('created_by').references('users.id').onDelete('SET NULL')
    t.string('cancel_reason'); t.timestamp('cancelled_at')
    t.timestamps(true, true)
    t.unique(['shop_id', 'bill_no']); t.index(['shop_id', 'created_at'])
  })
  await knex.schema.createTable('bill_lines', t => {
    t.increments('id')
    t.integer('bill_id').notNullable().references('bills.id').onDelete('CASCADE')
    t.integer('item_id').references('items.id').onDelete('SET NULL')
    t.string('name').notNullable(); t.string('hsn', 8)
    t.decimal('gst_rate', 5, 2).notNullable()
    t.integer('qty').notNullable()
    t.bigInteger('price_paise').notNullable(); t.bigInteger('cost_paise').notNullable()
  })
  // Customer khata: amount > 0 means the customer owes more; < 0 means they paid.
  await knex.schema.createTable('khata_entries', t => {
    t.increments('id')
    t.integer('shop_id').notNullable().references('shops.id').onDelete('CASCADE')
    t.integer('customer_id').notNullable().references('customers.id').onDelete('CASCADE')
    t.bigInteger('amount').notNullable()
    t.integer('bill_id').references('bills.id').onDelete('SET NULL')
    t.enu('mode', ['cash', 'upi', 'card', 'bill']).notNullable().defaultTo('bill')
    t.string('note')
    t.timestamps(true, true)
    t.index(['shop_id', 'customer_id'])
  })
  await knex.schema.createTable('tokens', t => {
    t.increments('id')
    t.integer('shop_id').notNullable().references('shops.id').onDelete('CASCADE')
    t.date('day').notNullable()
    t.integer('number').notNullable()
    t.string('customer_name'); t.string('customer_mobile', 10)
    t.enu('status', ['waiting', 'serving', 'done', 'skipped']).notNullable().defaultTo('waiting')
    t.boolean('notify').notNullable().defaultTo(false)
    t.string('counter').defaultTo('Counter 1')
    t.timestamp('served_at')
    t.timestamps(true, true)
    t.unique(['shop_id', 'day', 'number'])
  })
}

export async function down(knex: Knex) {
  for (const t of ['tokens', 'khata_entries', 'bill_lines', 'bills', 'offers']) await knex.schema.dropTableIfExists(t)
}
