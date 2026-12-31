import type { Knex } from 'knex'
import { headKind } from './heads'

/** Finds an expense category by name (case-insensitive) or creates it; an existing category keeps its original spelling. */
export async function ensureCategory(k: Knex, shopId: number, name: string): Promise<number> {
  const n = name.trim()
  await k('expense_categories')
    .insert({ shop_id: shopId, name: n, kind: headKind(n) })
    .onConflict(k.raw('(shop_id, lower(name))'))
    .ignore()
  return (await k('expense_categories').where({ shop_id: shopId }).whereRaw('lower(name) = lower(?)', [n]).first('id')).id
}
