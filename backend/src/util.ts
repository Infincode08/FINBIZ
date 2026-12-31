import type { NextFunction, Request, Response } from 'express'
import type { Knex } from 'knex'
import { z } from 'zod'
import { inShop } from './db'

export const httpError = (status: number, message: string, code?: string, extra?: Record<string, unknown>) =>
  Object.assign(new Error(message), { status, code, extra })

/** Holds what `run` (a transaction) answers until it has committed, so a client never sees data that could still roll back or is not saved yet. */
export async function afterCommit(res: Response, run: () => Promise<unknown>) {
  const calls: [keyof Response, unknown[]][] = []
  const real = { json: res.json, send: res.send, end: res.end }
  for (const k of ['json', 'send', 'end'] as const)
    (res as unknown as Record<string, unknown>)[k] = (...args: unknown[]) => {
      calls.push([k, args])
      return res
    }
  const restore = () => Object.assign(res, real)
  try {
    await run()
  } finally {
    restore()
  }
  for (const [k, args] of calls) (res[k] as (...a: unknown[]) => unknown)(...args)
}

/** Shop route handler. Runs inside one transaction scoped to the caller's shop (RLS), exposed as req.db. */
export const h = (fn: (req: Request, res: Response) => Promise<unknown>) => async (req: Request, res: Response, next: NextFunction) => {
  try {
    req.after = []
    await afterCommit(res, () =>
      inShop(req.auth.shopId!, async trx => {
        req.db = trx
        await fn(req, res)
      }),
    )
    for (const job of req.after) job().catch(e => console.error('after-commit job failed', e))
  } catch (e) {
    next(e)
  }
}

/** Plain async handler (auth, public and owner routes manage their own transactions). */
export const ah = (fn: (req: Request, res: Response) => Promise<unknown>) => (req: Request, res: Response, next: NextFunction) =>
  fn(req, res).catch(next)

declare global {
  namespace Express {
    interface Request {
      db: Knex.Transaction
      after: (() => Promise<unknown>)[]
    }
  }
}

export const parse = <T extends z.ZodType>(schema: T, data: unknown): z.infer<T> => {
  const r = schema.safeParse(data)
  if (!r.success)
    throw httpError(400, r.error.issues.map(i => `${i.path.join('.') || 'input'}: ${i.message}`).join('; '), 'VALIDATION', {
      fields: r.error.issues.map(i => ({ path: i.path.join('.'), message: i.message })),
    })
  return r.data
}
export const mobile = z
  .string()
  .transform(s => s.replace(/\D/g, '').slice(-10))
  .pipe(z.string().regex(/^[6-9]\d{9}$/, 'Mobile number must have 10 digits'))
export const email = z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address').max(254))
export const paise = z.number().int().min(0).max(1e13)
/** A date that is really on the calendar: 30 February would otherwise reach the database and fail there. */
const realDay = (d: string) => {
  const t = new Date(d + 'T00:00:00Z')
  return !Number.isNaN(+t) && t.toISOString().startsWith(d)
}
export const ymd = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD')
  .refine(realDay, 'That date does not exist')
export const id = (req: Request, name = 'id') => parse(z.coerce.number().int().positive().max(2147483647), req.params[name])
export const page = (q: Request['query']) => {
  const limit = Math.min(Math.max(Number(q.limit) || 50, 1), 200),
    offset = Math.max(Number(q.offset) || 0, 0)
  return { limit, offset }
}
/** Escapes % and _ so search text is matched literally in ILIKE. */
export const like = (s: unknown) => `%${String(s).replace(/[\\%_]/g, c => '\\' + c)}%`

/** Today's date (YYYY-MM-DD) in a time zone. */
export const localDate = (tz: string, d = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)

/** ?from=&to= (inclusive local dates in the shop's time zone, default today) → SQL bounds on a timestamptz column. */
export function range(q: Request['query'], tz: string) {
  const today = localDate(tz)
  const from = String(q.from || today),
    to = String(q.to || today)
  if (!ymd.safeParse(from).success || !ymd.safeParse(to).success) throw httpError(400, 'Dates must be YYYY-MM-DD')
  if (from > to) throw httpError(400, 'From date is after To date')
  return { from, to, tz }
}
/** where col is within [from 00:00, to+1 00:00) local time — index friendly. */
export const inRange = (k: Knex, col: string, r: { from: string; to: string; tz: string }) =>
  k.raw(`${col} >= (?::date)::timestamp at time zone ? and ${col} < ((?::date + 1))::timestamp at time zone ?`, [r.from, r.tz, r.to, r.tz])
