import { isNative } from './native'

// The login token. On a phone it is kept encrypted (Android Keystore / iOS Keychain); a browser has only localStorage.
// Screens read it synchronously, so it is held in memory and load() must finish before the first request.
const KEY = 'inf.token'
let mem: string | null = null, last: Promise<unknown> = Promise.resolve()
const store = async () => (await import('@aparajita/capacitor-secure-storage')).SecureStorage
/** Phone writes run one after another, so a quick sign-out can never be overtaken by the sign-in before it. */
const queue = (job: () => Promise<unknown>) => (last = last.then(job).catch(e => console.error('Secure storage failed; you will need to sign in again next time', e)))

export const token = {
  async load() {
    const old = localStorage.getItem(KEY)
    if (!isNative) { mem = old; return }
    if (old) { mem = old; await queue(async () => { await (await store()).setItem(KEY, old); localStorage.removeItem(KEY) }); return } // moves a login saved by an older version
    await queue(async () => { mem = await (await store()).getItem(KEY) })
  },
  get: () => mem,
  set(t: string) { mem = t; if (isNative) queue(async () => (await store()).setItem(KEY, t)); else localStorage.setItem(KEY, t) },
  clear() { mem = null; localStorage.removeItem(KEY); if (isNative) queue(async () => (await store()).removeItem(KEY)) },
}
