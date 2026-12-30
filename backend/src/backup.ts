import crypto from 'node:crypto'
import zlib from 'node:zlib'
import type { Knex } from 'knex'
import { sys } from './db'
import { getObject, putObject } from './storage'

// Per-shop logical backup: every tenant table as JSON, gzipped, stored privately. Order matters for restore (foreign keys).
export const BACKUP_TABLES = ['suppliers', 'expense_categories', 'items', 'customers', 'offers', 'bills', 'bill_lines', 'payments', 'khata_entries', 'tokens', 'purchases', 'purchase_lines', 'purchase_receipts',
  'expenses', 'recurring_expenses', 'expense_budgets', 'employees', 'salary_payments', 'attendance', 'holidays', 'stock_movements', 'automation_rules'] as const

export async function createBackup(shopId: number, kind: 'scheduled' | 'manual', userId?: number) {
  return sys(async k => {
    try {
      const data: Record<string, unknown[]> = {}
      const counts: Record<string, number> = {}
      for (const t of BACKUP_TABLES) {
        // bill_lines and purchase_lines carry shop_id too, so one filter works for all.
        data[t] = await k(t).where({ shop_id: shopId }); counts[t] = data[t].length
      }
      const shop = await k('shops').where({ id: shopId }).first()
      const gz = zlib.gzipSync(Buffer.from(JSON.stringify({ version: 1, shopId, takenAt: new Date().toISOString(), shop, data })))
      const key = `backups/shop-${shopId}/${new Date().toISOString().replace(/[:.]/g, '-')}.json.gz`
      await putObject(key, gz, 'application/gzip')
      const [b] = await k('backups').insert({ shop_id: shopId, kind, status: 'done', storage_key: key, size_bytes: gz.length, sha256: crypto.createHash('sha256').update(gz).digest('hex'), counts: JSON.stringify(counts), created_by: userId }).returning('*')
      return b
    } catch (e) {
      const [b] = await k('backups').insert({ shop_id: shopId, kind, status: 'failed', error: String((e as Error).message).slice(0, 500), created_by: userId }).returning('*')
      return b
    }
  })
}

export async function readBackup(key: string, sha256?: string) {
  const gz = await getObject(key)
  if (sha256 && crypto.createHash('sha256').update(gz).digest('hex') !== sha256) throw new Error('Backup file is corrupted (checksum mismatch)')
  return { gz, json: JSON.parse(zlib.gunzipSync(gz).toString()) as { shopId: number; data: Record<string, Record<string, unknown>[]> } }
}

/** Replaces one shop's business data with the backup's, all-or-nothing. Same shop only; sequences are moved past restored ids. */
export async function restoreBackup(k: Knex, shopId: number, backup: { shopId: number; data: Record<string, Record<string, unknown>[]> }) {
  if (backup.shopId !== shopId) throw new Error('This backup belongs to a different shop')
  await k.raw("select set_config('app.bypass_rls', 'on', true)")
  for (const t of [...BACKUP_TABLES].reverse()) await k(t).where({ shop_id: shopId }).del()
  for (const t of BACKUP_TABLES) {
    const rows = backup.data[t] ?? []
    if (rows.length) await k.batchInsert(t, rows.map(r => Object.fromEntries(Object.entries(r).map(([c, v]) => [c, v !== null && typeof v === 'object' && !Array.isArray(v) ? JSON.stringify(v) : v]))), 500).transacting(k as Knex.Transaction)
    const seq = await k.raw("select pg_get_serial_sequence(?, 'id') as s", [t])
    if (seq.rows[0].s) await k.raw(`select setval(?, greatest((select coalesce(max(id),1) from ${t}), nextval(?) - 1))`, [seq.rows[0].s, seq.rows[0].s])
  }
  return Object.fromEntries(BACKUP_TABLES.map(t => [t, backup.data[t]?.length ?? 0]))
}
