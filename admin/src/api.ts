import { useCallback, useEffect, useState } from 'react'

export const API_URL = ((import.meta.env.VITE_API_URL as string | undefined) ?? '').replace(/\/$/, '')
// sessionStorage: the owner session ends when the tab closes, and the token is not shared between tabs or kept on disk.
const KEY = 'inf.admin.token'
export const token = { get: () => sessionStorage.getItem(KEY), set: (t: string) => sessionStorage.setItem(KEY, t), clear: () => sessionStorage.removeItem(KEY) }

export class ApiError extends Error {
  status: number; code: string; data: Record<string, unknown>
  constructor(status: number, message: string, code = 'ERROR', data: Record<string, unknown> = {}) { super(message); this.status = status; this.code = code; this.data = data }
  get fields(): Record<string, string> { return Object.fromEntries(((this.data.fields as { path: string; message: string }[] | undefined) ?? []).map(f => [f.path, f.message])) }
}

type Opts = { method?: string; body?: unknown; raw?: BodyInit; contentType?: string }
export async function api<T = any>(path: string, o: Opts = {}): Promise<T> {
  const headers: Record<string, string> = {}
  const t = token.get(); if (t) headers.Authorization = `Bearer ${t}`
  let body: BodyInit | undefined
  if (o.raw) { body = o.raw; headers['Content-Type'] = o.contentType ?? 'application/octet-stream' } else if (o.body !== undefined) { body = JSON.stringify(o.body); headers['Content-Type'] = 'application/json' }
  let res: Response
  try { res = await fetch(API_URL + '/api' + path, { method: o.method ?? (body ? 'POST' : 'GET'), headers, body }) } catch { throw new ApiError(0, 'Cannot reach the server. Check your connection.', 'NETWORK') }
  const text = await res.text(); let json: any = {}
  try { json = text ? JSON.parse(text) : {} } catch { /* not JSON */ }
  if (!res.ok) {
    if (res.status === 401 && t && !path.startsWith('/admin/auth/login')) window.dispatchEvent(new Event('admin:unauthorized'))
    const { error, code, ...rest } = json
    throw new ApiError(res.status, error ?? `Something went wrong (${res.status})`, code, rest)
  }
  return json as T
}
export const post = <T = any>(p: string, body?: unknown) => api<T>(p, { method: 'POST', body: body ?? {} })
export const put = <T = any>(p: string, body?: unknown) => api<T>(p, { method: 'PUT', body: body ?? {} })

/** Fetch a protected file with the admin token (CSV, payment screenshots). */
export async function blob(path: string) {
  const r = await fetch(API_URL + path.replace(/^(?!\/api)/, '/api'), { headers: { Authorization: `Bearer ${token.get()}` } })
  if (!r.ok) throw new ApiError(r.status, 'Could not load the file')
  return r.blob()
}
export async function saveCsv(path: string, name: string) {
  const url = URL.createObjectURL(await blob(path)); const a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 10000)
}

export function useApi<T = any>(path: string | null) {
  const [s, set] = useState<{ data?: T; error?: ApiError; loading: boolean }>({ loading: path !== null }); const [n, setN] = useState(0)
  useEffect(() => {
    if (path === null) return; let live = true
    set(x => ({ ...x, loading: true, error: undefined }))
    api<T>(path).then(data => live && set({ data, loading: false }), error => live && set(x => ({ ...x, error, loading: false })))
    return () => { live = false }
  }, [path, n])
  return { ...s, reload: useCallback(() => setN(x => x + 1), []) }
}

const f0 = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }), f2 = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const rs = (p: number | string | null | undefined) => { const n = Number(p ?? 0), a = Math.abs(n); return (n < 0 ? '-' : '') + '₹' + (a % 100 === 0 ? f0.format(a / 100) : f2.format(a / 100)) }
export const toPaise = (v: string): number | null => { const m = v.trim().replace(/,/g, '').match(/^(\d{1,9})(?:\.(\d{1,2}))?$/); return m ? Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0')) : null }
export const dt = (d?: string | Date | null) => (d ? new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—')
export const day = (d?: string | Date | null) => (d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—')
/** The subscription's last valid day: the stored expiry is the instant AFTER it, so show one millisecond earlier. */
export const lastDay = (d?: string | null) => (d ? day(new Date(new Date(d).getTime() - 1)) : '—')
