import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import { ApiError } from './api'

export const isNative = Capacitor.isNativePlatform()
/** An error whose text is meant for the shopkeeper. */
const stop = (m: string) => new ApiError(0, m, 'DEVICE')
/** Closing the phone's share sheet is not an error. */
const unlessCancelled = (e: unknown) => {
  if (!/cancel/i.test(String((e as Error)?.message))) throw e
}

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

/** One spoken phrase as text, through the phone's own speech window. Hindi or English (India). */
export async function listen(lang: 'en' | 'hi'): Promise<string | null> {
  if (!isNative)
    return new Promise((ok, no) => {
      let ear: Ear | undefined
      const done = (f: () => void) => {
          clearTimeout(quiet)
          ear?.close()
          f()
        },
        quiet = setTimeout(() => done(() => ok(null)), 8000)
      openEar(lang, { words: () => clearTimeout(quiet), cut() {}, said: h => done(() => ok(h[0])), broken: e => done(() => no(e)) }).then(
        e => {
          ear = e
        },
        e => done(() => no(e)),
      )
    })
  const SpeechRecognition = (await ears()).SpeechRecognition
  return (await SpeechRecognition.start({ language: tag(lang), maxResults: 1, popup: true, partialResults: false })).matches?.[0] ?? null
}
const tag = (lang: string) => (lang === 'hi' ? 'hi-IN' : lang === 'en' ? 'en-IN' : lang)
const SCRIPTS: [RegExp, string][] = [
  [/[\u0900-\u0963\u0966-\u097F]/, 'hi'],
  [/[\u0980-\u09FF]/, 'bn-IN'],
  [/[\u0A00-\u0A7F]/, 'pa-IN'],
  [/[\u0A80-\u0AFF]/, 'gu-IN'],
  [/[\u0B00-\u0B7F]/, 'or-IN'],
  [/[\u0B80-\u0BFF]/, 'ta-IN'],
  [/[\u0C00-\u0C7F]/, 'te-IN'],
  [/[\u0C80-\u0CFF]/, 'kn-IN'],
  [/[\u0D00-\u0D7F]/, 'ml-IN'],
  [/[\u0600-\u06FF]/, 'ur-IN'],
]
/** The voice for a piece of text, told by its script. shortcut: another language in English letters gets the English voice. */
export const voiceFor = (text: string) => SCRIPTS.find(([r]) => r.test(text))?.[1] ?? 'en'
/** The speech plugin (its module, not the plugin: see `tts`), once the phone allows it. */
async function ears() {
  const m = await import('@capacitor-community/speech-recognition')
  if (!(await m.SpeechRecognition.available()).available) throw stop('Voice input is not available on this phone.')
  if ((await m.SpeechRecognition.requestPermissions()).speechRecognition !== 'granted')
    throw stop('Allow microphone access in Settings to use voice.')
  return m
}

const sound = (w: string) =>
  w
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]/gu, '')
const bare = (w: string) =>
  w
    .replace(/[\u0901-\u0903\u093c\u093e-\u094d]|(?<=.)[\u0904-\u0914य]/gu, '')
    .replace(/^(.)(.*)$/u, (_, a, b) => a + b.replace(/[aeiou]/g, '')) // दूँ and दो, रुपये and रुपए, theek and thik
const NOW = /^(?:रुको|रुक|रुकिए|बस|चुप|सुनो|सुन|स्टॉप|वेट|stop|wait|ruko|bas|chup|suno|listen)$/i
const COUNT =
  /\d|^(?:एक|दो|तीन|चार|पा[ँं]च|छह|सात|आठ|नौ|दस|ग्यारह|बारह|तेरह|चौदह|पंद्रह|सोलह|सत्रह|अठारह|उन्नीस|बीस|पच्चीस|तीस|चालीस|पचास|साठ|सत्तर|अस्सी|नब्बे|सौ|हज़?ार|हज़ार|लाख|करोड़?|hundred|thousand|lakh)$/
