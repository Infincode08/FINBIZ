import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Ring } from '../charts'
import { api, post, put, useApi } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { rs } from '../lib/money'
import { hush, listen, record, speak, voiceFor } from '../lib/native'
import {
  Btn,
  Card,
  Chip,
  ChipRow,
  Empty,
  errMsg,
  Failed,
  HeadBtn,
  Icon,
  Page,
  Section,
  Spinner,
  Switch,
  TextBtn,
  toast,
  useAction,
} from '../ui'

type Lang = 'en' | 'hi' | 'hinglish'
/** Which question was asked, from the words. Buttons are the sure way; this is for typed and spoken questions. */
function topicOf(q: string): string {
  const s = q.toLowerCase()
  if (/(expense|cost|kharch|खर्च)/.test(s)) return 'why_costs'
  if (/(sale|revenue|income|bikri|बिक्री|आमदनी)/.test(s) && /(why|kyu|kyon|kyun|down|drop|less|decreas|kam|घट|कम|क्यों)/.test(s))
    return 'why_sales'
  if (/(profit|munafa|margin|kamai|मुनाफ|कमाई|फायदा)/.test(s)) return 'profit'
  if (/(improve|weak|better|sudhar|सुधार|कमी)/.test(s)) return 'improve'
  return 'focus'
}

/** The language of the app's own fixed answers for a typed question; outside AI answers in any language. */
const langOf = (q: string, ui: Lang): Lang =>
  /[\u0900-\u097F]/.test(q)
    ? 'hi'
    : /\b(kya|kyu|kyun|kyon|kaise|kaisa|hai|hain|mera|meri|mere|kharch|kharcha|bikri|munafa|kamai|batao|bataiye)\b/i.test(q)
      ? 'hinglish'
      : /[a-z]/i.test(q)
        ? 'en'
        : ui

const ICONS: Record<string, string> = {
  why_sales: 'trending_up',
  why_costs: 'payments',
  improve: 'build',
  profit: 'savings',
  focus: 'flag',
}
const Bot = () => (
  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand text-white">
    <Icon n="auto_awesome" className="text-[20px]" />
  </span>
)

