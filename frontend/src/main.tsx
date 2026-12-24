import { SystemBars, SystemBarsStyle, SystemBarType } from '@capacitor/core'
import { Component, StrictMode, useEffect, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import './index.css'
import { post } from './lib/api'
import { AuthProvider, useAuth } from './lib/auth'
import { I18nProvider, useT } from './lib/i18n'
import { isNative, registerPush } from './lib/native'
import { Account, Automation, Backups, Help, Notifications, Printer } from './screens/Account'
import { Forgot, Login, Register, Verify } from './screens/Auth'
import { BillDetail, Bills } from './screens/Bills'
import Billing from './screens/Billing'
import { CustomerDetail, Customers } from './screens/Customers'
import Employees from './screens/Employees'
import Expenses from './screens/Expenses'
import Home from './screens/Home'
import More from './screens/More'
import Offers from './screens/Offers'
import Purchases from './screens/Purchases'
import Reports from './screens/Reports'
import Settings from './screens/Settings'
import { ImportCsv, ItemForm, Labels, Stock } from './screens/Stock'
import Subscription from './screens/Subscription'
import Team from './screens/Team'
import { Spinner, Toaster } from './ui'

/** First screen while the saved login is checked. The free server sleeps when idle, so say why it can take a minute. */
function Starting() {
  const t = useT(); const [slow, setSlow] = useState(false)
  useEffect(() => { const h = setTimeout(() => setSlow(true), 4000); return () => clearTimeout(h) }, [])
  return <div className="pt-24"><Spinner />{slow && <p className="mx-auto max-w-xs px-6 text-center text-[15px] text-slate-600">{t('Connecting to the server. The first open after a break can take up to a minute.')}</p>}</div>
}
function Private({ children }: { children: ReactNode }) {
  const { me, ready } = useAuth(); const { pathname } = useLocation()
  if (!ready) return <Starting />
  if (!me) return <Navigate to="/login" replace />
  if (me.access.level === 'blocked' && pathname !== '/subscription') return <Navigate to="/subscription" replace />
  return children
}
function Public({ children }: { children: ReactNode }) {
  const { me, ready } = useAuth()
  if (!ready) return <Starting />
  return me ? <Navigate to="/" replace /> : children
}

/** Phone-only hooks: the payment page sends people back with infincode://subscription; push registers after sign-in. */
function Native() {
  const nav = useNavigate(); const { me, refresh } = useAuth()
  useEffect(() => {
    if (!isNative) return
    // The title bar is dark and the tab bar is white, so Android's clock and its bottom buttons need opposite icon colours.
    SystemBars.setStyle({ style: SystemBarsStyle.Dark, bar: SystemBarType.StatusBar }).catch(() => {}); SystemBars.setStyle({ style: SystemBarsStyle.Light, bar: SystemBarType.NavigationBar }).catch(() => {})
    let off: (() => void) | undefined
    ;(async () => {
      const { App } = await import('@capacitor/app'); const { Browser } = await import('@capacitor/browser')
      const h = await App.addListener('appUrlOpen', async e => { if (e.url.startsWith('infincode://subscription')) { Browser.close().catch(() => {}); await refresh(); nav('/subscription') } })
      off = () => h.remove()
    })()
    return () => off?.()
  }, [nav, refresh])
  useEffect(() => { if (me) registerPush((token, platform) => post('/devices', { token, platform })).catch(() => {}) }, [me?.user.id]) // eslint-disable-line react-hooks/exhaustive-deps
  return null
}

class Boundary extends Component<{ children: ReactNode }, { err?: Error }> {
  state: { err?: Error } = {}
  static getDerivedStateFromError(err: Error) { return { err } }
  render() {
    if (!this.state.err) return this.props.children
    return <div className="flex min-h-full flex-col items-center justify-center gap-3 p-8 text-center"><p className="text-xl font-semibold">Something went wrong</p>
      <p className="max-w-xs text-sm text-slate-600">{this.state.err.message}</p>
      <button className="rounded-lg bg-brand px-5 py-3 font-semibold text-white" onClick={() => { location.hash = '#/login'; location.reload() }}>Restart the app</button></div>
  }
}
const priv = (el: ReactNode) => <Private>{el}</Private>
createRoot(document.getElementById('root')!).render(
  <StrictMode><Boundary>
    <I18nProvider><AuthProvider><HashRouter>
      <Native /><Toaster />
      <Routes>
        <Route path="/login" element={<Public><Login /></Public>} /><Route path="/register" element={<Public><Register /></Public>} />
        <Route path="/verify" element={<Public><Verify /></Public>} /><Route path="/forgot" element={<Public><Forgot /></Public>} />
        <Route path="/" element={priv(<Home />)} /><Route path="/billing" element={priv(<Billing />)} />
        <Route path="/bills" element={priv(<Bills />)} /><Route path="/bills/:id" element={priv(<BillDetail />)} />
        <Route path="/stock" element={priv(<Stock />)} /><Route path="/stock/new" element={priv(<ItemForm key="new" />)} /><Route path="/stock/import" element={priv(<ImportCsv />)} /><Route path="/stock/labels" element={priv(<Labels />)} /><Route path="/stock/:id" element={priv(<ItemForm />)} />
        <Route path="/customers" element={priv(<Customers />)} /><Route path="/customers/:id" element={priv(<CustomerDetail />)} />
        <Route path="/expenses" element={priv(<Expenses />)} /><Route path="/reports" element={priv(<Reports />)} />
        <Route path="/purchases" element={priv(<Purchases />)} /><Route path="/employees" element={priv(<Employees />)} /><Route path="/offers" element={priv(<Offers />)} />
        <Route path="/more" element={priv(<More />)} /><Route path="/settings" element={priv(<Settings />)} /><Route path="/team" element={priv(<Team />)} />
        <Route path="/subscription" element={priv(<Subscription />)} /><Route path="/notifications" element={priv(<Notifications />)} />
        <Route path="/printer" element={priv(<Printer />)} /><Route path="/backups" element={priv(<Backups />)} /><Route path="/automation" element={priv(<Automation />)} />
        <Route path="/account" element={priv(<Account />)} /><Route path="/help" element={priv(<Help />)} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </HashRouter></AuthProvider></I18nProvider>
  </Boundary></StrictMode>,
)
