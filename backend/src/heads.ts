/** Expense heads offered to every shop, and where each stands in the profit and loss account. */
export type HeadKind = 'direct' | 'operating' | 'interest' | 'tax'
const HEADS: [string, HeadKind][] = [
  ['Rent', 'operating'],
  ['Salaries', 'operating'],
  ['Electricity', 'operating'],
  ['Marketing', 'operating'],
  ['Transportation', 'operating'],
  ['Maintenance', 'operating'],
  ['Administrative', 'operating'],
  ['Bank charges', 'operating'],
  ['Material', 'direct'],
  ['Labour', 'direct'],
  ['Packaging', 'direct'],
  ['Loan interest', 'interest'],
  ['Income tax', 'tax'],
]
export const headKind = (name: string): HeadKind => HEADS.find(h => h[0].toLowerCase() === name.trim().toLowerCase())?.[1] ?? 'operating'
