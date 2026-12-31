// What every accounts route needs: who may see or change the books, and the figures of a period.
import { type Request } from 'express'
import { type Knex } from 'knex'

import { addDays } from '../../days'
import { balancesOf, headsOf, sync } from '../../journal'
import { can, must } from '../../perm'
import { httpError, localDate } from '../../util'

export const MODES = ['cash', 'upi', 'card', 'bank', 'other'] as const

export const see = async (req: Request) => {
  await must(req, 'view_reports')
  await must(req, 'see_profit')
}
/** Only the owner (or someone given the settings permission) changes the books. */
export const keep = async (req: Request) => {
  if (!(await can(req, 'manage_settings'))) throw httpError(403, 'Only the shop owner can change the accounts', 'FORBIDDEN')
}
/** Brings the journal up to date and says whether the books are open at all. */
export async function ready(req: Request) {
  await see(req)
  const k = req.db,
    sid = req.auth.shopId!
  if (!(await k('books').where({ shop_id: sid }).first('id'))) throw httpError(409, 'Set up the accounts first', 'BOOKS_NOT_OPEN')
  const more = await sync(k, sid, req.auth.timezone, req.auth.userId)
  return { k, sid, more, today: localDate(req.auth.timezone), heads: await headsOf(k, sid) }
}

export const starts = async (k: Knex, sid: number) => (await k('books').where({ shop_id: sid }).first('starts_on')).starts_on as string
/** Balances of a period and everything before it. The opening balances are written on the evening before the accounts start, so a period that
 * begins earlier is counted from their start: otherwise the owner's stock and money of that day would look earned in it. */
export async function twoBalances(k: Knex, sid: number, from: string, to: string, branch?: number | null) {
  const start = await starts(k, sid),
    day = from < start ? start : from
  return Promise.all([balancesOf(k, sid, { to: addDays(day, -1), branch }), balancesOf(k, sid, { from: day, to, branch })])
}
