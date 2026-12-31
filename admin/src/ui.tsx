import { useEffect, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react'
import { ApiError, blob } from './api'

let push: (m: string, bad?: boolean) => void = () => {}
export const toast = (m: string, bad = false) => push(m, bad)
export const errMsg = (e: unknown) => (e instanceof ApiError ? e.message : 'Something went wrong.')
export function Toaster() {
  const [t, set] = useState<{ m: string; bad: boolean } | null>(null)
  useEffect(() => {
    push = (m, bad = false) => {
      set({ m, bad })
      setTimeout(() => set(null), 4000)
    }
  }, [])
  return t ? (
    <div
      role="status"
      className={`fixed bottom-6 left-1/2 z-[60] -translate-x-1/2 rounded-lg px-5 py-3 font-medium text-white ${t.bad ? 'bg-red-700' : 'bg-brand-dark'}`}
    >
      {t.m}
    </div>
  ) : null
}
export const Mark = ({ className = '' }: { className?: string }) => (
  <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
    <rect width="32" height="32" rx="7" fill="#0B55C4" />
    <path fill="#fff" d="M9 6h14v20l-2.33-2-2.34 2L16 24l-2.33 2-2.34-2L9 26z" />
    <path fill="#0A2550" d="M13 10h6v2h-2v6h2v2h-6v-2h2v-6h-2z" />
  </svg>
)

/** The blue title bar on every page: title on the left, the page's own action on the right, `tabs` along its bottom edge.
 * Its colour is drawn by ::before so it reaches both sides of the page; <main> clips it. */
export const Head = ({
  title,
  sub,
  back,
  tabs,
  children,
}: {
  title: ReactNode
  sub?: ReactNode
  back?: ReactNode
  tabs?: ReactNode
  children?: ReactNode
}) => (
  <header className="relative -mt-4 mb-6 pt-4 text-white before:absolute before:-inset-x-[100vw] before:inset-y-0 before:-z-10 before:bg-brand md:-mt-8 md:pt-6 [&_:focus-visible]:outline-white [&_select]:text-slate-900">
    {back}
    <div className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-3 ${tabs ? 'pb-2' : 'pb-5'}`}>
      <div className="min-w-0">
        <h1 className="text-[26px] font-semibold leading-8">{title}</h1>
        {sub && <p className="mt-1 text-white/85">{sub}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
    {tabs}
  </header>
)
export const Card = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <div className={`rounded-xl border border-slate-200 bg-white ${/\bp-0/.test(className) ? '' : 'p-5'} ${className}`}>{children}</div>
)
export const Section = ({
  title,
  hint,
  right,
  children,
  className = '',
}: {
  title: string
  hint?: string
  right?: ReactNode
  children: ReactNode
  className?: string
}) => (
  <section className={className}>
    <div className="mb-3 flex items-end justify-between gap-3">
      <div>
        <h2 className="text-lg font-semibold leading-6">{title}</h2>
        {hint && <p className="mt-0.5 max-w-prose text-sm text-slate-600">{hint}</p>}
      </div>
      {right}
    </div>
    {children}
  </section>
)
export function Btn({
  variant = 'primary',
  busy,
  className = '',
  children,
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' | 'danger' | 'soft' | 'green'; busy?: boolean }) {
  const v = {
    primary: 'bg-brand text-white hover:bg-brand-dark',
    ghost: 'border border-slate-300 bg-white text-slate-900 hover:bg-slate-100',
    danger: 'bg-red-700 text-white hover:bg-red-800',
    soft: 'bg-brand-soft text-brand hover:bg-brand-tint',
    green: 'bg-green-700 text-white hover:bg-green-800',
  }[variant]
  return (
    <button
      type="button"
      {...p}
      disabled={p.disabled || busy}
      className={`inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-4 font-semibold disabled:opacity-50 ${v} ${className}`}
    >
      {busy ? 'Please wait' : children}
    </button>
  )
}
const input = 'h-10 w-full rounded-lg border bg-white px-3 text-[15px] focus:border-brand focus:ring-1 focus:ring-brand'
export function Field({
  label,
  error,
  hint,
  ...p
}: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string; hint?: string }) {
  return (
    <label className="mb-4 block">
      <span className="mb-1 block text-sm font-medium text-slate-700">{label}</span>
      <input {...p} className={`${input} ${error ? 'border-red-600' : 'border-slate-300'}`} />
      {hint && !error && <span className="mt-1 block text-sm text-slate-500">{hint}</span>}
      {error && <span className="mt-1 block text-sm font-medium text-red-700">{error}</span>}
    </label>
  )
}
export const Select = ({ label, children, ...p }: SelectHTMLAttributes<HTMLSelectElement> & { label: string }) => (
  <label className="mb-4 block">
    <span className="mb-1 block text-sm font-medium text-slate-700">{label}</span>
    <select {...p} className={`${input} border-slate-300 pr-9`}>
      {children}
    </select>
  </label>
)
/** `bar`: the tabs sit in the blue title bar. Without it they sit on white, inside a dialog. */
export const Tabs = ({
  items,
  value,
  onChange,
  bar,
}: {
  items: [string, string][]
  value: string
  onChange: (v: string) => void
  bar?: boolean
}) => (
  <div className={`no-scrollbar flex gap-6 overflow-x-auto ${bar ? '' : 'mb-4 border-b border-slate-300'}`}>
    {items.map(([k, l]) => (
      <button
        key={k}
        type="button"
        aria-pressed={value === k}
        onClick={() => onChange(k)}
        className={`h-11 shrink-0 border-b-[3px] font-medium ${bar ? (value === k ? 'border-white font-semibold text-white' : 'border-transparent text-white/85 hover:text-white') : value === k ? 'border-brand text-brand' : 'border-transparent text-slate-600 hover:text-slate-900'}`}
      >
        {l}
      </button>
    ))}
  </div>
)
export const Search = ({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) => (
  <input
    type="search"
    value={value}
    onChange={e => onChange(e.target.value)}
    placeholder={label}
    aria-label={label}
    className={`${input} border-slate-300 text-slate-900 sm:w-80`}
  />
)
export const Pill = ({ tone = 'slate', children }: { tone?: 'slate' | 'green' | 'red' | 'amber' | 'violet'; children: ReactNode }) => (
  <span
    className={`inline-block whitespace-nowrap rounded px-1.5 text-sm font-medium first-letter:uppercase ${{ slate: 'bg-slate-100 text-slate-700', green: 'bg-green-100 text-green-900', red: 'bg-red-100 text-red-800', amber: 'bg-amber-100 text-amber-900', violet: 'bg-brand-soft text-brand' }[tone]}`}
  >
    {children}
  </span>
)
const TINTS = ['bg-blue-100 text-blue-800', 'bg-teal-100 text-teal-800', 'bg-violet-100 text-violet-800', 'bg-orange-100 text-orange-800']
/** A shop's initials, always in the same colour, as in the shop app. */
export const Face = ({ name }: { name?: string | null }) => {
  const w = (name ?? '').split(/\s+/).filter(Boolean),
    key = [...(name ?? '')].reduce((n, c) => n + c.codePointAt(0)!, 0)
  return (
    <span
      aria-hidden="true"
      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-semibold uppercase ${TINTS[key % TINTS.length]}`}
    >
      {w
        .slice(0, 2)
        .map(x => [...x][0])
        .join('') || '?'}
    </span>
  )
}
export const statusTone = (s: string) =>
  (
    ({
      active: 'green',
      pending: 'amber',
      expired: 'red',
      suspended: 'red',
      deactivated: 'slate',
      rejected: 'red',
      approved: 'green',
    }) as const
  )[s as 'active'] ?? 'slate'
