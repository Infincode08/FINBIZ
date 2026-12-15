import { useEffect, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { ApiError } from './lib/api'
import { useAuth } from './lib/auth'
import { isDemo } from './lib/demo'
import { useT } from './lib/i18n'

export const Icon = ({ n, className = '' }: { n: string; className?: string }) => <span className={`material-symbols-outlined ${className}`} aria-hidden="true">{n}</span>

// ---- toast (one at a time, no library) ----
let push: (m: string, bad?: boolean) => void = () => {}
export const toast = (m: string, bad = false) => push(m, bad)
export const errMsg = (e: unknown) => (e instanceof ApiError ? e.message : 'Something went wrong. Try again.')
export function Toaster() {
  const [t, set] = useState<{ m: string; bad: boolean } | null>(null)
  useEffect(() => { push = (m, bad = false) => { set({ m, bad }); setTimeout(() => set(null), 3500) } }, [])
  return t ? <div role="status" className={`fixed left-4 right-4 bottom-24 z-50 rounded-2xl px-4 py-3 text-sm font-medium text-white shadow-float ${t.bad ? 'bg-red-600' : 'bg-brand-dark'}`}>{t.m}</div> : null
}

// ---- layout ----
export function Page({ title, back, right, children, nav = true, pad = true }: { title: string; back?: boolean | string; right?: ReactNode; children: ReactNode; nav?: boolean; pad?: boolean }) {
  const go = useNavigate()
  const { me, readOnly } = useAuth()
  const t = useT()
  return (
    <div className="flex min-h-full flex-col">
      <header className="sticky top-0 z-30 overflow-hidden rounded-b-[28px] bg-gradient-to-br from-brand-dark via-brand-dark to-brand-deep pt-safe text-white shadow-soft"><div className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-brand/40 blur-2xl" />
        <div className="relative flex h-16 items-center gap-2 px-3">
          {back && <button onClick={() => (typeof back === 'string' ? go(back) : go(-1))} aria-label={t('Back')} className="-ml-1 flex h-10 w-10 items-center justify-center rounded-full active:bg-white/10"><Icon n="arrow_back" /></button>}
          <h1 className="relative min-w-0 flex-1 truncate font-display text-lg font-semibold tracking-tight">{title}</h1>
          {right}
        </div>
        {isDemo() && <div className="relative bg-gold px-4 py-1 text-center text-xs font-semibold text-brand-dark">{t('Demo mode: your data stays on this phone only')}</div>}
        {me && me.access.level !== 'full' && <ReadOnlyBar />}
      </header>
      <main className={`flex-1 ${pad ? 'px-4 py-4' : ''} ${nav ? 'pb-28' : 'pb-8'}`}>{children}</main>
      {nav && me && <BottomNav />}
      {readOnly && null}
    </div>
  )
}

function ReadOnlyBar() {
  const { me } = useAuth(); const t = useT()
  const r = me!.access.reason
  const msg = r === 'pending_approval' ? 'Waiting for approval. You can look around but not change anything yet.' : r === 'expired' ? 'Subscription ended. View and export only. Renew to continue.' : r === 'suspended' ? 'This shop is suspended. View only.' : 'View only.'
  return <NavLink to="/subscription" className="block bg-amber-400 px-4 py-2 text-xs font-semibold text-amber-950">{t(msg)} <span className="underline">{t('Open subscription')}</span></NavLink>
}

const TABS = [['/', 'home', 'Home'], ['/billing', 'receipt_long', 'Bill'], ['/stock', 'inventory_2', 'Stock'], ['/customers', 'group', 'Customers'], ['/more', 'menu', 'More']] as const
export function BottomNav() {
  const t = useT()
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 px-3 pb-safe" aria-label="Main">
      <ul className="mb-2 grid grid-cols-5 rounded-[28px] bg-white/95 p-1 shadow-float ring-1 ring-brand/10 backdrop-blur">
        {TABS.map(([to, icon, label]) => (
          <li key={to}><NavLink to={to} end={to === '/'} className={({ isActive }) => `flex h-14 flex-col items-center justify-center gap-0.5 rounded-3xl text-[11px] font-medium transition ${isActive ? 'bg-brand-soft text-brand' : 'text-slate-500'}`}>
            <Icon n={icon} className="text-[24px]" />{t(label)}
          </NavLink></li>
        ))}
      </ul>
    </nav>
  )
}

