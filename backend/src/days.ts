import { daysIn } from './attendance'

// Dates are 'YYYY-MM-DD' strings everywhere, so nothing here depends on a time zone.
export { daysIn }
export const addDays = (day: string, n: number) => new Date(Date.parse(day + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10)
export const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 86400000)
export const addMonths = (month: string, n: number) =>
  new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + n, 1)).toISOString().slice(0, 7)
export const monthEnd = (month: string) => `${month}-${String(daysIn(month)).padStart(2, '0')}`
/** The same day of an earlier month; the 31st becomes the last day of a shorter month. */
export const sameDay = (day: string, months: number) => {
  const m = addMonths(day.slice(0, 7), months),
    e = monthEnd(m),
    d = `${m}-${day.slice(8)}`
  return d > e ? e : d
}
/** The stretch of the same length just before: whole months against whole months, anything else by days. */
export function periodBefore(from: string, to: string): [string, string] {
  if (!from.endsWith('-01')) return [addDays(from, -daysBetween(from, to) - 1), addDays(from, -1)]
  const n = monthsIn(from, to).length,
    z = addMonths(to.slice(0, 7), -n)
  return [`${addMonths(from.slice(0, 7), -n)}-01`, to === monthEnd(to.slice(0, 7)) ? monthEnd(z) : sameDay(to, -n)]
}
/** First day of the quarter a day falls in; the quarters of the financial year begin in April, July, October and January. */
export const quarterStart = (day: string) =>
  `${day.slice(0, 5)}${String(Math.floor((Number(day.slice(5, 7)) - 1) / 3) * 3 + 1).padStart(2, '0')}-01`
/** First day of the Indian financial year (April to March) a day falls in. */
export const yearStart = (day: string) => `${Number(day.slice(5, 7)) >= 4 ? day.slice(0, 4) : Number(day.slice(0, 4)) - 1}-04-01`
export const yearEnd = (day: string) => `${Number(yearStart(day).slice(0, 4)) + 1}-03-31`
/** '2026-27' */
export const yearName = (day: string) => {
  const y = Number(yearStart(day).slice(0, 4))
  return `${y}-${String(y + 1).slice(2)}`
}
export const monthsIn = (from: string, to: string) => {
  const out = []
  for (let m = from.slice(0, 7); m <= to.slice(0, 7); m = addMonths(m, 1)) out.push(m)
  return out
}
