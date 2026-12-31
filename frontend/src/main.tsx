import { backStep } from './lib/back'
import { SystemBars, SystemBarsStyle, SystemBarType } from '@capacitor/core'
import { Component, StrictMode, useEffect, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import './index.css'
import { api, apiBase, post } from './lib/api'
import { token } from './lib/token'
import { AuthProvider, useAuth } from './lib/auth'
import { I18nProvider, useT } from './lib/i18n'
import { isNative, startAlerts } from './lib/native'
import { Account, Automation, Backups, Help, Notifications, Printer } from './screens/Account'
import Assistant from './screens/Assistant'
import Analysis from './screens/Analysis'
import Books from './screens/books/Books'
import Branches from './screens/Branches'
import Business from './screens/Business'
import History from './screens/History'
import { Forgot, Login, Register, Verify } from './screens/Auth'
import { BillDetail, Bills } from './screens/Bills'
import Billing from './screens/Billing'
import { CustomerDetail, Customers } from './screens/Customers'
import Employees from './screens/Employees'
import Attendance from './screens/Attendance'
import Export from './screens/Export'
import Expenses from './screens/Expenses'
import Home from './screens/Home'
import More from './screens/More'
import Offers from './screens/Offers'
import ProfitLoss from './screens/Pnl'
import Splash from './Splash'
import Purchases from './screens/Purchases'
import Reports from './screens/Reports'
import Settings from './screens/Settings'
import { ImportCsv } from './screens/stock/ImportCsv'
import { ItemForm } from './screens/stock/ItemForm'
import { Labels } from './screens/stock/Labels'
import { Stock } from './screens/stock/Stock'
import Subscription from './screens/Subscription'
import Team from './screens/Team'
import { APK_URL, appReady, applyUpdate, checkUpdate, type Update } from './lib/update'
import { openExternal } from './lib/native'
import { Btn, Sheet, Spinner, Toaster } from './ui'

/** First screen while the saved login is checked. The free server sleeps when idle, so say why it can take a minute. */
function Starting() {
  const t = useT()
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const h = setTimeout(() => setSlow(true), 4000)
    return () => clearTimeout(h)
  }, [])
  return (
    <div className="pt-24">
      <Spinner />
      {slow && (
        <p className="mx-auto max-w-xs px-6 text-center text-[15px] text-slate-600">
          {t('Connecting to the server. The first open after a break can take up to a minute.')}
        </p>
      )}
    </div>
  )
}
function Private({ children }: { children: ReactNode }) {
  const { me, ready } = useAuth()
  const { pathname } = useLocation()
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
  const nav = useNavigate()
  const { me, refresh } = useAuth()
  useEffect(() => {
    if (!isNative) return
    // The title bar is dark and the tab bar is white, so Android's clock and its bottom buttons need opposite icon colours.
    SystemBars.setStyle({ style: SystemBarsStyle.Dark, bar: SystemBarType.StatusBar }).catch(() => {})
    SystemBars.setStyle({ style: SystemBarsStyle.Light, bar: SystemBarType.NavigationBar }).catch(() => {})
    let off: (() => void) | undefined
    ;(async () => {
      const { App } = await import('@capacitor/app')
      const { Browser } = await import('@capacitor/browser')
      const h = await App.addListener('appUrlOpen', async e => {
        if (e.url.startsWith('infincode://subscription')) {
          Browser.close().catch(() => {})
          await refresh()
          nav('/subscription')
        }
      })
      off = () => h.remove()
    })()
    return () => off?.()
  }, [nav, refresh])
  const blocked = useRef(false)
  blocked.current = me?.access.level === 'blocked'
  useEffect(() => {
    if (!isNative) return
    // Without this, Android's Back walks through every screen visited and then does nothing, so the app cannot be left.
    import('@capacitor/app').then(({ App }) =>
      App.addListener('backButton', () => {
        const sheets = document.querySelectorAll<HTMLElement>('[role=dialog][aria-modal]')
        const step = backStep(location.hash.slice(1).split('?')[0] || '/', history.state?.idx ?? 0, sheets.length > 0, blocked.current)
        if (step === 'close') sheets[sheets.length - 1].parentElement!.click()
        else if (step === 'leave') App.minimizeApp()
        else if (step === 'back') history.back()
        else location.replace('#/')
      }),
    )
  }, [])
  useEffect(() => {
    if (me)
      startAlerts(
        token.get() ?? '',
        apiBase(),
        async () => (await api('/devices/push')).android,
        (token, platform) => post('/devices', { token, platform }),
      ).catch(e => console.warn('Alerts', e))
  }, [me?.user.id]) // eslint-disable-line react-hooks/exhaustive-deps
  return null
}

