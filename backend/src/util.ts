import type { NextFunction, Request, Response } from 'express'
import { z } from 'zod'

/** Wraps an async handler so thrown errors reach the error middleware. */
export const h = (fn: (req: Request, res: Response) => Promise<unknown>) => (req: Request, res: Response, next: NextFunction) => fn(req, res).catch(next)
export const parse = <T extends z.ZodType>(schema: T, data: unknown): z.infer<T> => {
  const r = schema.safeParse(data)
  if (!r.success) throw Object.assign(new Error(r.error.issues.map(i => `${i.path.join('.') || 'input'}: ${i.message}`).join('; ')), { status: 400 })
  return r.data
}
export const mobile = z.string().transform(s => s.replace(/\D/g, '').slice(-10)).pipe(z.string().length(10, 'Mobile number must have 10 digits'))
export const paise = z.number().int().min(0)
export const id = (req: Request) => parse(z.coerce.number().int().positive(), req.params.id)
/** Date range from ?from=YYYY-MM-DD&to=YYYY-MM-DD (to is inclusive), default today. */
export function range(q: Request['query']) {
  const today = new Date().toISOString().slice(0, 10)
  const from = String(q.from ?? today), to = String(q.to ?? today)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) throw Object.assign(new Error('Dates must be YYYY-MM-DD'), { status: 400 })
  return { from, to }
}
