import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { download, post, useApi } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { daysAgo, dmy, hm, rs, toPaise, today } from '../lib/money'
import { printBytes, savedPrinter, share } from '../lib/native'
import { escpos, receiptText, waLink } from '../lib/receipt'
import { Btn, Card, Chip, Confirm, Empty, Failed, Field, Icon, Page, Pill, Row, Sheet, Spinner, toast, useAction, errMsg } from '../ui'

const range = (k: string) => { const t = today(); if (k === 'today') return `&from=${t}&to=${t}`; if (k === 'week') return `&from=${daysAgo(6)}&to=${t}`; return '' }
export const statusPill = (b: any, t: (s: string) => string) => b.status === 'cancelled' ? <Pill tone="red">{t('Cancelled')}</Pill> : b.payment_status === 'paid' ? <Pill tone="green">{t('Paid')}</Pill> : <Pill tone="amber">{b.payment_status === 'partial' ? t('Partly paid') : t('Unpaid')}</Pill>

export function Bills() {
  const { t } = useI18n(); const nav = useNavigate(); const { can } = useAuth()
  const [r, setR] = useState('today'), [q, setQ] = useState(''), [ps, setPs] = useState('')
  const d = useApi(`/bills?limit=100${range(r)}${q ? `&q=${encodeURIComponent(q)}` : ''}${ps ? `&payStatus=${ps}` : ''}`)
  return (
    <Page title={t('Bills')} back="/" right={can('export_data') ? <button aria-label={t('Export CSV')} onClick={() => download('/reports/sales.csv', 'sales.csv').catch(e => toast(errMsg(e), true))} className="flex h-10 w-10 items-center justify-center"><Icon n="download" /></button> : null}>
      <input value={q} onChange={e => setQ(e.target.value)} placeholder={t('Search bill no, name or mobile')} className="mb-3 h-12 w-full rounded-xl border-slate-300" />
      <div className="no-scrollbar mb-3 flex gap-2 overflow-x-auto">{[['today', 'Today'], ['week', 'Last 7 days'], ['all', 'All']].map(([k, l]) => <Chip key={k} on={r === k} onClick={() => setR(k)}>{t(l)}</Chip>)}<span className="w-2" />{[['', 'Any'], ['unpaid', 'Unpaid'], ['partial', 'Partly paid']].map(([k, l]) => <Chip key={k} on={ps === k} onClick={() => setPs(k)}>{t(l)}</Chip>)}</div>
      {d.loading && !d.data && <Spinner />}{d.error && <Failed e={d.error} retry={d.reload} />}
      {d.data && <><Card className="mb-3 flex justify-between"><div><p className="text-xs text-slate-500">{t('Sales')}</p><p className="tnum text-xl font-bold">{rs(d.data.summary.total)}</p></div><div className="text-right"><p className="text-xs text-slate-500">{d.data.summary.count} {t('bills')}</p><p className="tnum text-sm text-amber-700">{t('Due')} {rs(d.data.summary.outstanding)}</p></div></Card>
        <Card className="py-1">{d.data.bills.length === 0 ? <Empty icon="receipt_long" text="No bills in this period." /> : d.data.bills.map((b: any) => <Row key={b.id} onClick={() => nav(`/bills/${b.id}`)} left={b.customer_name || b.bill_no} sub={`${b.bill_no} · ${dmy(b.created_at)} ${hm(b.created_at)}`} right={<><div className={`tnum font-semibold ${b.status === 'cancelled' ? 'text-slate-400 line-through' : ''}`}>{rs(b.total)}</div>{statusPill(b, t)}</>} />)}</Card></>}
    </Page>)
}

