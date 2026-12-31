import type { Knex } from 'knex'
import {
  adjustmentEntries,
  billEntry,
  cancelEntry,
  expenseEntry,
  flip,
  openingEntry,
  paymentEntry,
  purchaseEntry,
  purchaseReturnEntry,
  returnEntry,
  stockEntry,
  supplierPaymentEntry,
  tidy,
  type Adjustment,
  type Balances,
  type BillRow,
  type Entry,
  type Head,
  type Opening,
} from './books'
import { addDays } from './days'
import { localDate } from './util'

// Writes into the journal whatever happened in the shop since the last look. Runs before the books are read and once a night,
// so no screen that sells or buys waits for it, and nothing can be forgotten: an entry is missing until its record is found.
const BATCH = 4000 // records per kind in one go; a shop with years of bills catches up over several requests
type Books = { starts_on: string; opening: Opening; locked_to: string | null }

const liveEntry =
  'not exists (select 1 from journal_entries z where z.shop_id = j.shop_id and z.reverses_id = j.id) and j.reverses_id is null'

/** What the shop itself knows on the evening before the books start. */
export async function known(k: Knex, sid: number, starts: string, tz: string) {
  const before = '(?::date)::timestamp at time zone ?'
  const [stock, moved, khata, got, back, paid] = await Promise.all([
    k('items').where({ shop_id: sid }).first(k.raw('coalesce(sum(stock * cost_paise),0)::bigint as n')),
    k('stock_movements as m')
      .where({ shop_id: sid })
      .whereRaw('coalesce(m.day, (m.created_at at time zone ?)::date) >= ?::date', [tz, starts])
      .first(k.raw('coalesce(sum(value),0)::bigint as n')),
    k('khata_entries')
      .where({ shop_id: sid })
      .whereRaw(`created_at < ${before}`, [starts, tz])
      .first(k.raw('coalesce(sum(amount),0)::bigint as n')),
    k('purchase_receipts').where({ shop_id: sid }).where('received_on', '<', starts).first(k.raw('coalesce(sum(total),0)::bigint as n')),
    k('purchase_returns').where({ shop_id: sid }).where('day', '<', starts).first(k.raw('coalesce(sum(total),0)::bigint as n')),
    k('supplier_payments').where({ shop_id: sid }).where('paid_on', '<', starts).first(k.raw('coalesce(sum(amount),0)::bigint as n')),
  ])
  return { stock: stock.n - moved.n, customers: khata.n, suppliers: got.n - back.n - paid.n }
}