const near = (a: string, b: string) => a === b || (bare(a).length > 1 && bare(a) === bare(b))
/** The mic also hears the assistant's own voice. Takes it out of what was heard: the words that follow `said` in its order go, and what the person said over or after it stays. */
export function withoutEcho(heard: string, said: string) {
  const h = heard.trim().split(/\s+/).filter(Boolean),
    own = said.split(/\s+/).map(sound).filter(Boolean),
    numbers = own.some(w => /\d/.test(w))
  const find = (w: string, from: number, reach: number) => {
    for (let i = from; i < Math.min(own.length, from + reach); i++) if (near(sound(w), own[i])) return i
    return -1
  }
  let i = 0,
    at = 0,
    matched = 0,
    count = 0
  while (i < h.length) {
    const hit = find(h[i], at, matched ? 4 : own.length)
    if (hit >= 0) {
      at = hit + 1
      matched++
      i++
      continue
    }
    if (numbers && COUNT.test(h[i].normalize('NFC')) && at < own.length) {
      count++
      i++
      continue
    } // "₹1,234" is written in many ways
    // One misheard word inside the echo: what comes after it fits again.
    const next = h[i + 1] ? find(h[i + 1], at, 5) : -1
    if (next >= 0 && (!h[i + 2] || find(h[i + 2], next + 1, 4) >= 0)) {
      i++
      continue
    }
    break
  }
  if (h.length > 3 && matched < 3 && matched / (h.length - count || 1) < 0.6) return heard // a sentence that only shares a word or two: "कल की बिक्री बताओ" over "आज की बिक्री …"
  const rest = h.slice(i),
    last = new Set(own.slice(-4).map(w => bare(w)[0]))
  // A word or two at the end that start like the last words are a misheard "लिख दूँ?", not an answer; "दो" would even mean yes.
  return rest.length < 3 && !rest.some(w => NOW.test(w)) && rest.every(w => last.has(bare(sound(w))[0])) ? '' : rest.join(' ')
}

/** Cuts what an always open ear hears into turns. `words`: heard so far; `said`: a finished turn, likeliest first; `cut`: the person speaks over the assistant.
 * `flush` asks the phone for the final words. */
export function turns(on: { words(text: string): void; said(heard: string[]): void; cut(): void }, flush: () => void) {
  let last: string[] = [],
    over = false,
    begun = false,
    echo = '',
    filter = '',
    talking = false,
    quiet = 0,
    clock: ReturnType<typeof setTimeout> | undefined
  const finish = () => {
    clearTimeout(clock)
    const h = last
    last = []
    if (h[0]) {
      over = true
      on.said(h)
    }
  }
  const send = () => {
    if (!last[0]) return
    clearTimeout(clock)
    clock = setTimeout(finish, 1200)
    flush()
  } // some phones never send the final words
  return {
    heard(matches: string[], final: boolean) {
      let m = matches.filter(x => x.trim())
      if (m[0] && !begun) {
        begun = true
        filter = talking || Date.now() - quiet < 700 ? echo : ''
      } // words that begin well after the assistant has finished are not its own
      if (talking) filter = echo
      if (filter) m = m.map(x => withoutEcho(x, filter)).filter(Boolean)
      if (m[0] && !over) {
        // The assistant's own voice, badly heard, must not interrupt it: that takes three words, "stop", or a short answer in words it did not use.
        const w = m[0].split(/\s+/),
          own = filter.split(/\s+/).map(sound)
        if (!talking || w.length > 2 || w.some(x => NOW.test(x)) || (final && !w.some(x => own.some(o => near(sound(x), o))))) {
          if (talking) on.cut()
          if (m[0] !== last[0]) {
            clearTimeout(clock)
            clock = setTimeout(send, 1600)
          } // a pause this long means the turn is over
          last = m
          on.words(m[0])
        }
      }
      if (final) {
        if (!over) finish()
        over = begun = false
        filter = ''
      }
    },
    send,
    /** What the assistant is saying now, or null when it has finished. */
    talk(text: string | null) {
      talking = !!text
      if (text) echo = text
      else quiet = Date.now()
    },
    drop() {
      clearTimeout(clock)
      last = []
    },
  }
}

