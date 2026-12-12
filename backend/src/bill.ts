// All money is in paise (integers) so totals are exact.
export type Line = { itemId?: number; name: string; hsn?: string; gst: number; qty: number; price: number; cost: number; disc?: number }
export type GstMode = 'none' | 'regular' | 'composition'
export type Totals = {
  sub: number; disc: number; taxable: number; cgst: number; sgst: number; igst: number
  roundOff: number; total: number; cost: number; profit: number; lineTaxable: number[]
}

/** price is what the customer sees per piece; `inclusive` means that price already contains GST. */
export function calcTotals(lines: Line[], discount: number, mode: GstMode, inclusive = true, interState = false): Totals {
  const gross = lines.reduce((s, l) => s + l.price * l.qty, 0)
  const lineDisc = lines.reduce((s, l) => s + Math.min(l.disc ?? 0, l.price * l.qty), 0)
  const sub = gross - lineDisc // value after item-level discounts
  const inv = Math.min(Math.max(0, Math.round(discount)), sub)
  const disc = lineDisc + inv
  let left = inv, taxable = 0, tax = 0
  const lineTaxable: number[] = []
  lines.forEach((l, i) => {
    const amt = l.price * l.qty - Math.min(l.disc ?? 0, l.price * l.qty)
    // spread the invoice discount over lines by value; the last line takes the remainder
    const share = i === lines.length - 1 ? left : Math.round(inv * amt / (sub || 1))
    left -= share
    const net = amt - share
    const rate = mode === 'regular' ? l.gst : 0
    const t = inclusive ? net - Math.round(net * 100 / (100 + rate)) : Math.round(net * rate / 100)
    taxable += inclusive ? net - t : net
    lineTaxable.push(inclusive ? net - t : net)
    tax += t
  })
  const igst = interState ? tax : 0
  const cgst = interState ? 0 : Math.floor(tax / 2)
  const sgst = interState ? 0 : tax - cgst
  const raw = taxable + tax
  const total = Math.round(raw / 100) * 100 // round to whole rupees
  const cost = lines.reduce((s, l) => s + l.cost * l.qty, 0)
  return { sub: gross, disc, taxable, cgst, sgst, igst, roundOff: total - raw, total, cost, profit: taxable - cost, lineTaxable }
}

export function fyLabel(d = new Date()) {
  const y = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1
  return `${String(y).slice(2)}-${String(y + 1).slice(2)}`
}

export const billNo = (prefix: string, seq: number, d = new Date()) => `${prefix}${fyLabel(d)}/${String(seq).padStart(4, '0')}`

const whole = new Intl.NumberFormat('en-IN'), dec = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const rs = (paise: number) => (paise < 0 ? '−₹' : '₹') + (paise % 100 ? dec : whole).format(Math.abs(paise) / 100)
export const toPaise = (rupees: string | number) => Math.round(Number(rupees || 0) * 100)
