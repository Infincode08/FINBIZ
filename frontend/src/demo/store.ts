// What the demo keeps on the phone, and how it is saved.
import { type Rules } from '../../../backend/src/attendance'
import { ApiError } from '../lib/api'
import { upgrade } from './more'
import tpl from './templates.json'

const FLAG = 'inf.demo',
  STORE = 'inf.demo.db'
export const isDemo = () => localStorage.getItem(FLAG) === '1'
export const setDemo = (on: boolean) => (on ? localStorage.setItem(FLAG, '1') : localStorage.removeItem(FLAG))

export type Any = Record<string, any>
type DB = {
  seq: number
  shopName: string
  shop: Any
  prefs: Any
  rules: Record<string, boolean>
  perms: Record<string, boolean>
  purchases: Any[]
  returns: Any[]
  supplierPayments: Any[]
  adjustments: Any[]
  books: Any | null
  history: Any[]
  limits: Any
  budgets: Any
  salaries: Any[]
  attendance: Any[]
  attRules: Rules & { reminderHour: number | null }
  attLog: Any[]
  backup: Any | null
  items: Any[]
  customers: Any[]
  bills: Any[]
  ledger: Any[]
  expenses: Any[]
  categories: Any[]
  employees: Any[]
  offers: Any[]
  suppliers: Any[]
  moves: Any[]
}
const fresh = (): DB => ({
  seq: 0,
  shopName: 'My Shop',
  shop: {},
  prefs: {},
  rules: {},
  perms: {},
  purchases: [],
  returns: [],
  supplierPayments: [],
  adjustments: [],
  books: null,
  history: [],
  limits: {},
  budgets: {},
  salaries: [],
  attendance: [],
  attRules: { weeklyOff: null, paidLeaves: 0, holidays: [], reminderHour: 11 },
  attLog: [],
  backup: null,
  items: [],
  customers: [],
  bills: [],
  ledger: [],
  expenses: [],
  categories: [],
  employees: [],
  offers: [],
  suppliers: [],
  moves: [],
})
export let db: DB = (() => {
  try {
    return { ...fresh(), ...JSON.parse(localStorage.getItem(STORE) ?? '{}') }
  } catch {
    return fresh()
  }
})()
upgrade(db)
export const save = () => {
  try {
    localStorage.setItem(STORE, JSON.stringify(db))
  } catch {
    throw new ApiError(507, 'The demo is full. Erase demo data in More to start again.', 'DEMO_FULL')
  }
}
export const resetDemo = () => {
  db = fresh()
  save()
}
export const nid = () => ++db.seq
export const nowIso = () => new Date().toISOString()
export const ymd = (d: Date | string) => {
  const x = new Date(d)
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
}
export const T = (k: string): Any => structuredClone((tpl as Any)[k])
export const notFound = (m = 'Not found') => new ApiError(404, m, 'NOT_FOUND')
export const notInDemo = () => new ApiError(501, 'Not available in the demo', 'DEMO')
export const bad = (m: string, field?: string) => new ApiError(400, m, 'VALIDATION', field ? { fields: [{ path: field, message: m }] } : {})
export const sum = (a: Any[], f: (x: Any) => number) => a.reduce((s, x) => s + f(x), 0)