const Phone = registerPlugin<{
  start(o: { language: string }): Promise<void>
  stop(): Promise<void>
  flush(): Promise<void>
  talking(o: { on: boolean }): Promise<void>
  addListener(e: 'heard', f: (r: { matches: string[]; final: boolean }) => void): Promise<PluginListenerHandle>
  addListener(e: 'broken', f: (r: { network: boolean }) => void): Promise<PluginListenerHandle>
}>('Ear')
export type Ear = { send(): void; close(): void; talk(text: string | null): Promise<void> }
/** Opens the mic for a whole conversation: it hears while the assistant thinks and speaks too, until `close`. */
export async function openEar(
  lang: 'en' | 'hi',
  on: { words(text: string): void; said(heard: string[]): void; cut(): void; broken(e: ApiError): void },
): Promise<Ear> {
  const LOST = 'Could not hear you. Check the internet and tap the mic again.',
    DENIED = 'Allow microphone access in Settings to use voice.'
  if (Capacitor.getPlatform() === 'android') {
    const t = turns(on, () => {
      Phone.flush()
    })
    const subs = [
      await Phone.addListener('heard', r => t.heard(r.matches, r.final)),
      await Phone.addListener('broken', () => on.broken(stop(LOST))),
    ]
    const close = () => {
      t.drop()
      subs.forEach(s => s.remove())
      Phone.stop()
    }
    try {
      await Phone.start({ language: tag(lang) })
    } catch (e) {
      close()
      throw stop((e as { code?: string }).code === 'NO_MIC' ? DENIED : 'Voice input is not available on this phone.')
    }
    return {
      send: t.send,
      close,
      talk: async text => {
        t.talk(text)
        await Phone.talking({ on: !!text })
      },
    }
  }
  // Browsers. shortcut: no iPhone app yet (its web view has no SpeechRecognition); add iOS to the Ear plugin with it.
  const W = window as any,
    SR = W.SpeechRecognition ?? W.webkitSpeechRecognition
  if (!SR) throw stop('Voice input is not supported here. Type instead.')
  let open = true,
    r: any,
    fails = 0
  const t = turns(on, () => r.stop())
  const listen = () => {
    r = new SR()
    r.lang = tag(lang)
    r.maxAlternatives = 5
    r.interimResults = true
    r.continuous = true
    r.onresult = (e: any) => {
      fails = 0
      const now = [...e.results].slice(e.resultIndex),
        end = now.at(-1)
      t.heard(now.length === 1 ? [...end].map((x: any) => x.transcript) : [now.map((x: any) => x[0].transcript).join('')], !!end.isFinal)
    }
    r.onerror = (e: any) => {
      if (e.error === 'not-allowed' || (e.error !== 'no-speech' && e.error !== 'aborted' && ++fails > 3)) {
        open = false
        t.drop()
        on.broken(stop(e.error === 'not-allowed' ? 'Allow microphone access to use voice.' : LOST))
      }
    }
    r.onend = () => {
      if (open) {
        t.heard([], true)
        setTimeout(() => open && listen(), 100)
      }
    }
    r.start()
  }
  listen()
  return {
    send: t.send,
    close: () => {
      open = false
      t.drop()
      r.abort()
    },
    talk: async text => t.talk(text),
  }
}

/** What a voice should say for an answer: amounts as words, lines as sentences. */
export const spoken = (text: string, lang: 'en' | 'hi') =>
  text
    .replace(
      /(-?)₹([\d,]+(?:\.\d+)?)/g,
      (_, minus, n) => `${minus && (lang === 'hi' ? 'माइनस ' : 'minus ')}${n.replace(/,/g, '')} ${lang === 'hi' ? 'रुपये' : 'rupees'}`,
    )
    .replace(/(\d),(?=\d)/g, '$1')
    .replace(/([.।?])?\n+/g, (_, end) => `${end ?? '.'} `)
const tts = () => import('@capacitor-community/text-to-speech') // the module, not the plugin: a promise that resolves to a plugin calls its "then"
/** Reads an answer aloud and resolves when it is finished; after `hush` it never does. */
export async function speak(text: string, lang: string) {
  const { TextToSpeech: T } = await tts()
  if (isNative && !(await T.isLanguageSupported({ lang: tag(lang) })).supported)
    throw new ApiError(0, 'This phone has no voice for this language. Install it to hear answers.', 'NO_VOICE')
  await T.speak({ text: lang === 'en' || lang === 'hi' ? spoken(text, lang) : text, lang: tag(lang) })
}
export const hush = () =>
  tts()
    .then(m => m.TextToSpeech.stop())
    .catch(() => {})
