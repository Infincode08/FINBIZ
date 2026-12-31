import { isNative, stopAlerts } from './native'

// The login token. On a phone it is kept encrypted (Android Keystore / iOS Keychain); a browser has only localStorage.
// Screens read it synchronously, so it is held in memory and load() must finish before the first request.
// On a phone a second copy is kept in the app's own storage (private to the app, and Android backup is off):
// secure storage lost the login on real phones (Android 10), signing shopkeepers out every time they left the app.
const KEY = 'inf.token',
  COPY = 'inf.token.copy'
let mem: string | null = null,
  last: Promise<unknown> = Promise.resolve()
const store = async () => (await import('@aparajita/capacitor-secure-storage')).SecureStorage
/** Phone writes run one after another, so a quick sign-out can never be overtaken by the sign-in before it. */
const queue = (job: () => Promise<unknown>) =>
  (last = last.then(job).catch(e => console.error('Secure storage failed; using the app copy of the login', e)))

export const token = {
  async load() {
    const old = localStorage.getItem(KEY)
    if (!isNative) {
      mem = old
      return
    }
    if (old) {
      localStorage.setItem(COPY, old)
      localStorage.removeItem(KEY)
    } // a login saved by an older version
    // The app copy first: on a real Android 10 phone secure storage never answered, so waiting on it signed people out.
    mem = localStorage.getItem(COPY)
    if (!mem)
      await Promise.race([
        queue(async () => {
          mem = (await (await store()).getItem(KEY)) as string | null
        }),
        new Promise(r => setTimeout(r, 3000)),
      ])
  },
  get: () => mem,
  set(t: string) {
    mem = t
    if (isNative) {
      localStorage.setItem(COPY, t)
      queue(async () => (await store()).setItem(KEY, t))
    } else localStorage.setItem(KEY, t)
  },
  clear() {
    stopAlerts()
    mem = null
    localStorage.removeItem(KEY)
    localStorage.removeItem(COPY)
    if (isNative) queue(async () => (await store()).removeItem(KEY))
  },
}

/** The branch this phone is set to work in; empty is the main shop. */
export const BRANCH_KEY = 'inf.branch'
