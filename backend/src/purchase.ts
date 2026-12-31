// Purchase arithmetic, shared with the offline demo. Money in paise.
export type GstType = 'none' | 'included' | 'extra'

/** One line of a supplier's bill. `claim`: the shop gets this GST back, so it is not part of what the goods cost. */
export function lineMath(qty: number, cost: number, rate: number, type: GstType, claim: boolean) {
  const amount = qty * cost,
    r = type === 'none' ? 0 : rate
  const taxable = type === 'included' ? Math.round((amount * 100) / (100 + r)) : amount
  const tax = type === 'included' ? amount - taxable : Math.round((taxable * r) / 100),
    total = taxable + tax
  return { taxable, tax, total, unit: qty ? Math.round((claim ? taxable : total) / qty) : 0 }
}
export const splitGst = (tax: number, inter: boolean) =>
  inter ? { cgst: 0, sgst: 0, igst: tax } : { cgst: Math.floor(tax / 2), sgst: tax - Math.floor(tax / 2), igst: 0 }

/** Weighted average cost after pieces come in at `unit` each. Missing cost (0) or no stock: the new cost is the only one known. */
export const averageCost = (stock: number, cost: number, qty: number, unit: number) =>
  stock <= 0 || !cost ? unit : !unit ? cost : Math.round((stock * cost + qty * unit) / (stock + qty))
