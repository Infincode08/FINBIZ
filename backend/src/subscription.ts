import type { Knex } from 'knex'
import { localDate } from './util'

// Dates in a subscription are calendar days in the SHOP's time zone (default Asia/Kolkata).
// sub_expires_at stores the exclusive end: local midnight after the last valid day.

/** Local midnight of a YYYY-MM-DD date in a time zone, as an instant. */
async function localMidnight(k: Knex, date: string, tz: string): Promise<Date> {
  const { rows } = await k.raw('select (?::date)::timestamp at time zone ? as t', [date, tz])
  return rows[0].t
}
const addDays = (date: string, n: number) => {
  const d = new Date(date + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
const addMonths = (date: string, n: number) => {
  // 31 Jan + 1 month = 28/29 Feb (clamped)
  const [y, m, d] = date.split('-').map(Number),
    t = new Date(Date.UTC(y, m - 1 + n, 1))
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate()
  t.setUTCDate(Math.min(d, last))
  return t.toISOString().slice(0, 10)
}

/** New expiry when granting time. Extends from the current expiry if still running, otherwise from today. */
export async function grantExpiry(
  k: Knex,
  shop: { sub_expires_at: Date | null; timezone: string },
  o: { days?: number; months?: number },
  now = new Date(),
) {
  const running = shop.sub_expires_at && +new Date(shop.sub_expires_at) > +now
  const startDate = running ? localDate(shop.timezone, new Date(shop.sub_expires_at!)) : localDate(shop.timezone, now) // first new day
  const endDate = o.months ? addMonths(startDate, o.months) : addDays(startDate, o.days ?? 0)
  return { startDate, expiresAt: await localMidnight(k, endDate, shop.timezone), restartedFromToday: !running }
}
/** Owner sets "valid through <date>" (that whole day included). */
export const expiryThrough = (k: Knex, lastDay: string, tz: string) => localMidnight(k, addDays(lastDay, 1), tz)
