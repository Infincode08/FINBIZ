import type { Cell, Table } from './exports'
import { lineTaxes } from './returns'
import { rupees } from './csv'

// GST papers for the CA. Pure. Paise throughout; a sale that was cancelled or came back counts with a minus sign in the period it did.
export type Tax = { cgst: number; sgst: number; igst: number }
export type GstDoc = Tax & {
  sign: 1 | -1
  total: number
  round_off: number
  lines: { hsn: string | null; gst_rate: number; qty: number; taxable_paise: number }[]
}
type Row = Tax & { taxable: number; qty: number }
const none = (): Row => ({ taxable: 0, cgst: 0, sgst: 0, igst: 0, qty: 0 })

/** Sales by rate and by HSN. Each bill's GST is shared over its lines so that the lines add up exactly to the bill. */
export function salesGst(docs: GstDoc[]) {
  const rate = new Map<number, Row>(),
    hsn = new Map<string, Row & { hsn: string; rate: number }>(),
    all = none()
  for (const d of docs) {
    const tax = lineTaxes(d, d.lines),
      whole = d.cgst + d.sgst + d.igst
    let c = 0
    d.lines.forEach((l, i) => {
      // CGST gets the smaller half on the bill as a whole; the running total keeps both halves exact
      const before = c
      c += tax[i]
      const part = (n: number) => (whole ? Math.floor((n * c) / whole) - Math.floor((n * before) / whole) : 0)
      const igst = d.igst ? tax[i] : 0,
        cgst = d.igst ? 0 : part(d.cgst),
        sgst = tax[i] - igst - cgst
      const r = whole ? l.gst_rate : 0,
        k = `${l.hsn ?? ''}|${r}`
      const into = [
        all,
        rate.get(r) ?? rate.set(r, none()).get(r)!,
        hsn.get(k) ?? hsn.set(k, { ...none(), hsn: l.hsn ?? '', rate: r }).get(k)!,
      ]
      for (const x of into) {
        x.taxable += d.sign * l.taxable_paise
        x.cgst += d.sign * cgst
        x.sgst += d.sign * sgst
        x.igst += d.sign * igst
        x.qty += d.sign * l.qty
      }
    })
  }
  return {
    byRate: [...rate].map(([r, v]) => ({ rate: r, ...v })).sort((a, b) => a.rate - b.rate),
    byHsn: [...hsn.values()].sort((a, b) => b.taxable - a.taxable),
    total: all,
  }
}

/** Uses input credit against output tax in the order the law sets (sections 49 to 49B, Rule 88A): IGST credit first (against IGST, then CGST and SGST),
 * then CGST against CGST and IGST, SGST against SGST and IGST. CGST and SGST never pay each other. */
export function setOff(output: Tax, input: Tax) {
  const due = { ...output },
    left = { ...input }
  // More returned than sold: that is credit, not negative tax.
  for (const t of ['cgst', 'sgst', 'igst'] as const) {
    if (due[t] < 0) {
      left[t] -= due[t]
      due[t] = 0
    }
    if (left[t] < 0) {
      due[t] -= left[t]
      left[t] = 0
    }
  }
  const use = (from: keyof Tax, to: keyof Tax) => {
    const n = Math.min(left[from], due[to])
    left[from] -= n
    due[to] -= n
  }
  use('igst', 'igst')
  // Rule 88A leaves the split of the rest of IGST between CGST and SGST open: first where their own credit falls short, so that no credit is stranded.
  for (const t of ['cgst', 'sgst'] as const) {
    const n = Math.min(left.igst, Math.max(0, due[t] - left[t]))
    left.igst -= n
    due[t] -= n
  }
  use('igst', 'cgst')
  use('igst', 'sgst')
  use('cgst', 'cgst')
  use('sgst', 'sgst')
  use('cgst', 'igst')
  use('sgst', 'igst')
  return { pay: due, payTotal: due.cgst + due.sgst + due.igst, carry: left, carryTotal: left.cgst + left.sgst + left.igst }
}

const add = (a: Tax, b: Tax): Tax => ({ cgst: a.cgst + b.cgst, sgst: a.sgst + b.sgst, igst: a.igst + b.igst })
/** GST is settled month by month: credit left over from one month pays the next, never an earlier one. `brought`: credit from before. */
export function payMonths(months: { output: Tax; input: Tax }[], brought: Tax) {
  let pay: Tax = { cgst: 0, sgst: 0, igst: 0 },
    carry = brought
  for (const x of months) {
    const r = setOff(x.output, add(x.input, carry))
    pay = add(pay, r.pay)
    carry = r.carry
  }
  return { pay, payTotal: pay.cgst + pay.sgst + pay.igst, carry, carryTotal: carry.cgst + carry.sgst + carry.igst }
}
export const halfEach = (n: number): Tax => ({ cgst: Math.floor(n / 2), sgst: Math.ceil(n / 2), igst: 0 })
/** A composition shop pays a part of its turnover itself. shortcut: 1% is the rate for shops that trade or make goods; restaurants pay 5%, add a setting when one signs up. */
export const compositionTax = (turnover: number) => Math.round(Math.max(0, turnover) / 100)

const m = (n: number): Cell => rupees(n)
type Buy = Tax & { taxable: number; total: number; itc: boolean }
export function gstTables(
  s: ReturnType<typeof salesGst>,
  buy: { bought: Buy; returned: Buy },
  set: ReturnType<typeof setOff>,
  output: Tax,
  input: Tax,
  brought: Tax,
): Table[] {
  return [
    {
      key: 'gst_rate',
      title: 'Sales by GST rate',
      head: ['GST %', 'Taxable value', 'CGST', 'SGST', 'IGST', 'Total GST'],
      rows: [
        ...s.byRate.map((r): Cell[] => [r.rate, m(r.taxable), m(r.cgst), m(r.sgst), m(r.igst), m(r.cgst + r.sgst + r.igst)]),
        ['Total', m(s.total.taxable), m(s.total.cgst), m(s.total.sgst), m(s.total.igst), m(s.total.cgst + s.total.sgst + s.total.igst)],
      ],
    },
    {
      key: 'gst_hsn',
      title: 'Sales by HSN',
      head: ['HSN', 'GST %', 'Quantity', 'Taxable value', 'CGST', 'SGST', 'IGST'],
      rows: s.byHsn.map(r => [r.hsn || 'Not given', r.rate, r.qty, m(r.taxable), m(r.cgst), m(r.sgst), m(r.igst)]),
    },
    {
      key: 'gst_buy',
      title: 'Purchases',
      head: ['', 'Taxable value', 'CGST', 'SGST', 'IGST', 'Total'],
      rows: [
        ['Received', buy.bought],
        ['Returned to suppliers', buy.returned],
      ].map(([l, b]) => {
        const x = b as Buy
        return [l as string, m(x.taxable), m(x.cgst), m(x.sgst), m(x.igst), m(x.total)]
      }),
    },
    {
      key: 'gst_pay',
      title: 'GST to pay',
      head: ['', 'CGST', 'SGST', 'IGST', 'Total'],
      rows: (
        [
          ['GST on sales', output],
          ['Input tax credit', input],
          ['Credit from earlier months', brought],
          ['To pay', set.pay],
          ['Credit carried forward', set.carry],
        ] as [string, Tax][]
      ).map(([l, t]) => [l, m(t.cgst), m(t.sgst), m(t.igst), m(t.cgst + t.sgst + t.igst)]),
    },
  ]
}
