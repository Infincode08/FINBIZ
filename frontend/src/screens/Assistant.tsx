import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError, post, useApi } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useT } from '../lib/i18n'
import { rs } from '../lib/money'
import { Card, errMsg, Icon, Page, TextBtn } from '../ui'

type Tone = 'red' | 'green' | 'amber'
type Value = { paise?: number; text?: string | number; tone?: Tone }
type Info = { title: string; name?: string; link?: string; stats: (Value & { label: string })[]; rows: (Value & { title: string; sub?: string; link?: string })[]; total?: number }
type Choice = { label: string; options: { id: string; name: string; kind: string; hint?: string }[] }
type Reply = { text: string; cards: Info[]; choice?: Choice; plan?: unknown; focus?: { kind: string; id: number } | null; left: number }
type Turn = { q: string; focus?: Reply['focus']; picks?: Record<string, string>; reply?: Reply; error?: string }

const TRY = ["Today's sales", 'Low stock', 'Who owes me money?', 'Expenses this month', 'Top selling products this month']
const TONE = { red: 'text-red-700', green: 'text-green-800', amber: 'text-amber-900' }
// Kept while the app is open, so opening a customer from an answer and coming back does not lose the conversation.
let kept: { user?: number; turns: Turn[] } = { turns: [] }

/** Shown on Home only when the server has an AI key and the owner is signed in. */
export const useAssistant = () => { const { me } = useAuth(); return !!useApi(me?.role === 'owner' ? '/ai/status' : null).data?.on }

export default function Assistant() {
  const t = useT(); const { me } = useAuth(), status = useApi('/ai/status')
  const [turns, setTurns] = useState<Turn[]>(kept.user === me?.user.id ? kept.turns : []), [q, setQ] = useState(''), [busy, setBusy] = useState(false)
  const last = useRef<HTMLDivElement>(null)
  useEffect(() => { kept = { user: me?.user.id, turns } }, [turns, me?.user.id])
  useEffect(() => { last.current?.scrollIntoView({ block: 'start' }) }, [turns])

  /** `at` answers an earlier question again, after the person picked one of several matches. */
  const ask = async (question: string, at?: number, pick?: { plan: unknown; picks: Record<string, string> }) => {
    question = question.trim()
    if (!question || busy) return
    const focus = at === undefined ? turns.findLast(x => x.reply?.focus)?.reply?.focus : turns[at].focus, i = at ?? turns.length
    const put = (turn: Turn) => setTurns(l => { const n = [...l]; n[i] = turn; return n })
    setBusy(true); setQ(''); put({ q: question, focus, picks: pick?.picks })
    try { put({ q: question, focus, picks: pick?.picks, reply: await post<Reply>('/ai/ask', { question, focus, ...pick }) }) }
    catch (e) { put({ q: question, focus, error: errMsg(e) }) }
    finally { setBusy(false) }
  }
  const left = turns.findLast(x => x.reply)?.reply?.left ?? status.data?.left

  return (
    <Page title={t('Assistant')} back="/" nav={false} foot={
      <form onSubmit={e => { e.preventDefault(); ask(q) }} className="flex gap-2">
        <input value={q} onChange={e => setQ(e.target.value)} maxLength={500} enterKeyHint="send" autoComplete="off" placeholder={t('Ask about your shop')} aria-label={t('Ask about your shop')} className="h-12 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 focus:border-brand focus:ring-1 focus:ring-brand" />
        <button disabled={busy || !q.trim()} aria-label={t('Send')} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-brand text-white active:bg-brand-dark disabled:opacity-50"><Icon n="send" /></button>
      </form>}>
      {status.error instanceof ApiError && turns.length === 0 && <p role="alert" className="mb-4 text-[15px] text-red-700">{t(status.error.message)}</p>}
      {turns.length === 0 && <div className="mb-6">
        <h2 className="text-lg font-semibold">{t('Ask in Hindi, English or both')}</h2>
        <p className="mb-4 mt-1 text-[15px] text-slate-600">{t('Try a customer’s name, a product, or one of these. The assistant only reads your records and changes nothing.')}</p>
        <div className="flex flex-col items-start gap-2">{TRY.map(x => <button key={x} type="button" onClick={() => ask(t(x))} className="min-h-11 rounded-lg border border-slate-300 bg-white px-4 py-2 text-left text-[15px] font-medium text-brand active:bg-slate-100">{t(x)}</button>)}</div>
      </div>}
      <div role="log" aria-live="polite">{turns.map((x, i) => <div key={i} ref={i === turns.length - 1 ? last : undefined} className="mb-6 scroll-mt-24">
        <p className="mb-3 ml-auto w-fit max-w-[85%] whitespace-pre-wrap break-words rounded-xl bg-brand px-4 py-2 text-white">{x.q}</p>
        {!x.reply && !x.error && <p className="flex items-center gap-2 text-[15px] text-slate-600"><Icon n="progress_activity" className="animate-spin text-[20px] text-brand" />{t('Checking your records…')}</p>}
        {x.error && <div role="alert" className="rounded-lg bg-red-50 p-4 text-[15px] text-red-800">{t(x.error)}<div className="mt-2"><TextBtn disabled={busy} onClick={() => ask(x.q, i)}>{t('Try again')}</TextBtn></div></div>}
        {x.reply && <>
          <p className="mb-3 whitespace-pre-wrap break-words">{x.reply.text}</p>
          {x.reply.choice && <Card className="py-0">{x.reply.choice.options.map(o => <button key={o.id} type="button" disabled={busy} onClick={() => ask(x.q, i, { plan: x.reply!.plan, picks: { ...x.picks, [x.reply!.choice!.label]: o.id } })}
            className="flex min-h-14 w-full items-center gap-3 border-b border-slate-200 text-left last:border-0 active:bg-slate-50"><span className="min-w-0 flex-1 truncate font-medium">{o.name}</span><span className="text-sm text-slate-500">{t(o.kind[0].toUpperCase() + o.kind.slice(1))}{o.hint && ` ${o.hint}`}</span></button>)}</Card>}
          {x.reply.cards.map((c, j) => <Answer key={j} c={c} />)}
        </>}
      </div>)}</div>
      {left !== undefined && <p className="text-center text-[13px] text-slate-500">{t('{n} AI questions left today', { n: left })}</p>}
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
