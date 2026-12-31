import { rs } from './money'

export type BillDetail = { bill: any; lines: any[]; shop: any; payments?: any[] }

/** Plain-text receipt, `w` characters wide (32 for 58mm paper, 48 for 80mm). Used for WhatsApp/share and for printing. */
export function receiptText(d: BillDetail, w = 32): string[] {
  const { bill: b, lines, shop: s } = d
  const c = (x: string) => ' '.repeat(Math.max(0, Math.floor((w - x.length) / 2))) + x
  const two = (l: string, r: string) =>
    l.length + r.length >= w ? l.slice(0, w - r.length - 1) + ' ' + r : l + ' '.repeat(w - l.length - r.length) + r
  const rule = '-'.repeat(w)
  const out: string[] = [
    c(s.name),
    ...(s.address ? [c(s.address)] : []),
    ...(s.city ? [c(s.city)] : []),
    ...(s.mobile ? [c('Ph: ' + s.mobile)] : []),
    ...(s.gstin ? [c('GSTIN: ' + s.gstin)] : []),
    rule,
    two('Bill: ' + b.bill_no, new Date(b.created_at).toLocaleDateString('en-IN')),
    ...(b.customer_name ? ['Customer: ' + b.customer_name] : []),
    rule,
  ]
  for (const l of lines) {
    out.push(l.name.slice(0, w))
    out.push(two(`  ${l.qty} x ${rs(l.price_paise)}`, rs(l.price_paise * l.qty - (l.discount_paise ?? 0))))
  }
  out.push(rule, two('Subtotal', rs(b.subtotal)))
  if (b.discount) out.push(two('Discount', '-' + rs(b.discount)))
  if (b.cgst) out.push(two('CGST', rs(b.cgst)), two('SGST', rs(b.sgst)))
  if (b.igst) out.push(two('IGST', rs(b.igst)))
  if (b.round_off) out.push(two('Round off', rs(b.round_off)))
  out.push(two('TOTAL', rs(b.total)))
  if (b.returned) out.push(two('Returned', '-' + rs(b.returned)))
  out.push(two('Paid', rs(b.amount_paid)))
  if (b.total - (b.returned ?? 0) > b.amount_paid) out.push(two('Due', rs(b.total - (b.returned ?? 0) - b.amount_paid)))
  out.push(rule, c(s.bill_footer || 'Thank you! Visit again'))
  if (b.status === 'cancelled') out.unshift(c('*** CANCELLED ***'))
  return out
}

// ---- ESC/POS bytes for thermal printers ----
const enc = new TextEncoder()
export const ESC_INIT = [0x1b, 0x40],
  ESC_CUT = [0x0a, 0x0a, 0x0a, 0x1d, 0x56, 0x00] // feed + cut (ignored by printers without a cutter)
export const ascii = (s: string) => enc.encode(s.replace(/₹/g, 'Rs.').replace(/[^\x20-\x7e]/g, '?')) // printers take ASCII; ₹ and Hindi would print as junk
export function escpos(lines: string[]): Uint8Array {
  const parts: number[] = [...ESC_INIT]
  for (const l of lines) parts.push(...ascii(l), 0x0a)
  return Uint8Array.from([...parts, ...ESC_CUT])
}

export const waLink = (mobile: string | undefined, text: string) =>
  `https://wa.me/${mobile ? '91' + mobile.replace(/\D/g, '').slice(-10) : ''}?text=${encodeURIComponent(text)}`