export const installVoice = () => tts().then(m => m.TextToSpeech.openInstall())

/** Records until `stop` is called, 15 seconds at most. */
export async function record(): Promise<{ stop: () => void; audio: Promise<Blob> }> {
  const mic = await navigator.mediaDevices?.getUserMedia({ audio: true }).catch(() => null)
  if (!mic) throw stop('Allow microphone access to use voice.')
  const m = new MediaRecorder(mic, { audioBitsPerSecond: 32000 }),
    parts: Blob[] = []
  const end = () => {
      if (m.state !== 'inactive') m.stop()
    },
    timer = setTimeout(end, 15000)
  m.ondataavailable = e => parts.push(e.data)
  const audio = new Promise<Blob>(ok => {
    m.onstop = () => {
      clearTimeout(timer)
      mic.getTracks().forEach(x => x.stop())
      ok(new Blob(parts, { type: m.mimeType }))
    }
  })
  m.start()
  return { stop: end, audio }
}

export async function share(text: string, title = 'Bill') {
  if (isNative) {
    const { Share } = await import('@capacitor/share')
    await Share.share({ title, text, dialogTitle: title }).catch(unlessCancelled)
    return
  }
  if (navigator.share) {
    await navigator.share({ title, text })
    return
  }
  await navigator.clipboard?.writeText(text)
}

