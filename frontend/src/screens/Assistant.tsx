import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError, post, useApi } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useI18n, useT } from '../lib/i18n'
import { rs } from '../lib/money'
import { openChat } from '../lib/native'
import { Btn, Card, errMsg, Icon, Page, Tabs, TextBtn } from '../ui'
import { VoiceAgent } from './VoiceAgent'

type Tone = 'red' | 'green' | 'amber'
type Value = { paise?: number; text?: string | number; tone?: Tone }
type Info = {
  title: string
  name?: string
  link?: string
  stats: (Value & { label: string })[]
  rows: (Value & { title: string; sub?: string; link?: string })[]
  total?: number
  note?: string
}
type Choice = { label: string; options: { id: string; name: string; kind: string; hint?: string }[] }
type Mode = 'text' | 'voice'
type Reply = {
  lang: 'en' | 'hi' | 'hinglish'
  heard: string
  chat?: 'hello' | 'thanks' | 'help' | 'repeat' | 'stop' | 'aside'
  text: string
  cards: Info[]
  choice?: Choice
  plan?: unknown
  focus?: { kind: string; id: number } | null
  left: number
  /** Work written down but not done. `ready`: only a yes is missing. */ draft?: { offer?: boolean } | null
  ready?: boolean
  /** WhatsApp with the message typed in, or the phone's dialler. */ open?: string
}
export type Turn = { q: string; focus?: Reply['focus']; picks?: Record<string, string>; reply?: Reply; error?: string }
export type AskOptions = {
  at?: number
  pick?: { plan: unknown; picks: Record<string, string> }
  also?: string[]
  /** A button under a draft was tapped. */ decide?: 'yes' | 'no'
}
export type Ask = (question: string, how: Mode, o?: AskOptions) => Promise<Turn | null>

export const TRY = [
  "Today's sales",
  'What should I buy next?',
  'Who owes me money?',
  'Expenses this month',
  'Top selling products this month',
]
const TONE = { red: 'text-red-700', green: 'text-green-800', amber: 'text-amber-900' }
// Kept while the app is open, so opening a customer from an answer and coming back does not lose the conversation.
let kept: { user?: number; turns: Turn[]; mode: Mode } = { turns: [], mode: 'text' }

/** Shown on Home only when the server has an AI key and the owner is signed in. */
export const useAssistant = () => {
  const { me } = useAuth()
  return !!useApi(me?.role === 'owner' ? '/ai/status' : null).data?.on
}

