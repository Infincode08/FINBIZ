import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, ApiError, post, useApi } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useI18n, useT } from '../lib/i18n'
import { rs } from '../lib/money'
import { hush, installVoice, isNative, listen, record, speak, stopListening } from '../lib/native'
import { Card, errMsg, Icon, Page, TextBtn } from '../ui'

type Tone = 'red' | 'green' | 'amber'
type Value = { paise?: number; text?: string | number; tone?: Tone }
type Info = { title: string; name?: string; link?: string; stats: (Value & { label: string })[]; rows: (Value & { title: string; sub?: string; link?: string })[]; total?: number }
type Choice = { label: string; options: { id: string; name: string; kind: string; hint?: string }[] }
type Mode = 'text' | 'voice'
type Voice = 'idle' | 'listening' | 'recording' | 'thinking' | 'speaking'
type Reply = { lang: 'en' | 'hi' | 'hinglish'; text: string; cards: Info[]; choice?: Choice; plan?: unknown; focus?: { kind: string; id: number } | null; left: number }
type Turn = { q: string; heard?: boolean; focus?: Reply['focus']; picks?: Record<string, string>; reply?: Reply; error?: string }

const TRY = ["Today's sales", 'Low stock', 'Who owes me money?', 'Expenses this month', 'Top selling products this month']
const TONE = { red: 'text-red-700', green: 'text-green-800', amber: 'text-amber-900' }
// Kept while the app is open, so opening a customer from an answer and coming back does not lose the conversation.
let kept: { user?: number; turns: Turn[]; mode: Mode } = { turns: [], mode: 'text' }

/** Shown on Home only when the server has an AI key and the owner is signed in. */
export const useAssistant = () => { const { me } = useAuth(); return !!useApi(me?.role === 'owner' ? '/ai/status' : null).data?.on }

