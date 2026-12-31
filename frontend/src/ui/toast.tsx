// Short messages, and running one action with its busy state.
import { useEffect, useState } from 'react'
import { ApiError } from '../lib/api'
import { useT } from '../lib/i18n'

// ---- toast (one at a time, no library) ----
let push: (m: string, bad?: boolean) => void = () => {}
export const toast = (m: string, bad = false) => push(m, bad)
export const errMsg = (e: unknown) => (e instanceof ApiError ? e.message : 'Something went wrong. Try again.')
export function Toaster() {
  const tr = useT()
  const [t, set] = useState<{ m: string; bad: boolean } | null>(null)
  useEffect(() => {
    push = (m, bad = false) => {
      set({ m, bad })
      setTimeout(() => set(null), 3500)
    }
  }, [])
  return t ? (
    <div
      role="status"
      className={`fixed inset-x-4 bottom-24 z-[60] mx-auto max-w-md rounded-lg px-4 py-3 text-[15px] font-medium text-white ${t.bad ? 'bg-red-700' : 'bg-brand-dark'}`}
    >
      {tr(t.m)}
    </div>
  ) : null
}

/** Run an API action with a busy flag and an error toast. */
export function useAction() {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<ApiError | null>(null)
  const run = async <T,>(fn: () => Promise<T>, okMsg?: string): Promise<T | undefined> => {
    setBusy(true)
    setErr(null)
    try {
      const r = await fn()
      if (okMsg) toast(okMsg)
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
