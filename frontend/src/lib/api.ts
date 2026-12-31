import { useCallback, useEffect, useState } from 'react'
import { demoApi, demoFile, isDemo } from '../demo'
import { saveFile } from './native'
import { BRANCH_KEY, token } from './token'

export { token }

// Inside the Android/iOS app there is no same-origin server, so VITE_API_URL must be the public API address.
const BUILD_API_URL = ((import.meta.env.VITE_API_URL as string | undefined) ?? '').replace(/\/$/, '')
// The server address can be changed inside the app (sign-in screen > Server), so one APK can talk to any deployment.
const SERVER_KEY = 'inf.server'
export const apiBase = () => (localStorage.getItem(SERVER_KEY) ?? BUILD_API_URL).replace(/\/$/, '')
export const setApiBase = (u: string) => {
  const v = u.trim().replace(/\/$/, '')
  if (v) localStorage.setItem(SERVER_KEY, v)
  else localStorage.removeItem(SERVER_KEY)
}
const NO_SERVER = 'Cannot reach the server. Check the server address on the sign-in screen and your internet.'

export class ApiError extends Error {
  status: number
  code: string
  data: Record<string, unknown>
  constructor(status: number, message: string, code = 'ERROR', data: Record<string, unknown> = {}) {
    super(message)
    this.status = status
    this.code = code
    this.data = data
  }
  /** field → message, for showing errors under inputs */
  get fields(): Record<string, string> {
    const f = (this.data.fields as { path: string; message: string }[] | undefined) ?? []
    return Object.fromEntries(f.map(x => [x.path, x.message]))
  }
}

type Opts = { method?: string; body?: unknown; raw?: BodyInit; contentType?: string; signal?: AbortSignal }

export async function api<T = any>(path: string, o: Opts = {}): Promise<T> {
  if (isDemo())
    return demoApi(
      o.method ?? (o.body !== undefined || o.raw ? 'POST' : 'GET'),
      path,
      (o.body as Record<string, unknown>) ?? {},
    ) as Promise<T>
  const headers: Record<string, string> = {}
  const t = token.get()
  if (t) headers.Authorization = `Bearer ${t}`
  const branch = localStorage.getItem(BRANCH_KEY)
  if (branch) headers['X-Branch'] = branch
  let body: BodyInit | undefined
  if (o.raw) {
    body = o.raw
    headers['Content-Type'] = o.contentType ?? 'application/octet-stream'
  } else if (o.body !== undefined) {
    body = JSON.stringify(o.body)
    headers['Content-Type'] = 'application/json'
  }
  let res: Response
  try {
    res = await fetch(apiBase() + '/api' + path, { method: o.method ?? (body ? 'POST' : 'GET'), headers, body, signal: o.signal })
  } catch {
    throw new ApiError(0, 'No internet connection. Check your network and try again.', 'NETWORK')
  }
  if (res.status === 204) return undefined as T
  const text = await res.text()
  let json: any = {}
  try {
    json = text ? JSON.parse(text) : {}
  } catch {
    if (/^\s*</.test(text)) throw new ApiError(0, NO_SERVER, 'NETWORK')
  } // an HTML page means we reached a web page, not the API
  if (!res.ok) {
    if (res.status === 401 && t) window.dispatchEvent(new Event('inf:unauthorized'))
    const { error, code, ...rest } = json
    throw new ApiError(res.status, error ?? `Something went wrong (${res.status})`, code, rest)
  }
  return json as T
}
export const get = <T = any>(p: string) => api<T>(p)
export const post = <T = any>(p: string, body?: unknown) => api<T>(p, { method: 'POST', body: body ?? {} })
export const put = <T = any>(p: string, body?: unknown) => api<T>(p, { method: 'PUT', body: body ?? {} })
export const del = <T = any>(p: string) => api<T>(p, { method: 'DELETE' })

/** Download a protected file (CSV, backup) with the login token, then hand it to the phone or browser. */
export async function download(path: string, name: string) {
  if (isDemo()) return saveFile(name.replace(/\.gz$/, ''), demoFile(path)) // demo backups are plain JSON
  let res: Response
  try {
    res = await fetch(apiBase() + '/api' + path, {
      headers: {
        Authorization: `Bearer ${token.get()}`,
        ...(localStorage.getItem(BRANCH_KEY) && { 'X-Branch': localStorage.getItem(BRANCH_KEY)! }),
      },
    })
  } catch {
    throw new ApiError(0, 'No internet connection. Check your network and try again.', 'NETWORK')
  }
  if (!res.ok) throw new ApiError(res.status, 'Download failed')
  await saveFile(name, await res.blob())
}

/** Load data from the API; keeps the old data on screen while reloading. Pass null to skip. */
export function useApi<T = any>(path: string | null) {
  const [s, set] = useState<{ data?: T; error?: ApiError; loading: boolean }>({ loading: path !== null })
  const [n, setN] = useState(0)
  useEffect(() => {
    if (path === null) return
    let live = true
    set(x => ({ ...x, loading: true, error: undefined }))
    api<T>(path).then(
      data => live && set({ data, loading: false }),
      error => live && set(x => ({ ...x, error, loading: false })),
    )
    return () => {
      live = false
    }
  }, [path, n])
  const reload = useCallback(() => setN(x => x + 1), [])
  return { ...s, reload }
}