/** The business assistant: the app works out the figures and the answer; outside AI answers in the asker's language, and only if the owner allows. */
export default function Business() {
  const { t, lang: ui } = useI18n()
  const { can, me } = useAuth()
  const [topic, setTopic] = useState(''),
    [asked, setAsked] = useState(''),
    [q, setQ] = useState(''),
    [ai, setAi] = useState<string | null>(null),
    [waiting, setWaiting] = useState(false),
    [ear, setEar] = useState<'' | 'listening' | 'recording' | 'reading'>('')
  const stop = useRef<(() => void) | null>(null),
    turn = useRef(0),
    gone = useRef(false)
  const lang = asked ? langOf(asked, ui) : ui
  const d = useApi(can('view_reports') && can('see_profit') ? `/advice?lang=${lang}${topic ? `&topic=${topic}` : ''}` : null),
    a = useAction()
  useEffect(() => {
    gone.current = false
    return () => {
      gone.current = true
      turn.current++
      stop.current?.()
      hush()
    }
  }, [])
  if (!can('view_reports') || !can('see_profit'))
    return (
      <Page title={t('Business assistant')} back="/more">
        <Empty icon="lock" text="Reports are only for the owner and people the owner allows." />
      </Page>
    )
  const x = d.data
  /** A new question: a preset one, or typed or spoken words. A slow answer to an older one is dropped. */
  const start = (k: string, words = '') => {
    hush()
    setTopic(k)
    setAsked(words)
    setAi(null)
    setWaiting(false)
    window.scrollTo(0, 0)
    return ++turn.current
  }
  const ask = async (words: string) => {
    words = words.trim().slice(0, 500)
    if (!words) return
    const mine = start(topicOf(words), words)
    setQ('')
    if (!x?.canExplain) return
    setWaiting(true)
    try {
      const r = await post<{ text: string }>('/advice/ask', { question: words })
      if (mine === turn.current) setAi(r.text)
    } catch (e) {
      if (mine === turn.current) toast(errMsg(e), true)
    } finally {
      // the app's own answer shows instead
      if (mine === turn.current) setWaiting(false)
    }
  }
  const mic = async () => {
    if (ear) return stop.current?.()
    try {
      if (x?.canHear) {
        // recorded and written out on the server, which works out the language
        setEar('recording')
        const r = await record()
        stop.current = r.stop
        if (gone.current) return r.stop()
        const audio = await r.audio
        stop.current = null
        if (gone.current) return
        setEar('reading')
        const { text } = await api<{ text: string }>('/ai/hear?lang=auto', { raw: audio, contentType: audio.type })
        await ask(text)
      } else {
        setEar('listening')
        const heard = await listen(ui)
        if (heard) await ask(heard)
      }
    } catch (e) {
      toast(errMsg(e), true)
    } finally {
      stop.current = null
      setEar('')
    }
  }
  const list = (items: any[], from = 0) =>
    items.map((v: any, i: number) => (
      <Card key={v.id} className="mb-3">
        <div className="flex items-start gap-3">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-semibold text-white">
            {from + i + 1}
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{v.title}</p>
            <p className="text-[15px] text-slate-600">{v.text}</p>
            <div className="mt-2 flex items-center justify-between gap-3">
              {v.rupees > 0 && <span className="tnum font-semibold text-green-800">{rs(v.rupees)}</span>}
              <Link
                to={v.action.to}
                className="ml-auto flex h-10 items-center rounded-lg bg-brand-soft px-4 text-[15px] font-semibold text-brand"
              >
                {t(v.action.label)}
              </Link>
            </div>
          </div>
        </div>
      </Card>
    ))
  const say: string = ai ?? x?.answer?.say ?? ''
  const read = () => {
    const voice = voiceFor(say)
    speak(
      ai ? say : [say, ...x.answer.actions.map((v: any) => v.title)].join('. '),
      voice === 'en' && lang === 'hinglish' && !ai ? 'hi' : voice,
    ).catch(e => toast(errMsg(e), true))
  }
  const busy = waiting || (!!topic && d.loading)
  const bar = (
    <form
      className="flex gap-2"
      onSubmit={e => {
        e.preventDefault()
        ask(q)
      }}
    >
      <input
        value={q}
        onChange={e => setQ(e.target.value)}
        maxLength={500}
        enterKeyHint="send"
        placeholder={t(
          ear === 'recording'
            ? 'Listening… tap the mic when done'
            : ear === 'reading'
              ? 'Writing what you said…'
              : 'Type or speak your question',
        )}
        aria-label={t('Ask about your business')}
        className="h-12 min-w-0 flex-1 rounded-full border-slate-300 bg-white px-4 text-slate-900"
      />
      {q.trim() ? (
        <Btn type="submit" aria-label={t('Ask')} className="w-12 !rounded-full !px-0">
          <Icon n="send" />
        </Btn>
      ) : (
        <button
          type="button"
          onClick={mic}
          disabled={ear === 'reading'}
          aria-label={t(ear ? 'Stop' : 'Speak')}
          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-white ${ear ? 'animate-pulse bg-red-600' : 'bg-brand'}`}
        >
          <Icon n="mic" />
        </button>
      )}
    </form>
  )
  const heard = asked || t(x?.questions.find((v: [string, string]) => v[0] === topic)?.[1] ?? '')
  return (
    <Page
      title={t('Business assistant')}
      back="/more"
      right={
        topic ? (
          <HeadBtn
            icon="add_comment"
            label="New"
            onClick={() => {
              start('')
              setQ('')
            }}
          />
        ) : null
      }
    >
      {d.loading && !x && <Spinner />}
      {d.error && <Failed e={d.error} retry={d.reload} />}
      {x && !topic && (
        <>
          <div className="mb-4 rounded-2xl bg-gradient-to-br from-brand to-brand-dark p-4">
            <div className="mb-3 flex items-center gap-3 text-white">
              <Icon n="auto_awesome" className="text-[32px]" />
              <div>
                <h2 className="text-lg font-semibold">{t('Ask me about your shop')}</h2>
                <p className="text-[14px] text-white/85">
                  {t(x.canExplain ? 'Type or speak in any language.' : 'Type or speak, or tap a question below.')}
                </p>
              </div>
            </div>
            {bar}
          </div>
          <div className="mb-6 grid grid-cols-2 gap-3">
            {x.questions.map(([k, l]: [string, string], i: number) => (
              <button
                key={k}
                type="button"
                onClick={() => start(k)}
                className={`flex min-h-24 flex-col items-start gap-2 rounded-2xl border border-slate-200 bg-white p-3 text-left active:bg-brand-soft ${i === x.questions.length - 1 && i % 2 === 0 ? 'col-span-2' : ''}`}
              >
                <Icon n={ICONS[k] ?? 'help'} className="text-[24px] text-brand" />
                <span className="text-[15px] font-medium leading-snug">{t(l)}</span>
              </button>
            ))}
          </div>
          {x.health.score !== null && (
            <Section title="Business health">
              <Card>
                <Ring score={x.health.score} label="Business health" />
                <Link to="/analysis" className="mt-2 block text-center text-[15px] font-semibold text-brand">
                  {t('See every part')}
                </Link>
              </Card>
            </Section>
          )}
          <Section title="Do these three first">
            {x.top.length ? (
              list(x.top)
            ) : (
              <Card>
                <Empty icon="task_alt" text="Nothing needs attention right now." />
              </Card>
            )}
          </Section>
          {x.all.length > x.top.length && <Section title="Also worth doing">{list(x.all.slice(x.top.length), x.top.length)}</Section>}
        </>
      )}
      {topic && (
        <>
          <section aria-label={t('Business assistant')} className="mb-6 rounded-2xl border border-slate-200 bg-brand-soft p-3">
            <p className="mb-3 ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-brand px-4 py-2 text-[15px] text-white" dir="auto">
              {heard}
            </p>
            <div className="mb-4 flex items-start gap-2">
              <Bot />
              <div className="min-w-0 flex-1 rounded-2xl rounded-tl-md border border-slate-200 bg-white px-4 py-3">
                {busy || !x?.answer ? (
                  <p className="animate-pulse text-[15px] text-slate-500" role="status">
                    {t('Checking your records…')}
                  </p>
                ) : (
                  <>
                    <p className="whitespace-pre-line text-[15px] leading-relaxed" dir="auto">
                      {say}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-x-5 gap-y-3 border-t border-slate-100 pt-3">
                      <TextBtn onClick={read}>
                        <Icon n="volume_up" className="align-middle text-[20px]" /> {t('Read aloud')}
                      </TextBtn>
                      {x.canExplain && !asked && !ai && (
                        <TextBtn
                          disabled={a.busy}
                          onClick={async () => {
                            const mine = turn.current
                            const r = await a.run(() => post<{ text: string }>('/advice/explain', { topic, lang: ui }))
                            if (r && mine === turn.current) setAi(r.text)
                          }}
                        >
                          <Icon n="lightbulb" className="align-middle text-[20px]" /> {t('Explain in simple words')}
                        </TextBtn>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
            {asked && x && !x.canExplain && (
              <p className="mb-3 text-[13px] text-slate-700">
                {t(
                  me?.role === 'owner'
                    ? 'To ask anything in any language, switch on outside AI below.'
                    : 'To ask anything in any language, the owner has to switch on outside AI.',
                )}
              </p>
            )}
            {x && (
              <ChipRow className="mb-3">
                {x.questions.map(([k, l]: [string, string]) => (
                  <Chip key={k} on={!asked && topic === k} onClick={() => start(k)}>
                    {t(l)}
                  </Chip>
                ))}
              </ChipRow>
            )}
            {bar}
          </section>
          {!busy && x?.answer?.actions.length > 0 && <Section title="What to do">{list(x.answer.actions)}</Section>}
        </>
      )}
      {x && me?.role === 'owner' && (
        <Card className="py-0">
          <Switch
            label="Let outside AI explain the answers"
            hint="Your question, your recorded voice and totals go to an outside AI. Your customer list and single bills do not."
            checked={x.share}
            onChange={async e => {
              if (await a.run(() => put('/advice/share', { share: e.target.checked }), t('Saved'))) d.reload()
            }}
          />
        </Card>
      )}
    </Page>
  )
}