export const Spinner = () => <p className="py-10 text-center text-slate-500">Loading…</p>
export const Failed = ({ e, retry }: { e: ApiError; retry?: () => void }) => (
  <div className="rounded-lg bg-red-50 p-4 text-red-800">
    {e.message}{' '}
    {retry && (
      <button onClick={retry} className="font-semibold underline">
        Try again
      </button>
    )}
  </div>
)
export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-brand-dark/60 sm:items-center sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={e => e.stopPropagation()}
        className="max-h-[92vh] w-full overflow-y-auto rounded-t-xl bg-white p-5 sm:max-w-lg sm:rounded-xl"
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-xl font-semibold">{title}</h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="-mr-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-2xl leading-none text-slate-500 hover:bg-slate-100"
          >
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}
export function useAction() {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<ApiError | null>(null)
  const run = async <T,>(fn: () => Promise<T>, ok?: string): Promise<T | undefined> => {
    setBusy(true)
    setErr(null)
    try {
      const r = await fn()
      if (ok) toast(ok)
      return r
    } catch (e) {
      if (e instanceof ApiError) setErr(e)
      toast(errMsg(e), true)
    } finally {
      setBusy(false)
    }
  }
  return { busy, err, run, fields: err?.fields ?? {} }
}
/** An image behind the admin login: fetched with the token, shown from a temporary local URL. */
export function AuthImg({ path, alt, className }: { path: string; alt: string; className?: string }) {
  const [src, set] = useState<string>()
  const [bad, setBad] = useState(false)
  useEffect(() => {
    let u: string | undefined
    setBad(false)
    blob(path)
      .then(b => {
        u = URL.createObjectURL(b)
        set(u)
      })
      .catch(() => setBad(true))
    return () => {
      if (u) URL.revokeObjectURL(u)
    }
  }, [path])
  return bad ? (
    <p className="text-sm text-red-600">Could not load the image.</p>
  ) : src ? (
    <img src={src} alt={alt} className={className} />
  ) : (
    <p className="text-sm text-slate-500">Loading image…</p>
  )
}
export function Pager({ total, page, size, set }: { total: number; page: number; size: number; set: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / size))
  if (total <= size) return null
  return (
    <div className="mt-3 flex items-center justify-between text-slate-600">
      <span>{total} in total</span>
      <div className="flex items-center gap-3">
        <Btn variant="ghost" disabled={page <= 0} onClick={() => set(page - 1)}>
          Previous
        </Btn>
        <span className="tnum">
          Page {page + 1} of {pages}
        </span>
        <Btn variant="ghost" disabled={page + 1 >= pages} onClick={() => set(page + 1)}>
          Next
        </Btn>
      </div>
    </div>
  )
}
