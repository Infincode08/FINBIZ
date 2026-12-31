// Who is signed in to the owner panel.
import { type NextFunction, type Request, type Response } from 'express'
import { db } from '../../db'
import { tokenHash } from '../../security'

export async function requireAdmin(req: Request, res: Response, next: NextFunction) {
  try {
    const t = req.headers.authorization?.match(/^Bearer ([\w-]{20,100})$/)?.[1]
    const s =
      t &&
      (await db('admin_sessions as s')
        .join('platform_admins as a', 'a.id', 's.admin_id')
        .where('s.token_hash', tokenHash(t))
        .whereNull('s.revoked_at')
        .where('s.expires_at', '>', db.fn.now())
        .where('a.status', 'active')
        .first('a.id', 'a.email', 'a.name', 's.id as sid'))
    if (!s) return res.status(401).json({ error: 'Please log in again', code: 'SESSION_INVALID' })
    req.admin = { id: s.id, email: s.email, name: s.name }
    ;(req as unknown as { adminSession: number }).adminSession = s.sid
    next()
  } catch (e) {
    next(e)
  }
}
