import express, { type NextFunction, type Request, type Response } from 'express'
import cors from 'cors'
import { requireAuth, requireShop } from './auth'
import { auth } from './routes/auth'
import { shop } from './routes/shop'
import { items } from './routes/items'
import { bills } from './routes/bills'
import { customers } from './routes/customers'
import { reports } from './routes/reports'
import { expenses } from './routes/expenses'
import { purchases } from './routes/purchases'
import { offers } from './routes/offers'
import { tokens } from './routes/tokens'
import { staff } from './routes/staff'
import { automation } from './routes/automation'

export const app = express()
app.use(cors({ origin: process.env.CORS_ORIGIN?.split(',') ?? true }))
app.use(express.json({ limit: '5mb' }))

app.get('/api/health', (_req, res) => res.json({ ok: true }))
app.use('/api', auth)
app.use('/api', requireAuth, requireShop(), shop, items, bills, customers, reports, expenses, purchases, offers, tokens, staff, automation)

app.use((err: Error & { status?: number; code?: string }, _req: Request, res: Response, _next: NextFunction) => {
  if (err.code === '23505') return res.status(409).json({ error: 'This already exists' }) // unique violation
  if (!err.status || err.status >= 500) console.error(err)
  res.status(err.status ?? 500).json({ error: err.status ? err.message : 'Something went wrong' })
})
