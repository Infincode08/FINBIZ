import type { Knex } from 'knex'

/** The only way stock changes: updates the item and writes a movement row in the same transaction. */
export async function moveStock(k: Knex, o: { shopId: number; itemId: number; change: number; reason: string; refType?: string; refId?: number; note?: string; userId?: number }) {
  const [it] = await k('items').where({ id: o.itemId, shop_id: o.shopId }).update({ stock: k.raw('stock + ?', [o.change]), updated_at: k.fn.now() }).returning(['id', 'stock'])
  if (!it) throw Object.assign(new Error('Item not found'), { status: 404 })
  await k('stock_movements').insert({ shop_id: o.shopId, item_id: o.itemId, change: o.change, stock_after: it.stock, reason: o.reason, ref_type: o.refType, ref_id: o.refId, note: o.note, created_by: o.userId })
  return it.stock as number
}

/** Public product reference for QR labels: 'P' + 11 random base32 characters. */
export const newQrCode = () => 'P' + Array.from(crypto.getRandomValues(new Uint8Array(11)), b => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('')
