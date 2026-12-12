import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { post, put, useApi } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { dmy, rs, toPaise } from '../lib/money'
import { waLink } from '../lib/receipt'
import { Btn, Card, Chip, Empty, Failed, Field, Icon, Page, Row, Sheet, Spinner, toast, useAction } from '../ui'
import { statusPill } from './Bills'

export function Customers() {
  const { t } = useI18n(); const nav = useNavigate(); const { can, readOnly } = useAuth()
  const [sp, setSp] = useSearchParams(); const seg = sp.get('segment') ?? ''
  const [q, setQ] = useState(''), [add, setAdd] = useState(false)
  const d = useApi(`/customers?limit=200${q ? `&q=${encodeURIComponent(q)}` : ''}${seg ? `&segment=${seg}` : ''}`)
  return (
    <Page title={t('Customers')} right={can('manage_customers') && !readOnly ? <button aria-label={t('Add customer')} onClick={() => setAdd(true)} className="flex h-10 w-10 items-center justify-center rounded-full active:bg-white/10"><Icon n="person_add" /></button> : null}>
      <input value={q} onChange={e => setQ(e.target.value)} placeholder={t('Search name or mobile')} className="mb-3 h-12 w-full rounded-xl border-slate-300" />
      <div className="no-scrollbar mb-3 flex gap-2 overflow-x-auto">{[['', 'All'], ['due', 'Udhaar'], ['overdue', 'Overdue'], ['vip', 'VIP'], ['new', 'New'], ['inactive', 'Inactive']].map(([k, l]) => <Chip key={k} on={seg === k} onClick={() => setSp(k ? { segment: k } : {})}>{t(l)}</Chip>)}</div>
      {d.loading && !d.data && <Spinner />}{d.error && <Failed e={d.error} retry={d.reload} />}
      {d.data && <>
        <Card className="mb-3 flex justify-between"><div><p className="text-xs text-slate-500">{t('Customers')}</p><p className="text-xl font-bold">{d.data.totals.customers}</p></div><div className="text-right"><p className="text-xs text-slate-500">{t('Total udhaar')}</p><p className="tnum text-xl font-bold text-amber-700">{rs(d.data.totals.udhaar)}</p></div></Card>
        <Card className="py-1">{d.data.customers.length === 0 ? <Empty icon="group" text="No customers here yet. They are added when you bill with a mobile number." /> : d.data.customers.map((c: any) => <Row key={c.id} onClick={() => nav(`/customers/${c.id}`)} left={c.name} sub={c.mobile} right={c.balance > 0 ? <><div className="tnum font-semibold text-amber-700">{rs(c.balance)}</div><span className="text-xs text-slate-500">{t('udhaar')}</span></> : <span className="text-xs text-slate-500">{c.visits} {t('visits')}</span>} />)}</Card></>}
      <CustomerSheet open={add} onClose={() => setAdd(false)} done={() => { setAdd(false); d.reload() }} />
    </Page>)
}

function CustomerSheet({ open, onClose, done, c }: { open: boolean; onClose: () => void; done: () => void; c?: any }) {
  const { t } = useI18n(); const a = useAction()
  const [f, setF] = useState({ name: c?.name ?? '', mobile: c?.mobile ?? '', whatsapp: c?.whatsapp ?? '', address: c?.address ?? '' })
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value })
  return <Sheet open={open} title={c ? 'Edit customer' : 'Add customer'} onClose={onClose}>
    <Field label="Name" value={f.name} onChange={set('name')} error={a.fields.name} /><Field label="Mobile number" type="tel" inputMode="numeric" maxLength={10} value={f.mobile} onChange={set('mobile')} error={a.fields.mobile} />
    <Field label="WhatsApp number (if different)" type="tel" inputMode="numeric" maxLength={10} value={f.whatsapp} onChange={set('whatsapp')} error={a.fields.whatsapp} /><Field label="Address" value={f.address} onChange={set('address')} />
    {a.err && !Object.keys(a.fields).length && <p role="alert" className="mb-3 text-sm font-medium text-red-600">{t(a.err.message)}</p>}
    <Btn busy={a.busy} className="w-full" onClick={async () => { const r = await a.run(() => (c ? put(`/customers/${c.id}`, f) : post('/customers', f)), t('Saved')); if (r) done() }}>{t('Save')}</Btn></Sheet>
}

