import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { api, ApiError } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { useKept } from '../lib/kept'
import { hearLive, hush, installVoice, isNative, record, speak, stopListening } from '../lib/native'
import { Icon, Page, TextBtn } from '../ui'
import { TRY, type Ask, type AskOptions, type Turn } from './Assistant'

type State = 'idle' | 'listening' | 'recording' | 'thinking' | 'speaking'
type Ear = 'hi' | 'en'
const STATE = { idle: 'Tap the mic and speak', listening: 'Listening…', recording: 'Listening closely…', thinking: 'Checking your records…', speaking: 'Speaking…' }
// The agent speaks the language it listens for, whatever language the app is in.
const SAY = {
  hello: { hi: 'नमस्ते! बोलिए, अपनी दुकान के बारे में क्या जानना है?', en: 'Hello! What would you like to know about your shop?' },
  silence: { hi: 'मुझे कुछ सुनाई नहीं दिया। फिर से बोलिए।', en: 'I did not hear anything. Please say it again.' },
}
/** Once each time the app is opened: a greeting before every question would only be in the way. */
let greeted = false

/** Talks like a person at the counter: greets, listens, answers aloud, listens again, asks again when it heard nothing, and stops when told to. */
export function VoiceAgent({ tabs, turns, ask, body, hear, type, children }: { tabs: ReactNode; turns: Turn[]; ask: Ask; body: (x: Turn, i: number, again: (o: AskOptions) => void) => ReactNode; hear: boolean; type: (text: string) => void; children: ReactNode }) {
  const { t, lang } = useI18n(), [{ ear }, setEar] = useKept<{ ear: Ear }>('voice', { ear: 'hi' })
  const [state, setState] = useState<State>('idle'), [words, setWords] = useState(''), [line, setLine] = useState(''), [note, setNote] = useState<ApiError | null>(null)
  const rec = useRef<(() => void) | null>(null)
  /** Goes up whenever the agent is stopped or restarted, so an older round knows it is over. */
  const round = useRef(0)
  const at = turns.length - 1, turn = turns[at] as Turn | undefined

  useEffect(() => { window.scrollTo(0, 0) }, [turns.length]) // a new answer starts at the top

  /** Mic and voice off. Also when leaving the screen or the app: the mic must never stay on unseen. */
  const halt = useCallback(() => { round.current++; rec.current?.(); rec.current = null; stopListening(); hush(); setWords(''); setLine(''); setState('idle') }, [])
  useEffect(() => {
    const hidden = () => { if (document.hidden) halt() }
    document.addEventListener('visibilitychange', hidden)
    return () => { document.removeEventListener('visibilitychange', hidden); halt() }
  }, [halt])

  /** `first` replaces the first listening. */
  const talk = async (first?: () => Promise<Turn | null>) => {
    halt(); setNote(null)
    const id = round.current, on = () => round.current === id
    const fail = (e: unknown) => { if (on()) setNote(e instanceof ApiError ? e : new ApiError(0, 'Voice did not work. Try again or type.')) }
    // A phone without a voice for this language still shows every answer.
    const say = async (text: string, lang: Ear) => { if (on()) setState('speaking'); await speak(text, lang).catch(e => { if ((e as ApiError).code !== 'NO_VOICE') throw e; fail(e) }) }
    try {
      if (!greeted && !first) { greeted = true; setLine(SAY.hello[ear]); await say(SAY.hello[ear], ear) }
      for (let start = first, quiet = 0; on(); start = undefined) {
        let done: Turn | null
        if (start) { setState('thinking'); done = await start() }
        else {
          setWords(''); setState('listening')
          const [heard, ...also] = await hearLive(ear, w => { if (on()) { setLine(''); setWords(w) } })
          if (!on()) return
          if (!heard) {
            if (quiet++) break // nobody is there
            setLine(SAY.silence[ear]); await say(SAY.silence[ear], ear); continue
          }
          quiet = 0; setLine(''); setState('thinking'); done = await ask(heard, 'voice', { also: also.slice(0, 4) })
        }
        if (!on() || !done) break
        setWords('')
        if (done.error) { await say(t(done.error), lang); break }
        const r = done.reply!
        await say([r.text, ...(r.choice?.options.slice(0, 4).map(o => o.name) ?? [])].join('\n'), r.lang === 'en' ? 'en' : 'hi')
        if (r.chat === 'stop') break
      }
    } catch (e) { fail(e) }
    finally { if (on()) { setLine(''); setWords(''); setState('idle') } }
  }
  /** The phone misheard: record the question once more and let the server's better listener write it down. */
  const again = async () => {
    halt(); setNote(null)
    const id = round.current
    try {
      const r = await record()
      if (round.current !== id) return r.stop()
      rec.current = r.stop; setState('recording')
      const audio = await r.audio
      if (round.current !== id) return
      rec.current = null
      await talk(async () => ask((await api<{ text: string }>(`/ai/hear?lang=${ear}`, { raw: audio, contentType: audio.type })).text, 'voice', { at }))
    } catch (e) { if (round.current === id) { setNote(e instanceof ApiError ? e : new ApiError(0, 'Voice did not work. Try again or type.')); setState('idle') } }
  }

  const hearing = state === 'listening' || state === 'recording', main = hearing ? 'Send' : state === 'speaking' ? 'Interrupt' : 'Speak'
  const press = () => (state === 'listening' ? stopListening() : state === 'recording' ? rec.current?.() : talk())
  const live = words || line, answered = !live && turn?.reply
  const side = 'flex w-20 flex-col items-center gap-1 text-[13px] font-medium text-slate-600 disabled:opacity-40'
  const round48 = 'flex h-12 w-12 items-center justify-center rounded-full border border-slate-300 bg-white text-[24px]'
  return (
    <Page title={t('Voice agent')} back="/" nav={false} tools={tabs} foot={
      <div className="flex items-end justify-evenly">
        <button type="button" onClick={() => { halt(); type(turn?.q ?? '') }} className={side}><Icon n="keyboard" className={round48} />{t('Type instead')}</button>
        <button type="button" onClick={press} disabled={state === 'thinking'} className="flex w-24 flex-col items-center gap-1 text-[13px] font-semibold text-brand disabled:opacity-50">
          <Icon n={hearing ? 'send' : 'mic'} className="icon-fill flex h-[72px] w-[72px] items-center justify-center rounded-full bg-brand text-[34px] text-white active:bg-brand-dark" />{t(main)}</button>
        <button type="button" onClick={halt} disabled={state === 'idle'} className={side}><Icon n="stop" className={`icon-fill ${round48} ${state === 'idle' ? '' : 'border-red-200 bg-red-50 text-red-700'}`} />{t('Stop')}</button>
      </div>}>
      <section aria-label={t('Voice agent')} className={`-mx-4 -mt-4 mb-4 flex flex-col items-center bg-brand px-6 pb-8 pt-5 text-center text-white ${turn ? '' : 'min-h-[calc(100dvh-260px)]'}`}>
        <div role="group" aria-label={t('Language you speak')} className="relative z-10 flex rounded-full bg-white/15 p-1">{([['hi', 'हिन्दी + English'], ['en', 'English']] as const).map(([l, name]) => <button key={l} type="button" aria-pressed={ear === l} onClick={() => { halt(); setEar({ ear: l }) }} className={`h-9 rounded-full px-4 text-sm font-medium focus-visible:outline-white ${ear === l ? 'bg-white text-brand' : ''}`}>{name}</button>)}</div>
        <Orb state={state} beat={words} small={!!turn} />
        <p role="status" className="relative text-[15px] font-medium text-white/85">{t(STATE[state])}</p>
        <div aria-live="polite" className="mt-3 w-full">
          {live && <p className="text-xl font-medium leading-snug">{live}</p>}
          {!live && turn && <p className="break-words text-[15px] text-white/85">“{turn.q}”</p>}
          {answered && <p className="mt-2 whitespace-pre-wrap break-words text-xl font-medium leading-snug">{turn!.reply!.text}</p>}
          {!live && turn?.error && <p role="alert" className="mt-2 text-lg font-medium leading-snug">{t(turn.error)}</p>}
          {!live && !turn && <p className="text-xl font-medium leading-snug">{SAY.hello[ear]}</p>}
        </div>
        {hear && answered && !hearing && state !== 'thinking' && <TextBtn onClick={again} className="mt-3 !text-white underline underline-offset-4">{t('Heard wrong? Say again')}</TextBtn>}
        {!turn && state === 'idle' && <div className="mt-6 flex flex-wrap justify-center gap-2">{TRY.map(x => <button key={x} type="button" onClick={() => talk(() => ask(t(x), 'voice'))} className="min-h-11 rounded-full border border-white/40 px-4 text-[15px] font-medium focus-visible:outline-white active:bg-white/10">{t(x)}</button>)}</div>}
      </section>
      {note && <div role="alert" className="mb-4 rounded-lg bg-amber-50 p-4 text-[15px] text-amber-900">{t(note.message)}{note.code === 'NO_VOICE' && isNative && <div className="mt-2"><TextBtn onClick={installVoice}>{t('Install voice')}</TextBtn></div>}</div>}
      {turn && body(turn, at, o => talk(() => ask(turn.q, 'voice', o)))}
      {children}
    </Page>)
}

/** The agent's face: still when idle, rings going out while it listens, turning while it looks things up, moving bars while it speaks. `beat` makes it jump at each new word. */
const Orb = ({ state, beat, small }: { state: State; beat: string; small: boolean }) => (
  <div aria-hidden="true" className={`orb orb-${state === 'recording' ? 'listening' : state} relative flex items-center justify-center transition-[width,height,margin] duration-300 ${small ? 'my-7 h-24 w-24' : 'my-11 h-40 w-40'}`}>
    <i className="ring" /><i className="ring" /><i className="ring" />
    <span className="arc absolute -inset-2 rounded-full" />
    <span key={beat} className="core relative flex h-full w-full items-center justify-center gap-[6%] rounded-full bg-white">{[30, 55, 80, 55, 30].map((h, i) => <b key={i} style={{ height: `${h * .55}%`, animationDelay: `${i * -.17}s` }} className="w-[7%] rounded-full bg-brand" />)}</span>
  </div>)
