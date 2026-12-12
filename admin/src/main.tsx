import { StrictMode, useCallback, useEffect, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, NavLink, Route, Routes } from 'react-router-dom'
import './index.css'
import { api, post, token } from './api'
import Audit from './pages/Audit'
import Dashboard from './pages/Dashboard'
import Login from './pages/Login'
import Payments from './pages/Payments'
import Settings from './pages/Settings'
import ShopDetail from './pages/ShopDetail'
import Shops from './pages/Shops'
import { Btn, Spinner, Toaster } from './ui'

export type Admin = { id: number; email: string; name: string; mfa: boolean }

function Shell({ admin, out, children }: { admin: Admin; out: () => void; children: ReactNode }) {
  const nav = [['/', 'Dashboard'], ['/shops', 'Shopkeepers'], ['/payments', 'Payments'], ['/audit', 'Audit log'], ['/settings', 'Settings']]
  return (
    <div className="min-h-screen md:flex">
      <aside className="bg-brand-dark text-white md:sticky md:top-0 md:h-screen md:w-60 md:shrink-0">
        <div className="flex items-center justify-between px-5 py-4 md:block"><div><div className="text-xl font-bold tracking-tight">INFINCODE</div><div className="text-xs text-white/60">Owner portal</div></div>
          <Btn variant="ghost" className="!h-8 !px-3 !text-xs md:hidden" onClick={out}>Sign out</Btn></div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 md:block md:space-y-1 md:pb-0" aria-label="Main">{nav.map(([to, l]) => <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `block shrink-0 rounded-lg px-3 py-2 text-sm font-medium ${isActive ? 'bg-white/15' : 'text-white/70 hover:bg-white/10'}`}>{l}</NavLink>)}</nav>
        <div className="hidden px-5 py-4 text-sm text-white/70 md:absolute md:bottom-0 md:block md:w-60"><p className="truncate">{admin.name || admin.email}</p>{!admin.mfa && <p className="mt-1 text-xs text-amber-300">MFA is off. Turn it on in Settings.</p>}<button onClick={out} className="mt-2 font-semibold text-white underline">Sign out</button></div>
      </aside>
      <main className="min-w-0 flex-1 p-4 md:p-8">{children}</main>
    </div>)
}

function App() {
  const [admin, setAdmin] = useState<Admin | null>(null); const [ready, setReady] = useState(false)
  const load = useCallback(async () => { if (!token.get()) { setAdmin(null); setReady(true); return }; try { setAdmin((await api('/admin/me')).admin) } catch { token.clear(); setAdmin(null) } finally { setReady(true) } }, [])
  useEffect(() => { load() }, [load])
  useEffect(() => { const h = () => { token.clear(); setAdmin(null) }; window.addEventListener('admin:unauthorized', h); return () => window.removeEventListener('admin:unauthorized', h) }, [])
  const out = async () => { try { await post('/admin/auth/logout') } catch { /* token is dropped anyway */ } token.clear(); setAdmin(null) }
  if (!ready) return <Spinner />
  if (!admin) return <Login onDone={load} />
  return <Shell admin={admin} out={out}><Routes>
    <Route path="/" element={<Dashboard />} /><Route path="/shops" element={<Shops />} /><Route path="/shops/:id" element={<ShopDetail />} />
    <Route path="/payments" element={<Payments />} /><Route path="/audit" element={<Audit />} /><Route path="/settings" element={<Settings admin={admin} reload={load} />} />
    <Route path="*" element={<Navigate to="/" replace />} /></Routes></Shell>
}
createRoot(document.getElementById('root')!).render(<StrictMode><BrowserRouter><Toaster /><App /></BrowserRouter></StrictMode>)
