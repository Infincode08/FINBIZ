import { CapacitorHttp } from '@capacitor/core'
import v from '../native-version.json'
import { isNative } from './native'

// Updates without a new APK: CI publishes the built screens as web.zip with latest.json next to the test APK.
// The app checks on start, downloads in the background and asks before switching. Native code (plugins) cannot be
// replaced this way: when latest.json needs a newer native build, the app offers the new APK instead.
// Bump src/native-version.json when a plugin or Android setting changes.
const BASE = 'https://github.com/Infincode08/FINBIZ/releases/download/test-apk/'
export const BUILD = (import.meta.env.VITE_APP_VERSION as string | undefined) ?? 'dev'
export const APK_URL = BASE + 'infincode-test.apk'
export type Update = { kind: 'web'; id: string } | { kind: 'apk' }

export async function checkUpdate(): Promise<Update | null> {
  if (!isNative) return null
  const { CapacitorUpdater: U } = await import('@capgo/capacitor-updater')
  await U.notifyAppReady() // without this the plugin rolls a new bundle back, so a broken update undoes itself
  const r = await CapacitorHttp.get({ url: BASE + 'latest.json', headers: { 'Cache-Control': 'no-cache' } })
  const latest = (typeof r.data === 'string' ? JSON.parse(r.data) : r.data) as { version: string; native: number }
  if (r.status !== 200 || !latest?.version) return null
  if (latest.native > v.native) return { kind: 'apk' }
  const cur = (await U.current()).bundle
  if ((cur.id === 'builtin' ? BUILD : cur.version) === latest.version) return null
  const have = (await U.list()).bundles.find(b => b.version === latest.version && (b.status === 'success' || b.status === 'pending'))
  const b = have ?? await U.download({ url: BASE + 'web.zip', version: latest.version })
  return { kind: 'web', id: b.id }
}
export async function applyUpdate(id: string) {
  const { CapacitorUpdater: U } = await import('@capgo/capacitor-updater')
  await U.set({ id }) // reloads the app on the new screens; the saved login and form drafts stay
}
