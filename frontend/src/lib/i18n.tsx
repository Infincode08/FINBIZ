import { createContext, useContext, useState, type ReactNode } from 'react'
import { hi } from './hi'

// The English text IS the key. A missing Hindi entry falls back to English, so a screen never shows a blank.
export type Lang = 'en' | 'hi'
const Ctx = createContext<{ lang: Lang; setLang: (l: Lang) => void; t: (s: string, vars?: Record<string, string | number>) => string }>(
  null!,
)
const read = (): Lang => (localStorage.getItem('inf.lang') === 'hi' ? 'hi' : 'en')

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, set] = useState<Lang>(read)
  const setLang = (l: Lang) => {
    localStorage.setItem('inf.lang', l)
    document.documentElement.lang = l
    set(l)
  }
  const t = (s: string, vars?: Record<string, string | number>) => {
    let out = (lang === 'hi' && hi[s]) || s
    if (vars) for (const [k, v] of Object.entries(vars)) out = out.replaceAll(`{${k}}`, String(v))
    return out
  }
  return <Ctx.Provider value={{ lang, setLang, t }}>{children}</Ctx.Provider>
}
export const useI18n = () => useContext(Ctx)
export const useT = () => useContext(Ctx).t