export default function Assistant() {
  const { t } = useI18n(),
    { me } = useAuth(),
    status = useApi('/ai/status'),
    mine = kept.user === me?.user.id
  const [turns, show] = useState<Turn[]>(mine ? kept.turns : []),
    [mode, setMode] = useState<Mode>(mine ? kept.mode : 'text'),
    [q, setQ] = useState(''),
    [busy, setBusy] = useState(false)
  const [left, setLeft] = useState<Partial<Record<Mode, number>>>({})
  const last = useRef<HTMLDivElement>(null),
    list = useRef(turns)
  useEffect(() => {
    kept = { user: me?.user.id, turns, mode }
  }, [turns, mode, me?.user.id])
  useEffect(() => {
    last.current?.scrollIntoView({ block: 'start' })
  }, [turns, mode])

  /** `at` answers an earlier question again, after the person picked one of several matches. `also`: what else the phone may have heard. */
  const ask: Ask = async (question, how, { at, pick, also = [], decide } = {}) => {
    question = question.trim()
    if (!question || (busy && how === 'text')) return null // a stopped voice round may still be waiting for its answer
    const l = list.current,
      focus = at === undefined ? l.findLast(x => x.reply?.focus)?.reply?.focus : l[at].focus,
      i = at ?? l.length
    let turn: Turn = { q: question, focus, picks: pick?.picks }
    const put = (x: Turn) => {
      const n = [...list.current]
      n[i] = x
      list.current = n
      show(n)
      turn = x
    }
    setBusy(true)
    setQ('')
    if (how === 'text' || at !== undefined) put(turn) // spoken words are on the screen already, and may turn out not to be a question
    try {
      const reply = await post<Reply>('/ai/ask', {
          question,
          alternatives: also,
          focus,
          mode: how,
          draft: at === undefined ? l.at(-1)?.reply?.draft : undefined,
          decide,
          before: l
            .slice(0, i)
            .slice(-3)
            .map(x => x.q),
          ...pick,
        }),
        before = l.slice(0, i).findLast(x => x.reply && !x.reply.chat)?.reply
      if (reply.chat === 'aside') return { ...turn, reply }
      put({ ...turn, q: reply.heard ?? question, reply: reply.chat === 'repeat' && before ? before : reply })
      setLeft(x => ({ ...x, [how]: reply.left }))
      if (reply.open && how === 'text') openChat(reply.open) // the voice agent says so first
    } catch (e) {
      put({ ...turn, error: errMsg(e) })
    } finally {
      setBusy(false)
    }
    return turn
  }
  const remaining = left[mode] ?? (mode === 'voice' ? status.data?.voiceLeft : status.data?.left)
  const count = remaining !== undefined && (
    <p className="text-center text-[13px] text-slate-500">{t('{n} AI questions left today', { n: remaining })}</p>
  )
  const tabs = (
    <Tabs
      value={mode}
      onChange={m => setMode(m as Mode)}
      items={[
        ['text', 'Assistant'],
        ['voice', 'Voice agent'],
      ]}
    />
  )
  const off = status.error instanceof ApiError && turns.length === 0 && (
    <p role="alert" className="mb-4 text-[15px] text-red-700">
      {t(status.error.message)}
    </p>
  )
  /** What an answer shows under its text: records, or the names to pick from. */
  const body = (x: Turn, i: number, again: (o: AskOptions, q?: string) => void) =>
    x.reply && (
      <>
        {x.reply.choice && (
          <Card className="mb-3 py-0">
            {x.reply.choice.options.map(o => (
              <button
                key={o.id}
                type="button"
                disabled={busy}
                onClick={() => again({ at: i, pick: { plan: x.reply!.plan, picks: { ...x.picks, [x.reply!.choice!.label]: o.id } } })}
                className="flex min-h-14 w-full items-center gap-3 border-b border-slate-200 text-left last:border-0 active:bg-slate-50"
              >
                <span className="min-w-0 flex-1 truncate font-medium">{o.name}</span>
                <span className="text-sm text-slate-500">
                  {t(o.kind[0].toUpperCase() + o.kind.slice(1))}
                  {o.hint && ` ${o.hint}`}
                </span>
              </button>
            ))}
          </Card>
        )}
        {x.reply.cards.map((c, j) => (
          <Answer key={j} c={c} />
        ))}
        {x.reply.open && (
          <Btn variant="green" className="mb-3 w-full" onClick={() => openChat(x.reply!.open!)}>
            {t(x.reply.open.startsWith('tel:') ? 'Call' : 'Open WhatsApp')}
          </Btn>
        )}
        {i === turns.length - 1 && x.reply.draft && (x.reply.ready || x.reply.draft.offer) && (
          <div className="mb-3 flex gap-3">
            <Btn variant="ghost" className="flex-1" disabled={busy} onClick={() => again({ decide: 'no' }, t('No'))}>
              {t('No')}
            </Btn>
            <Btn className="flex-1" disabled={busy} onClick={() => again({ decide: 'yes' }, t('Yes'))}>
              {t('Yes')}
            </Btn>
          </div>
        )}
      </>
    )

  if (mode === 'voice')
    return (
      <VoiceAgent
        tabs={tabs}
        turns={turns}
        ask={ask}
        body={body}
        hear={!!status.data?.hear}
        type={text => {
          setMode('text')
          setQ(text)
        }}
      >
        {off}
        {count}
      </VoiceAgent>
    )
  return (
    <Page
      title={t('AI assistant')}
      back="/"
      nav={false}
      tools={tabs}
      foot={
        <form
          onSubmit={e => {
            e.preventDefault()
            ask(q, 'text')
          }}
          className="flex gap-2"
        >
          <input
            value={q}
            onChange={e => setQ(e.target.value)}
            maxLength={500}
            enterKeyHint="send"
            autoComplete="off"
            placeholder={t('Ask about your shop')}
            aria-label={t('Ask about your shop')}
            className="h-12 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 focus:border-brand focus:ring-1 focus:ring-brand"
          />
          <button
            disabled={busy || !q.trim()}
            aria-label={t('Send')}
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-brand text-white active:bg-brand-dark disabled:opacity-50"
          >
            <Icon n="send" />
          </button>
        </form>
      }
    >
      {off}
      {turns.length === 0 && (
        <div className="mb-6">
          <h2 className="text-lg font-semibold">{t('Ask in Hindi, English or both')}</h2>
          <p className="mb-4 mt-1 text-[15px] text-slate-600">
            {t(
              'Try a customer’s name, a product, or one of these. It can also make a bill, write a WhatsApp message, or note a payment, udhaar, expense, salary or attendance. Nothing is saved without your yes.',
            )}
          </p>
          <div className="flex flex-col items-start gap-2">
            {TRY.map(x => (
              <button
                key={x}
                type="button"
                onClick={() => ask(t(x), 'text')}
                className="min-h-11 rounded-lg border border-slate-300 bg-white px-4 py-2 text-left text-[15px] font-medium text-brand active:bg-slate-100"
              >
                {t(x)}
              </button>
            ))}
          </div>
        </div>
      )}
      <div role="log" aria-live="polite">
        {turns.map((x, i) => (
          <div key={i} ref={i === turns.length - 1 ? last : undefined} className="mb-6 scroll-mt-28">
            <p className="mb-3 ml-auto w-fit max-w-[85%] whitespace-pre-wrap break-words rounded-xl bg-brand px-4 py-2 text-white">{x.q}</p>
            {!x.reply && !x.error && (
              <p className="flex items-center gap-2 text-[15px] text-slate-600">
                <Icon n="progress_activity" className="animate-spin text-[20px] text-brand" />
                {t('Checking your records…')}
              </p>
            )}
            {x.error && (
              <div role="alert" className="rounded-lg bg-red-50 p-4 text-[15px] text-red-800">
                {t(x.error)}
                <div className="mt-2">
                  <TextBtn disabled={busy} onClick={() => ask(x.q, 'text', { at: i })}>
                    {t('Try again')}
                  </TextBtn>
                </div>
              </div>
            )}
            {x.reply && <p className="mb-3 whitespace-pre-wrap break-words">{x.reply.text}</p>}
            {body(x, i, (o, q = x.q) => ask(q, 'text', o))}
          </div>
        ))}
      </div>
      {count}
    </Page>
  )
}

