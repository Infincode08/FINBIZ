// The one-page profit & loss: the same lines for what was planned and what happened. Costs are shown as positive amounts.
export type Plan = Partial<Record<'revenue' | 'cos' | 'other' | 'opex' | 'da' | 'interest' | 'tax', number>>
type Base = { revenue: number; cos: number; other: number; opex: number; da: number; nonOp: number; interest: number; tax: number }

export const SHEET = [
  // key, label, costs less is good, percentage, bold
  ['revenue', 'Revenue'],
  ['cos', 'Cost of sales', true],
  ['gross', 'Gross profit', false, false, true],
  ['grossPct', 'Gross profit %', false, true],
  ['other', 'Other income'],
  ['opex', 'Operating expenses', true],
  ['ebitda', 'EBITDA', false, false, true],
  ['ebitdaPct', 'EBITDA %', false, true],
  ['da', 'Depreciation & amortisation', true],
  ['ebit', 'Operating profit', false, false, true],
  ['ebitPct', 'Operating profit %', false, true],
  ['nonOp', 'Income from outside the business'],
  ['interest', 'Interest paid', true],
  ['pbt', 'Profit before tax', false, false, true],
  ['tax', 'Taxation', true],
  ['pat', 'Net profit', false, false, true],
] as const

function lines(b: Base) {
  const gross = b.revenue - b.cos,
    ebitda = gross + b.other - b.opex,
    ebit = ebitda - b.da,
    pbt = ebit + b.nonOp - b.interest
  const pct = (n: number) => (b.revenue ? Math.round((n * 10000) / b.revenue) / 100 : null)
  return { ...b, gross, ebitda, ebit, pbt, pat: pbt - b.tax, grossPct: pct(gross), ebitdaPct: pct(ebitda), ebitPct: pct(ebit) }
}
/** From the statement's own rows, where costs are negative. */
export function actual(rows: { key: string; amount: number }[]) {
  const r = (k: string) => rows.find(x => x.key === k)?.amount ?? 0
  const other = r('4100') + r('4030'),
    nonOp = r('4200')
  return lines({
    revenue: r('revenue'),
    cos: -r('cogs'),
    other,
    opex: r('gross') + other - r('ebitda'),
    da: r('ebitda') - r('ebit'),
    nonOp,
    interest: r('ebit') + nonOp - r('pbt'),
    tax: r('pbt') - r('pat'),
  })
}
/** `plan` is for one month. */
export const planned = (plan: Plan, months: number) => {
  const m = (k: keyof Plan) => (plan[k] ?? 0) * months
  return lines({
    revenue: m('revenue'),
    cos: m('cos'),
    other: m('other'),
    opex: m('opex'),
    da: m('da'),
    nonOp: 0,
    interest: m('interest'),
    tax: m('tax'),
  })
}