/** Returns true when there is more to write (call again). */
export async function sync(k: Knex, sid: number, tz: string, userId?: number): Promise<boolean> {
  await k.raw('select pg_advisory_xact_lock(7311, ?)', [sid]) // one writer per shop, so entry numbers have no gaps or doubles
  const b: Books | undefined = await k('books').where({ shop_id: sid }).first()
  if (!b) return false
  const today = localDate(tz),
    start = '(?::date)::timestamp at time zone ?',
    S = [b.starts_on, tz],
    out: Entry[] = []
  const day = (col: string) => k.raw(`to_char(${col} at time zone ?, 'YYYY-MM-DD') as day`, [tz])
  const absent = (source: string, col: string) => (q: Knex.QueryBuilder) => {
    q.whereNotExists(k('journal_entries as j').whereRaw(`j.shop_id = ? and j.source = ? and j.source_id = ${col}`, [sid, source]))
  }
  let more = false
  const take = <T>(rows: T[], f: (r: T) => Entry) => {
    if (rows.length >= BATCH) more = true
    for (const r of rows) out.push(f(r))
  }
  const stockOf = (ref: string, col: string, reason: string, sign = '') =>
    k.raw(
      `${sign}(select coalesce(sum(m.value),0)::bigint from stock_movements m where m.shop_id = ${col.split('.')[0]}.shop_id and m.ref_type = '${ref}' and m.ref_id = ${col} and m.reason = '${reason}') as stock`,
    )
  const bill = [
    'b.id',
    'b.bill_no',
    'b.customer_name',
    'b.branch_id',
    'b.subtotal',
    'b.discount',
    'b.taxable',
    'b.cgst',
    'b.sgst',
    'b.igst',
    'b.round_off',
    'b.total',
  ]

  // ---------- records that never change ----------
  take(
    (await k('bills as b')
      .where('b.shop_id', sid)
      .whereRaw(`b.created_at >= ${start}`, S)
      .modify(absent('bill', 'b.id'))
      .orderBy('b.id')
      .limit(BATCH)
      .select(...bill, day('b.created_at'), stockOf('bill', 'b.id', 'sale'))) as BillRow[],
    billEntry,
  )
  // A cancelled bill puts its goods back at the cost they left with, so the entry is the bill's own turned round.
  take(
    (await k('bills as b')
      .where({ 'b.shop_id': sid, 'b.status': 'cancelled' })
      .whereNotNull('b.cancelled_at')
      .whereRaw(`b.cancelled_at >= ${start}`, S)
      .modify(absent('cancel', 'b.id'))
      .orderBy('b.id')
      .limit(BATCH)
      .select(...bill, day('b.cancelled_at'), stockOf('bill', 'b.id', 'sale_cancel', '-'))) as BillRow[],
    cancelEntry,
  )
  take(
    await k('bill_returns as r')
      .join('bills as b', { 'b.shop_id': 'r.shop_id', 'b.id': 'r.bill_id' })
      .where('r.shop_id', sid)
      .whereRaw(`r.created_at >= ${start}`, S)
      .modify(absent('return', 'r.id'))
      .orderBy('r.id')
      .limit(BATCH)
      .select('r.*', 'b.bill_no', day('r.created_at'), stockOf('return', 'r.id', 'sale_return')),
    returnEntry,
  )
  take(
    await k('payments as p')
      .leftJoin('bills as b', { 'b.shop_id': 'p.shop_id', 'b.id': 'p.bill_id' })
      .leftJoin('customers as c', { 'c.shop_id': 'p.shop_id', 'c.id': 'p.customer_id' })
      .where('p.shop_id', sid)
      .whereRaw(`p.received_at >= ${start}`, S)
      .modify(absent('payment', 'p.id'))
      .orderBy('p.id')
      .limit(BATCH)
      .select(
        'p.id',
        'p.amount',
        'p.mode',
        'p.kind',
        'b.branch_id',
        'b.bill_no',
        k.raw('coalesce(c.name, b.customer_name) as who'),
        day('p.received_at'),
      ),
    paymentEntry,
  )
  const buy = (t: string, col: string, source: string) =>
    k(`${t} as r`)
      .join('purchases as p', { 'p.shop_id': 'r.shop_id', 'p.id': 'r.purchase_id' })
      .leftJoin('suppliers as s', { 's.shop_id': 'p.shop_id', 's.id': 'p.supplier_id' })
      .where('r.shop_id', sid)
      .where(`r.${col}`, '>=', b.starts_on)
      .modify(absent(source, 'r.id'))
      .orderBy('r.id')
      .limit(BATCH)
      .select('r.*', `r.${col} as day`, 'p.po_no', 's.name as who')
  take(await buy('purchase_receipts', 'received_on', 'purchase'), purchaseEntry)
  take(await buy('purchase_returns', 'day', 'purchase_return'), purchaseReturnEntry)
  const loose = k('stock_movements as m')
    .join('items as i', { 'i.shop_id': 'm.shop_id', 'i.id': 'm.item_id' })
    .where('m.shop_id', sid)
    .whereNull('m.entry_id')
    .whereRaw("coalesce(m.ref_type, '') not in ('bill', 'return')")
    .select(
      'm.id',
      'm.reason',
      'm.branch_id',
      'm.ref_id',
      'm.value',
      'i.id as item',
      'i.name',
      k.raw("to_char(coalesce(m.day, (m.created_at at time zone ?)::date), 'YYYY-MM-DD') as day", [tz]),
    )
  const moves: { ids: number[]; id: number; day: string; reason: string; branch_id: number | null; value: number; name: string | null }[] =
    await k
      .from(loose.as('x'))
      .where('x.day', '>=', b.starts_on)
      .groupBy('day', 'reason', 'branch_id', 'ref_id')
      .select(
        'day',
        'reason',
        'branch_id',
        k.raw('sum(value)::bigint as value'),
        k.raw('min(id)::int as id'),
        k.raw('array_agg(id)::int[] as ids'),
        k.raw('case when count(distinct item) = 1 then max(name) end as name'),
      )
  const groups = moves.filter(m => m.value),
    idsOf = new Map(groups.map(m => [m.id, m.ids]))
  for (const m of groups) out.push(stockEntry(m))

  // ---------- records that can be edited or deleted: the old entry is reversed and a new one written ----------
  const fp = (...cols: string[]) => `md5(concat_ws('|', ${cols.map(c => `coalesce(${c}::text, '')`).join(', ')}))`
  const undo: number[] = []
  const live = (sources: string[]) => k('journal_entries as j').where('j.shop_id', sid).whereIn('j.source', sources).whereRaw(liveEntry)
  async function edited(sources: string[], rows: () => Knex.QueryBuilder, f: (r: any) => Entry) {
    const now = rows().as('x')
    const fresh = await k
      .from(now)
      .whereNotExists(live(sources).whereRaw('j.source_id = x.id and j.fp = x.fp'))
      .orderBy('x.id')
      .limit(BATCH)
    take(fresh, f)
    undo.push(
      ...(await live(sources)
        .whereNotExists(k.from(rows().as('x')).whereRaw('x.id = j.source_id and x.fp = j.fp'))
        .pluck('j.id')),
    )
  }
  const E = fp('e.spent_on', 'e.amount', 'e.mode', 'e.category_id', 'e.branch_id', 'e.title')
  await edited(
    ['expense', 'salary'],
    () =>
      k('expenses as e')
        .where('e.shop_id', sid)
        .where('e.spent_on', '>=', b.starts_on)
        .select(
          'e.id',
          'e.amount',
          'e.mode',
          'e.title',
          'e.category_id',
          'e.branch_id',
          'e.spent_on as day',
          k.raw('e.salary_payment_id is not null as salary'),
          k.raw(`${E} as fp`),
        ),
    expenseEntry,
  )
  await edited(
    ['supplier_payment'],
    () =>
      k('supplier_payments as x')
        .leftJoin('suppliers as s', { 's.shop_id': 'x.shop_id', 's.id': 'x.supplier_id' })
        .leftJoin('purchases as p', { 'p.shop_id': 'x.shop_id', 'p.id': 'x.purchase_id' })
        .where('x.shop_id', sid)
        .where('x.paid_on', '>=', b.starts_on)
        .select(
          'x.id',
          'x.amount',
          'x.mode',
          'x.branch_id',
          'x.reference',
          'x.paid_on as day',
          's.name as who',
          'p.po_no',
          k.raw(`${fp('x.paid_on', 'x.amount', 'x.mode')} as fp`),
        ),
    supplierPaymentEntry,
  )

  const open = openingEntry(b.starts_on, b.opening, await known(k, sid, b.starts_on, tz)),
    was = await live(['opening']).first('j.id', 'j.fp')
  if (was?.fp !== open.fp) {
    if (was) undo.push(was.id)
    out.push(open)
  }

  const adj: Adjustment[] = await k('adjustments').where({ shop_id: sid }).whereNull('cancelled_on'),
    have = await live(['adjustment']).select('j.id', 'j.source_id', 'j.part'),
    wanted = new Set(adj.map(a => a.id)),
    done = new Set(have.map(x => `${x.source_id}:${x.part}`))
  undo.push(...have.filter(x => !wanted.has(x.source_id)).map(x => x.id))
  for (const a of adj) for (const e of adjustmentEntries(a, today)) if (!done.has(`${a.id}:${e.part ?? 0}`)) out.push(e)

  if (undo.length) {
    const old = await k('journal_entries').where({ shop_id: sid }).whereIn('id', undo),
      lines = await k('journal_lines').where({ shop_id: sid }).whereIn('entry_id', undo)
    for (const o of old)
      out.push({
        source: o.source,
        id: o.source_id,
        part: o.part,
        day: o.day,
        branch: o.branch_id,
        narration: `Correction of entry ${o.entry_no}: ${o.narration}`.slice(0, 300),
        fp: `undo:${o.id}`,
        lines: flip(
          lines.filter(l => l.entry_id === o.id).map(l => ({ account: l.account, amount: l.debit - l.credit, branch: l.branch_id })),
        ),
      })
  }
  await write(k, sid, out, b.locked_to, userId, idsOf)
  return more
}

