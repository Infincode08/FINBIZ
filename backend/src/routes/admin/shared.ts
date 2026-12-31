// Small pieces the owner panel’s routes share.
import { type Request, type Response } from 'express'
import { type Knex } from 'knex'
import { sys } from '../../db'
import { afterCommit, ah } from '../../util'

declare global {
  namespace Express {
    interface Request {
      admin: { id: number; email: string; name: string | null }
    }
  }
}
export const A = (fn: (req: Request, res: Response, k: Knex.Transaction) => Promise<unknown>) =>
  ah((req, res) => afterCommit(res, () => sys(k => fn(req, res, k))))

// A secret still marked pending: was never confirmed with a code, so it must not guard (or block) the login.
export const mfaOn = (secret: string | null) => !!secret && !secret.startsWith('pending:')

export const shopStatusSql =
  "case when s.status = 'active' and (s.sub_expires_at is null or s.sub_expires_at <= now()) then 'expired' else s.status end"
