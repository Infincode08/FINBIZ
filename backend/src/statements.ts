import type { Cell, Table } from './exports'
import { accountName, type Head, type StatementRow, type balanceSheet, type profitAndLoss, type trialBalance } from './books'
import { rupees } from './csv'

// The statements as plain tables, for the Excel and PDF files. Pure.
const rows = (r: StatementRow[]) => r.filter(x => !x.info).map((x): Cell[] => [x.total ? x.label.toUpperCase() : x.label, rupees(x.amount)])
export const pnlTable = (p: ReturnType<typeof profitAndLoss>): Table => ({
  key: 'pnl',
  title: 'Profit and loss',
  head: ['', 'Amount (Rs)'],
  rows: [...rows(p.rows), ['Gross margin %', p.grossMargin ?? ''], ['Net margin %', p.netMargin ?? '']],
})
export const balanceTable = (b: ReturnType<typeof balanceSheet>): Table => ({
  key: 'balance',
  title: 'Balance sheet',
  head: ['', 'Amount (Rs)'],
  rows: [
    ['WHAT THE SHOP OWNS'],
    ...rows(b.assets),
    ['Total', rupees(b.totalAssets)],
    [],
    ['WHAT THE SHOP OWES'],
    ...rows(b.owed),
    ['Total', rupees(b.totalOwed)],
    [],
    ["OWNER'S PART"],
    ...rows(b.equity),
    ['Total', rupees(b.totalEquity)],
  ],
})
export const trialTable = (t: ReturnType<typeof trialBalance>): Table => ({
  key: 'trial',
  title: 'Trial balance',
  head: ['Account', 'Debit (Rs)', 'Credit (Rs)'],
  rows: [
    ...t.rows.map((r): Cell[] => [r.name, r.debit ? rupees(r.debit) : '', r.credit ? rupees(r.credit) : '']),
    ['Total', rupees(t.debit), rupees(t.credit)],
  ],
})
export type JournalRow = { entry_no: number; day: string; narration: string; account: string; debit: number; credit: number }
export const journalTable = (l: JournalRow[], heads: Head[]): Table => ({
  key: 'journal',
  title: 'Journal',
  head: ['Entry', 'Date', 'Details', 'Account', 'Debit (Rs)', 'Credit (Rs)'],
  rows: l.map(x => [
    x.entry_no,
    x.day,
    x.narration,
    accountName(x.account, heads),
    x.debit ? rupees(x.debit) : '',
    x.credit ? rupees(x.credit) : '',
  ]),
})
/** Every account with its opening balance, each entry and a running balance. */
export function generalLedger(opening: Record<string, number>, l: JournalRow[], heads: Head[]): Table {
  const by = new Map<string, JournalRow[]>(),
    side = (n: number) => `${rupees(Math.abs(n))} ${n < 0 ? 'Cr' : 'Dr'}`,
    out: Cell[][] = []
  for (const x of l) (by.get(x.account) ?? by.set(x.account, []).get(x.account)!).push(x)
  for (const a of [...new Set([...Object.keys(opening).filter(x => opening[x]), ...by.keys()])].sort((x, y) =>
    x.localeCompare(y, 'en', { numeric: true }),
  )) {
    let run = opening[a] ?? 0
    out.push([accountName(a, heads).toUpperCase(), '', 'Opening balance', '', '', side(run)])
    for (const x of by.get(a) ?? []) {
      run += x.debit - x.credit
      out.push(['', x.day, `${x.entry_no} · ${x.narration}`, x.debit ? rupees(x.debit) : '', x.credit ? rupees(x.credit) : '', side(run)])
    }
  }
  return {
    key: 'ledger',
    title: 'General ledger',
    head: ['Account', 'Date', 'Details', 'Debit (Rs)', 'Credit (Rs)', 'Balance (Rs)'],
    rows: out,
  }
}
