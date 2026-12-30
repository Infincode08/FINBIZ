import type { Knex } from 'knex'
import { tenant } from './20261231_009_attendance.ts'

// Accounting books: a double-entry journal the app writes by itself from bills, purchases, expenses, salaries and payments.
// Two rules are kept by the database itself: debits equal credits in every entry, and a written entry is never changed or
// removed (a correction is a second entry that reverses the first). Only restoring a backup may replace them.
export async function up(knex: Knex) {
  const base = (t: Knex.CreateTableBuilder) => t.integer('shop_id').notNullable().references('shops.id').onDelete('CASCADE')
  const who = (t: Knex.CreateTableBuilder) => { t.integer('created_by').references('users.id').onDelete('SET NULL'); t.timestamp('created_at').notNullable().defaultTo(knex.fn.now()) }
  await knex.schema.createTable('books', t => {
    t.increments('id'); base(t).unique()
    t.date('starts_on').notNullable(); t.jsonb('opening').notNullable(); t.date('locked_to') // nothing up to this day may change
    who(t)
  })
  await knex.schema.createTable('journal_entries', t => {
    t.bigIncrements('id'); base(t)
    t.integer('entry_no').notNullable(); t.date('day').notNullable()
    t.string('source').notNullable(); t.bigInteger('source_id').notNullable(); t.integer('part').notNullable().defaultTo(0)
    t.string('fp') // what the record looked like when it was written; a difference means it was edited since
    t.string('narration', 300).notNullable(); t.bigInteger('reverses_id'); t.integer('branch_id'); t.bigInteger('amount').notNullable()
    who(t)
    t.unique(['shop_id', 'entry_no']); t.index(['shop_id', 'source', 'source_id']); t.index(['shop_id', 'day'])
  })
  await knex.raw('create index journal_reverses on journal_entries (shop_id, reverses_id) where reverses_id is not null')
  await knex.schema.createTable('journal_lines', t => {
    t.bigIncrements('id'); base(t)
    t.bigInteger('entry_id').notNullable().references('journal_entries.id').onDelete('CASCADE')
    t.date('day').notNullable(); t.integer('branch_id'); t.string('account', 20).notNullable()
    t.bigInteger('debit').notNullable().defaultTo(0); t.bigInteger('credit').notNullable().defaultTo(0)
    t.index(['shop_id', 'account', 'day']); t.index(['shop_id', 'entry_id'])
  })
  await knex.raw('alter table journal_lines add constraint one_side check (debit >= 0 and credit >= 0 and (debit = 0) <> (credit = 0))')
  await knex.raw(`create function journal_balanced() returns trigger language plpgsql as $$
    declare d bigint; c bigint;
    begin
      select coalesce(sum(debit),0), coalesce(sum(credit),0) into d, c from journal_lines where shop_id = new.shop_id and entry_id = new.id;
      if d <> c or d <> new.amount then raise exception 'journal entry % does not balance: % debit, % credit', new.id, d, c; end if;
      return null;
    end $$`)
  await knex.raw('create constraint trigger journal_balanced after insert on journal_entries deferrable initially deferred for each row execute function journal_balanced()')
  await knex.raw(`create function journal_locked() returns trigger language plpgsql as $$
    begin
      if current_setting('app.bypass_rls', true) = 'on' or pg_trigger_depth() > 1 then return coalesce(old, new); end if;
      raise exception 'journal entries are never changed';
    end $$`)
  for (const t of ['journal_entries', 'journal_lines']) await knex.raw(`create trigger journal_locked before update or delete on ${t} for each row execute function journal_locked()`)

  await knex.schema.alterTable('stock_movements', t => { t.bigInteger('entry_id') }) // the journal entry that carries it; bills and returns carry their own stock
  await knex.raw("create index stock_movements_unposted on stock_movements (shop_id) where entry_id is null and coalesce(ref_type, '') not in ('bill', 'return')")
  await knex.schema.createTable('adjustments', t => {
    t.increments('id'); base(t)
    t.string('kind').notNullable(); t.date('day').notNullable(); t.bigInteger('amount').notNullable()
    t.string('account', 20); t.string('mode'); t.integer('months'); t.string('note', 200).notNullable(); t.jsonb('lines'); t.integer('branch_id').references('branches.id')
    t.date('cancelled_on'); who(t)
    t.index(['shop_id', 'day'])
  })
  await knex.schema.createTable('bank_lines', t => {
    t.increments('id'); base(t)
    t.date('day').notNullable(); t.string('description', 300).notNullable().defaultTo(''); t.string('reference', 80); t.bigInteger('amount').notNullable() // + money in, − money out
    t.integer('nth').notNullable().defaultTo(0) // two equal lines on one day are two lines
    t.string('status').notNullable().defaultTo('open') // open | matched | ignored
    t.specificType('entries', 'bigint[]').notNullable().defaultTo('{}'); who(t)
    t.index(['shop_id', 'day'])
  })
  await knex.raw("create unique index bank_lines_once on bank_lines (shop_id, day, amount, description, coalesce(reference,''), nth)")
  await knex.schema.createTable('year_closings', t => {
    t.increments('id'); base(t); t.date('from_day').notNullable(); t.date('to_day').notNullable(); t.jsonb('summary').notNullable(); t.timestamp('reopened_at'); who(t)
  })
  for (const t of ['books', 'journal_entries', 'journal_lines', 'adjustments', 'bank_lines', 'year_closings']) await tenant(knex, t)
}
export async function down(knex: Knex) {
  for (const t of ['year_closings', 'bank_lines', 'adjustments', 'journal_lines', 'journal_entries', 'books']) await knex.schema.dropTable(t)
  await knex.raw('drop index stock_movements_unposted'); await knex.schema.alterTable('stock_movements', t => { t.dropColumn('entry_id') })
  await knex.raw('drop function journal_balanced()'); await knex.raw('drop function journal_locked()')
}
