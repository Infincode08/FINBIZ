import type { Knex } from 'knex'
import { tenant } from './20261231_009_attendance.ts'

// Records the accounts need and the app did not keep: branches, part returns, purchase GST and returns, supplier payments
// with dates, what each stock change was worth, and last year's figures typed in by the owner.
// A null branch_id means the main shop, so shops without branches never notice any of this.
const shopRef = (_: Knex, t: Knex.CreateTableBuilder) => t.integer('shop_id').notNullable().references('shops.id').onDelete('CASCADE')
const who = (knex: Knex, t: Knex.CreateTableBuilder) => { t.integer('created_by').references('users.id').onDelete('SET NULL'); t.timestamp('created_at').notNullable().defaultTo(knex.fn.now()) }
const tax = (t: Knex.CreateTableBuilder) => { for (const c of ['taxable', 'cgst', 'sgst', 'igst', 'total']) t.bigInteger(c).notNullable().defaultTo(0) }

/** What is known about the past: receipts from their own lines, payments as one row per order on the order's date, stock at the
 * cost on the bill or order. Also run after an older backup is restored. */
export async function fillPast(knex: Knex, shopId?: number) {
  const mine = (t: string) => (shopId ? `and ${t}.shop_id = ${Number(shopId)}` : '')
  await knex.raw(`update purchase_receipts r set received_on = (r.created_at at time zone s.timezone)::date, total = x.total, taxable = x.total
    from shops s, (select r2.id, coalesce(sum((j->>'qty')::bigint * coalesce((j->>'costPaise')::bigint, l.cost_paise)), 0) as total from purchase_receipts r2
      cross join lateral jsonb_array_elements(r2.lines) j left join purchase_lines l on l.id = (j->>'lineId')::int group by r2.id) x where s.id = r.shop_id and x.id = r.id ${mine('r')}`)
  await knex.raw(`update purchases p set received_total = coalesce((select sum(l.received_qty * l.cost_paise) from purchase_lines l where l.purchase_id = p.id), 0) where status in ('received','partial') ${mine('p')}`)
  await knex.raw(`insert into supplier_payments (shop_id, supplier_id, purchase_id, amount, mode, paid_on, note, created_at)
    select shop_id, supplier_id, id, paid, 'other', coalesce(bill_date, created_at::date), 'Paid before payment dates were kept', created_at from purchases p where paid > 0 ${mine('p')}`)
  await knex.raw(`update stock_movements m set value = m.change * coalesce(case
      when m.ref_type = 'bill' then (select max(l.cost_paise) from bill_lines l where l.bill_id = m.ref_id and l.item_id = m.item_id)
      when m.ref_type = 'purchase' then (select max(l.cost_paise) from purchase_lines l where l.purchase_id = m.ref_id and l.item_id = m.item_id) end, i.cost_paise)
    from items i where i.id = m.item_id ${mine('m')}`)
}

