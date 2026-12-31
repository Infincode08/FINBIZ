import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { api, ApiError } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { hush, installVoice, isNative, openChat, openEar, record, speak, spoken, type Ear } from '../lib/native'
import { Icon, Page, TextBtn } from '../ui'
import { TRY, type Ask, type AskOptions, type Turn } from './Assistant'

type State = 'idle' | 'listening' | 'recording' | 'thinking' | 'speaking' | 'muted'
type Tongue = 'hi' | 'en'
const STATE = {
  idle: 'Tap the mic and speak',
  listening: 'Listening…',
  recording: 'Listening closely…',
  thinking: 'Checking your records…',
  speaking: 'Speaking…',
  muted: 'Mic is off',
}
/** The phone must be told one language. Its Hindi also writes down English words, and the server understands those in either script. */
const EAR = 'hi'
const HELLO = 'नमस्ते! बोलिए, अपनी दुकान के बारे में क्या जानना है?'
/** Nobody has spoken for this long: the mic goes off by itself. */
const ALONE = 5 * 60_000
const ICON: Record<string, string> = {
  "Today's sales": 'trending_up',
  'What should I buy next?': 'inventory_2',
  'Who owes me money?': 'account_balance_wallet',
  'Expenses this month': 'payments',
  'Top selling products this month': 'star',
}
/** Once each time the app is opened: a greeting before every question would only be in the way. */
let greeted = false