/** Asks before switching to new screens downloaded in the background (or, rarely, to a new APK). */
function UpdatePrompt() {
  const t = useT()
  const [u, setU] = useState<Update | null>(null),
    [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!isNative) return
    appReady()
    const look = () => checkUpdate().then(setU, e => console.warn('Update check failed', e))
    window.addEventListener('inf:update', ((e: CustomEvent<Update>) => setU(e.detail)) as EventListener)
    look()
    let off: (() => void) | undefined
    import('@capacitor/app').then(async ({ App }) => {
      const h = await App.addListener('resume', look)
      off = () => h.remove()
    })
    return () => off?.()
  }, [])
  if (!u) return null
  return (
    <Sheet
      open
      title={t('Update available')}
      onClose={() => setU(null)}
      foot={
        <div className="flex gap-3">
          <Btn variant="ghost" onClick={() => setU(null)}>
            {t('Later')}
          </Btn>
          <Btn
            className="flex-1"
            busy={busy}
            onClick={() => {
              setBusy(true)
              if (u.kind === 'web') applyUpdate(u.id).catch(() => setBusy(false))
              else openExternal(APK_URL).finally(() => setBusy(false))
            }}
          >
            {t(u.kind === 'web' ? 'Update now' : 'Download new app')}
          </Btn>
        </div>
      }
    >
      <p className="text-[15px]">
        {t(
          u.kind === 'web'
            ? 'A new version of INFINCODE is ready. Updating takes a few seconds and keeps your login and data.'
            : 'This update needs the new app. Download it, then install it over this one.',
        )}
      </p>
    </Sheet>
  )
}

class Boundary extends Component<{ children: ReactNode }, { err?: Error }> {
  state: { err?: Error } = {}
  static getDerivedStateFromError(err: Error) {
    return { err }
  }
  render() {
    if (!this.state.err) return this.props.children
    return (
      <div className="flex min-h-full flex-col items-center justify-center gap-3 p-8 text-center">
        <p className="text-xl font-semibold">Something went wrong</p>
        <p className="max-w-xs text-sm text-slate-600">{this.state.err.message}</p>
        <button
          className="rounded-lg bg-brand px-5 py-3 font-semibold text-white"
          onClick={() => {
            location.hash = '#/login'
            location.reload()
          }}
        >
          Restart the app
        </button>
      </div>
    )
  }
}
const priv = (el: ReactNode) => <Private>{el}</Private>
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Boundary>
      <I18nProvider>
        <AuthProvider>
          <HashRouter>
            <Splash />
            <Native />
            <Toaster />
            <UpdatePrompt />
            <Routes>
              <Route
                path="/login"
                element={
                  <Public>
                    <Login />
                  </Public>
                }
              />
              <Route
                path="/register"
                element={
                  <Public>
                    <Register />
                  </Public>
                }
              />
              <Route
                path="/verify"
                element={
                  <Public>
                    <Verify />
                  </Public>
                }
              />
              <Route
                path="/forgot"
                element={
                  <Public>
                    <Forgot />
                  </Public>
                }
              />
              <Route path="/" element={priv(<Home />)} />
              <Route path="/assistant" element={priv(<Assistant />)} />
              <Route path="/assistant/business" element={priv(<Business />)} />
              <Route path="/billing" element={priv(<Billing />)} />
              <Route path="/bills" element={priv(<Bills />)} />
              <Route path="/bills/:id" element={priv(<BillDetail />)} />
              <Route path="/stock" element={priv(<Stock />)} />
              <Route path="/stock/new" element={priv(<ItemForm key="new" />)} />
              <Route path="/stock/import" element={priv(<ImportCsv />)} />
              <Route path="/stock/labels" element={priv(<Labels />)} />
              <Route path="/stock/:id" element={priv(<ItemForm />)} />
              <Route path="/customers" element={priv(<Customers />)} />
              <Route path="/customers/:id" element={priv(<CustomerDetail />)} />
              <Route path="/expenses" element={priv(<Expenses />)} />
              <Route path="/reports" element={priv(<Reports />)} />
              <Route path="/analysis" element={priv(<Analysis />)} />
              <Route path="/books" element={priv(<Books />)} />
              <Route path="/pnl" element={priv(<ProfitLoss />)} />
              <Route path="/branches" element={priv(<Branches />)} />
              <Route path="/history" element={priv(<History />)} />
              <Route path="/purchases" element={priv(<Purchases />)} />
              <Route path="/employees" element={priv(<Employees />)} />
              <Route path="/attendance" element={priv(<Attendance />)} />
              <Route path="/export" element={priv(<Export />)} />
              <Route path="/offers" element={priv(<Offers />)} />
              <Route path="/more" element={priv(<More />)} />
              <Route path="/settings" element={priv(<Settings />)} />
              <Route path="/team" element={priv(<Team />)} />
              <Route path="/subscription" element={priv(<Subscription />)} />
              <Route path="/notifications" element={priv(<Notifications />)} />
              <Route path="/printer" element={priv(<Printer />)} />
              <Route path="/backups" element={priv(<Backups />)} />
              <Route path="/automation" element={priv(<Automation />)} />
              <Route path="/account" element={priv(<Account />)} />
              <Route path="/help" element={priv(<Help />)} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </HashRouter>
        </AuthProvider>
      </I18nProvider>
    </Boundary>
  </StrictMode>,
)
