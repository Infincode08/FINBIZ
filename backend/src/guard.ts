import type { Request } from 'express'
import type { Knex } from 'knex'
import { db } from './db'
import { httpError } from './util'

/**
 * Fixed-window rate limit stored in Postgres, so it holds across several API instances.
 * Uses its own connection: a failed login that rolls back its request still counts.
 */
export async function rateLimit(key: string, max: number, windowSec: number) {
  const { rows } = await db.raw(
    `insert into rate_limits (key, window_start, count) values (?, to_timestamp(floor(extract(epoch from now()) / ?) * ?), 1)
     on conflict (key, window_start) do update set count = rate_limits.count + 1 returning count`,
    [key, windowSec, windowSec],
  )
  if (rows[0].count > max) throw httpError(429, 'Too many attempts. Please wait a few minutes and try again.', 'RATE_LIMITED')
}
export const ipOf = (req: Request) => (req.ip ?? 'unknown').slice(0, 64)

type Actor = { type: 'admin' | 'user' | 'system' | 'payer'; id?: number | null }
/** Records a sensitive action. Pass the request transaction so the log commits or rolls back with the change. */
export async function audit(
  k: Knex,
  actor: Actor,
  action: string,
  o: { shopId?: number | null; targetType?: string; targetId?: string | number; meta?: object; ip?: string } = {},
) {
  await k('audit_logs').insert({
    actor_type: actor.type,
    actor_id: actor.id ?? null,
    shop_id: o.shopId ?? null,
    action,
    target_type: o.targetType,
    target_id: o.targetId == null ? null : String(o.targetId),
    meta: JSON.stringify(o.meta ?? {}),
    ip: o.ip,
  })
}
