import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Ring } from '../charts'
import { post, put, useApi } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { rs } from '../lib/money'
import { listen, speak } from '../lib/native'
import { Btn, Card, Chip, Empty, Failed, Icon, Page, Section, Spinner, Switch, TextBtn, toast, useAction } from '../ui'

type Lang = 'en' | 'hi' | 'hinglish'
/** Which question was asked, from the words. Buttons are the sure way; this is for typed and spoken questions. */
export function topicOf(q: string): string {
  const s = q.toLowerCase()
  if (/(expense|cost|kharch|खर्च)/.test(s)) return 'why_costs'
  if (/(sale|revenue|income|bikri|बिक्री|आमदनी)/.test(s) && /(why|kyu|kyon|kyun|down|drop|less|decreas|kam|घट|कम|क्यों)/.test(s)) return 'why_sales'
  if (/(profit|munafa|margin|kamai|मुनाफ|कमाई|फायदा)/.test(s)) return 'profit'
  if (/(improve|weak|better|sudhar|सुधार|कमी)/.test(s)) return 'improve'
  return 'focus'
}

/** The business assistant: the app works out the figures and the answer; outside AI only words it, and only if the owner allows. */
export default function Business() {
  const { t, lang: ui } = useI18n(); const { can, me } = useAuth()
  const [lang, setLang] = useState<Lang>(ui), [topic, setTopic] = useState(''), [q, setQ] = useState(''), [ai, setAi] = useState<string | null>(null), [hearing, setHearing] = useState(false)
  const d = useApi(can('view_reports') && can('see_profit') ? `/advice?lang=${lang}${topic ? `&topic=${topic}` : ''}` : null), a = useAction()
  if (!can('view_reports') || !can('see_profit')) return <Page title={t('Business assistant')} back="/more"><Empty icon="lock" text="Reports are only for the owner and people the owner allows." /></Page>
  const x = d.data, voice: 'en' | 'hi' = lang === 'en' ? 'en' : 'hi'
  const pick = (k: string) => { setTopic(k); setAi(null) }
  const mic = async () => { setHearing(true); try { const heard = await listen(voice); if (heard) { setQ(heard); pick(topicOf(heard)) } } catch (e) { toast(e instanceof Error ? e.message : t('Something went wrong. Try again.'), true) } finally { setHearing(false) } }
  const list = (items: any[], from = 0) => items.map((v: any, i: number) => <Card key={v.id} className="mb-3"><div className="flex items-start gap-3"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-semibold text-white">{from + i + 1}</span><div className="min-w-0 flex-1"><p className="font-semibold">{v.title}</p><p className="text-[15px] text-slate-600">{v.text}</p>
    <div className="mt-2 flex items-center justify-between gap-3">{v.rupees > 0 && <span className="tnum font-semibold text-green-800">{rs(v.rupees)}</span>}<Link to={v.action.to} className="ml-auto flex h-10 items-center rounded-lg bg-brand-soft px-4 text-[15px] font-semibold text-brand">{t(v.action.label)}</Link></div></div></div></Card>)
  return <Page title={t('Business assistant')} back="/more">
    <div className="mb-3 flex gap-2">{([['en', 'English'], ['hi', 'हिन्दी'], ['hinglish', 'Hinglish']] as const).map(([k, l]) => <Chip key={k} on={lang === k} onClick={() => { setLang(k); setAi(null) }}>{l}</Chip>)}</div>
    <form className="mb-3 flex gap-2" onSubmit={e => { e.preventDefault(); if (q.trim()) pick(topicOf(q)) }}>
      <input value={q} onChange={e => setQ(e.target.value)} placeholder={t('Ask about your business')} aria-label={t('Ask about your business')} className="h-12 min-w-0 flex-1 rounded-lg border-slate-300" />
      <button type="button" onClick={mic} aria-label={t('Speak')} className={`flex h-12 w-12 items-center justify-center rounded-lg ${hearing ? 'bg-red-600 text-white' : 'bg-brand-soft text-brand'}`}><Icon n="mic" /></button>
      <Btn type="submit" aria-label={t('Ask')}><Icon n="send" /></Btn></form>
    <div className="mb-4 flex flex-wrap gap-2">{x?.questions.map(([k, l]: [string, string]) => <Chip key={k} on={topic === k} onClick={() => { setQ(''); pick(k) }}>{t(l)}</Chip>)}</div>
    {d.loading && !x && <Spinner />}{d.error && <Failed e={d.error} retry={d.reload} />}
    {x?.answer && topic && <Section title="Answer" right={<TextBtn onClick={() => speak([x.answer.say, ...x.answer.actions.map((v: any) => v.title)].join('. '), voice).catch(() => {})}><Icon n="volume_up" className="align-middle text-[20px]" /> {t('Read aloud')}</TextBtn>}>
      <Card className="mb-3"><p className="whitespace-pre-line text-[15px]">{x.answer.say}</p>
        {x.canExplain && <TextBtn disabled={a.busy} className="mt-3" onClick={async () => { const r = await a.run(() => post<{ text: string }>('/advice/explain', { topic, lang })); if (r) setAi(r.text) }}>{t('Explain in simple words')}</TextBtn>}
        {ai && <p className="mt-2 whitespace-pre-line rounded-lg bg-brand-soft p-3 text-[15px]">{ai}</p>}</Card>{list(x.answer.actions)}</Section>}
    {x && !topic && <>
      {x.health.score !== null && <Section title="Business health"><Card><Ring score={x.health.score} label="Business health" /><Link to="/analysis" className="mt-2 block text-center text-[15px] font-semibold text-brand">{t('See every part')}</Link></Card></Section>}
      <Section title="Do these three first">{x.top.length ? list(x.top) : <Card><Empty icon="task_alt" text="Nothing needs attention right now." /></Card>}</Section>
      {x.all.length > x.top.length && <Section title="Also worth doing">{list(x.all.slice(x.top.length), x.top.length)}</Section>}</>}
    {x && me?.role === 'owner' && <Card className="py-0"><Switch label="Let outside AI explain the answers" hint="Only totals are sent: no names, mobile numbers or single bills." checked={x.share} onChange={async e => { if (await a.run(() => put('/advice/share', { share: e.target.checked }), t('Saved'))) d.reload() }} /></Card>}
  </Page>
}
