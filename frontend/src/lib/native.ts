import { Capacitor, registerPlugin } from '@capacitor/core'
import { ApiError } from './api'

export const isNative = Capacitor.isNativePlatform()
/** An error whose text is meant for the shopkeeper. */
const stop = (m: string) => new ApiError(0, m, 'DEVICE')
/** Closing the phone's share sheet is not an error. */
const unlessCancelled = (e: unknown) => { if (!/cancel/i.test(String((e as Error)?.message))) throw e }

// shortcut: none of the functions below can be exercised without a phone (camera, microphone, Bluetooth). They are written against the plugins' documented APIs and need a device test.

/** Camera scan of a product QR or barcode. Returns the raw text, or null if cancelled / not on a phone (callers then offer typing the code). */
export async function scanCode(): Promise<string | null> {
  if (!isNative) return null
  const { BarcodeScanner } = await import('@capacitor-mlkit/barcode-scanning')
  const p = await BarcodeScanner.requestPermissions()
  if (p.camera !== 'granted' && p.camera !== 'limited') throw stop('Allow camera access in Settings to scan codes.')
  if (Capacitor.getPlatform() === 'android') {
    const { available } = await BarcodeScanner.isGoogleBarcodeScannerModuleAvailable()
    if (!available) await BarcodeScanner.installGoogleBarcodeScannerModule()
  }
  const { barcodes } = await BarcodeScanner.scan()
  return barcodes[0]?.rawValue ?? null
}

/** One spoken phrase as text. Hindi or English (India). */
export async function listen(lang: 'en' | 'hi'): Promise<string | null> {
  const language = lang === 'hi' ? 'hi-IN' : 'en-IN'
  if (isNative) {
    const { SpeechRecognition } = await import('@capacitor-community/speech-recognition')
    const { available } = await SpeechRecognition.available()
    if (!available) throw stop('Voice input is not available on this phone.')
    const p = await SpeechRecognition.requestPermissions()
    if (p.speechRecognition !== 'granted') throw stop('Allow microphone access in Settings to use voice.')
    const r = await SpeechRecognition.start({ language, maxResults: 1, popup: true, partialResults: false })
    return r.matches?.[0] ?? null
  }
  const W = window as any, SR = W.SpeechRecognition ?? W.webkitSpeechRecognition
  if (!SR) throw stop('Voice input is not supported here. Type instead.')
  return new Promise((resolve, reject) => {
    const r = new SR(); r.lang = language; r.maxAlternatives = 1
    r.onresult = (e: any) => resolve(e.results[0][0].transcript); r.onerror = (e: any) => reject(stop(e.error === 'not-allowed' ? 'Allow microphone access to use voice.' : 'Could not hear anything. Try again.')); r.onend = () => resolve(null)
    r.start()
  })
}

export async function share(text: string, title = 'Bill') {
  if (isNative) { const { Share } = await import('@capacitor/share'); await Share.share({ title, text, dialogTitle: title }).catch(unlessCancelled); return }
  if (navigator.share) { await navigator.share({ title, text }); return }
  await navigator.clipboard?.writeText(text)
}

