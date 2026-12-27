import { createHash } from 'node:crypto'
import express, { type NextFunction, type Request, type Response } from 'express'
import cors from 'cors'
import helmet from 'helmet'
import { config, isProd } from './config'
import { db } from './db'
import { requireAuth, requireShop } from './auth'
import { auth } from './routes/auth'
import { me } from './routes/me'
import { shop } from './routes/shop'
import { items } from './routes/items'
import { bills } from './routes/bills'
import { customers } from './routes/customers'
import { reports } from './routes/reports'
import { expenses } from './routes/expenses'
import { purchases } from './routes/purchases'
import { offers } from './routes/offers'
import { employees } from './routes/employees'
import { team } from './routes/team'
import { misc } from './routes/misc'
import { subscription } from './routes/subscription'
import { whatsapp, whatsappWebhook } from './routes/whatsapp'
import { backups } from './routes/backups'
import { ai } from './routes/ai'
import { publicRoutes } from './routes/public'
import { admin } from './routes/admin'
import { tick } from './jobs'

export const app = express()
app.set('trust proxy', config.trustProxy === '1' ? 1 : config.trustProxy)
app.disable('x-powered-by')
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' }, contentSecurityPolicy: false }))

const allow = (origins: string[]) => cors({
  origin: (o, cb) => cb(null, !o || origins.includes(o)), // no Origin header = native app or server-to-server
  allowedHeaders: ['Authorization', 'Content-Type', 'Idempotency-Key'], methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'], maxAge: 600,
})
// Each surface has its own allowed browser origins: a page on the shop app's origin cannot call the owner API, and vice versa.
app.use('/api/admin', allow(config.adminOrigins))
app.use('/api/public', allow(config.siteOrigins))
app.use('/api', (req, res, next) => (req.path.startsWith('/admin') || req.path.startsWith('/public') ? next() : allow(config.shopOrigins)(req, res, next)))

app.use(express.json({ limit: '1mb' }))
app.get('/api/health', async (_req, res) => { await db.raw('select 1'); res.json({ ok: true }) })

// The phone app asks here for the newest screens (published by CI next to the test APK). GitHub's download link sends
// no CORS headers, so the app cannot read it itself. Cached for 2 minutes.
let latest: { at: number; body: unknown } | null = null
async function latestRelease() {
  if (!latest || Date.now() - latest.at > 120000) {
    const r = await fetch('https://github.com/Infincode08/FINBIZ/releases/download/test-apk/latest.json', { signal: AbortSignal.timeout(10000) }).catch(() => null)
    if (r?.ok) latest = { at: Date.now(), body: await r.json().catch(() => null) }
  }
  return (latest?.body ?? null) as { version?: string; checksum?: string } | null
}
app.get('/api/app-update', async (_req, res) => { res.set('Cache-Control', 'no-store').json(await latestRelease() ?? {}) })
// The new screens, handed on from the release. The phone's updater failed downloading from GitHub directly (a redirect to a
// signed link), so the app downloads from here. Kept in memory per version (about 5 MB).
let web: { v: string; zip: Buffer } | null = null
app.get('/api/app-update/web.zip', async (_req, res) => {
  const { version: v, checksum } = await latestRelease() ?? {}
  if (!v) return res.status(502).json({ error: 'The update is not available right now. Try again in a few minutes.' })
  if (!web || web.v !== v) {
    const r = await fetch('https://github.com/Infincode08/FINBIZ/releases/download/test-apk/web.zip', { signal: AbortSignal.timeout(60000) }).catch(() => null)
    if (!r?.ok) return res.status(502).json({ error: 'The update is not available right now. Try again in a few minutes.' })
    const zip = Buffer.from(await r.arrayBuffer())
    // A release published in the last 2 minutes: the zip is already new, the cached version is not. The phone would refuse it.
    if (checksum && createHash('sha256').update(zip).digest('hex') !== checksum) { latest = null; return res.status(502).json({ error: 'The update is not available right now. Try again in a few minutes.' }) }
    web = { v, zip }
  }
  res.set({ 'Content-Type': 'application/zip', 'Cache-Control': 'no-store' }).send(web.zip)
})
app.get('/api/app-config', (_req, res) => res.json({ testMode: config.testMode, ownerCodes: config.ownerCodes }))
// Test deployments only (TEST_MODE=1): the app shows the emailed code on screen because no email provider is connected.
app.get('/api/test/code', async (req, res) => {
  if (!config.testMode) return res.sendStatus(404)
  const r = await db('email_outbox').whereRaw('lower("to") = ?', [String(req.query.email ?? '').toLowerCase()]).orderBy('id', 'desc').first()
  res.json({ code: (r?.body as string | undefined)?.match(/\b(\d{6})\b/)?.[1] ?? null })
})
app.use(whatsappWebhook)
app.use(publicRoutes) // /pay/:token and /api/public/pay/*
app.use('/api', admin) // /api/admin/*, own auth
app.use('/api', auth)
// Everything below needs a logged-in shopkeeper user; requireShop adds module, subscription and read-only enforcement.
app.post('/api/internal/tick', (req, res, next) => {
  if (!config.cronSecret || req.headers['x-cron-secret'] !== config.cronSecret) return res.sendStatus(404)
  tick().then(() => res.json({ ok: true }), next)
})
app.use('/api', requireAuth, requireShop, me, shop, items, bills, customers, reports, expenses, purchases, offers, employees, team, misc, subscription, whatsapp, backups, ai)

app.use('/api', (_req, res) => { res.status(404).json({ error: 'Not found', code: 'NOT_FOUND' }) })
app.use((err: Error & { status?: number; code?: string; extra?: object }, req: Request, res: Response, _next: NextFunction) => {
  const pgCode = (err as { code?: string }).code
  if (pgCode === '23505') return res.status(409).json({ error: 'This already exists', code: 'DUPLICATE' })
  if (pgCode === '23503') return res.status(409).json({ error: 'This is linked to other records', code: 'IN_USE' })
  if ((err as { type?: string }).type === 'entity.too.large') return res.status(413).json({ error: 'Request is too large', code: 'TOO_LARGE' })
  if (err instanceof SyntaxError && 'body' in err) return res.status(400).json({ error: 'Invalid JSON', code: 'BAD_JSON' })
  const status = err.status ?? 500
  if (status >= 500) console.error(req.method, req.path, err)
  res.status(status).json({ error: status >= 500 && isProd ? 'Something went wrong' : err.message, ...(err.status ? { code: err.code } : {}), ...(err.extra ?? {}) })
})
