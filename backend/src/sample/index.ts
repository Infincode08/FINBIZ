import type { Knex } from 'knex'
import { BACKUP_TABLES, readBackup, restoreBackup, takeBackup } from '../backup'
import { sys } from '../db'
import { audit } from '../guard'
import { httpError } from '../util'
import { buildSample, type Plan } from './build'

// Sample data goes into the shop's own tables, so every screen shows it like real records. A full backup is made first, in the same
// transaction: taking the sample data out puts the shop back to that moment.

type Mark = { backupId: number; addedAt: string; filled: Record<string, unknown> }
type Who = { shopId: number; userId: number; tz: string }

/** Settings the sample needs. Only filled in where the shop has not chosen anything. */
const GSTIN = '08AABCS1429B1Z5'
const blanks = (shop: Record<string, unknown>) => ({
  ...(shop.gst_mode === 'none' && !shop.gstin && { gst_mode: 'regular', gstin: GSTIN, state_code: GSTIN.slice(0, 2) }),
  ...(shop.weekly_off === null && { weekly_off: 0 }),
})

const lockShop = (k: Knex, id: number) => k('shops').where({ id }).forUpdate().first()

/** Row ids are taken from the tables' own counters, so other shops can go on saving meanwhile. */
async function reserve(k: Knex, counts: Map<string, number>) {
  const ids = new Map<string, number[]>()
  for (const [t, n] of counts) {
    const { rows } = await k.raw("select nextval(pg_get_serial_sequence(?, 'id'))::bigint as id from generate_series(1, ?)", [t, n])
    ids.set(t, rows.map((r: { id: number }) => r.id).reverse())
  }
  return (table: string) => ids.get(table)!.pop()!
}

export const addSample = (who: Who, now = new Date()) =>
  sys(async k => {
    const sid = who.shopId,
      shop = await lockShop(k, sid)
    if (shop.sample) throw httpError(409, 'The sample data is already in this shop', 'SAMPLE_ON')
    const books = await k('books').where({ shop_id: sid }).first('starts_on', 'locked_to')
    if (books?.locked_to) throw httpError(409, 'A year is closed in Accounts. Reopen it before adding sample data.', 'YEAR_CLOSED')
    const backup = await takeBackup(k, sid, 'manual', who.userId)

    const filled = blanks(shop),
      mine = { shop_id: sid }
    const [items, customers, offers, heads] = await Promise.all([
      k('items').where(mine).select('sku', 'barcode'),
      k('customers').where(mine).pluck('mobile'),
      k('offers').where(mine).pluck('code'),
      k('expense_categories').where(mine).select('id', 'name'),
    ])
    const plan = (id: Plan['id']): Plan => ({
      shop: { ...shop, ...filled },
      userId: who.userId,
      id,
      heads: new Map(heads.map(h => [h.name.toLowerCase(), h.id])),
      now,
      tz: who.tz,
      booksFrom: books?.starts_on ?? null,
      taken: new Set([...items.flatMap(i => [i.sku, i.barcode]), ...customers, ...offers].filter(Boolean).map(c => c.toUpperCase())),
    })
    // The same plan always gives the same rows: once to count them, then again with their real ids.
    const counts = new Map<string, number>()
    buildSample(plan(t => (counts.set(t, (counts.get(t) ?? 0) + 1), counts.get(t)!)))
    const { rows, nextBillSeq, nextNoteSeq } = buildSample(plan(await reserve(k, counts)))

    // Months, limits and holidays the shop already has stay as they are; none of these is referred to by another row.
    const keep = ['holidays', 'monthly_history', 'expense_budgets']
    const order = BACKUP_TABLES.filter(t => rows[t]?.length)
    for (const t of order)
      for (let i = 0; i < rows[t].length; i += 400) {
        const q = k(t).insert(rows[t].slice(i, i + 400))
        await (keep.includes(t) ? q.onConflict().ignore() : q)
      }
    const was = Object.fromEntries(Object.keys(filled).map(c => [c, shop[c]]))
    const mark: Mark = { backupId: backup.id, addedAt: now.toISOString(), filled: was }
    await k('shops')
      .where({ id: sid })
      .update({ ...filled, next_bill_seq: nextBillSeq, next_note_seq: nextNoteSeq, sample: JSON.stringify(mark) })
    await audit(k, { type: 'user', id: who.userId }, 'sample.add', { shopId: sid, meta: { backupId: backup.id } })
    return Object.fromEntries(order.map(t => [t, rows[t].length]))
  })

const OWN = ['bills', 'purchases', 'expenses', 'items', 'customers', 'employees'] as const
/** What people entered themselves since the sample data came in. It goes when the sample data goes, so they are told first. */
async function ownSince(k: Knex, shopId: number, mark: Mark) {
  const counts = await Promise.all(
    OWN.map(t => k(t).where({ shop_id: shopId }).where('created_at', '>', mark.addedAt).count<{ n: number }[]>('* as n').first()),
  )
  return Object.fromEntries(OWN.map((t, i) => [t, Number(counts[i]!.n)]).filter(x => x[1])) as Record<string, number>
}

export async function sampleState(k: Knex, shopId: number) {
  const { sample } = await k('shops').where({ id: shopId }).first('sample')
  return sample ? { on: true, addedAt: sample.addedAt, own: await ownSince(k, shopId, sample) } : { on: false }
}

/** `andOwn`: the owner has seen that what was entered since then goes too. */
export const removeSample = (who: Who, andOwn: boolean) =>
  sys(async k => {
    const sid = who.shopId,
      shop = await lockShop(k, sid),
      mark: Mark | null = shop.sample
    if (!mark) throw httpError(409, 'There is no sample data in this shop', 'SAMPLE_OFF')
    const own = await ownSince(k, sid, mark)
    if (Object.keys(own).length && !andOwn)
      throw httpError(409, 'You have added your own records since then. They will be removed too.', 'OWN_RECORDS', { own })
    const before = await k('backups').where({ shop_id: sid, id: mark.backupId, status: 'done' }).first()
    if (!before) throw httpError(409, 'The backup from before the sample data is missing. Contact INFINCODE support.', 'BACKUP_MISSING')
    const { json } = await readBackup(before.storage_key, before.sha256)
    const safety = await takeBackup(k, sid, 'manual', who.userId)
    await restoreBackup(k, sid, json)
    // A setting that was filled in for the sample goes back, unless the owner has typed their own since.
    const now = blanks({ gst_mode: 'none', gstin: null, weekly_off: null }) as Record<string, unknown>,
      gstTouched = shop.gstin !== GSTIN
    const back = Object.entries(mark.filled).filter(([c]) => (c === 'weekly_off' ? shop[c] === now[c] : !gstTouched))
    await k('shops')
      .where({ id: sid })
      .update({ ...Object.fromEntries(back), next_bill_seq: json.shop.next_bill_seq, next_note_seq: json.shop.next_note_seq, sample: null })
    await audit(k, { type: 'user', id: who.userId }, 'sample.remove', { shopId: sid, meta: { backupId: safety.id, own } })
  })
