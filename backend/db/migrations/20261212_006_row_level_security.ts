import type { Knex } from 'knex'

// Tenant isolation in the database itself. The API connects as a non-owner role without BYPASSRLS, and every request
// runs in a transaction that sets app.shop_id from the logged-in session. A query that forgets `where shop_id = ?`
// still only sees the caller's shop. Platform-owner and system code sets app.bypass_rls = 'on' explicitly.
export const TENANT_TABLES = [
  'shop_members', 'role_permissions', 'suppliers', 'items', 'customers', 'offers', 'bills', 'bill_lines', 'khata_entries', 'tokens',
  'purchases', 'purchase_lines', 'purchase_receipts', 'expenses', 'recurring_expenses', 'expense_budgets', 'expense_categories', 'attendance',
  'automation_rules', 'automation_log', 'subscription_events', 'files', 'payment_sessions', 'payment_requests', 'audit_logs',
  'stock_movements', 'payments', 'bill_drafts', 'employees', 'salary_payments', 'notifications', 'device_tokens', 'whatsapp_logs',
  'job_runs', 'backups',
]
const allowed = (col: string) =>
  `current_setting('app.bypass_rls', true) = 'on' or ${col} = nullif(current_setting('app.shop_id', true), '')::int`

export async function up(knex: Knex) {
  for (const t of TENANT_TABLES) {
    await knex.raw(`alter table ${t} enable row level security`)
    await knex.raw(`create policy tenant_isolation on ${t} using (${allowed('shop_id')}) with check (${allowed('shop_id')})`)
  }
  await knex.raw('alter table shops enable row level security')
  await knex.raw(`create policy tenant_isolation on shops using (${allowed('id')}) with check (${allowed('id')})`)

  // Session lookup runs before the tenant is known, so it reads through a definer function (the table owner bypasses RLS).
  await knex.raw(`
    create or replace function app_session(p_hash text)
    returns table (session_id bigint, user_id int, shop_id int, expires_at timestamptz, last_seen_at timestamptz, user_status text,
                   email_verified boolean, user_name text, user_email text, language text, role text, member_active boolean,
                   shop_name text, shop_status text, sub_expires_at timestamptz, grace_days int, modules jsonb, timezone text)
    language sql stable security definer set search_path = public as $$
      select s.id, s.user_id, s.shop_id, s.expires_at, s.last_seen_at, u.status, u.email_verified_at is not null, u.name, u.email, u.language,
             m.role, m.active, sh.name, sh.status, sh.sub_expires_at, sh.grace_days, sh.modules, sh.timezone
      from sessions s
      join users u on u.id = s.user_id
      left join shop_members m on m.user_id = s.user_id and m.shop_id = s.shop_id
      left join shops sh on sh.id = s.shop_id
      where s.token_hash = p_hash and s.revoked_at is null and s.expires_at > now()
    $$`)

  const role = process.env.APP_DB_ROLE ?? 'infincode_app'
  const exists = await knex.raw('select 1 from pg_roles where rolname = ?', [role])
  if (exists.rows.length) await grantApp(knex, role)
}

/** Least privilege for the API role: data access only, no DDL, no RLS bypass. Re-run after new migrations (npm run db:grant). */
export async function grantApp(knex: Knex, role: string) {
  if (!/^[a-z_][a-z0-9_]*$/.test(role)) throw new Error('Bad role name')
  await knex.raw(`grant usage on schema public to ${role}`)
  await knex.raw(`grant select, insert, update, delete on all tables in schema public to ${role}`)
  await knex.raw(`grant usage, select, update on all sequences in schema public to ${role}`)
  await knex.raw(`revoke all on knex_migrations, knex_migrations_lock from ${role}`)
  await knex.raw(`grant execute on function app_session(text) to ${role}`)
}

export async function down(knex: Knex) {
  for (const t of [...TENANT_TABLES, 'shops']) {
    await knex.raw(`drop policy if exists tenant_isolation on ${t}`)
    await knex.raw(`alter table ${t} disable row level security`)
  }
  await knex.raw('drop function if exists app_session(text)')
}