export function BillDetail() {
  const { t } = useI18n(); const { id } = useParams(); const nav = useNavigate(); const { can, readOnly } = useAuth()
  const d = useApi(`/bills/${id}`)
  const [pay, setPay] = useState(false), [cancel, setCancel] = useState(false)
  const [amt, setAmt] = useState(''), [mode, setMode] = useState('cash'), [why, setWhy] = useState('')
  const a = useAction(), p = useAction()
  if (d.loading && !d.data) return <Page title={t('Bill')} back="/bills" nav={false}><Spinner /></Page>
  if (d.error) return <Page title={t('Bill')} back="/bills" nav={false}><Failed e={d.error} retry={d.reload} /></Page>
  const { bill: b, lines, shop, payments } = d.data
  const due = b.total - b.amount_paid
  const text = receiptText(d.data, 32).join('\n')
  const doPrint = async () => { const w = shop.invoice_size === '80mm' ? 48 : 32; await p.run(() => printBytes(escpos(receiptText(d.data, w))), t('Sent to printer')) }
  const doShare = async () => { try { await share(text, b.bill_no) } catch (e: any) { if (e?.name !== 'AbortError') toast(errMsg(e), true) } }
  return (
    <Page title={b.bill_no} back="/bills" nav={false}>
      <Card className="mb-3"><div className="flex items-start justify-between"><div><p className="font-semibold">{b.customer_name || t('Walk-in customer')}</p><p className="text-sm text-slate-500">{dmy(b.created_at)} {hm(b.created_at)}{b.customer_mobile && ` · ${b.customer_mobile}`}</p></div>{statusPill(b, t)}</div>
        {b.status === 'cancelled' && <p className="mt-2 rounded-lg bg-red-50 p-2 text-sm text-red-800">{t('Cancelled')}: {b.cancel_reason}</p>}</Card>
      <Card className="mb-3">{lines.map((l: any) => <div key={l.id} className="flex justify-between border-b border-slate-100 py-2 last:border-0"><div className="min-w-0"><p className="truncate">{l.name}</p><p className="tnum text-xs text-slate-500">{l.qty} × {rs(l.price_paise)}{l.discount_paise ? ` − ${rs(l.discount_paise)}` : ''}{l.gst_rate ? ` · GST ${l.gst_rate}%` : ''}</p></div><p className="tnum font-medium">{rs(l.price_paise * l.qty - (l.discount_paise ?? 0))}</p></div>)}</Card>
      <Card className="mb-3 text-sm">{([['Subtotal', b.subtotal], ['Discount', -b.discount], ['CGST', b.cgst], ['SGST', b.sgst], ['IGST', b.igst], ['Round off', b.round_off]] as const).filter(r => r[1]).map(([l, v]) => <div key={l} className="flex justify-between py-0.5 text-slate-600"><span>{t(l)}</span><span className="tnum">{rs(v)}</span></div>)}
        <div className="mt-1 flex justify-between border-t pt-2 text-xl font-bold"><span>{t('Total')}</span><span className="tnum">{rs(b.total)}</span></div>
        <div className="flex justify-between py-0.5"><span>{t('Paid')}</span><span className="tnum">{rs(b.amount_paid)}</span></div>
        {due > 0 && b.status === 'active' && <div className="flex justify-between py-0.5 font-semibold text-amber-700"><span>{t('Due')}</span><span className="tnum">{rs(due)}</span></div>}
        {b.profit !== undefined && b.status === 'active' && <div className="flex justify-between py-0.5 text-green-700"><span>{t('Profit')}</span><span className="tnum">{rs(b.profit)}</span></div>}</Card>
      {payments?.length > 0 && <Card className="mb-3 text-sm"><p className="mb-1 font-semibold">{t('Payments')}</p>{payments.map((x: any) => <div key={x.id} className="flex justify-between py-0.5"><span>{dmy(x.received_at)} · {x.mode}{x.kind === 'refund' ? ` (${t('refund')})` : ''}</span><span className="tnum">{rs(x.amount)}</span></div>)}</Card>}
      <div className="grid grid-cols-2 gap-3">
        <Btn variant="soft" onClick={doShare}><Icon n="share" />{t('Share')}</Btn>
        <Btn variant="soft" onClick={() => window.open(waLink(b.customer_whatsapp || b.customer_mobile, text), '_blank')}><Icon n="chat" />WhatsApp</Btn>
        <Btn variant="soft" busy={p.busy} onClick={doPrint}><Icon n="print" />{savedPrinter() ? t('Print') : t('Print (pair first)')}</Btn>
        {due > 0 && b.status === 'active' && can('record_payment') && <Btn disabled={readOnly} onClick={() => { setAmt(String(due / 100)); setPay(true) }}><Icon n="payments" />{t('Receive payment')}</Btn>}
      </div>
      {b.status === 'active' && can('cancel_bill') && <Btn variant="ghost" disabled={readOnly} className="mt-3 w-full !text-red-600" onClick={() => setCancel(true)}>{t('Cancel this bill')}</Btn>}
      <Sheet open={pay} title="Receive payment" onClose={() => setPay(false)}>
        <Field label="Amount (₹)" inputMode="decimal" value={amt} onChange={e => setAmt(e.target.value)} error={a.fields.amountPaise} />
        <div className="no-scrollbar mb-3 flex gap-2 overflow-x-auto">{['cash', 'upi', 'card', 'bank'].map(m => <Chip key={m} on={mode === m} onClick={() => setMode(m)}>{t(m[0].toUpperCase() + m.slice(1))}</Chip>)}</div>
        <Btn busy={a.busy} className="w-full" onClick={async () => { const v = toPaise(amt); if (!v) return toast(t('Enter a valid amount'), true); const r = await a.run(() => post(`/bills/${id}/payments`, { amountPaise: v, mode }), t('Payment saved')); if (r) { setPay(false); d.reload() } }}>{t('Save payment')}</Btn></Sheet>
      <Confirm open={cancel} title="Cancel this bill?" text="Stock goes back and money received is recorded as a refund. The bill stays in your history." ok="Cancel bill" danger onClose={() => setCancel(false)}
        children={<input value={why} onChange={e => setWhy(e.target.value)} placeholder={t('Reason for cancelling')} className="mb-4 h-12 w-full rounded-xl border-slate-300" />} onOk={async () => { if (why.trim().length < 3) return toast(t('Write a reason'), true); const r = await a.run(() => post(`/bills/${id}/cancel`, { reason: why }), t('Bill cancelled')); if (r) { setCancel(false); d.reload(); nav(`/bills/${id}`, { replace: true }) } }} />
    </Page>)
}
