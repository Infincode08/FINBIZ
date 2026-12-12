import { useEffect, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react'
import { ApiError, blob } from './api'

let push: (m: string, bad?: boolean) => void = () => {}
export const toast = (m: string, bad = false) => push(m, bad)
export const errMsg = (e: unknown) => (e instanceof ApiError ? e.message : 'Something went wrong.')
export function Toaster() {
  const [t, set] = useState<{ m: string; bad: boolean } | null>(null)
  useEffect(() => { push = (m, bad = false) => { set({ m, bad }); setTimeout(() => set(null), 4000) } }, [])
  return t ? <div role="status" className={`fixed bottom-6 left-1/2 z-[60] -translate-x-1/2 rounded-xl px-5 py-3 text-sm font-medium text-white shadow-lg ${t.bad ? 'bg-red-600' : 'bg-brand-dark'}`}>{t.m}</div> : null
}
export const Card = ({ children, className = '' }: { children: ReactNode; className?: string }) => <div className={`rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100 ${className}`}>{children}</div>
export function Btn({ variant = 'primary', busy, className = '', children, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' | 'danger' | 'soft'; busy?: boolean }) {
  const v = { primary: 'bg-brand text-white hover:bg-brand-dark', ghost: 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50', danger: 'bg-red-600 text-white hover:bg-red-700', soft: 'bg-brand-soft text-brand hover:bg-brand/20' }[variant]
  return <button {...p} disabled={p.disabled || busy} className={`inline-flex h-10 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold disabled:opacity-50 ${v} ${className}`}>{busy ? '…' : children}</button>
}
export function Field({ label, error, hint, ...p }: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string; hint?: string }) {
  return <label className="mb-3 block"><span className="mb-1 block text-sm font-medium text-slate-700">{label}</span><input {...p} className={`h-10 w-full rounded-lg border bg-white px-3 text-sm ${error ? 'border-red-500' : 'border-slate-300'}`} />{hint && !error && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}{error && <span className="mt-1 block text-xs font-medium text-red-600">{error}</span>}</label>
}
export const Select = ({ label, children, ...p }: SelectHTMLAttributes<HTMLSelectElement> & { label: string }) => <label className="mb-3 block"><span className="mb-1 block text-sm font-medium text-slate-700">{label}</span><select {...p} className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm">{children}</select></label>
export const Pill = ({ tone = 'slate', children }: { tone?: 'slate' | 'green' | 'red' | 'amber' | 'violet'; children: ReactNode }) => <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${{ slate: 'bg-slate-100 text-slate-700', green: 'bg-green-100 text-green-800', red: 'bg-red-100 text-red-800', amber: 'bg-amber-100 text-amber-900', violet: 'bg-brand-soft text-brand' }[tone]}`}>{children}</span>
export const statusTone = (s: string) => ({ active: 'green', pending: 'amber', expired: 'red', suspended: 'red', deactivated: 'slate', rejected: 'red', approved: 'green' } as const)[s as 'active'] ?? 'slate'
export const Spinner = () => <p className="py-10 text-center text-slate-500">Loading…</p>
export const Failed = ({ e, retry }: { e: ApiError; retry?: () => void }) => <div className="rounded-xl bg-red-50 p-4 text-sm text-red-800">{e.message} {retry && <button onClick={retry} className="font-semibold underline">Try again</button>}</div>
export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => { const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h) }, [onClose])
  return <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4" onClick={onClose}><div role="dialog" aria-modal="true" aria-label={title} onClick={e => e.stopPropagation()} className="max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white p-5 sm:max-w-lg sm:rounded-2xl"><div className="mb-4 flex items-center justify-between"><h2 className="text-lg font-semibold">{title}</h2><button onClick={onClose} aria-label="Close" className="text-2xl leading-none text-slate-400 hover:text-slate-700">×</button></div>{children}</div></div>
}
export function useAction() {
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<ApiError | null>(null)
  const run = async <T,>(fn: () => Promise<T>, ok?: string): Promise<T | undefined> => { setBusy(true); setErr(null); try { const r = await fn(); if (ok) toast(ok); return r } catch (e) { if (e instanceof ApiError) setErr(e); toast(errMsg(e), true) } finally { setBusy(false) } }
  return { busy, err, run, fields: err?.fields ?? {} }
}
/** An image behind the admin login: fetched with the token, shown from a temporary local URL. */
export function AuthImg({ path, alt, className }: { path: string; alt: string; className?: string }) {
  const [src, set] = useState<string>(); const [bad, setBad] = useState(false)
  useEffect(() => { let u: string | undefined; blob(path).then(b => { u = URL.createObjectURL(b); set(u) }).catch(() => setBad(true)); return () => { if (u) URL.revokeObjectURL(u) } }, [path])
  return bad ? <p className="text-sm text-red-600">Could not load the image.</p> : src ? <img src={src} alt={alt} className={className} /> : <p className="text-sm text-slate-500">Loading image…</p>
}
export function Pager({ total, page, size, set }: { total: number; page: number; size: number; set: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / size))
  return <div className="mt-3 flex items-center justify-between text-sm text-slate-600"><span>{total} total</span><div className="flex items-center gap-2"><Btn variant="ghost" disabled={page <= 0} onClick={() => set(page - 1)}>Previous</Btn><span>Page {page + 1} of {pages}</span><Btn variant="ghost" disabled={page + 1 >= pages} onClick={() => set(page + 1)}>Next</Btn></div></div>
}
