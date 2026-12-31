import type { Request } from 'express'
import { httpError } from './util'

/** Refuses a change dated inside a closed financial year. */
export async function openDay(req: Request, ...days: (string | null | undefined)[]) {
  const b = await req.db('books').where({ shop_id: req.auth.shopId }).first('locked_to')
  if (b?.locked_to && days.some(d => d && d <= b.locked_to))
    throw httpError(409, `The books are closed up to ${b.locked_to}. The owner can reopen that year in Accounts.`, 'YEAR_CLOSED')
}
