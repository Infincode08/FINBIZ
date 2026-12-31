import { Router } from 'express'
import { must } from '../perm'
import { createBackup, readBackup } from '../backup'
import { audit } from '../guard'
import { h, httpError, id } from '../util'

export const backups = Router()
backups.get(
  '/backups',
  h(async (req, res) => {
    await must(req, 'export_data')
    res.json({
      backups: await req
        .db('backups')
        .where({ shop_id: req.auth.shopId })
        .orderBy('id', 'desc')
        .limit(50)
        .select('id', 'kind', 'status', 'size_bytes', 'counts', 'error', 'created_at'),
    })
  }),
)
backups.post(
  '/backups',
  h(async (req, res) => {
    await must(req, 'export_data')
    const recent = await req
      .db('backups')
      .where({ shop_id: req.auth.shopId, kind: 'manual' })
      .where('created_at', '>', req.db.raw("now() - interval '1 minute'"))
      .first('id')
    if (recent) throw httpError(429, 'A backup was just made. Wait a minute.', 'RATE_LIMITED')
    const b = await createBackup(req.auth.shopId!, 'manual', req.auth.userId)
    if (b.status === 'failed') throw httpError(500, 'Backup failed. Try again; INFINCODE has been told.', 'BACKUP_FAILED')
    res.status(201).json({ backup: { id: b.id, size_bytes: b.size_bytes, counts: b.counts, created_at: b.created_at } })
  }),
)
backups.get(
  '/backups/:id/download',
  h(async (req, res) => {
    await must(req, 'export_data')
    const b = await req
      .db('backups')
      .where({ shop_id: req.auth.shopId, id: id(req), status: 'done' })
      .first()
    if (!b) throw httpError(404, 'Backup not found', 'NOT_FOUND')
    const { gz } = await readBackup(b.storage_key, b.sha256)
    await audit(req.db, { type: 'user', id: req.auth.userId }, 'backup.download', { shopId: req.auth.shopId, targetId: b.id })
    res
      .set({ 'Content-Type': 'application/gzip', 'Content-Disposition': `attachment; filename="infincode-backup-${b.id}.json.gz"` })
      .end(gz)
  }),
)