async function cacheFile(name: string, data: Blob) {
  const { Filesystem, Directory } = await import('@capacitor/filesystem')
  const base64 = await new Promise<string>((ok, no) => {
    const r = new FileReader()
    r.onload = () => ok(String(r.result).split(',')[1] ?? '')
    r.onerror = () => no(r.error)
    r.readAsDataURL(data)
  })
  // Bill numbers look like INV2026-27/0001: a '/' would make a folder that does not exist, and the save fails.
  return (await Filesystem.writeFile({ path: name.replace(/[\\/:*?"<>|]/g, '-'), data: base64, directory: Directory.Cache })).uri
}
const shareFile = async (name: string, uri: string) => {
  const { Share } = await import('@capacitor/share')
  await Share.share({ title: name, dialogTitle: name, files: [uri] }).catch(unlessCancelled)
}

/** Give a file to the person: a browser downloads it; a phone opens the share sheet (save to Files or Drive, WhatsApp, print). */
export async function saveFile(name: string, data: Blob) {
  if (isNative) return shareFile(name, await cacheFile(name, data))
  const url = URL.createObjectURL(data),
    a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}

const WaShare = registerPlugin<{ send(o: { path: string; phone: string; text: string }): Promise<void> }>('WaShare')
/** Android: opens WhatsApp on this customer's chat with the file attached, so only send is left. Falls back to the share
 * sheet on app builds from before this existed, without WhatsApp, or on iPhone. */
export async function whatsappFile(name: string, data: Blob, phone: string | undefined, text: string) {
  if (Capacitor.getPlatform() !== 'android') return saveFile(name, data)
  const path = await cacheFile(name, data)
  try {
    await WaShare.send({ path, phone: phone ?? '', text })
  } catch (e) {
    console.warn('WhatsApp direct send failed', e)
    await shareFile(name, path)
  }
}

/** Open a link in the system browser (payment page, WhatsApp). */
export async function openExternal(url: string) {
  if (isNative) {
    const { Browser } = await import('@capacitor/browser')
    await Browser.open({ url })
    return
  }
  window.open(url, '_blank', 'noopener')
}

/** WhatsApp with a message typed in. On the phone this goes straight to the WhatsApp app; a web browser may block it, so a button is shown too. */
export const openChat = (url: string) => {
  window.open(url, '_blank', 'noopener')
}

// ---- Bluetooth thermal printer (BLE only) ----
// Many cheap 58mm printers use classic Bluetooth (SPP), which the BLE plugin cannot reach. Those need a different plugin.
const PKEY = 'inf.printer'
export const savedPrinter = (): { id: string; name: string } | null => {
  try {
    return JSON.parse(localStorage.getItem(PKEY) ?? 'null')
  } catch {
    return null
  }
}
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
const PRINT_SERVICES = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  '0000ff00-0000-1000-8000-00805f9b34fb',
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
]

export async function printBytes(data: Uint8Array) {
  const p = savedPrinter()
  if (!p) throw stop('No printer paired. Pair one in More → Printer.')
  const { BleClient } = await import('@capacitor-community/bluetooth-le')
  await BleClient.initialize({ androidNeverForLocation: true })
  await BleClient.connect(p.id)
  try {
    const services = await BleClient.getServices(p.id)
    const ch = services
      .flatMap(s => s.characteristics.map(c => ({ s: s.uuid, c: c.uuid, p: c.properties })))
      .find(x => x.p.write || x.p.writeWithoutResponse)
    if (!ch) throw stop('This printer has no writable channel. It may be a classic-Bluetooth printer.')
    for (let i = 0; i < data.length; i += 100) {
      const chunk = new DataView(data.slice(i, i + 100).buffer)
      if (ch.p.write) await BleClient.write(p.id, ch.s, ch.c, chunk)
      else await BleClient.writeWithoutResponse(p.id, ch.s, ch.c, chunk)
    }
  } finally {
    await BleClient.disconnect(p.id).catch(() => {})
  }
}

const Alerts = registerPlugin<{
  ask(): Promise<{ granted: boolean }>
  start(o: { token: string; apiBase: string }): Promise<void>
  stop(): Promise<void>
  push(o: PushKeys): Promise<{ ready: boolean }>
  background(o: { ask: boolean }): Promise<{ allowed: boolean }>
  settings(): Promise<void>
}>('Alerts')
type PushKeys = { appId: string; apiKey: string; projectId: string; senderId: string }
const isAndroid = Capacitor.getPlatform() === 'android',
  ASKED = 'inf.background',
  PUSHED = 'inf.push'
/** Pop-ups for shop alerts, also while the app is closed. With Firebase set on the server (`keys`) they come at once; without it the phone asks the server about every 15 minutes, as Android allows. */
export async function startAlerts(
  token: string,
  apiBase: string,
  keys: () => Promise<PushKeys | null>,
  save: (token: string, platform: string) => Promise<unknown>,
) {
  if (!isAndroid) return registerPush(save)
  if (!(await Alerts.ask()).granted) return
  // Asked once: without it many phones stop the app, and its alerts, as soon as it is closed.
  if (!localStorage.getItem(ASKED)) {
    localStorage.setItem(ASKED, '1')
    await Alerts.background({ ask: true })
  }
  const k = await keys().catch(() => null)
  if (k && (await Alerts.push(k)).ready && (await registerPush(save))) {
    localStorage.setItem(PUSHED, '1')
    await Alerts.stop()
  } // one or the other, or every alert shows twice
  else await Alerts.start({ token, apiBase })
}
/** Whether Android lets the app work while it is closed. */
export const inBackground = async (ask = false) => !isAndroid || (await Alerts.background({ ask })).allowed
export const alertSettings = () => Alerts.settings()
export const canSetAlerts = isAndroid
export function stopAlerts() {
  if (!isAndroid) return
  Alerts.stop().catch(() => {})
  if (localStorage.getItem(PUSHED)) {
    localStorage.removeItem(PUSHED)
    import('@capacitor/push-notifications').then(m => m.PushNotifications.unregister()).catch(() => {})
  } // the next person on this phone must not get this shop's alerts
}

/** Registers for push after sign-in; true when the server has this phone's address. iPhone: only with VITE_PUSH_ENABLED=1, because it crashes without Firebase. */
async function registerPush(save: (token: string, platform: string) => Promise<unknown>) {
  if (!isNative || (!isAndroid && import.meta.env.VITE_PUSH_ENABLED !== '1')) return false
  const { PushNotifications } = await import('@capacitor/push-notifications')
  if ((await PushNotifications.requestPermissions()).receive !== 'granted') return false
  return new Promise<boolean>(ok => {
    setTimeout(() => ok(false), 20000)
    PushNotifications.addListener('registration', t => {
      save(t.value, Capacitor.getPlatform()).then(
        () => ok(true),
        () => ok(false),
      )
    })
    PushNotifications.addListener('registrationError', e => {
      console.warn('Push', e.error)
      ok(false)
    })
    PushNotifications.register()
  })
}
