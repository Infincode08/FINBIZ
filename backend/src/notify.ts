import type { Knex } from 'knex'

/** Creates an in-app notification for a shop. "pending": the scheduler sends the push within a minute, so a slow push provider never blocks or rolls back the business action. */
export async function notifyShop(
  k: Knex,
  shopId: number,
  n: { kind: string; title: string; body: string; userId?: number; data?: object },
) {
  const [row] = await k('notifications')
    .insert({
      shop_id: shopId,
      user_id: n.userId ?? null,
      kind: n.kind,
      title: n.title,
      body: n.body,
      data: JSON.stringify(n.data ?? {}),
      push_status: 'pending',
    })
    .returning('id')
  return row.id as number
}
