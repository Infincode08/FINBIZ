import type { Knex } from 'knex'

export async function up(knex: Knex) {
  await knex.schema.createTable('purchases', t => {
    t.increments('id')
    t.integer('shop_id').notNullable().references('shops.id').onDelete('CASCADE')
    t.integer('supplier_id').references('suppliers.id').onDelete('SET NULL')
    t.enu('status', ['draft', 'ordered', 'received']).notNullable().defaultTo('received') // draft = auto purchase order
    t.string('supplier_bill_no'); t.date('bill_date')
    t.bigInteger('total').notNullable().defaultTo(0)
    t.bigInteger('paid').notNullable().defaultTo(0)
    t.string('photo_url')
    t.timestamps(true, true)
  })
  await knex.schema.createTable('purchase_lines', t => {
    t.increments('id')
    t.integer('purchase_id').notNullable().references('purchases.id').onDelete('CASCADE')
    t.integer('item_id').references('items.id').onDelete('SET NULL')
    t.string('name').notNullable()
    t.integer('qty').notNullable()
    t.bigInteger('cost_paise').notNullable()
  })
  await knex.schema.createTable('expenses', t => {
    t.increments('id')
    t.integer('shop_id').notNullable().references('shops.id').onDelete('CASCADE')
    t.string('category').notNullable() // rent, salary, electricity, transport, tea_snacks, other
    t.string('title').notNullable()
    t.bigInteger('amount').notNullable()
    t.enu('mode', ['cash', 'upi', 'card']).notNullable().defaultTo('cash')
    t.date('spent_on').notNullable()
    t.string('receipt_url')
    t.integer('recurring_id')
    t.timestamps(true, true)
    t.index(['shop_id', 'spent_on'])
  })
  await knex.schema.createTable('recurring_expenses', t => {
    t.increments('id')
    t.integer('shop_id').notNullable().references('shops.id').onDelete('CASCADE')
    t.string('category').notNullable(); t.string('title').notNullable()
    t.bigInteger('amount').notNullable()
    t.integer('day_of_month').notNullable()
    t.boolean('active').notNullable().defaultTo(true)
  })
  await knex.schema.createTable('expense_budgets', t => {
    t.increments('id')
    t.integer('shop_id').notNullable().references('shops.id').onDelete('CASCADE')
    t.string('category').notNullable()
    t.bigInteger('monthly_limit').notNullable()
    t.unique(['shop_id', 'category'])
  })
  await knex.schema.createTable('attendance', t => {
    t.increments('id')
    t.integer('shop_id').notNullable().references('shops.id').onDelete('CASCADE')
    t.integer('user_id').notNullable().references('users.id').onDelete('CASCADE')
    t.date('day').notNullable()
    t.enu('status', ['present', 'absent', 'half_day']).notNullable()
    t.unique(['shop_id', 'user_id', 'day'])
  })
  // Automation centre: one row per rule per shop; the log shows what ran.
  await knex.schema.createTable('automation_rules', t => {
    t.increments('id')
    t.integer('shop_id').notNullable().references('shops.id').onDelete('CASCADE')
    t.string('key').notNullable() // low_stock, reorder_draft, udhaar_reminder, daily_pnl, monthly_ca, birthday, win_back, backup
    t.boolean('enabled').notNullable().defaultTo(true)
    t.string('schedule').notNullable() // human-readable cron-like: "daily 09:00", "weekly mon 10:00"
    t.jsonb('config').notNullable().defaultTo('{}')
    t.unique(['shop_id', 'key'])
  })
  await knex.schema.createTable('automation_log', t => {
    t.increments('id')
    t.integer('shop_id').notNullable().references('shops.id').onDelete('CASCADE')
    t.string('rule_key').notNullable(); t.string('summary').notNullable()
    t.timestamps(true, true)
  })
}

export async function down(knex: Knex) {
  for (const t of ['automation_log', 'automation_rules', 'attendance', 'expense_budgets', 'recurring_expenses', 'expenses', 'purchase_lines', 'purchases']) await knex.schema.dropTableIfExists(t)
}
