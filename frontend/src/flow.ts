// First-run flow: onboarding → login → shop setup → app.
// shortcut: flags live in localStorage until the screens call the backend; then loggedIn comes from the saved API token.
type Step = 'onboarded' | 'loggedIn' | 'shopReady'
const KEY = 'bm.flow'
const read = (): Partial<Record<Step, boolean>> => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') } catch { return {} } }
const write = (v: Partial<Record<Step, boolean>>) => { try { localStorage.setItem(KEY, JSON.stringify(v)) } catch { /* private mode: flow restarts next visit */ } }

export const flow = {
  set: (s: Step) => write({ ...read(), [s]: true }),
  logout: () => write({ onboarded: true }),
  /** Where someone must go before they can open an app screen, or null if they may. */
  gate: (): string | null => { const f = read(); return !f.onboarded ? '/welcome/1' : !f.loggedIn ? '/login' : !f.shopReady ? '/setup' : null },
}