export default function Assistant() {
  const { t, lang } = useI18n(), { me } = useAuth(), status = useApi('/ai/status'), mine = kept.user === me?.user.id
  const [turns, show] = useState<Turn[]>(mine ? kept.turns : []), [mode, setMode] = useState<Mode>(mine ? kept.mode : 'text'), [q, setQ] = useState(''), [busy, setBusy] = useState(false)
  const [voice, setVoice] = useState<Voice>('idle'), [note, setNote] = useState<ApiError | null>(null), [ear, setEar] = useState<'en' | 'hi'>(lang)
  const [left, setLeft] = useState<Partial<Record<Mode, number>>>({})
  const last = useRef<HTMLDivElement>(null), list = useRef(turns), rec = useRef<(() => void) | null>(null)
  /** Goes up whenever the voice agent is stopped or restarted, so an older round knows it is over. */
  const round = useRef(0)
  useEffect(() => { kept = { user: me?.user.id, turns, mode } }, [turns, mode, me?.user.id])
  useEffect(() => { last.current?.scrollIntoView({ block: 'start' }) }, [turns])

  /** Mic and voice off. Also when leaving the screen or the app: the mic must never stay on unseen. */
  const halt = useCallback(() => { round.current++; rec.current?.(); rec.current = null; stopListening(); hush(); setVoice('idle') }, [])
  useEffect(() => {
    const hidden = () => { if (document.hidden) halt() }
    document.addEventListener('visibilitychange', hidden)
    return () => { document.removeEventListener('visibilitychange', hidden); halt() }
  }, [halt])

  /** `at` answers an earlier question again, after the person picked one of several matches. */
  const ask = async (question: string, how: Mode, at?: number, pick?: { plan: unknown; picks: Record<string, string> }): Promise<Reply | null> => {
    question = question.trim()
    if (!question || busy) return null
    const l = list.current, focus = at === undefined ? l.findLast(x => x.reply?.focus)?.reply?.focus : l[at].focus, i = at ?? l.length
    const turn: Turn = { q: question, heard: how === 'voice', focus, picks: pick?.picks }
    const put = (x: Turn) => { const n = [...list.current]; n[i] = x; list.current = n; show(n) }
    setBusy(true); setQ(''); put(turn)
    try { const reply = await post<Reply>('/ai/ask', { question, focus, mode: how, ...pick }); put({ ...turn, reply }); setLeft(x => ({ ...x, [how]: reply.left })); return reply }
    catch (e) { put({ ...turn, error: errMsg(e) }); return null }
    finally { setBusy(false) }
  }

  /** The voice agent: listen, answer aloud, listen again, until nobody speaks or it is stopped. `first` replaces the first listening. */
  const talk = async (first?: () => Promise<Reply | null>) => {
    halt(); setNote(null)
    const id = round.current, on = () => round.current === id
    try {
      for (let start = first; on(); start = undefined) {
        let reply: Reply | null
        if (start) { setVoice('thinking'); reply = await start() }
        else {
          setVoice('listening')
          const heard = await listen(ear, false)
          if (!on() || !heard) break
          setVoice('thinking'); reply = await ask(heard, 'voice')
        }
        if (!on() || !reply) break
        setVoice('speaking')
        await speak([reply.text, ...(reply.choice?.options.slice(0, 4).map(o => o.name) ?? [])].join('\n'), reply.lang === 'en' ? 'en' : 'hi')
      }
    } catch (e) { if (on()) setNote(e instanceof ApiError ? e : new ApiError(0, 'Voice did not work. Try again or type.')) }
    finally { if (on()) setVoice('idle') }
  }
  /** The phone misheard question `i`: record it once more and let the server's better listener write it down. */
  const again = async (i: number) => {
    halt(); setNote(null)
    const id = round.current
    try {
      const r = await record()
      if (round.current !== id) return r.stop()
      rec.current = r.stop; setVoice('recording')
      const audio = await r.audio
      if (round.current !== id) return
      rec.current = null
      await talk(async () => {
        const { text } = await api<{ text: string }>(`/ai/hear?lang=${ear}`, { raw: audio, contentType: audio.type })
        return ask(text, 'voice', i)
      })
    } catch (e) { if (round.current === id) { setNote(e instanceof ApiError ? e : new ApiError(0, 'Voice did not work. Try again or type.')); setVoice('idle') } }
  }
  const mic = () => (voice === 'listening' ? stopListening() : voice === 'recording' ? rec.current?.() : voice === 'thinking' ? undefined : talk())
  const go = (question: string, at?: number, pick?: { plan: unknown; picks: Record<string, string> }) => (mode === 'voice' ? talk(() => ask(question, 'voice', at, pick)) : ask(question, 'text', at, pick))
  const remaining = left[mode] ?? (mode === 'voice' ? status.data?.voiceLeft : status.data?.left)
  const STATE = { idle: 'Tap and speak', listening: 'Listening… tap when done', recording: 'Recording… tap when done', thinking: 'Checking your records…', speaking: 'Tap to stop and speak' }

  return (
    <Page title={t('Assistant')} back="/" nav={false} foot={mode === 'voice'
      ? <div className="flex items-center gap-3">
          <button type="button" onClick={mic} disabled={voice === 'thinking'} aria-label={t(STATE[voice])} className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-full text-white disabled:opacity-50 ${voice === 'listening' || voice === 'recording' ? 'animate-pulse bg-red-700' : 'bg-brand active:bg-brand-dark'}`}><Icon n={voice === 'speaking' ? 'volume_up' : voice === 'thinking' ? 'progress_activity' : 'mic'} className={`text-[30px] ${voice === 'thinking' ? 'animate-spin' : ''}`} /></button>
          <p role="status" className="min-w-0 flex-1 text-[15px] font-medium">{t(STATE[voice])}</p>
          {voice === 'idle' ? <div role="group" aria-label={t('Language you speak')} className="flex shrink-0 rounded-lg border border-slate-300 bg-white">{(['en', 'hi'] as const).map(l => <button key={l} type="button" aria-pressed={ear === l} onClick={() => setEar(l)} className={`h-11 rounded-[7px] px-3 text-sm font-medium ${ear === l ? 'bg-brand text-white' : 'text-slate-600'}`}>{l === 'en' ? 'English' : 'हिन्दी'}</button>)}</div>
            : <TextBtn onClick={halt}>{t('Stop')}</TextBtn>}
        </div>
      : <form onSubmit={e => { e.preventDefault(); ask(q, 'text') }} className="flex gap-2">
        <input value={q} onChange={e => setQ(e.target.value)} maxLength={500} enterKeyHint="send" autoComplete="off" placeholder={t('Ask about your shop')} aria-label={t('Ask about your shop')} className="h-12 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 focus:border-brand focus:ring-1 focus:ring-brand" />
        <button disabled={busy || !q.trim()} aria-label={t('Send')} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-brand text-white active:bg-brand-dark disabled:opacity-50"><Icon n="send" /></button>
      </form>}>
      <div role="group" aria-label={t('Assistant')} className="mb-4 flex rounded-lg border border-slate-300 bg-white">{(['text', 'voice'] as const).map(m => <button key={m} type="button" aria-pressed={mode === m} onClick={() => { if (m !== mode) { halt(); setNote(null); setMode(m) } }} className={`h-11 flex-1 rounded-[7px] px-3 text-[15px] font-medium ${mode === m ? 'bg-brand text-white' : 'text-slate-600'}`}>{t(m === 'text' ? 'Text' : 'Voice agent')}</button>)}</div>
      {status.error instanceof ApiError && turns.length === 0 && <p role="alert" className="mb-4 text-[15px] text-red-700">{t(status.error.message)}</p>}
      {turns.length === 0 && <div className="mb-6">
        <h2 className="text-lg font-semibold">{t('Ask in Hindi, English or both')}</h2>
        <p className="mb-4 mt-1 text-[15px] text-slate-600">{t('Try a customer’s name, a product, or one of these. The assistant only reads your records and changes nothing.')}</p>
        <div className="flex flex-col items-start gap-2">{TRY.map(x => <button key={x} type="button" onClick={() => go(t(x))} className="min-h-11 rounded-lg border border-slate-300 bg-white px-4 py-2 text-left text-[15px] font-medium text-brand active:bg-slate-100">{t(x)}</button>)}</div>
      </div>}
      <div role="log" aria-live="polite">{turns.map((x, i) => <div key={i} ref={i === turns.length - 1 ? last : undefined} className="mb-6 scroll-mt-24">
        <p className="mb-3 ml-auto w-fit max-w-[85%] whitespace-pre-wrap break-words rounded-xl bg-brand px-4 py-2 text-white">{x.q}</p>
        {x.heard && i === turns.length - 1 && !busy && <div className="-mt-2 mb-2 flex justify-end gap-4">
          {status.data?.hear && <TextBtn onClick={() => again(i)}>{t('Heard wrong? Say again')}</TextBtn>}
          <TextBtn onClick={() => { halt(); setMode('text'); setQ(x.q) }}>{t('Edit')}</TextBtn></div>}
        {!x.reply && !x.error && <p className="flex items-center gap-2 text-[15px] text-slate-600"><Icon n="progress_activity" className="animate-spin text-[20px] text-brand" />{t('Checking your records…')}</p>}
        {x.error && <div role="alert" className="rounded-lg bg-red-50 p-4 text-[15px] text-red-800">{t(x.error)}<div className="mt-2"><TextBtn disabled={busy} onClick={() => go(x.q, i)}>{t('Try again')}</TextBtn></div></div>}
        {x.reply && <>
          <p className="mb-3 whitespace-pre-wrap break-words">{x.reply.text}</p>
          {x.reply.choice && <Card className="py-0">{x.reply.choice.options.map(o => <button key={o.id} type="button" disabled={busy} onClick={() => go(x.q, i, { plan: x.reply!.plan, picks: { ...x.picks, [x.reply!.choice!.label]: o.id } })}
            className="flex min-h-14 w-full items-center gap-3 border-b border-slate-200 text-left last:border-0 active:bg-slate-50"><span className="min-w-0 flex-1 truncate font-medium">{o.name}</span><span className="text-sm text-slate-500">{t(o.kind[0].toUpperCase() + o.kind.slice(1))}{o.hint && ` ${o.hint}`}</span></button>)}</Card>}
          {x.reply.cards.map((c, j) => <Answer key={j} c={c} />)}
        </>}
      </div>)}</div>
      {note && <div role="alert" className="mb-4 rounded-lg bg-amber-50 p-4 text-[15px] text-amber-900">{t(note.message)}{note.code === 'NO_VOICE' && isNative && <div className="mt-2"><TextBtn onClick={installVoice}>{t('Install voice')}</TextBtn></div>}</div>}
      {remaining !== undefined && <p className="text-center text-[13px] text-slate-500">{t('{n} AI questions left today', { n: remaining })}</p>}
    </Page>)
}

const val = (v: Value) => (v.paise !== undefined ? rs(v.paise) : v.text)
function Answer({ c }: { c: Info }) {
  const t = useT()
  const head = <><span className="min-w-0 flex-1"><span className="block text-[13px] text-slate-500">{t(c.title)}</span>{c.name && <span className="block truncate font-semibold">{c.name}</span>}</span>{c.link && <Icon n="chevron_right" className="-mr-1 text-[22px] text-slate-400" />}</>
  const more = (c.total ?? 0) - c.rows.length
  return <Card className="mb-3 py-3">
    {c.link ? <Link to={c.link} className="flex min-h-11 items-center gap-2">{head}</Link> : <div className="flex min-h-11 items-center">{head}</div>}
    {c.stats.length > 0 && <dl className="mt-2 grid grid-cols-2 gap-3 border-t border-slate-200 pt-3">{c.stats.map((s, i) => <div key={i} className="min-w-0"><dt className="truncate text-[13px] text-slate-500">{t(s.label)}</dt><dd className={`tnum break-words font-semibold ${s.tone ? TONE[s.tone] : ''}`}>{val(s)}</dd></div>)}</dl>}
    {c.rows.length > 0 && <ul className="mt-3 border-t border-slate-200">{c.rows.map((r, i) => {
      const line = <><span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-medium">{t(r.title)}</span>{r.sub && <span className="block truncate text-sm text-slate-500">{t(r.sub)}</span>}</span><span className={`tnum shrink-0 font-semibold ${r.tone ? TONE[r.tone] : ''}`}>{typeof r.text === 'string' ? t(r.text) : val(r)}</span></>
      const cls = 'flex min-h-12 items-center gap-3 py-2'
      return <li key={i} className="border-b border-slate-200 last:border-0">{r.link ? <Link to={r.link} className={cls}>{line}</Link> : <div className={cls}>{line}</div>}</li>
    })}</ul>}
    {more > 0 && <p className="mt-1 text-sm text-slate-500">{t('and {n} more', { n: more })}</p>}
  </Card>
}