export function CustomerDetail() {
  const { t } = useI18n(); const { id } = useParams(); const nav = useNavigate(); const { can, readOnly, me } = useAuth()
  const d = useApi(`/customers/${id}`)
  const [pay, setPay] = useState(false), [edit, setEdit] = useState(false), [amt, setAmt] = useState(''), [mode, setMode] = useState('cash')
  const a = useAction()
  if (d.loading && !d.data) return <Page title={t('Customer')} back="/customers" nav={false}><Spinner /></Page>
  if (d.error) return <Page title={t('Customer')} back="/customers" nav={false}><Failed e={d.error} retry={d.reload} /></Page>
  const { customer: c, ledger, bills } = d.data
  const remind = () => window.open(waLink(c.whatsapp || c.mobile, t('Namaste {name}, a gentle reminder from {shop}: {amt} is pending. Thank you!', { name: c.name, shop: me?.shop.name ?? '', amt: rs(c.balance) })), '_blank')
  return (
    <Page title={c.name} back="/customers" nav={false} right={can('manage_customers') ? <button aria-label={t('Edit')} onClick={() => setEdit(true)} className="flex h-10 w-10 items-center justify-center"><Icon n="edit" /></button> : null}>
      <Card className="mb-3"><p className="text-sm text-slate-500">{c.mobile}</p><div className="mt-2 flex items-end justify-between"><div><p className="text-xs text-slate-500">{t('Udhaar balance')}</p><p className={`tnum text-3xl font-bold ${c.balance > 0 ? 'text-amber-700' : 'text-green-700'}`}>{rs(c.balance)}</p></div><div className="text-right text-sm text-slate-500"><p>{c.visits} {t('visits')}</p><p>{t('Spent')} {rs(c.spent)}</p></div></div></Card>
      {c.balance > 0 && <div className="mb-4 grid grid-cols-2 gap-3">{can('record_payment') && <Btn disabled={readOnly} onClick={() => { setAmt(String(c.balance / 100)); setPay(true) }}><Icon n="payments" />{t('Receive payment')}</Btn>}<Btn variant="soft" onClick={remind}><Icon n="chat" />{t('WhatsApp reminder')}</Btn></div>}
      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">{t('Khata ledger')}</h2>
      <Card className="mb-4 py-1">{ledger.length === 0 ? <Empty text="No entries yet." /> : ledger.map((e: any) => <Row key={e.id} left={e.note || (e.amount > 0 ? t('Credit given') : t('Payment received'))} sub={dmy(e.created_at)} right={<><div className={`tnum font-semibold ${e.amount > 0 ? 'text-amber-700' : 'text-green-700'}`}>{e.amount > 0 ? '+' : ''}{rs(e.amount)}</div><div className="tnum text-xs text-slate-500">{t('Bal')} {rs(e.balance)}</div></>} />)}</Card>
      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">{t('Bills')}</h2>
      <Card className="py-1">{bills.length === 0 ? <Empty text="No bills yet." /> : bills.map((b: any) => <Row key={b.id} onClick={() => nav(`/bills/${b.id}`)} left={b.bill_no} sub={dmy(b.created_at)} right={<><div className="tnum font-semibold">{rs(b.total)}</div>{statusPill(b, t)}</>} />)}</Card>
      <Sheet open={pay} title="Receive payment" onClose={() => setPay(false)}>
        <p className="mb-3 text-sm text-slate-600">{t('Payment is applied to the oldest unpaid bills first.')}</p>
        <Field label="Amount (₹)" inputMode="decimal" value={amt} onChange={e => setAmt(e.target.value)} error={a.fields.amountPaise} />
        <div className="no-scrollbar mb-3 flex gap-2 overflow-x-auto">{['cash', 'upi', 'card', 'bank'].map(m => <Chip key={m} on={mode === m} onClick={() => setMode(m)}>{t(m[0].toUpperCase() + m.slice(1))}</Chip>)}</div>
        <Btn busy={a.busy} className="w-full" onClick={async () => { const v = toPaise(amt); if (!v) return toast(t('Enter a valid amount'), true); const r = await a.run(() => post(`/customers/${id}/payments`, { amountPaise: v, mode }), t('Payment saved')); if (r) { setPay(false); d.reload() } }}>{t('Save payment')}</Btn></Sheet>
      {edit && <CustomerSheet open c={c} onClose={() => setEdit(false)} done={() => { setEdit(false); d.reload() }} />}
    </Page>)
}