async function write(k: Knex, sid: number, list: Entry[], locked: string | null, userId: number | undefined, idsOf: Map<number, number[]>) {
  if (!list.length) return
  let no = (await k('journal_entries').where({ shop_id: sid }).max('entry_no as n').first())?.n ?? 0
  const ready = list
    .sort((a, b) => a.day.localeCompare(b.day))
    .map(e => {
      const undo = e.fp?.startsWith('undo:') ? Number(e.fp.slice(5)) : null,
        lines = tidy(e.lines)
      // A closed year stays as it was: what belongs to it is written on the first open day, and says so.
      const shut = locked && e.day <= locked,
        day = shut ? addDays(locked, 1) : e.day
      return {
        lines,
        e,
        day,
        row: {
          shop_id: sid,
          entry_no: ++no,
          day,
          source: e.source,
          source_id: e.id,
          part: e.part ?? 0,
          fp: undo ? null : e.fp,
          narration: `${e.narration}${shut ? ` (belongs to ${e.day})` : ''}`.slice(0, 300),
          reverses_id: undo,
          branch_id: e.branch ?? null,
          amount: lines.reduce((s, l) => s + Math.max(0, l.amount), 0),
          created_by: userId,
        },
      }
    })
  for (let i = 0; i < ready.length; i += 500) {
    const part = ready.slice(i, i + 500),
      ids: { id: number }[] = await k('journal_entries')
        .insert(part.map(r => r.row))
        .returning('id')
    const lines = part.flatMap((r, n) =>
      r.lines.map(l => ({
        shop_id: sid,
        entry_id: ids[n].id,
        day: r.day,
        branch_id: (l.branch === undefined ? r.e.branch : l.branch) ?? null,
        account: l.account,
        debit: Math.max(0, l.amount),
        credit: Math.max(0, -l.amount),
      })),
    )
    for (let j = 0; j < lines.length; j += 1000) await k('journal_lines').insert(lines.slice(j, j + 1000))
    for (const [n, r] of part.entries())
      if (r.e.source === 'stock' && !r.row.reverses_id)
        await k('stock_movements').where({ shop_id: sid }).whereIn('id', idsOf.get(r.e.id)!).update({ entry_id: ids[n].id })
  }
}