export async function up(knex: Knex) {
  await knex.schema.createTable('branches', t => {
    t.increments('id'); shopRef(knex, t)
    t.string('name', 60).notNullable(); t.string('address', 300); t.boolean('active').notNullable().defaultTo(true)
    t.timestamp('created_at').notNullable().defaultTo(knex.fn.now())
  })
  await knex.raw('create unique index branches_name on branches (shop_id, lower(name))')
  // Stock of each branch other than the main shop. The main shop holds items.stock less these.
  await knex.schema.createTable('branch_stock', t => {
    t.increments('id'); shopRef(knex, t)
    t.integer('branch_id').notNullable().references('branches.id'); t.integer('item_id').notNullable().references('items.id').onDelete('CASCADE')
    t.integer('qty').notNullable().defaultTo(0)
    t.unique(['shop_id', 'item_id', 'branch_id'])
  })
  for (const table of ['bills', 'expenses', 'employees', 'purchases', 'stock_movements', 'purchase_receipts']) await knex.schema.alterTable(table, t => { t.integer('branch_id').references('branches.id') })
  await knex.schema.alterTable('shop_members', t => { t.integer('branch_id').references('branches.id').onDelete('SET NULL') }) // set = works only there
  await knex.schema.alterTable('shops', t => {
    t.string('main_branch', 60); t.integer('next_note_seq').notNullable().defaultTo(1)
    t.boolean('ai_share').notNullable().defaultTo(false) // totals may be sent to an outside AI
    t.jsonb('analysis').notNullable().defaultTo('{}') // the owner's own limits for slow products
  })

  // ---------- part returns ----------
  await knex.schema.alterTable('bills', t => { t.bigInteger('returned').notNullable().defaultTo(0) })
  await knex.schema.alterTable('bill_lines', t => { t.integer('returned_qty').notNullable().defaultTo(0) })
  await knex.schema.createTable('bill_returns', t => {
    t.increments('id'); shopRef(knex, t)
    t.integer('bill_id').notNullable().references('bills.id').onDelete('CASCADE'); t.integer('customer_id').references('customers.id').onDelete('SET NULL')
    t.string('note_no').notNullable(); t.string('reason', 200); t.integer('branch_id').references('branches.id')
    tax(t); t.bigInteger('round_off').notNullable().defaultTo(0); t.bigInteger('cost').notNullable().defaultTo(0)
    t.bigInteger('off_udhaar').notNullable().defaultTo(0); t.bigInteger('refund').notNullable().defaultTo(0); t.string('mode')
    who(knex, t)
    t.unique(['shop_id', 'note_no']); t.index(['shop_id', 'bill_id']); t.index(['shop_id', 'created_at'])
  })
  await knex.schema.createTable('bill_return_lines', t => {
    t.increments('id'); shopRef(knex, t)
    t.integer('return_id').notNullable().references('bill_returns.id').onDelete('CASCADE'); t.integer('bill_line_id').notNullable().references('bill_lines.id').onDelete('CASCADE')
    t.integer('item_id').references('items.id').onDelete('SET NULL'); t.string('name').notNullable(); t.string('hsn', 8); t.decimal('gst_rate', 5, 2).notNullable().defaultTo(0)
    t.integer('qty').notNullable(); t.bigInteger('taxable_paise').notNullable(); t.bigInteger('tax_paise').notNullable(); t.bigInteger('cost_paise').notNullable()
    t.boolean('restocked').notNullable().defaultTo(true)
    t.index(['shop_id', 'return_id'])
  })

  // ---------- purchases: GST, returns, payments ----------
  await knex.schema.alterTable('purchases', t => {
    t.string('gst_type').notNullable().defaultTo('none') // none | included (cost contains GST) | extra (GST comes on top)
    t.boolean('inter_state').notNullable().defaultTo(false)
    t.bigInteger('received_total').notNullable().defaultTo(0); t.bigInteger('returned').notNullable().defaultTo(0)
  })
  await knex.schema.alterTable('purchase_lines', t => { t.decimal('gst_rate', 5, 2).notNullable().defaultTo(0); t.integer('returned_qty').notNullable().defaultTo(0) })
  await knex.schema.alterTable('purchase_receipts', t => { t.date('received_on').notNullable().defaultTo(knex.raw('current_date')); for (const c of ['taxable', 'cgst', 'sgst', 'igst', 'total']) t.bigInteger(c).notNullable().defaultTo(0); t.boolean('itc').notNullable().defaultTo(false) })
  await knex.schema.createTable('purchase_returns', t => {
    t.increments('id'); shopRef(knex, t)
    t.integer('purchase_id').notNullable().references('purchases.id').onDelete('CASCADE'); t.integer('supplier_id').references('suppliers.id').onDelete('SET NULL')
    t.date('day').notNullable(); t.string('note', 200); t.jsonb('lines').notNullable(); tax(t); t.boolean('itc').notNullable().defaultTo(false)
    t.integer('branch_id').references('branches.id'); who(knex, t)
    t.index(['shop_id', 'purchase_id'])
  })
  await knex.schema.createTable('supplier_payments', t => {
    t.increments('id'); shopRef(knex, t)
    t.integer('supplier_id').references('suppliers.id').onDelete('SET NULL'); t.integer('purchase_id').references('purchases.id').onDelete('CASCADE') // no order = paid in advance
    t.bigInteger('amount').notNullable() // negative = the supplier gave money back
    t.string('mode').notNullable().defaultTo('cash'); t.date('paid_on').notNullable(); t.string('reference', 60); t.string('note', 200); t.integer('branch_id').references('branches.id')
    who(knex, t)
    t.index(['shop_id', 'supplier_id']); t.index(['shop_id', 'paid_on'])
  })

  // ---------- what each stock change was worth at cost ----------
  await knex.schema.alterTable('stock_movements', t => { t.bigInteger('value').notNullable().defaultTo(0); t.date('day') }) // day: when the goods moved, if that was not the day it was entered
  await fillPast(knex)
  await knex.raw('create index stock_movements_ref on stock_movements (shop_id, ref_type, ref_id)')
  await knex.raw('create index stock_movements_day on stock_movements (shop_id, created_at)')

  await knex.schema.alterTable('expense_categories', t => { t.string('kind').notNullable().defaultTo('operating') }) // direct | operating | interest | tax
  await knex.schema.createTable('monthly_history', t => {
    t.increments('id'); shopRef(knex, t); t.string('month', 7).notNullable(); t.bigInteger('sales').notNullable().defaultTo(0); t.bigInteger('expenses').notNullable().defaultTo(0)
    t.unique(['shop_id', 'month'])
  })
  for (const t of ['branches', 'branch_stock', 'bill_returns', 'bill_return_lines', 'purchase_returns', 'supplier_payments', 'monthly_history']) await tenant(knex, t)
}

export async function down(knex: Knex) {
  for (const t of ['monthly_history', 'supplier_payments', 'purchase_returns', 'bill_return_lines', 'bill_returns', 'branch_stock']) await knex.schema.dropTable(t)
  await knex.schema.alterTable('expense_categories', t => { t.dropColumn('kind') })
  await knex.raw('drop index stock_movements_ref'); await knex.raw('drop index stock_movements_day')
  await knex.schema.alterTable('stock_movements', t => { t.dropColumns('value', 'day', 'branch_id') })
  await knex.schema.alterTable('purchase_receipts', t => { t.dropColumns('received_on', 'taxable', 'cgst', 'sgst', 'igst', 'total', 'itc', 'branch_id') })
  await knex.schema.alterTable('purchase_lines', t => { t.dropColumns('gst_rate', 'returned_qty') })
  await knex.schema.alterTable('purchases', t => { t.dropColumns('gst_type', 'inter_state', 'received_total', 'returned', 'branch_id') })
  await knex.schema.alterTable('bill_lines', t => { t.dropColumn('returned_qty') })
  await knex.schema.alterTable('bills', t => { t.dropColumns('returned', 'branch_id') })
  await knex.schema.alterTable('shops', t => { t.dropColumns('main_branch', 'next_note_seq', 'ai_share', 'analysis') })
  for (const table of ['expenses', 'employees', 'shop_members']) await knex.schema.alterTable(table, t => { t.dropColumn('branch_id') })
  await knex.schema.dropTable('branches')
}
