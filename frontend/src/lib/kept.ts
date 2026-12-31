import { useEffect, useRef, useState } from 'react'

/**
 * useState that survives leaving the screen (and the app being closed): what was typed into a form is kept on the
 * phone under `key` until `clear()` runs after a successful save. A null key behaves like plain useState.
 */
export function useKept<T>(key: string | null, init: T) {
  const k = key && 'inf.form.' + key
  const [v, set] = useState<T>(() => {
    try {
      const s = k && localStorage.getItem(k)
      return s ? { ...init, ...JSON.parse(s) } : init
    } catch {
      return init
    }
  })
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    if (k) localStorage.setItem(k, JSON.stringify(v))
  }, [k, v])
  const clear = () => {
    if (k) localStorage.removeItem(k)
    first.current = true
    set(init)
  }
  return [v, set, clear] as const
}
