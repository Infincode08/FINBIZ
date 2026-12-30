import { splitGst } from './purchase'

// Part returns of a bill. Pure, so the server and the offline demo refund the same amount.
type Bill = { total: number; taxable: number; cgst: number; sgst: number; igst: number; inter_state: boolean; returned: number; amount_paid: number }
type Line = { id: number; qty: number; returned_qty: number; taxable_paise: number; cost_paise: number; gst_rate: number }

/** GST of each line, adding up exactly to the GST on the bill. */
export function lineTaxes(b: Pick<Bill, 'cgst' | 'sgst' | 'igst'>, lines: Pick<Line, 'taxable_paise' | 'gst_rate'>[]) {
  const all = b.cgst + b.sgst + b.igst
  const t = lines.map(l => all ? Math.round(l.taxable_paise * l.gst_rate / 100) : 0)
  let left = all - t.reduce((s, x) => s + x, 0)
  // the paise lost to rounding go to the largest taxed line
  if (left && t.length) { const big = t.indexOf(Math.max(...t)); t[big] += left; left = 0 }
  return t
}

/** What coming back is worth. Counted from the start of the bill each time, so returning everything in parts gives back exactly the bill. */
export function returnMath<L extends Line>(b: Bill, lines: L[], back: { lineId: number; qty: number }[]) {
  const tax = lineTaxes(b, lines), upto = (x: number, l: L, n: number) => Math.round(x * n / l.qty)
  let before = 0, after = 0, taxable = 0, cost = 0, all = true
  const out = lines.flatMap((l, i) => {
    const qty = back.filter(x => x.lineId === l.id).reduce((s, x) => s + x.qty, 0), now = l.returned_qty + qty
    before += upto(tax[i], l, l.returned_qty); after += upto(tax[i], l, now)
    if (now < l.qty) all = false
    if (!qty) return []
    const t = upto(l.taxable_paise, l, now) - upto(l.taxable_paise, l, l.returned_qty), c = l.cost_paise * qty
    taxable += t; cost += c
    return [{ line: l, qty, taxable: t, tax: upto(tax[i], l, now) - upto(tax[i], l, l.returned_qty) }]
  })
  const a = splitGst(after, b.inter_state), z = splitGst(before, b.inter_state), raw = taxable + after - before
  const total = Math.min(b.total - b.returned, all ? b.total - b.returned : Math.round(raw / 100) * 100)
  const owed = b.total - b.returned - b.amount_paid, offUdhaar = Math.min(Math.max(0, owed), total)
  return { lines: out, taxable, cgst: a.cgst - z.cgst, sgst: a.sgst - z.sgst, igst: a.igst - z.igst, roundOff: total - raw, total, cost, offUdhaar, refund: total - offUdhaar }
}
