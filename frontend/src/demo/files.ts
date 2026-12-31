// CSV and backup files made on the phone.
import { csv, rupees } from '../../../backend/src/csv'
import { SECTIONS, stacked, table } from '../../../backend/src/exports'
import { type Any, db, notInDemo, ymd } from './store'
import { custView, expenses, inRange, itemView, poView, supplierView } from './views'

/** The rows behind each export file, in the server's shape. */
function exportRows(key: string, from: string, to: string): Any[] {
  const at = (iso: string) => ({ at: `${ymd(iso)} ${new Date(iso).toTimeString().slice(0, 5)}` }),
    on = (d: string) => d >= from && d <= to,
    bills = db.bills.filter(b => inRange(b.bill.created_at, from, to)),
    pos = db.purchases.map(poView).filter(p => on(p.bill_date))
  const cust = (id: number | null) => db.customers.find(c => c.id === id),
    emp = (id: number) => db.employees.find(e => e.id === id)?.name
  switch (key) {
    case 'bills':
      return bills.map(b => ({ ...b.bill, ...at(b.bill.created_at) }))
    case 'bill_items':
      return bills.flatMap(b =>
        b.lines.map((l: Any) => ({ ...l, bill_no: b.bill.bill_no, status: b.bill.status, ...at(b.bill.created_at) })),
      )
    case 'payments':
      return db.bills
        .flatMap(b =>
          b.payments.map((p: Any) => ({ ...p, bill_no: b.bill.bill_no, customer_name: b.bill.customer_name, ...at(p.received_at) })),
        )
        .filter(p => inRange(p.received_at, from, to))
    case 'stock':
      return db.items.filter(i => i.active).map(itemView)
    case 'stock_history':
      return db.moves
        .filter(m => inRange(m.created_at, from, to))
        .map(m => ({ ...m, name: db.items.find(i => i.id === m.item_id)?.name, ...at(m.created_at) }))
    case 'customers':
      return db.customers.map(c => ({ ...custView(c), ...at(c.created_at) }))
    case 'udhaar':
      return db.ledger
        .filter(l => inRange(l.created_at, from, to))
        .map(l => ({ ...l, customer_name: cust(l.customer_id)?.name, customer_mobile: cust(l.customer_id)?.mobile, ...at(l.created_at) }))
    case 'purchases':
      return pos
    case 'purchase_items':
      return pos.flatMap(p =>
        p.lines.map((l: Any) => ({
          ...l,
          received_qty: l.received,
          cost_paise: l.cost,
          po_no: p.po_no,
          bill_date: p.bill_date,
          supplier_name: p.supplier_name,
        })),
      )
    case 'suppliers':
      return db.suppliers.map(supplierView)
    case 'expenses':
      return db.expenses.filter(e => on(e.spent_on))
    case 'employees':
      return db.employees
    case 'salaries':
      return db.salaries.filter(p => on(p.paid_on)).map(p => ({ ...p, name: emp(p.employee_id) }))
    case 'attendance':
      return db.attendance
        .filter(a => on(a.day))
        .sort((a, b) => a.day.localeCompare(b.day))
        .map(a => ({ ...a, name: emp(a.employee_id) }))
    case 'offers':
      return db.offers
  }
  return []
}

/** What the demo gives for a download: the same CSV columns as the server, or the saved backup. */
export function demoFile(path: string): Blob {
  const [p, qs = ''] = path.split('?'),
    q = new URLSearchParams(qs),
    today = ymd(new Date()),
    text = (rows: Parameters<typeof csv>[0]) => new Blob([csv(rows)], { type: 'text/csv' })
  if (p === '/reports/sales.csv')
    return text([
      [
        'Bill no',
        'Date',
        'Customer',
        'Mobile',
        'Status',
        'Payment',
        'Subtotal',
        'Discount',
        'Taxable',
        'CGST',
        'SGST',
        'IGST',
        'Total',
        'Paid',
        'Due',
      ],
      ...db.bills
        .map(b => b.bill)
        .filter(b => inRange(b.created_at, q.get('from') ?? today, q.get('to') ?? today))
        .map(b => [
          b.bill_no,
          b.created_at,
          b.customer_name,
          b.customer_mobile,
          b.status,
          b.payment_status,
          ...[b.subtotal, b.discount, b.taxable, b.cgst, b.sgst, b.igst, b.total, b.amount_paid, b.total - b.amount_paid].map(rupees),
        ]),
    ])
  if (p === '/expenses/export.csv')
    return text([
      ['Date', 'Category', 'Description', 'Amount (INR)', 'Payment method', 'Notes'],
      ...expenses(q)
        .entries.reverse()
        .map(e => [e.spent_on, e.category_name, e.title, rupees(e.amount), e.mode, e.notes]),
    ])
  const what = p.match(/^\/export\/(\w+)\.csv$/)?.[1]
  if (what) {
    const from = q.get('from') ?? today,
      to = q.get('to') ?? today,
      tables = SECTIONS.filter(x => what === 'all' || x.key === what).map(x => table(x, exportRows(x.key, from, to), () => true))
    return text(what === 'all' ? stacked(tables, [[db.shopName], ['From', from, 'To', to]]) : stacked(tables))
  }
  if (/^\/backups\/\d+\/download$/.test(p) && db.backup) return new Blob([db.backup.data], { type: 'application/json' })
  throw notInDemo()
}