// ---- basics ----
export const Card = ({ children, className = '' }: { children: ReactNode; className?: string }) => <div className={`rounded-3xl bg-white p-4 shadow-soft ring-1 ring-brand/5 ${className}`}>{children}</div>
export const Section = ({ title, right, children }: { title: string; right?: ReactNode; children: ReactNode }) => { const t = useT(); return <section className="mb-5"><div className="mb-2 flex items-center justify-between"><h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">{t(title)}</h2>{right}</div>{children}</section> }
export function Btn({ variant = 'primary', busy, className = '', children, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' | 'danger' | 'soft'; busy?: boolean }) {
  const v = { primary: 'bg-gradient-to-br from-[#6656f0] to-brand text-white shadow-glow active:scale-[.98]', ghost: 'border border-slate-300 bg-white text-slate-800 active:bg-slate-50', danger: 'bg-red-600 text-white active:bg-red-700', soft: 'bg-brand-soft text-brand active:bg-brand/20' }[variant]
  return <button {...p} disabled={p.disabled || busy} className={`inline-flex h-12 items-center justify-center gap-2 rounded-2xl px-5 text-base font-semibold transition disabled:opacity-50 disabled:shadow-none ${v} ${className}`}>{busy && <Icon n="progress_activity" className="animate-spin text-[20px]" />}{children}</button>
}
export function Field({ label, error, hint, ...p }: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string; hint?: string }) {
  const t = useT()
  return <label className="mb-3 block"><span className="mb-1 block text-sm font-medium text-slate-700">{t(label)}</span>
    <input {...p} className={`h-12 w-full rounded-2xl border bg-slate-50/70 px-4 ${error ? 'border-red-500' : 'border-slate-200'} focus:border-brand focus:bg-white focus:ring-brand`} />
    {hint && !error && <span className="mt-1 block text-xs text-slate-500">{t(hint)}</span>}{error && <span className="mt-1 block text-xs font-medium text-red-600">{t(error)}</span>}</label>
}
export function Select({ label, error, children, ...p }: SelectHTMLAttributes<HTMLSelectElement> & { label: string; error?: string }) {
  const t = useT()
  return <label className="mb-3 block"><span className="mb-1 block text-sm font-medium text-slate-700">{t(label)}</span>
    <select {...p} className={`h-12 w-full rounded-2xl border bg-slate-50/70 px-4 ${error ? 'border-red-500' : 'border-slate-200'}`}>{children}</select>{error && <span className="mt-1 block text-xs font-medium text-red-600">{t(error)}</span>}</label>
}
export const Chip = ({ on, children, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { on?: boolean }) => <button {...p} className={`h-9 shrink-0 rounded-full px-4 text-sm font-medium ${on ? 'bg-brand text-white' : 'bg-white text-slate-700 ring-1 ring-slate-200'}`}>{children}</button>
export const Pill = ({ tone = 'slate', children }: { tone?: 'slate' | 'green' | 'red' | 'amber' | 'violet'; children: ReactNode }) => {
  const c = { slate: 'bg-slate-100 text-slate-700', green: 'bg-green-100 text-green-800', red: 'bg-red-100 text-red-800', amber: 'bg-amber-100 text-amber-900', violet: 'bg-brand-soft text-brand' }[tone]
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${c}`}>{children}</span>
}
export const Spinner = () => <div className="flex justify-center py-10"><Icon n="progress_activity" className="animate-spin text-[32px] text-brand" /></div>
export function Empty({ icon = 'inbox', text, action }: { icon?: string; text: string; action?: ReactNode }) {
  const t = useT()
  return <div className="flex flex-col items-center gap-3 py-12 text-center text-slate-500"><Icon n={icon} className="text-[48px] text-slate-300" /><p className="max-w-xs">{t(text)}</p>{action}</div>
}
export function Failed({ e, retry }: { e: ApiError; retry?: () => void }) {
  const t = useT()
  return <div className="rounded-xl bg-red-50 p-4 text-sm text-red-800"><p className="font-medium">{t(e.message)}</p>{retry && <button onClick={retry} className="mt-2 font-semibold underline">{t('Try again')}</button>}</div>
}
export const Row = ({ left, sub, right, onClick }: { left: ReactNode; sub?: ReactNode; right?: ReactNode; onClick?: () => void }) => (
  <div onClick={onClick} role={onClick ? 'button' : undefined} className={`flex items-center gap-3 border-b border-slate-100 py-3 last:border-0 ${onClick ? 'active:bg-slate-50' : ''}`}>
    <div className="min-w-0 flex-1"><div className="truncate font-medium">{left}</div>{sub && <div className="truncate text-sm text-slate-500">{sub}</div>}</div>{right && <div className="shrink-0 text-right">{right}</div>}
  </div>)

export function Sheet({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const t = useT()
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end bg-black/50" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={t(title)} onClick={e => e.stopPropagation()} className="max-h-[92%] w-full overflow-y-auto rounded-t-[32px] bg-white p-5 pb-safe shadow-float">
        <div className="mb-3 flex items-center justify-between"><h2 className="text-lg font-semibold">{t(title)}</h2><button onClick={onClose} aria-label={t('Close')} className="flex h-10 w-10 items-center justify-center rounded-full active:bg-slate-100"><Icon n="close" /></button></div>
        {children}
      </div>
    </div>)
}

/** Asks before doing something that cannot be undone. */
export function Confirm({ open, title, text, ok, danger, onOk, onClose, children }: { open: boolean; title: string; text: string; ok: string; danger?: boolean; onOk: () => void | Promise<void>; onClose: () => void; children?: ReactNode }) {
  const t = useT(); const [busy, setBusy] = useState(false)
  return <Sheet open={open} title={title} onClose={onClose}><p className="mb-4 text-slate-600">{t(text)}</p>{children}
    <div className="grid grid-cols-2 gap-3"><Btn variant="ghost" onClick={onClose}>{t('Cancel')}</Btn><Btn variant={danger ? 'danger' : 'primary'} busy={busy} onClick={async () => { setBusy(true); try { await onOk() } finally { setBusy(false) } }}>{t(ok)}</Btn></div></Sheet>
}

/** Run an API action with a busy flag and an error toast. */
export function useAction() {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<ApiError | null>(null)
  const run = async <T,>(fn: () => Promise<T>, okMsg?: string): Promise<T | undefined> => {
    setBusy(true); setErr(null)
    try { const r = await fn(); if (okMsg) toast(okMsg); return r }
    catch (e) { if (e instanceof ApiError) setErr(e); toast(errMsg(e), true) }
    finally { setBusy(false) }
  }
  return { busy, err, run, fields: err?.fields ?? {} }
}

/** Bars without a chart library: values scaled to the tallest bar. */
export function Bars({ data, color = '#5140D9' }: { data: { label: string; value: number }[]; color?: string }) {
  const max = Math.max(1, ...data.map(d => d.value))
  return <div className="flex h-32 items-end gap-1" role="img" aria-label="Bar chart">{data.map((d, i) => <div key={i} className="flex min-w-0 flex-1 flex-col items-center justify-end gap-1">
    <div className="w-full rounded-t" style={{ height: `${Math.max(2, (d.value / max) * 100)}%`, background: color }} title={`${d.label}: ${d.value}`} /><span className="w-full truncate text-center text-[10px] text-slate-500">{d.label}</span></div>)}</div>
}
