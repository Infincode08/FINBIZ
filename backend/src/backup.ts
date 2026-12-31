import crypto from 'node:crypto'
import zlib from 'node:zlib'
import type { Knex } from 'knex'
import { sys } from './db'
import { fillPast } from '../db/migrations/20270101_010_branches_returns_purchases'
import { getObject, putObject } from './storage'

// Per-shop logical backup: every tenant table as JSON, gzipped, stored privately. Order matters for restore (foreign keys).
export const BACKUP_TABLES = [
  'branches',
  'suppliers',
  'expense_categories',
  'items',
  'branch_stock',
  'customers',
  'offers',
  'bills',
  'bill_lines',
  'bill_returns',
  'bill_return_lines',
  'payments',
  'khata_entries',
  'tokens',
  'purchases',
  'purchase_lines',
  'purchase_receipts',
  'purchase_returns',
  'supplier_payments',
  'expenses',
  'recurring_expenses',
  'expense_budgets',
  'employees',
  'salary_payments',
  'attendance',
  'holidays',
  'stock_movements',
  'automation_rules',
  'monthly_history',
  'books',
  'journal_entries',
  'journal_lines',
  'adjustments',
  'bank_lines',
  'year_closings',
] as const

/** Saves a copy of one shop as `k` sees it, so a change that needs a way back can take it in its own transaction. */
export async function takeBackup(k: Knex, shopId: number, kind: 'scheduled' | 'manual', userId?: number) {
  const data: Record<string, unknown[]> = {}
  const counts: Record<string, number> = {}
  for (const t of BACKUP_TABLES) {
    // bill_lines and purchase_lines carry shop_id too, so one filter works for all.
    data[t] = await k(t).where({ shop_id: shopId })
    counts[t] = data[t].length
  }
  const shop = await k('shops').where({ id: shopId }).first()
  const gz = zlib.gzipSync(Buffer.from(JSON.stringify({ version: 1, shopId, takenAt: new Date().toISOString(), shop, data })))
  const key = `backups/shop-${shopId}/${new Date().toISOString().replace(/[:.]/g, '-')}.json.gz`
  await putObject(key, gz, 'application/gzip')
  const [b] = await k('backups')
    .insert({
      shop_id: shopId,
      kind,
      status: 'done',
      storage_key: key,
      size_bytes: gz.length,
      sha256: crypto.createHash('sha256').update(gz).digest('hex'),
      counts: JSON.stringify(counts),
      created_by: userId,
    })
    .returning('*')
  return b
}
export const createBackup = (shopId: number, kind: 'scheduled' | 'manual', userId?: number) =>
  sys(async k => {
    try {
      return await takeBackup(k, shopId, kind, userId)
    } catch (e) {
      const [b] = await k('backups')
        .insert({ shop_id: shopId, kind, status: 'failed', error: String((e as Error).message).slice(0, 500), created_by: userId })
        .returning('*')
      return b
    }
  })

export async function readBackup(key: string, sha256?: string) {
  const gz = await getObject(key)
  if (sha256 && crypto.createHash('sha256').update(gz).digest('hex') !== sha256)
    throw new Error('Backup file is corrupted (checksum mismatch)')
  return {
    gz,
    json: JSON.parse(zlib.gunzipSync(gz).toString()) as {
      shopId: number
      shop: Record<string, unknown>
      data: Record<string, Record<string, unknown>[]>
    },
  }
}

/** Replaces one shop's business data with the backup's, all-or-nothing. Same shop only; sequences are moved past restored ids. */
export async function restoreBackup(k: Knex, shopId: number, backup: { shopId: number; data: Record<string, Record<string, unknown>[]> }) {
  if (backup.shopId !== shopId) throw new Error('This backup belongs to a different shop')
  await k.raw("select set_config('app.bypass_rls', 'on', true)")
  const tied = await k('shop_members').where({ shop_id: shopId }).whereNotNull('branch_id').select('user_id', 'branch_id')
  for (const t of [...BACKUP_TABLES].reverse()) await k(t).where({ shop_id: shopId }).del()
  for (const t of BACKUP_TABLES) {
    const rows = backup.data[t] ?? []
    const cols = rows.length ? ((await k(t).columnInfo()) as unknown as Record<string, { type: string }>) : {}
    if (rows.length)
      await k
        .batchInsert(
          t,
          rows.map(r =>
            Object.fromEntries(
              Object.entries(r).map(([c, v]) => [c, v !== null && cols[c]?.type.startsWith('json') ? JSON.stringify(v) : v]),
            ),
          ),
          500,
        )
        .transacting(k as Knex.Transaction)
    const seq = await k.raw("select pg_get_serial_sequence(?, 'id') as s", [t])
    if (seq.rows[0].s)
      await k.raw(`select setval(?, greatest((select coalesce(max(id),1) from ${t}), nextval(?) - 1))`, [seq.rows[0].s, seq.rows[0].s])
  }
  if (!backup.data.supplier_payments) await fillPast(k, shopId) // taken before the app kept these records
  for (const m of tied)
    if (backup.data.branches?.some(b => b.id === m.branch_id))
      await k('shop_members').where({ shop_id: shopId, user_id: m.user_id }).update({ branch_id: m.branch_id })
  return Object.fromEntries(BACKUP_TABLES.map(t => [t, backup.data[t]?.length ?? 0]))
}
