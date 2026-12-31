// Money is stored in paise (integers) everywhere. Only these helpers convert to and from rupees.
const f0 = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 })
const f2 = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const rs = (paise: number | string | null | undefined) => {
  const n = Number(paise ?? 0),
    a = Math.abs(n)
  return (n < 0 ? '-' : '') + '₹' + (a % 100 === 0 ? f0.format(a / 100) : f2.format(a / 100))
}
/** "125.5" → 12550. Returns null for anything that is not a plain amount. No floats, so no 0.1+0.2 errors. */
export function toPaise(v: string): number | null {
  const m = v
    .trim()
    .replace(/,/g, '')
    .match(/^(\d{1,9})(?:\.(\d{1,2}))?$/)
  return m ? Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0')) : null
}
export const fromPaise = (p: number) => (p % 100 === 0 ? String(p / 100) : (p / 100).toFixed(2))
// Dates follow the SHOP's time zone (what the server uses for reports), not the phone's.
let tz: string | undefined
export const setShopTz = (z?: string) => {
  tz = z || undefined
}
const ymd = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: tz })
export const today = () => ymd(new Date())
export const daysAgo = (n: number) => ymd(new Date(Date.now() - n * 86400000))
export const dmy = (d: string | Date) => new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
export const hm = (d: string | Date) => new Date(d).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
export const modeName = (m: string) => (m === 'upi' ? 'UPI' : m[0].toUpperCase() + m.slice(1))
