import type { Knex } from 'knex'
import { sendPush } from './push'

/** Creates an in-app notification for a shop (and queues a push after the surrounding transaction commits). */
export async function notifyShop(k: Knex, shopId: number, n: { kind: string; title: string; body: string; userId?: number; data?: object }) {
  const [row] = await k('notifications').insert({ shop_id: shopId, user_id: n.userId ?? null, kind: n.kind, title: n.title, body: n.body, data: JSON.stringify(n.data ?? {}) }).returning('id')
  // Push is attempted by the notifier job (so a slow push provider never blocks or rolls back the business action).
  return row.id as number
}
void sendPush
