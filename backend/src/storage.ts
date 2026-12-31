import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3'
import type { Knex } from 'knex'
import { config } from './config'
import { db } from './db'
import { httpError } from './util'

// Private object storage: local disk in development, any S3-compatible bucket in production
// (Cloudflare R2, Supabase Storage S3, AWS S3), or the database for a small deployment without a bucket or a lasting disk. Files are never public; they are streamed through the API after an access check.
const s3 =
  config.storageDriver === 's3'
    ? new S3Client({
        region: config.s3.region,
        endpoint: config.s3.endpoint,
        forcePathStyle: true,
        credentials: { accessKeyId: config.s3.accessKeyId, secretAccessKey: config.s3.secretAccessKey },
      })
    : null
const inDb = config.storageDriver === 'db'
const local = (key: string) => {
  const p = path.resolve(config.storageDir, key)
  if (!p.startsWith(path.resolve(config.storageDir) + path.sep)) throw new Error('Bad storage key')
  return p
}

export async function putObject(key: string, body: Buffer, mime: string) {
  if (s3) await s3.send(new PutObjectCommand({ Bucket: config.s3.bucket, Key: key, Body: body, ContentType: mime }))
  // shortcut: files share the database's size limit and its safety; move to s3 when shops upload a lot or need off-site backups
  else if (inDb) await db('stored_objects').insert({ key, body }).onConflict('key').merge()
  else {
    await fs.mkdir(path.dirname(local(key)), { recursive: true })
    await fs.writeFile(local(key), body)
  }
}
export async function getObject(key: string): Promise<Buffer> {
  if (s3) {
    const r = await s3.send(new GetObjectCommand({ Bucket: config.s3.bucket, Key: key }))
    return Buffer.from(await r.Body!.transformToByteArray())
  }
  if (inDb) {
    const r = await db('stored_objects').where({ key }).first('body')
    if (!r) throw httpError(404, 'File not found', 'NOT_FOUND')
    return r.body
  }
  return fs.readFile(local(key))
}
export async function deleteObject(key: string) {
  if (s3) await s3.send(new DeleteObjectCommand({ Bucket: config.s3.bucket, Key: key }))
  else if (inDb) await db('stored_objects').where({ key }).del()
  else await fs.rm(local(key), { force: true })
}

/** Content sniffing: the declared type is ignored; only these file signatures are accepted. */
function sniff(b: Buffer): string | null {
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png'
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg'
  if (b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP') return 'image/webp'
  if (b.subarray(0, 5).toString() === '%PDF-') return 'application/pdf'
  return null
}
const MAX_UPLOAD = 5 * 1024 * 1024

/** Stores an uploaded file for a shop (or the platform when shopId is null) and returns its id. */
export async function saveUpload(k: Knex, body: Buffer, o: { shopId: number | null; kind: string; userId?: number; allowPdf?: boolean }) {
  if (!body?.length) throw httpError(400, 'No file received', 'NO_FILE')
  if (body.length > MAX_UPLOAD) throw httpError(413, 'File is larger than 5 MB', 'FILE_TOO_LARGE')
  const mime = sniff(body)
  if (!mime || (mime === 'application/pdf' && !o.allowPdf))
    throw httpError(415, o.allowPdf ? 'Upload a PNG, JPG, WEBP or PDF file' : 'Upload a PNG, JPG or WEBP image', 'BAD_FILE_TYPE')
  const id = crypto.randomUUID()
  const key = `${o.shopId ? `shops/${o.shopId}` : 'platform'}/${o.kind}/${id}`
  await putObject(key, body, mime)
  await k('files').insert({
    id,
    shop_id: o.shopId,
    kind: o.kind,
    storage_key: key,
    mime,
    size: body.length,
    created_by_user: o.userId ?? null,
  })
  return id
}
