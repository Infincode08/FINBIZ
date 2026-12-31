import { StrictMode, useCallback, useEffect, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter, Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import './index.css'
import { api, post, token, useApi } from './api'
import Audit from './pages/Audit'
import Codes from './pages/Codes'
import Dashboard from './pages/Dashboard'
import Login from './pages/Login'
import Payments from './pages/Payments'
import Settings from './pages/Settings'
import ShopDetail from './pages/ShopDetail'
import Shops from './pages/Shops'
import { Mark, Spinner, Toaster } from './ui'

export type Admin = { id: number; email: string; name: string; mfa: boolean }

const NAV: [string, string, string][] = [
  ['/', 'Dashboard', 'M4 4h7v9H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 15h7v5H4z'],
  ['/payments', 'Payments', 'M3 6h18v12H3zM3 10h18M7 14.5h4'],
  ['/shops', 'Shopkeepers', 'M4 10v10h16V10M3 10l2-6h14l2 6a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0M10 20v-5h4v5'],
  ['/codes', 'Sign-in codes', 'M4 6h16v12H4zM8 12h.01M12 12h.01M16 12h.01'],
  ['/audit', 'Audit log', 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01'],
  ['/settings', 'Settings', 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5'],
]
function Shell({ admin, out, children }: { admin: Admin; out: () => void; children: ReactNode }) {
  const d = useApi('/admin/dashboard'),
    { pathname } = useLocation(),
    { reload } = d
  useEffect(() => {
    reload()
    scrollTo(0, 0)
  }, [pathname, reload])
  useEffect(() => {
    document.querySelector('nav [aria-current=page]')?.scrollIntoView({ inline: 'center', block: 'nearest' })
  }, [pathname, d.data]) // again once the counts have changed the widths
  useEffect(() => {
    addEventListener('admin:changed', reload)
    return () => removeEventListener('admin:changed', reload)
  }, [reload]) // after an approval or any other save
  const waiting: Record<string, number> = { '/payments': d.data?.payments.pending?.count ?? 0, '/shops': d.data?.shops.pending ?? 0 }
  return (
    <div className="min-h-screen md:flex">
      <aside className="flex flex-col bg-brand text-white md:sticky md:top-0 md:h-screen md:w-60 md:shrink-0 md:border-r md:border-slate-200 md:bg-white md:text-slate-900">
        <div className="flex items-center gap-3 px-4 py-3 md:h-[76px] md:bg-brand md:py-0 md:text-white">
          <Mark className="h-9 w-9" />
          <div className="flex-1 leading-tight">
            <p className="text-lg font-semibold">INFINCODE</p>
            <p className="text-sm text-white/85">Owner panel</p>
          </div>
          <button onClick={out} className="h-10 px-2 font-medium md:hidden">
            Sign out
          </button>
        </div>
        <nav
          className="no-scrollbar flex gap-1 overflow-x-auto px-2 pb-2 md:block md:flex-1 md:space-y-1 md:px-3 md:pt-4"
          aria-label="Main"
        >
          {NAV.map(([to, l, p]) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex h-11 shrink-0 items-center gap-3 rounded-lg px-3 font-medium ${isActive ? 'bg-white text-brand md:bg-brand-soft' : 'text-white/85 hover:bg-white/10 md:text-slate-700 md:hover:bg-slate-100'}`
              }
            >
              <svg
                viewBox="0 0 24 24"
                className="hidden h-5 w-5 md:block"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d={p} />
              </svg>
              <span className="flex-1">{l}</span>
              {waiting[to] > 0 && (
                <span className="tnum rounded bg-amber-400 px-1.5 text-sm font-semibold leading-5 text-amber-950">
                  <span className="sr-only">Waiting: </span>
                  {waiting[to]}
                </span>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="hidden border-t border-slate-200 px-5 py-4 md:block">
          <p className="truncate font-medium">{admin.name || admin.email}</p>
          <button onClick={out} className="mt-1 font-medium text-brand hover:underline">
            Sign out
          </button>
        </div>
      </aside>
      <main className="min-w-0 flex-1 overflow-x-clip p-4 md:p-8">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  )
}

function App() {
  const [admin, setAdmin] = useState<Admin | null>(null)
  const [ready, setReady] = useState(false)
  const load = useCallback(async () => {
    if (!token.get()) {
      setAdmin(null)
      setReady(true)
      return
    }
    try {
      setAdmin((await api('/admin/me')).admin)
    } catch {
      token.clear()
      setAdmin(null)
    } finally {
      setReady(true)
    }
  }, [])
  useEffect(() => {
    load()
  }, [load])
  useEffect(() => {
    const h = () => {
      token.clear()
      setAdmin(null)
    }
    window.addEventListener('admin:unauthorized', h)
    return () => window.removeEventListener('admin:unauthorized', h)
  }, [])
  const out = async () => {
    try {
      await post('/admin/auth/logout')
    } catch {
      /* token is dropped anyway */
    }
    token.clear()
    setAdmin(null)
  }
  if (!ready) return <Spinner />
  if (!admin) return <Login onDone={load} />
  return (
    <Shell admin={admin} out={out}>
      <Routes>
        <Route path="/" element={<Dashboard mfa={admin.mfa} />} />
        <Route path="/shops" element={<Shops />} />
        <Route path="/shops/:id" element={<ShopDetail />} />
        <Route path="/payments" element={<Payments />} />
        <Route path="/codes" element={<Codes />} />
        <Route path="/audit" element={<Audit />} />
        <Route path="/settings" element={<Settings admin={admin} reload={load} />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Shell>
  )
}
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      <Toaster />
      <App />
    </HashRouter>
  </StrictMode>,
)