const val = (v: Value) => (v.paise !== undefined ? rs(v.paise) : v.text)
function Answer({ c }: { c: Info }) {
  const t = useT()
  const head = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] text-slate-500">{t(c.title)}</span>
        {c.name && <span className="block truncate font-semibold">{c.name}</span>}
      </span>
      {c.link && <Icon n="chevron_right" className="-mr-1 text-[22px] text-slate-400" />}
    </>
  )
  const more = (c.total ?? 0) - c.rows.length
  return (
    <Card className="mb-3 py-3">
      {c.link ? (
        <Link to={c.link} className="flex min-h-11 items-center gap-2">
          {head}
        </Link>
      ) : (
        <div className="flex min-h-11 items-center">{head}</div>
      )}
      {c.stats.length > 0 && (
        <dl className="mt-2 grid grid-cols-2 gap-3 border-t border-slate-200 pt-3">
          {c.stats.map((s, i) => (
            <div key={i} className="min-w-0">
              <dt className="truncate text-[13px] text-slate-500">{t(s.label)}</dt>
              <dd className={`tnum break-words font-semibold ${s.tone ? TONE[s.tone] : ''}`}>
                {typeof s.text === 'string' ? t(s.text) : val(s)}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {c.note && <p className="mt-3 whitespace-pre-wrap break-words rounded-lg bg-green-50 p-3 text-[15px]">{c.note}</p>}
      {c.rows.length > 0 && (
        <ul className="mt-3 border-t border-slate-200">
          {c.rows.map((r, i) => {
            const line = (
              <>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-medium">{t(r.title)}</span>
                  {r.sub && <span className="block truncate text-sm text-slate-500">{t(r.sub)}</span>}
                </span>
                <span className={`tnum shrink-0 font-semibold ${r.tone ? TONE[r.tone] : ''}`}>
                  {typeof r.text === 'string' ? t(r.text) : val(r)}
                </span>
              </>
            )
            const cls = 'flex min-h-12 items-center gap-3 py-2'
            return (
              <li key={i} className="border-b border-slate-200 last:border-0">
                {r.link ? (
                  <Link to={r.link} className={cls}>
                    {line}
                  </Link>
                ) : (
                  <div className={cls}>{line}</div>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {more > 0 && <p className="mt-1 text-sm text-slate-500">{t('and {n} more', { n: more })}</p>}
    </Card>
  )
}