// ---------- reading ----------
export const headsOf = (k: Knex, sid: number): Promise<Head[]> =>
  k('expense_categories').where({ shop_id: sid }).orderByRaw('lower(name)').select('id', 'name', 'kind') as unknown as Promise<Head[]>
export type Span = { from?: string; to: string; branch?: number | null }
const inSpan = (s: Span) => (q: Knex.QueryBuilder) => {
  q.where('l.day', '<=', s.to)
  if (s.from) q.where('l.day', '>=', s.from)
  if (s.branch === null) q.whereNull('l.branch_id')
  else if (s.branch !== undefined) q.where('l.branch_id', s.branch)
}
export async function balancesOf(k: Knex, sid: number, s: Span): Promise<Balances> {
  const rows = await k('journal_lines as l')
    .where('l.shop_id', sid)
    .modify(inSpan(s))
    .groupBy('l.account')
    .select('l.account', k.raw('sum(l.debit - l.credit)::bigint as n'))
  return Object.fromEntries(rows.map((r: { account: string; n: number }) => [r.account, r.n]))
}
export async function monthlyBalances(k: Knex, sid: number, s: Span): Promise<Record<string, Balances>> {
  const rows = await k('journal_lines as l')
    .where('l.shop_id', sid)
    .modify(inSpan(s))
    .groupByRaw('1, 2')
    .select(k.raw("to_char(l.day, 'YYYY-MM') as month"), 'l.account', k.raw('sum(l.debit - l.credit)::bigint as n'))
  const out: Record<string, Balances> = {}
  for (const r of rows as unknown as { month: string; account: string; n: number }[]) (out[r.month] ??= {})[r.account] = r.n
  return out
}
/** The books against the lists the shop uses every day. All three must be 0. */
export async function checks(k: Knex, sid: number) {
  const [b, stock, khata, sup] = await Promise.all([
    balancesOf(k, sid, { to: '9999-12-31' }),
    k('items').where({ shop_id: sid }).first(k.raw('coalesce(sum(stock * cost_paise),0)::bigint as n')),
    k('khata_entries').where({ shop_id: sid }).first(k.raw('coalesce(sum(amount),0)::bigint as n')),
    k.raw(
      `select coalesce((select sum(total) from purchase_receipts where shop_id = :sid),0) - coalesce((select sum(total) from purchase_returns where shop_id = :sid),0) - coalesce((select sum(amount) from supplier_payments where shop_id = :sid),0) as n`,
      { sid },
    ),
  ])
  return { stock: (b['1200'] ?? 0) - stock.n, customers: (b['1100'] ?? 0) - khata.n, suppliers: -(b['2000'] ?? 0) - Number(sup.rows[0].n) }
}
