import v from '../native-version.json'
import { apiBase } from './api'
import { isAndroid, isNative } from './native'

// Updates without a new APK: CI publishes the built screens as web.zip with latest.json next to the test APK.
// The app checks on start, downloads in the background and asks before switching. Native code (plugins) cannot be
// replaced this way: when latest.json needs a newer native build, the app offers the new APK instead.
// Bump src/native-version.json when a plugin or Android setting changes.
const BASE = 'https://github.com/Infincode08/FINBIZ/releases/download/test-apk/'
export const BUILD = (import.meta.env.VITE_APP_VERSION as string | undefined) ?? 'dev'
export const APK_URL = BASE + 'finbiz.apk'
export type Update = { kind: 'web'; id: string } | { kind: 'apk' }

const within = <T,>(p: Promise<T>, ms: number, what: string) => Promise.race([p, new Promise<never>((_, no) => setTimeout(() => no(new Error(what)), ms))])
/** Tells the updater this version started fine; without it a new version is rolled back on the next start. */
export const appReady = () => isNative ? import('@capgo/capacitor-updater').then(m => m.CapacitorUpdater.notifyAppReady()).catch(e => console.warn('notifyAppReady', e)) : undefined

export async function checkUpdate(): Promise<Update | null> {
  if (!isNative) return null
  const latest = await (await fetch(apiBase() + '/api/app-update', { cache: 'no-store' })).json() as { version?: string; native?: number; checksum?: string }
  if (!latest?.version) throw new Error('The update list is not ready yet. Try again in a few minutes.')
  if ((latest.native ?? 0) > v.native) return isAndroid ? { kind: 'apk' } : null // an iPhone cannot install the APK
  if (!latest.checksum) throw new Error('The update list is not ready yet. Try again in a few minutes.')
  const { CapacitorUpdater: U } = await import('@capgo/capacitor-updater')
  const cur = (await within(U.current(), 10000, 'The updater did not answer')).bundle
  if ((cur.id === 'builtin' ? BUILD : cur.version) === latest.version) return null
  const want = latest.version
  const have = (await U.list()).bundles.find(b => b.version === want && (b.status === 'success' || b.status === 'pending'))
  const b = have ?? await within(U.download({ url: apiBase() + '/api/app-update/web.zip', version: want, checksum: latest.checksum }), 120000, 'The download took too long. Check the internet and try again.')
  return { kind: 'web', id: b.id }
}
export async function applyUpdate(id: string) {
  const { CapacitorUpdater: U } = await import('@capgo/capacitor-updater')
  await U.set({ id }) // reloads the app on the new screens; the saved login and form drafts stay
}
