import type { Knex } from 'knex'

// INFINCODE SaaS layer: email/password accounts, sessions, platform owner, subscriptions, manual payments,
// audit, notifications, files, backups, and the business modules the spec needs. 006 turns on Row Level Security.
export async function up(knex: Knex) {
  // ---------- accounts ----------
  await knex.raw('alter table users drop constraint if exists users_mobile_unique')
  await knex.raw('alter table users alter column mobile drop not null')
  await knex.schema.alterTable('users', t => {
    t.string('email', 254)
    t.string('password_hash')
    t.timestamp('email_verified_at')
    t.string('status').notNullable().defaultTo('active') // active | disabled
    t.integer('failed_logins').notNullable().defaultTo(0)
    t.timestamp('locked_until')
    t.timestamp('password_changed_at')
    t.string('language', 5).notNullable().defaultTo('en')
  })
  await knex.raw('create unique index users_email_lower_uq on users (lower(email))')

  await knex.schema.createTable('sessions', t => {
    t.bigIncrements('id')
    t.integer('user_id').notNullable().references('users.id').onDelete('CASCADE')
    t.integer('shop_id').references('shops.id').onDelete('CASCADE')
    t.string('token_hash', 64).notNullable().unique()
    t.boolean('remember').notNullable().defaultTo(false)
    t.string('ip', 64); t.string('user_agent', 300)
    t.timestamp('created_at').notNullable().defaultTo(knex.fn.now())
    t.timestamp('last_seen_at').notNullable().defaultTo(knex.fn.now())
    t.timestamp('expires_at').notNullable()
    t.timestamp('revoked_at')
    t.index(['user_id'])
  })
  // One-time email codes: password reset, email verification, email change, staff invite.
  await knex.schema.createTable('email_codes', t => {
    t.bigIncrements('id')
    t.integer('user_id').references('users.id').onDelete('CASCADE')
    t.string('email', 254).notNullable()
    t.string('purpose').notNullable() // reset | verify_email | change_email | invite
    t.string('code_hash', 64).notNullable()
    t.integer('attempts').notNullable().defaultTo(0)
    t.string('new_email', 254)
    t.string('reset_token_hash', 64) // issued only after the OTP is verified
    t.timestamp('reset_token_expires_at')
    t.timestamp('expires_at').notNullable()
    t.timestamp('used_at')
    t.timestamp('created_at').notNullable().defaultTo(knex.fn.now())
    t.index(['email', 'purpose'])
  })
  // Development/test mail sink, used only when no SMTP server is configured and NODE_ENV is not production.
  await knex.schema.createTable('email_outbox', t => {
    t.bigIncrements('id')
    t.string('to', 254).notNullable(); t.string('subject').notNullable(); t.text('body').notNullable()
    t.timestamp('created_at').notNullable().defaultTo(knex.fn.now())
  })
  await knex.schema.createTable('rate_limits', t => {
    t.string('key', 200).notNullable()
    t.timestamp('window_start').notNullable()
    t.integer('count').notNullable().defaultTo(0)
    t.primary(['key', 'window_start'])
  })

  // ---------- platform owner (INFINCODE) ----------
  await knex.schema.createTable('platform_admins', t => {
    t.increments('id')
    t.string('email', 254).notNullable()
    t.string('name')
    t.string('password_hash').notNullable()
    t.string('totp_secret') // set = MFA required
    t.string('status').notNullable().defaultTo('active')
    t.integer('failed_logins').notNullable().defaultTo(0)
    t.timestamp('locked_until'); t.timestamp('last_login_at')
    t.timestamps(true, true)
  })
  await knex.raw('create unique index platform_admins_email_uq on platform_admins (lower(email))')
  await knex.schema.createTable('admin_sessions', t => {
    t.bigIncrements('id')
    t.integer('admin_id').notNullable().references('platform_admins.id').onDelete('CASCADE')
    t.string('token_hash', 64).notNullable().unique()
    t.string('ip', 64); t.string('user_agent', 300)
    t.timestamp('created_at').notNullable().defaultTo(knex.fn.now())
    t.timestamp('last_seen_at').notNullable().defaultTo(knex.fn.now())
    t.timestamp('expires_at').notNullable()
    t.timestamp('revoked_at')
  })
  await knex.schema.createTable('platform_settings', t => {
    t.string('key').primary()
    t.jsonb('value').notNullable()
    t.integer('updated_by').references('platform_admins.id').onDelete('SET NULL')
    t.timestamp('updated_at').notNullable().defaultTo(knex.fn.now())
  })
  await knex.schema.createTable('plans', t => {
    t.increments('id')
    t.string('code').notNullable().unique()
    t.string('name').notNullable()
    t.integer('duration_days').notNullable()
    t.bigInteger('price_paise').notNullable()
    t.boolean('active').notNullable().defaultTo(true)
    t.integer('sort').notNullable().defaultTo(0)
  })
  // Starting prices; the owner edits them in the admin portal.
  await knex('plans').insert([
    { code: 'monthly', name: '1 month', duration_days: 30, price_paise: 49900, sort: 1 },
    { code: 'quarterly', name: '3 months', duration_days: 90, price_paise: 139900, sort: 2 },
    { code: 'yearly', name: '12 months', duration_days: 365, price_paise: 499900, sort: 3 },
  ])
  await knex('platform_settings').insert([
    { key: 'payment', value: JSON.stringify({ upiId: '', payeeName: 'INFINCODE', qrFileId: null, instructions: '' }) },
    { key: 'subscription', value: JSON.stringify({ trialDays: 0 }) },
    { key: 'support', value: JSON.stringify({ email: '', phone: '', whatsapp: '' }) },
  ])

  // ---------- shops: status, subscription, modules, profile ----------
  await knex.schema.alterTable('shops', t => {
    t.string('status').notNullable().defaultTo('pending') // pending | active | suspended | deactivated | rejected
    t.timestamp('sub_starts_at'); t.timestamp('sub_expires_at') // exclusive end instant
    t.integer('grace_days').notNullable().defaultTo(0)
    t.jsonb('modules').notNullable().defaultTo('{}') // module -> false disables it; missing = enabled
    t.string('owner_name'); t.string('email', 254); t.string('whatsapp', 15)
    t.string('state_code', 2)
    t.string('timezone').notNullable().defaultTo('Asia/Kolkata')
    t.text('invoice_terms')
    t.string('invoice_size').notNullable().defaultTo('a4') // a4 | 80mm | 58mm
    t.boolean('allow_negative_stock').notNullable().defaultTo(false)
    t.text('status_reason')
  })
  await knex.schema.alterTable('shops', t => { t.dropColumn('plan_ends_at') })

  await knex.schema.createTable('subscription_events', t => {
    t.bigIncrements('id')
    t.integer('shop_id').notNullable().references('shops.id').onDelete('CASCADE')
    t.string('action').notNullable()
    t.string('from_status'); t.string('to_status')
    t.timestamp('from_expires_at'); t.timestamp('to_expires_at')
    t.integer('days'); t.text('note')
    t.integer('admin_id').references('platform_admins.id').onDelete('SET NULL')
    t.bigInteger('payment_request_id')
    t.timestamp('created_at').notNullable().defaultTo(knex.fn.now())
    t.index(['shop_id', 'created_at'])
  })
  await knex.schema.createTable('files', t => {
    t.uuid('id').primary()
    t.integer('shop_id').references('shops.id').onDelete('CASCADE') // null = platform file (payment QR)
    t.string('kind').notNullable() // payment_proof | receipt | logo | item_photo | platform_qr
    t.string('storage_key').notNullable()
    t.string('mime').notNullable(); t.integer('size').notNullable()
    t.integer('created_by_user').references('users.id').onDelete('SET NULL')
    t.timestamp('created_at').notNullable().defaultTo(knex.fn.now())
  })
  await knex.schema.createTable('payment_sessions', t => {
    t.bigIncrements('id')
    t.integer('shop_id').notNullable().references('shops.id').onDelete('CASCADE')
    t.string('token_hash', 64).notNullable().unique()
    t.integer('plan_id').references('plans.id')
    t.bigInteger('amount_paise').notNullable(); t.integer('duration_days').notNullable()
    t.integer('created_by').references('users.id').onDelete('SET NULL')
    t.timestamp('expires_at').notNullable(); t.timestamp('used_at'); t.timestamp('revoked_at')
    t.timestamp('created_at').notNullable().defaultTo(knex.fn.now())
  })
  await knex.schema.createTable('payment_requests', t => {
    t.bigIncrements('id')
    t.integer('shop_id').notNullable().references('shops.id').onDelete('CASCADE')
    t.bigInteger('session_id').references('payment_sessions.id').onDelete('SET NULL')
    t.integer('plan_id').references('plans.id')
    t.bigInteger('amount_paise').notNullable(); t.integer('duration_days').notNullable()
    t.string('utr', 40).notNullable()
    t.uuid('screenshot_file_id').references('files.id').onDelete('SET NULL')
    t.string('status').notNullable().defaultTo('pending') // pending | approved | rejected
    t.text('shop_note'); t.text('admin_note')
    t.bigInteger('approved_amount_paise'); t.integer('approved_days')
    t.integer('reviewed_by').references('platform_admins.id').onDelete('SET NULL')
    t.timestamp('reviewed_at')
    t.timestamp('created_at').notNullable().defaultTo(knex.fn.now())
    t.index(['status', 'created_at']); t.index(['shop_id'])
  })
  // The same UTR cannot be pending or approved twice (a rejected one may be resubmitted).
  await knex.raw("create unique index payment_requests_utr_uq on payment_requests (upper(utr)) where status <> 'rejected'")

  await knex.schema.createTable('audit_logs', t => {
    t.bigIncrements('id')
    t.string('actor_type').notNullable() // admin | user | system | payer
    t.integer('actor_id')
    t.integer('shop_id').references('shops.id').onDelete('SET NULL')
    t.string('action').notNullable()
    t.string('target_type'); t.string('target_id')
    t.jsonb('meta').notNullable().defaultTo('{}')
    t.string('ip', 64)
    t.timestamp('created_at').notNullable().defaultTo(knex.fn.now())
    t.index(['shop_id', 'created_at']); t.index(['created_at'])
  })

  // ---------- members, permissions ----------
  await knex.raw("alter table shop_members drop constraint if exists shop_members_role_check")
  await knex.raw("alter table shop_members add constraint shop_members_role_check check (role in ('owner','manager','cashier','staff'))")
  await knex.raw("alter table role_permissions drop constraint if exists role_permissions_role_check")
  await knex.raw("alter table role_permissions add constraint role_permissions_role_check check (role in ('manager','cashier','staff'))")
  await knex.schema.alterTable('shop_members', t => { t.jsonb('notification_prefs').notNullable().defaultTo('{}') })
  // One login belongs to one shop: no tenant ambiguity for an account.
  await knex.raw('create unique index shop_members_one_shop on shop_members (user_id) where active')

  // ---------- inventory ----------
  await knex.schema.alterTable('items', t => {
    t.string('sku', 64); t.string('product_code', 64); t.text('description')
    t.string('qr_code', 32) // public product reference printed in QR labels
  })
  await knex.raw("update items set qr_code = 'P' || upper(substr(md5(random()::text || id::text), 1, 11)) where qr_code is null")
  await knex.raw('alter table items alter column qr_code set not null')
  await knex.raw('create unique index items_qr_code_uq on items (qr_code)')
  await knex.raw('create unique index items_sku_uq on items (shop_id, lower(sku)) where active and sku is not null')
  await knex.raw('create unique index items_barcode_uq on items (shop_id, barcode) where active and barcode is not null')
  await knex.raw('create unique index items_code_uq on items (shop_id, lower(product_code)) where active and product_code is not null')
  await knex.schema.createTable('stock_movements', t => {
    t.bigIncrements('id')
    t.integer('shop_id').notNullable().references('shops.id').onDelete('CASCADE')
    t.integer('item_id').notNullable().references('items.id').onDelete('CASCADE')
    t.integer('change').notNullable()
    t.integer('stock_after').notNullable()
    t.string('reason').notNullable() // initial | import | sale | sale_cancel | purchase | adjust
    t.string('ref_type'); t.bigInteger('ref_id')
    t.string('note')
    t.integer('created_by').references('users.id').onDelete('SET NULL')
    t.timestamp('created_at').notNullable().defaultTo(knex.fn.now())
    t.index(['shop_id', 'item_id', 'created_at'])
  })

  // ---------- billing ----------
  await knex.schema.alterTable('bills', t => {
    t.uuid('idempotency_key')
    t.string('customer_whatsapp', 10)
    t.bigInteger('amount_paid').notNullable().defaultTo(0)
    t.string('payment_status').notNullable().defaultTo('paid') // paid | partial | unpaid
    t.date('due_date')
    t.text('notes')
    t.unique(['shop_id', 'idempotency_key'])
  })
  await knex.raw("update bills set amount_paid = case when pay_mode = 'udhaar' then 0 else total end, payment_status = case when pay_mode = 'udhaar' then 'unpaid' else 'paid' end")
  await knex.schema.alterTable('bill_lines', t => {
    t.integer('shop_id').references('shops.id').onDelete('CASCADE')
    t.bigInteger('discount_paise').notNullable().defaultTo(0) // line discount on price × qty
    t.bigInteger('taxable_paise').notNullable().defaultTo(0) // value after ALL discounts, before GST: the line's real revenue
  })
  await knex.raw('update bill_lines l set shop_id = b.shop_id from bills b where b.id = l.bill_id')
  await knex.raw('update bill_lines set taxable_paise = price_paise * qty - discount_paise')
  await knex.raw('alter table bill_lines alter column shop_id set not null')
  await knex.raw('create index bill_lines_shop_bill on bill_lines (shop_id, bill_id)')
  await knex.raw('create index bill_lines_item on bill_lines (item_id)')
  await knex.schema.createTable('payments', t => {
    t.bigIncrements('id')
    t.integer('shop_id').notNullable().references('shops.id').onDelete('CASCADE')
    t.integer('customer_id').references('customers.id').onDelete('SET NULL')
    t.integer('bill_id').references('bills.id').onDelete('SET NULL')
    t.bigInteger('amount').notNullable() // negative = refund
    t.string('mode').notNullable() // cash | upi | card | bank | other
    t.string('kind').notNullable() // bill (paid at billing) | khata (paid later) | refund
    t.string('reference'); t.string('note')
    t.integer('created_by').references('users.id').onDelete('SET NULL')
    t.timestamp('received_at').notNullable().defaultTo(knex.fn.now())
    t.index(['shop_id', 'received_at'])
  })
  await knex.raw("insert into payments (shop_id, customer_id, bill_id, amount, mode, kind, received_at) select shop_id, customer_id, id, total, pay_mode, 'bill', created_at from bills where pay_mode <> 'udhaar' and status = 'active'")
  await knex.schema.alterTable('khata_entries', t => {
    t.date('due_date')
    t.bigInteger('payment_id').references('payments.id').onDelete('SET NULL')
  })
  await knex.raw("alter table khata_entries drop constraint if exists khata_entries_mode_check")
  await knex.raw("alter table bills drop constraint if exists bills_pay_mode_check")
  await knex.raw("alter table bills add constraint bills_pay_mode_check check (pay_mode in ('cash','upi','card','bank','udhaar','other'))")
  await knex.schema.createTable('bill_drafts', t => {
    t.uuid('id').primary()
    t.integer('shop_id').notNullable().references('shops.id').onDelete('CASCADE')
    t.integer('user_id').notNullable().references('users.id').onDelete('CASCADE')
    t.string('label')
    t.jsonb('data').notNullable()
    t.timestamps(true, true)
    t.index(['shop_id', 'user_id'])
  })
  await knex.schema.alterTable('customers', t => {
    t.string('whatsapp', 10); t.string('email', 254); t.string('address')
    t.boolean('whatsapp_opt_in').notNullable().defaultTo(false)
  })
  await knex.schema.alterTable('offers', t => { t.integer('usage_limit'); t.text('description') })
  await knex.raw('create index bills_offer on bills (offer_id) where offer_id is not null')
  await knex.raw('create index bills_customer on bills (customer_id)')

  // ---------- expenses: shop-defined categories ----------
  await knex.schema.createTable('expense_categories', t => {
    t.increments('id')
    t.integer('shop_id').notNullable().references('shops.id').onDelete('CASCADE')
    t.string('name', 60).notNullable()
    t.timestamp('created_at').notNullable().defaultTo(knex.fn.now())
  })
  await knex.raw('create unique index expense_categories_uq on expense_categories (shop_id, lower(name))')
  await knex.raw("alter table expenses drop constraint if exists expenses_mode_check")
  await knex.raw("alter table expenses add constraint expenses_mode_check check (mode in ('cash','upi','card','bank','other'))")
  await knex.schema.alterTable('expenses', t => {
    t.integer('category_id').references('expense_categories.id').onDelete('SET NULL')
    t.text('notes')
    t.uuid('attachment_file_id').references('files.id').onDelete('SET NULL')
    t.bigInteger('salary_payment_id')
    t.integer('created_by').references('users.id').onDelete('SET NULL')
  })
  await knex.schema.alterTable('recurring_expenses', t => { t.date('last_run_on') })

  // ---------- employees and salary ----------
  await knex.schema.createTable('employees', t => {
    t.increments('id')
    t.integer('shop_id').notNullable().references('shops.id').onDelete('CASCADE')
    t.string('name').notNullable(); t.string('mobile', 10); t.text('address')
    t.string('role').notNullable().defaultTo('staff')
    t.date('joining_date')
    t.bigInteger('salary_paise').notNullable().defaultTo(0)
    t.string('salary_type').notNullable().defaultTo('monthly') // monthly | daily | hourly
    t.string('status').notNullable().defaultTo('active') // active | inactive
    t.integer('user_id').references('users.id').onDelete('SET NULL') // linked app login, if any
    t.text('notes')
    t.timestamps(true, true)
    t.index(['shop_id', 'status'])
  })
  await knex.schema.createTable('salary_payments', t => {
    t.bigIncrements('id')
    t.integer('shop_id').notNullable().references('shops.id').onDelete('CASCADE')
    t.integer('employee_id').notNullable().references('employees.id').onDelete('CASCADE')
    t.bigInteger('amount').notNullable()
    t.string('period', 7).notNullable() // YYYY-MM
    t.date('paid_on').notNullable()
    t.string('mode').notNullable().defaultTo('cash')
    t.string('note')
    t.integer('created_by').references('users.id').onDelete('SET NULL')
    t.timestamp('created_at').notNullable().defaultTo(knex.fn.now())
    t.index(['shop_id', 'employee_id'])
  })
  await knex.schema.dropTable('attendance')
  await knex.schema.createTable('attendance', t => {
    t.increments('id')
    t.integer('shop_id').notNullable().references('shops.id').onDelete('CASCADE')
    t.integer('employee_id').notNullable().references('employees.id').onDelete('CASCADE')
    t.date('day').notNullable()
    t.string('status').notNullable() // present | absent | half_day | leave
    t.unique(['shop_id', 'employee_id', 'day'])
  })

  // ---------- purchase orders ----------
  await knex.raw("alter table purchases drop constraint if exists purchases_status_check")
  await knex.raw("alter table purchases add constraint purchases_status_check check (status in ('draft','ordered','partial','received','cancelled'))")
  await knex.schema.alterTable('purchases', t => {
    t.string('po_no'); t.date('expected_date'); t.text('notes')
    t.integer('created_by').references('users.id').onDelete('SET NULL')
  })
  await knex.schema.alterTable('purchase_lines', t => {
    t.integer('shop_id').references('shops.id').onDelete('CASCADE')
    t.integer('received_qty').notNullable().defaultTo(0)
  })
  await knex.raw("update purchase_lines l set shop_id = p.shop_id, received_qty = case when p.status = 'received' then l.qty else 0 end from purchases p where p.id = l.purchase_id")
  await knex.raw('alter table purchase_lines alter column shop_id set not null')
  await knex.raw('create index purchase_lines_shop on purchase_lines (shop_id, purchase_id)')
  await knex.schema.createTable('purchase_receipts', t => {
    t.bigIncrements('id')
    t.integer('shop_id').notNullable().references('shops.id').onDelete('CASCADE')
    t.integer('purchase_id').notNullable().references('purchases.id').onDelete('CASCADE')
    t.uuid('idempotency_key').notNullable()
    t.jsonb('lines').notNullable()
    t.integer('created_by').references('users.id').onDelete('SET NULL')
    t.timestamp('created_at').notNullable().defaultTo(knex.fn.now())
    t.unique(['shop_id', 'idempotency_key'])
  })

  // ---------- notifications, devices, WhatsApp, jobs, backups ----------
  await knex.schema.createTable('notifications', t => {
    t.bigIncrements('id')
    t.integer('shop_id').notNullable().references('shops.id').onDelete('CASCADE')
    t.integer('user_id').references('users.id').onDelete('CASCADE') // null = whole shop
    t.string('kind').notNullable()
    t.string('title').notNullable(); t.text('body').notNullable()
    t.jsonb('data').notNullable().defaultTo('{}')
    t.string('push_status').notNullable().defaultTo('none') // none | sent | failed | not_configured
    t.timestamp('read_at')
    t.timestamp('created_at').notNullable().defaultTo(knex.fn.now())
    t.index(['shop_id', 'created_at'])
  })
  await knex.schema.createTable('device_tokens', t => {
    t.bigIncrements('id')
    t.integer('shop_id').notNullable().references('shops.id').onDelete('CASCADE')
    t.integer('user_id').notNullable().references('users.id').onDelete('CASCADE')
    t.string('token', 512).notNullable().unique()
    t.string('platform').notNullable() // android | ios | web
    t.timestamp('created_at').notNullable().defaultTo(knex.fn.now())
    t.timestamp('last_seen_at').notNullable().defaultTo(knex.fn.now())
  })
  await knex.schema.createTable('whatsapp_logs', t => {
    t.bigIncrements('id')
    t.integer('shop_id').notNullable().references('shops.id').onDelete('CASCADE')
    t.integer('customer_id').references('customers.id').onDelete('SET NULL')
    t.string('to_mobile', 15).notNullable()
    t.string('kind').notNullable() // invoice | offer | udhaar_reminder | update
    t.string('template'); t.string('language', 5)
    t.string('status').notNullable() // sent | delivered | read | failed | manual_share
    t.string('provider_message_id')
    t.text('error')
    t.jsonb('payload').notNullable().defaultTo('{}')
    t.timestamps(true, true)
    t.index(['shop_id', 'created_at']); t.index(['provider_message_id'])
  })
  await knex.schema.createTable('job_runs', t => {
    t.bigIncrements('id')
    t.string('job').notNullable()
    t.integer('shop_id').references('shops.id').onDelete('CASCADE')
    t.string('period_key').notNullable()
    t.string('status').notNullable() // running | done | failed
    t.jsonb('result').notNullable().defaultTo('{}')
    t.timestamp('started_at').notNullable().defaultTo(knex.fn.now())
    t.timestamp('finished_at')
  })
  await knex.raw('create unique index job_runs_uq on job_runs (job, coalesce(shop_id, 0), period_key)')
  await knex.schema.createTable('backups', t => {
    t.bigIncrements('id')
    t.integer('shop_id').references('shops.id').onDelete('CASCADE')
    t.string('kind').notNullable() // scheduled | manual
    t.string('status').notNullable() // done | failed
    t.string('storage_key'); t.bigInteger('size_bytes'); t.string('sha256', 64)
    t.jsonb('counts').notNullable().defaultTo('{}')
    t.text('error')
    t.integer('created_by').references('users.id').onDelete('SET NULL')
    t.timestamp('created_at').notNullable().defaultTo(knex.fn.now())
    t.index(['shop_id', 'created_at'])
  })
}

export async function down() {
  throw new Error('005 is not reversible: restore from a backup instead')
}