/** Talks like a person at the counter. The mic stays open for the whole talk: it stops speaking when the person speaks, and hears the next thing without a tap. It keeps quiet when people talk to each other, and hears nothing while muted. */
export function VoiceAgent({
  tabs,
  turns,
  ask,
  body,
  hear,
  type,
  children,
}: {
  tabs: ReactNode
  turns: Turn[]
  ask: Ask
  body: (x: Turn, i: number, again: (o: AskOptions, q?: string) => void) => ReactNode
  hear: boolean
  type: (text: string) => void
  children: ReactNode
}) {
  const { t, lang } = useI18n()
  const [state, setState] = useState<State>('idle'),
    [muted, setMuted] = useState(false),
    [words, setWords] = useState(''),
    [line, setLine] = useState(''),
    [ignored, setIgnored] = useState(''),
    [note, setNote] = useState<ApiError | null>(null)
  const rec = useRef<(() => void) | null>(null)
  /** Goes up whenever the agent is stopped or restarted, so an older round knows it is over. */
  const round = useRef(0)
  const ear = useRef<Ear | null>(null)
  /** Cuts the assistant short while it speaks; ends the wait while it listens or is muted. */
  const cut = useRef(() => {})
  const off = useRef(false) // muted, for the conversation that is already running
  const at = turns.length - 1,
    turn = turns[at] as Turn | undefined
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [turns.length]) // a new answer starts at the top

  const shut = () => {
    ear.current?.close()
    ear.current = null
  }
  const mute = (on: boolean) => {
    off.current = on
    setMuted(on)
    if (on) {
      shut()
      setWords('')
      setIgnored('')
    }
    if (state !== 'speaking') cut.current() // muting the mic does not silence an answer
  }
  /** Mic and voice off. */
  const halt = useCallback(() => {
    round.current++
    rec.current?.()
    rec.current = null
    off.current = false
    shut()
    hush()
    setMuted(false)
    setWords('')
    setLine('')
    setIgnored('')
    setState('idle')
  }, [])

  /** `first` is done before anything is heard. */
  const talk = async (first?: () => Promise<Turn | null>, greet = true) => {
    halt()
    setNote(null)
    const id = round.current,
      on = () => round.current === id
    const fail = (e: unknown) => {
      if (on()) setNote(e instanceof ApiError ? e : new ApiError(0, 'Voice did not work. Try again or type.'))
    }
    let heard: string[][] = [],
      wake = () => {},
      alone = 0
    const stay = () => {
      clearTimeout(alone)
      alone = window.setTimeout(() => {
        if (on()) halt()
      }, ALONE)
    }
    /** The mic open again, after a mute too. */
    const listen = async () => {
      const e = await openEar(EAR, {
        words: w => {
          if (!on()) return
          stay()
          setLine('')
          setIgnored('')
          setWords(w)
        },
        said: h => {
          heard.push(h)
          wake()
        },
        cut: () => cut.current(),
        broken: e => {
          fail(e)
          if (on()) halt()
        },
      })
      if (on()) ear.current = e
      else e.close()
    }
    const say = async (text: string, l: Tongue) => {
      if (!on() || heard.length) return // the person is already on the next thing: the answer is on the screen
      let quiet = false
      const stopped = new Promise<void>(ok => {
        cut.current = () => {
          cut.current = () => {}
          quiet = true
          hush()
          ok()
        }
      })
      setState('speaking')
      await ear.current?.talk(spoken(text, l))
      // A phone without a voice for this language still shows every answer.
      if (!quiet)
        await Promise.race([
          speak(text, l).catch(e => {
            if ((e as ApiError).code !== 'NO_VOICE') throw e
            fail(e)
          }),
          stopped,
        ])
      cut.current = () => {}
      await ear.current?.talk(null)
    }
    try {
      stay()
      await listen()
      if (!greeted && !first && greet) {
        greeted = true
        setLine(HELLO)
        await say(HELLO, 'hi')
      }
      for (let start = first; on(); start = undefined) {
        let done: Turn | null
        if (start) {
          setState('thinking')
          done = await start()
        } else {
          if (!ear.current) {
            heard = []
            setState('muted')
            while (off.current && on())
              await new Promise<void>(ok => {
                cut.current = ok
              })
            if (!on()) return
            await listen()
            if (!on()) return
          }
          setState('listening')
          if (!heard.length)
            await new Promise<void>(ok => {
              wake = ok
              cut.current = ok
            }) // `cut`: muted meanwhile
          if (!on()) return
          const [q, ...also] = heard.shift() ?? []
          if (!q || !ear.current) continue // muted while someone was speaking: not a question
          setLine('')
          setState('thinking')
          done = await ask(q, 'voice', { also: also.slice(0, 4) })
        }
        if (!on() || !done) break
        if (!heard.length) setWords('')
        if (done.error) {
          await say(t(done.error), lang)
          continue
        }
        const r = done.reply!
        if (r.chat === 'aside') {
          setIgnored(done.q)
          continue
        }
        await say([r.text, ...(r.choice?.options.slice(0, 4).map(o => o.name) ?? [])].join('\n'), r.lang === 'en' ? 'en' : 'hi')
        if (r.open && on()) openChat(r.open) // the talk goes on when they come back
        if (r.chat === 'stop') break
      }
    } catch (e) {
      fail(e)
    } finally {
      clearTimeout(alone)
      if (on()) halt()
    }
  }
  const talkRef = useRef(talk)
  talkRef.current = talk
  // The mic never stays on unseen: it goes off with the screen or the app, and back on when they return to a talk that was going on.
  useEffect(() => {
    let back = false
    const hidden = () => {
      if (document.hidden) {
        back = !!ear.current
        halt()
      } else if (back) {
        back = false
        talkRef.current(undefined, false)
      }
    }
    document.addEventListener('visibilitychange', hidden)
    return () => {
      document.removeEventListener('visibilitychange', hidden)
      halt()
    }
  }, [halt])
  /** The phone misheard: record the question once more and let the server's better listener write it down. */
  const again = async () => {
    halt()
    setNote(null)
    const id = round.current
    try {
      const r = await record()
      if (round.current !== id) return r.stop()
      rec.current = r.stop
      setState('recording')
      const audio = await r.audio
      if (round.current !== id) return
      rec.current = null
      await talk(async () =>
        ask((await api<{ text: string }>(`/ai/hear?lang=${EAR}`, { raw: audio, contentType: audio.type })).text, 'voice', { at }),
      )
    } catch (e) {
      if (round.current === id) {
        setNote(e instanceof ApiError ? e : new ApiError(0, 'Voice did not work. Try again or type.'))
        setState('idle')
      }
    }
  }

  const hearing = state === 'listening' || state === 'recording',
    main = state === 'muted' ? 'Resume' : hearing ? 'Send' : state === 'speaking' ? 'Interrupt' : 'Speak'
  const press = () =>
    state === 'muted'
      ? mute(false)
      : state === 'listening'
        ? ear.current?.send()
        : state === 'recording'
          ? rec.current?.()
          : state === 'speaking'
            ? cut.current()
            : talk()
  const live = words || line,
    answered = !live && !!turn?.reply,
    resting = !['thinking', 'recording'].includes(state)
  const side = 'flex w-20 flex-col items-center gap-1.5 text-[13px] font-medium text-slate-600 disabled:opacity-40'
  const small = 'icon-fill flex h-[52px] w-[52px] items-center justify-center rounded-full text-[24px]'
  const link =
    'inline-flex min-h-11 items-center gap-1.5 text-[15px] font-medium text-white/85 focus-visible:outline-white active:text-white'
  return (
    <Page
      title={t('Voice agent')}
      back="/"
      nav={false}
      tools={tabs}
      foot={
        <div className="flex items-end justify-evenly">
          <button
            type="button"
            aria-pressed={muted}
            onClick={() => mute(!muted)}
            disabled={state === 'idle' || state === 'recording'}
            className={side}
          >
            <Icon
              n={muted ? 'mic_off' : 'mic'}
              className={`${small} ${muted ? 'bg-amber-300 text-amber-950' : 'bg-slate-100 text-slate-700'}`}
            />
            {t('Mute')}
          </button>
          <button
            type="button"
            onClick={press}
            disabled={state === 'thinking'}
            className="flex w-24 flex-col items-center gap-1.5 text-[13px] font-semibold text-brand disabled:opacity-50"
          >
            <Icon
              n={hearing ? 'send' : state === 'muted' ? 'play_arrow' : 'mic'}
              className="icon-fill flex h-[72px] w-[72px] items-center justify-center rounded-full bg-brand text-[34px] text-white shadow-lg shadow-brand/30 active:bg-brand-dark"
            />
            {t(main)}
          </button>
          <button type="button" onClick={halt} disabled={state === 'idle'} className={side}>
            <Icon n="stop" className={`${small} ${state === 'idle' ? 'bg-slate-100 text-slate-700' : 'bg-red-700 text-white'}`} />
            {t('Stop')}
          </button>
        </div>
      }
    >
      <section
        aria-label={t('Voice agent')}
        className={`-mx-4 -mt-4 flex flex-col items-center bg-gradient-to-b from-brand to-brand-dark px-6 pt-4 text-center text-white ${turn ? 'pb-14' : 'min-h-[calc(100dvh-220px)] pb-8'}`}
      >
        <Orb state={state} beat={words} small={!!turn} />
        <p role="status" className="relative flex items-center gap-2 rounded-full bg-white/10 px-4 py-1.5 text-sm font-medium">
          <i className={`h-2 w-2 rounded-full ${hearing ? 'bg-green-400' : state === 'muted' ? 'bg-amber-300' : 'bg-white/60'}`} />
          {t(STATE[state])}
        </p>
        <div aria-live="polite" className="mt-5 w-full">
          {live ? (
            <p className="text-[22px] font-medium leading-snug">{live}</p>
          ) : state === 'muted' ? (
            <p className="text-lg font-medium leading-snug">{t('You can talk to others now. I am not listening.')}</p>
          ) : turn ? (
            <>
              <p className="break-words text-[15px] text-white/75">“{turn.q}”</p>
              {turn.reply && <p className="mt-2 whitespace-pre-wrap break-words text-[22px] font-medium leading-snug">{turn.reply.text}</p>}
              {turn.error && (
                <p role="alert" className="mt-2 text-lg font-medium leading-snug">
                  {t(turn.error)}
                </p>
              )}
            </>
          ) : (
            <p className="text-[22px] font-medium leading-snug">{HELLO}</p>
          )}
          {ignored && (
            <p className="mt-3 text-sm text-white/75">
              <span className="line-through">{ignored}</span>
              <br />
              {t('Not for me, so I ignored it')}
            </p>
          )}
        </div>
        {answered && resting && state !== 'muted' && (
          <div className="mt-2 flex flex-wrap justify-center gap-x-6">
            {hear && (
              <button type="button" onClick={again} className={link}>
                <Icon n="replay" className="text-[20px]" />
                {t('Heard wrong? Say again')}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                halt()
                type(turn!.q)
              }}
              className={link}
            >
              <Icon n="edit" className="text-[20px]" />
              {t('Edit')}
            </button>
          </div>
        )}
        {!turn && state === 'idle' && (
          <div className="mt-auto w-full max-w-md pt-8">
            <p className="mb-2 text-left text-[13px] font-medium text-white/75">{t('Try asking')}</p>
            <ul className="overflow-hidden rounded-xl bg-white/10 text-left">
              {TRY.slice(0, 4).map(x => (
                <li key={x} className="border-b border-white/10 last:border-0">
                  <button
                    type="button"
                    onClick={() =>
                      talk(() => {
                        setWords(t(x))
                        return ask(t(x), 'voice')
                      })
                    }
                    className="flex min-h-12 w-full items-center gap-3 px-4 text-[15px] font-medium focus-visible:outline-white active:bg-white/10"
                  >
                    <Icon n={ICON[x]} className="text-[20px] text-brand-tint" />
                    {t(x)}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
      <div className={turn ? 'relative -mx-4 -mt-6 rounded-t-3xl bg-slate-100 px-4 pt-5' : 'pt-4'}>
        {note && (
          <div role="alert" className="mb-4 rounded-lg bg-amber-50 p-4 text-[15px] text-amber-900">
            {t(note.message)}
            {note.code === 'NO_VOICE' && isNative && (
              <div className="mt-2">
                <TextBtn onClick={installVoice}>{t('Install voice')}</TextBtn>
              </div>
            )}
          </div>
        )}
        {turn && body(turn, at, (o, q = turn.q) => talk(() => ask(q, 'voice', o)))}
        {children}
      </div>
    </Page>
  )
}

/** The agent's face: still when idle, rings going out while it listens, turning while it looks things up, moving bars while it speaks, grey while muted. `beat` makes it jump at each new word. */
const Orb = ({ state, beat, small }: { state: State; beat: string; small: boolean }) => (
  <div
    aria-hidden="true"
    className={`orb orb-${state === 'recording' ? 'listening' : state} relative flex items-center justify-center transition-[width,height,margin] duration-300 ${small ? 'my-7 h-24 w-24' : 'mb-10 mt-12 h-36 w-36'}`}
  >
    <i className="ring" />
    <i className="ring" />
    <i className="ring" />
    <span className="arc absolute -inset-2 rounded-full" />
    <span key={beat} className="core relative flex h-full w-full items-center justify-center gap-[6%] rounded-full">
      {state === 'muted' ? (
        <Icon n="mic_off" className={`text-slate-600 ${small ? 'text-[36px]' : 'text-[52px]'}`} />
      ) : (
        [30, 60, 90, 60, 30].map((h, i) => (
          <b key={i} style={{ height: `${h * 0.5}%`, animationDelay: `${i * -0.17}s` }} className="w-[7%] rounded-full bg-brand" />
        ))
      )}
    </span>
  </div>
)
