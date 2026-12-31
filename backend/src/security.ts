import crypto from 'node:crypto'
import { hash as argonHash, verify as argonVerify } from '@node-rs/argon2'
import { z } from 'zod'
import { config } from './config'

/** Unguessable token (256 bits), URL-safe. */
export const randomToken = () => crypto.randomBytes(32).toString('base64url')
/** Keyed hash used to store tokens and OTPs: a database leak alone cannot be used to log in. */
export const tokenHash = (t: string) => crypto.createHmac('sha256', config.secretKey).update(t).digest('hex')
export const sameHash = (a: string, b: string) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b))
export const otpCode = () => String(crypto.randomInt(0, 1_000_000)).padStart(6, '0')

// Argon2id, OWASP minimum profile (19 MiB, t=2, p=1).
const ARGON = { memoryCost: 19456, timeCost: 2, parallelism: 1 }
export const hashPassword = (p: string) => argonHash(p, ARGON)
const DUMMY = '$argon2id$v=19$m=19456,t=2,p=1$2HPGO5uSgYDCGYOMR7A1GA$CTki9m4eJ82i0hLhXHyDO1oN4N9ciYNCq7ZKR/GIdxI'
/** Always spends the same time, even for unknown accounts (no timing leak about which emails exist). */
export async function checkPassword(hash: string | null | undefined, password: string) {
  try {
    return (await argonVerify(hash || DUMMY, password)) && !!hash
  } catch {
    return false
  }
}

const COMMON = new Set([
  'password',
  'password1',
  'password123',
  '12345678',
  '123456789',
  'qwerty123',
  'iloveyou',
  'admin123',
  'welcome1',
  'infincode',
  'abcd1234',
])
export const password = z
  .string()
  .min(8, 'Password needs at least 8 characters')
  .max(128, 'Password is too long')
  .refine(p => /[A-Za-z]/.test(p) && /\d/.test(p), 'Password needs letters and numbers')
  .refine(p => !COMMON.has(p.toLowerCase()), 'This password is too common')
export const newPasswordPair = z
  .object({ password, confirmPassword: z.string() })
  .refine(b => b.password === b.confirmPassword, { message: 'Passwords do not match', path: ['confirmPassword'] })

// ---- TOTP (RFC 6238) for optional owner MFA ----
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
function base32(buf: Buffer) {
  let bits = '',
    out = ''
  for (const b of buf) bits += b.toString(2).padStart(8, '0')
  for (let i = 0; i + 5 <= bits.length; i += 5) out += B32[parseInt(bits.slice(i, i + 5), 2)]
  return out
}
function unbase32(s: string) {
  const bits = s
    .replace(/=+$/, '')
    .toUpperCase()
    .split('')
    .map(c => B32.indexOf(c).toString(2).padStart(5, '0'))
    .join('')
  const bytes = []
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2))
  return Buffer.from(bytes)
}
export function totp(secret: string, t = Date.now(), step = 30) {
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(Math.floor(t / 1000 / step)))
  const h = crypto.createHmac('sha1', unbase32(secret)).update(counter).digest()
  const o = h[h.length - 1] & 0xf
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, '0')
}
/** Accepts the current code and one step either side (clock drift). */
export const checkTotp = (secret: string, code: string) => [-30000, 0, 30000].some(d => totp(secret, Date.now() + d) === code)
export const newTotpSecret = () => base32(crypto.randomBytes(20))