async function cacheFile(name: string, data: Blob) {
  const { Filesystem, Directory } = await import('@capacitor/filesystem')
  const base64 = await new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] ?? ''); r.onerror = () => no(r.error); r.readAsDataURL(data) })
  // Bill numbers look like INV2026-27/0001: a '/' would make a folder that does not exist, and the save fails.
  return (await Filesystem.writeFile({ path: name.replace(/[\\/:*?"<>|]/g, '-'), data: base64, directory: Directory.Cache })).uri
}
const shareFile = async (name: string, uri: string) => { const { Share } = await import('@capacitor/share'); await Share.share({ title: name, dialogTitle: name, files: [uri] }).catch(unlessCancelled) }

/** Give a file to the person: a browser downloads it; a phone opens the share sheet (save to Files or Drive, WhatsApp, print). */
export async function saveFile(name: string, data: Blob) {
  if (isNative) return shareFile(name, await cacheFile(name, data))
  const url = URL.createObjectURL(data), a = document.createElement('a')
  a.href = url; a.download = name; a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}

const WaShare = registerPlugin<{ send(o: { path: string; phone: string; text: string }): Promise<void> }>('WaShare')
/** Android: opens WhatsApp on this customer's chat with the file attached, so only send is left. Falls back to the share
 * sheet on app builds from before this existed, without WhatsApp, or on iPhone. */
export async function whatsappFile(name: string, data: Blob, phone: string | undefined, text: string) {
  if (Capacitor.getPlatform() !== 'android') return saveFile(name, data)
  const path = await cacheFile(name, data)
  try { await WaShare.send({ path, phone: phone ?? '', text }) } catch (e) { console.warn('WhatsApp direct send failed', e); await shareFile(name, path) }
}

/** Open a link in the system browser (payment page, WhatsApp). */
export async function openExternal(url: string) {
  if (isNative) { const { Browser } = await import('@capacitor/browser'); await Browser.open({ url }); return }
  window.open(url, '_blank', 'noopener')
}

// ---- Bluetooth thermal printer (BLE only) ----
// Many cheap 58mm printers use classic Bluetooth (SPP), which the BLE plugin cannot reach. Those need a different plugin; see docs/PRINTER.md.
const PKEY = 'inf.printer'
export const savedPrinter = (): { id: string; name: string } | null => { try { return JSON.parse(localStorage.getItem(PKEY) ?? 'null') } catch { return null } }
export const forgetPrinter = () => localStorage.removeItem(PKEY)

export async function pairPrinter() {
  if (!isNative) throw stop('Printer pairing works in the Android/iOS app.')
  const { BleClient } = await import('@capacitor-community/bluetooth-le')
  await BleClient.initialize({ androidNeverForLocation: true })
  const d = await BleClient.requestDevice({ optionalServices: PRINT_SERVICES })
  localStorage.setItem(PKEY, JSON.stringify({ id: d.deviceId, name: d.name ?? 'Printer' }))
  return savedPrinter()!
}
// Common BLE serial services used by thermal printers (not exhaustive).
const PRINT_SERVICES = ['000018f0-0000-1000-8000-00805f9b34fb', '0000ff00-0000-1000-8000-00805f9b34fb', 'e7810a71-73ae-499d-8c15-faa9aef0c3f2', '49535343-fe7d-4ae5-8fa9-9fafd205e455']

export async function printBytes(data: Uint8Array) {
  const p = savedPrinter()
  if (!p) throw stop('No printer paired. Pair one in More → Printer.')
  const { BleClient } = await import('@capacitor-community/bluetooth-le')
  await BleClient.initialize({ androidNeverForLocation: true })
  await BleClient.connect(p.id)
  try {
    const services = await BleClient.getServices(p.id)
    const ch = services.flatMap(s => s.characteristics.map(c => ({ s: s.uuid, c: c.uuid, p: c.properties }))).find(x => x.p.write || x.p.writeWithoutResponse)
    if (!ch) throw stop('This printer has no writable channel. It may be a classic-Bluetooth printer.')
    for (let i = 0; i < data.length; i += 100) {
      const chunk = new DataView(data.slice(i, i + 100).buffer)
      if (ch.p.write) await BleClient.write(p.id, ch.s, ch.c, chunk); else await BleClient.writeWithoutResponse(p.id, ch.s, ch.c, chunk)
    }
  } finally { await BleClient.disconnect(p.id).catch(() => {}) }
}

const Alerts = registerPlugin<{ ask(): Promise<{ granted: boolean }>; start(o: { token: string; apiBase: string }): Promise<void>; stop(): Promise<void> }>('Alerts')
/** Android system pop-ups for shop alerts: asks permission once, then the phone checks the server in the background (about every 15 minutes, as Android allows).
 * shortcut: not instant; real push needs a Firebase project (FCM_SERVICE_ACCOUNT_B64 and google-services.json). */
export async function startAlerts(token: string, apiBase: string) {
  if (Capacitor.getPlatform() !== 'android') return
  if ((await Alerts.ask()).granted) await Alerts.start({ token, apiBase })
}
export const stopAlerts = () => { if (Capacitor.getPlatform() === 'android') Alerts.stop().catch(() => {}) }

/** Register for push after login. Skipped unless VITE_PUSH_ENABLED=1 because the native app crashes if Firebase is not configured. */
export async function registerPush(send: (token: string, platform: string) => Promise<unknown>) {
  if (!isNative || import.meta.env.VITE_PUSH_ENABLED !== '1') return
  const { PushNotifications } = await import('@capacitor/push-notifications')
  const p = await PushNotifications.requestPermissions()
  if (p.receive !== 'granted') return
  await PushNotifications.addListener('registration', t => { send(t.value, Capacitor.getPlatform()).catch(() => {}) })
  await PushNotifications.register()
}
