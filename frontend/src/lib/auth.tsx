import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { api, put, token } from './api'
import { setDemo } from '../demo'
import { useI18n, type Lang } from './i18n'
import { setShopTz } from './money'

export type Me = {
  user: { id: number; name: string; email: string; mobile?: string; language: Lang }
  role: 'owner' | 'manager' | 'cashier' | 'staff'
  shop: Record<string, any>
  permissions: Record<string, boolean>
  modules: Record<string, boolean>
  team?: { on: boolean; minPaise: number }
  access: { level: 'full' | 'read_only' | 'blocked'; reason: string; expiresAt: string | null; daysLeft: number | null }
}
type State = {
  me: Me | null
  ready: boolean
  refresh: () => Promise<Me | null>
  signIn: (t: string) => Promise<void>
  signOut: () => Promise<void>
  can: (p: string) => boolean
  on: (m: string) => boolean
  readOnly: boolean
}
const Ctx = createContext<State>(null!)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null)
  const [ready, setReady] = useState(false)
  const { setLang } = useI18n()

  const refresh = useCallback(async () => {
    if (!token.get()) {
      setMe(null)
      setReady(true)
      return null
    }
    try {
      const m = await api<Me>('/me', { signal: AbortSignal.timeout(90_000) }) // a waking server takes about a minute; never spin forever
      setShopTz(m.shop?.timezone)
      setMe(m)
      // The phone's own choice wins; the server copy follows it (and is used for emails and other devices).
      const local = localStorage.getItem('inf.lang')
      if (local === 'en' || local === 'hi') {
        if (local !== m.user.language) put('/me', { language: local }).catch(() => {})
      } else if (m.user.language) setLang(m.user.language)
      return m
    } catch (e: any) {
      if (e.status === 401) {
        token.clear()
        setMe(null)
      }
      return null
    } finally {
      setReady(true)
    }
  }, [setLang])

  // The phone's secure storage has been seen to hang; after 10 s go on without the saved login rather than spin forever.
  useEffect(() => {
    Promise.race([token.load(), new Promise(r => setTimeout(r, 10_000))]).then(refresh)
  }, [refresh])
  useEffect(() => {
    const out = () => {
      token.clear()
      setMe(null)
    }
    window.addEventListener('inf:unauthorized', out)
    return () => window.removeEventListener('inf:unauthorized', out)
  }, [])

  const signIn = async (t: string) => {
    if (!t) throw new Error('Sign-in failed. Check the server address.')
    token.set(t)
    await refresh()
  }
  const signOut = async () => {
    setDemo(false)
    try {
      await api('/auth/logout', { method: 'POST', body: {} })
    } catch {
      /* token is dropped either way */
    }
    token.clear()
    setMe(null)
  }
  const can = (p: string) => !!me?.permissions[p]
  const on = (m: string) => me?.modules[m] !== false
  return (
    <Ctx.Provider value={{ me, ready, refresh, signIn, signOut, can, on, readOnly: !!me && me.access.level !== 'full' }}>
      {children}
    </Ctx.Provider>
  )
}
export const useAuth = () => useContext(Ctx)
