import { rupees } from './csv'
import type { Module, Permission } from './access'
import { minutes } from './attendance'

// What every export file holds. Pure, so the offline demo writes exactly the same files as the server.
type Row = Record<string, any>
type Cell = string | number | null | undefined
/** heading, value, and the permission someone needs to see that column */
type Col = [string, (r: Row) => Cell, Permission?]
export type Section = { key: string; module: Module; title: string; perm?: Permission; cols: Col[] }
export type Table = { key: string; title: string; head: string[]; rows: Cell[][] }

const f = (k: string) => (r: Row) => r[k], rs = (k: string) => (r: Row) => r[k] == null ? '' : rupees(Number(r[k]))
const yes = (k: string) => (r: Row) => r[k] ? 'Yes' : 'No', words = (k: string) => (r: Row) => String(r[k] ?? '').replace(/_/g, ' ')

export const SECTIONS: Section[] = [
  { key: 'bills', module: 'billing', title: 'Bills', cols: [['Bill no', f('bill_no')], ['Date', f('at')], ['Customer', f('customer_name')], ['Mobile', f('customer_mobile')], ['Status', f('status')], ['Payment', f('payment_status')], ['Paid by', f('pay_mode')], ['Subtotal', rs('subtotal')], ['Discount', rs('discount')], ['Taxable', rs('taxable')], ['CGST', rs('cgst')], ['SGST', rs('sgst')], ['IGST', rs('igst')], ['Round off', rs('round_off')], ['Total', rs('total')], ['Paid', rs('amount_paid')], ['Due', r => rupees(r.status === 'active' ? r.total - r.amount_paid : 0)], ['Cost', rs('cost'), 'see_profit'], ['Profit', rs('profit'), 'see_profit'], ['Cancel reason', f('cancel_reason')]] },
  { key: 'bill_items', module: 'billing', title: 'Items sold', cols: [['Bill no', f('bill_no')], ['Date', f('at')], ['Status', f('status')], ['Item', f('name')], ['HSN', f('hsn')], ['Quantity', f('qty')], ['Price', rs('price_paise')], ['Item discount', rs('discount_paise')], ['Taxable', rs('taxable_paise')], ['GST %', r => Number(r.gst_rate)], ['Cost each', rs('cost_paise'), 'see_profit'], ['Profit', r => rupees(r.taxable_paise - r.cost_paise * r.qty), 'see_profit']] },
  { key: 'payments', module: 'billing', title: 'Payments received and refunded', cols: [['Date', f('at')], ['Bill no', f('bill_no')], ['Customer', f('customer_name')], ['Type', r => ({ bill: 'With the bill', khata: 'Udhaar received', refund: 'Refund' } as Row)[r.kind] ?? r.kind], ['Amount', rs('amount')], ['Method', f('mode')], ['Reference', f('reference')], ['Note', f('note')]] },
  { key: 'stock', module: 'inventory', title: 'Products and stock now', cols: [['Product', f('name')], ['SKU', f('sku')], ['Barcode', f('barcode')], ['Category', f('category')], ['Brand', f('brand')], ['HSN', f('hsn')], ['GST %', r => Number(r.gst_rate)], ['Supplier', f('supplier_name')], ['Stock', f('stock')], ['Low stock alert at', f('low_stock_at')], ['Cost', rs('cost_paise'), 'see_profit'], ['MRP', rs('mrp_paise')], ['Price', rs('price_paise')], ['Stock value at cost', r => rupees(Math.max(0, r.stock) * r.cost_paise), 'see_profit'], ['Stock value at price', r => rupees(Math.max(0, r.stock) * r.price_paise)]] },
  { key: 'stock_history', module: 'inventory', title: 'Stock movements', cols: [['Date', f('at')], ['Product', f('name')], ['Change', f('change')], ['Stock after', f('stock_after')], ['Reason', words('reason')], ['Note', f('note')]] },
  { key: 'customers', module: 'customers', title: 'Customers', cols: [['Name', f('name')], ['Mobile', f('mobile')], ['WhatsApp', f('whatsapp')], ['Email', f('email')], ['Address', f('address')], ['Bills', f('visits')], ['Total bought', rs('spent')], ['Udhaar balance', rs('balance')], ['Added on', f('at')]] },
  { key: 'udhaar', module: 'customers', title: 'Udhaar ledger', cols: [['Date', f('at')], ['Customer', f('customer_name')], ['Mobile', f('customer_mobile')], ['Udhaar given', r => r.amount > 0 ? rupees(r.amount) : ''], ['Received', r => r.amount < 0 ? rupees(-r.amount) : ''], ['Method', r => r.mode === 'bill' ? '' : r.mode], ['Due date', f('due_date')], ['Note', f('note')]] },
  { key: 'purchases', module: 'purchases', title: 'Purchases', perm: 'manage_purchases', cols: [['Order no', f('po_no')], ['Date', f('bill_date')], ['Supplier', f('supplier_name')], ['Supplier mobile', f('supplier_mobile')], ['Supplier bill no', f('supplier_bill_no')], ['Status', f('status')], ['Total', rs('total')], ['Paid', rs('paid')], ['Pending', r => rupees(['received', 'partial'].includes(r.status) ? r.total - r.paid : 0)], ['Notes', f('notes')]] },
  { key: 'purchase_items', module: 'purchases', title: 'Items purchased', perm: 'manage_purchases', cols: [['Order no', f('po_no')], ['Date', f('bill_date')], ['Supplier', f('supplier_name')], ['Item', f('name')], ['Ordered', f('qty')], ['Received', f('received_qty')], ['Cost each', rs('cost_paise')], ['Received value', r => rupees(r.received_qty * r.cost_paise)]] },
  { key: 'suppliers', module: 'purchases', title: 'Suppliers', perm: 'manage_purchases', cols: [['Name', f('name')], ['Mobile', f('mobile')], ['Address', f('address')], ['You owe', rs('owed')]] },
  { key: 'expenses', module: 'expenses', title: 'Expenses', perm: 'manage_expenses', cols: [['Date', f('spent_on')], ['Category', f('category_name')], ['Description', f('title')], ['Amount', rs('amount')], ['Method', f('mode')], ['Notes', f('notes')]] },
  { key: 'employees', module: 'employees', title: 'Employees', perm: 'manage_employees', cols: [['Name', f('name')], ['Mobile', f('mobile')], ['Role', f('role')], ['Joined on', f('joining_date')], ['Status', f('status')], ['Salary type', f('salary_type'), 'view_salary'], ['Salary', rs('salary_paise'), 'view_salary'], ['Address', f('address')], ['Notes', f('notes')]] },
  { key: 'salaries', module: 'employees', title: 'Salary payments', perm: 'view_salary', cols: [['Paid on', f('paid_on')], ['Employee', f('name')], ['For month', f('period')], ['Amount', rs('amount')], ['Method', f('mode')], ['Note', f('note')]] },
  { key: 'attendance', module: 'employees', title: 'Attendance', perm: 'manage_employees', cols: [['Date', f('day')], ['Employee', f('name')], ['Status', words('status')], ['In', f('in_time')], ['Out', f('out_time')], ['Hours', r => minutes(r as { day: string; status: string }) ? (minutes(r as { day: string; status: string }) / 60).toFixed(2) : '']] },
  { key: 'offers', module: 'offers', title: 'Offers and coupons', perm: 'manage_offers', cols: [['Name', f('name')], ['Code', f('code')], ['Type', r => ({ pct: 'Percent off', flat: 'Amount off', bxgy: 'Buy X get Y' } as Row)[r.type] ?? r.type], ['Value', r => r.type === 'bxgy' ? `Buy ${r.buy_qty} get ${r.get_qty}` : Number(r.value)], ['Minimum bill', rs('min_bill_paise')], ['Starts', f('starts')], ['Ends', f('ends')], ['On', yes('active')], ['Times used', f('used')], ['Sales with it', rs('earned')]] },
]

export const table = (s: Section, rows: Row[], can: (p: Permission) => boolean): Table => {
  const cols = s.cols.filter(c => !c[2] || can(c[2]))
  return { key: s.key, title: s.title, head: cols.map(c => c[0]), rows: rows.map(r => cols.map(c => c[1](r))) }
}
/** One section is a plain table. Several go one below another, each with its own title and headings. */
export const stacked = (tables: Table[], intro: Cell[][] = []) => tables.length === 1 && !intro.length ? [tables[0].head, ...tables[0].rows]
  : [...intro, ...tables.flatMap(t => [[], [t.title.toUpperCase()], t.head, ...(t.rows.length ? t.rows : [['Nothing in this period']])])]
