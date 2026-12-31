import type { Knex } from 'knex'

/** Weighted average cost after pieces come in at `unit` each. Missing cost (0) or no stock: the new cost is the only one known. */
export const averageCost = (stock: number, cost: number, qty: number, unit: number) => (stock <= 0 || !cost ? unit : !unit ? cost : Math.round((stock * cost + qty * unit) / (stock + qty)))

/** The only way stock changes: updates the item and writes a movement row, with what it was worth at cost, in the same transaction.
 * `unitCost`: pieces bought, or taken back, at this cost each. `setCost`: the owner corrected the cost by hand. */
export async function moveStock(k: Knex, o: { shopId: number; itemId: number; change: number; reason: string; refType?: string; refId?: number; note?: string; userId?: number; branchId?: number | null; unitCost?: number; setCost?: number; day?: string }) {
  const was = await k('items').where({ id: o.itemId, shop_id: o.shopId }).forUpdate().first('stock', 'cost_paise')
  if (!was) throw Object.assign(new Error('Item not found'), { status: 404 })
  // Below zero there is nothing for a returned piece to be averaged with; only a purchase then says what the pieces cost.
  const unit = was.stock < 0 && o.reason !== 'purchase' ? undefined : o.unitCost
  // Pieces lying there without a cost price turn out to be worth something: that is not profit of this purchase, so it is written apart from it.
  if (unit && !was.cost_paise && was.stock > 0) { await moveStock(k, { shopId: o.shopId, itemId: o.itemId, change: 0, setCost: unit, reason: 'revalue', note: 'Cost price now known', day: o.day, branchId: o.branchId, userId: o.userId }); was.cost_paise = unit }
  const cost = o.setCost ?? (unit === undefined ? was.cost_paise : averageCost(was.stock, was.cost_paise, o.change, unit)), stock: number = was.stock + o.change
  await k('items').where({ id: o.itemId, shop_id: o.shopId }).update({ stock, cost_paise: cost, updated_at: k.fn.now() })
  if (o.branchId && o.change) await k('branch_stock').insert({ shop_id: o.shopId, branch_id: o.branchId, item_id: o.itemId, qty: o.change }).onConflict(['shop_id', 'item_id', 'branch_id']).merge({ qty: k.raw('branch_stock.qty + ?', [o.change]) })
  await k('stock_movements').insert({ shop_id: o.shopId, item_id: o.itemId, change: o.change, stock_after: stock, value: stock * cost - was.stock * was.cost_paise, reason: o.reason, ref_type: o.refType, ref_id: o.refId, note: o.note, branch_id: o.branchId ?? null, day: o.day, created_by: o.userId })
  return stock
}

/** Public product reference for QR labels: 'P' + 11 random base32 characters. */
export const newQrCode = () => 'P' + Array.from(crypto.getRandomValues(new Uint8Array(11)), b => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('')
