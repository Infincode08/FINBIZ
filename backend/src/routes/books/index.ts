// Accounts: every route under /books. The arithmetic is in src/books.ts, gst.ts and statements.ts.
import { Router } from 'express'
import { adjustments } from './adjustments'
import { bank } from './bank'
import { budgets } from './budgets'
import { gst } from './gst'
import { journal } from './journal'
import { setup } from './setup'
import { statements } from './statements'
import { years } from './years'

export const books = Router()
books.use(setup, statements, journal, adjustments, gst, bank, budgets, years)
