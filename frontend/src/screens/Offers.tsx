import { useState } from 'react'
import { post, useApi } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { rs, toPaise } from '../lib/money'
import { Btn, Card, Empty, Failed, Field, Icon, Page, Pill, Row, Select, Sheet, Spinner, useAction } from '../ui'

export default function Offers() {
  const { t } = useI18n(); const { can, readOnly } = useAuth()
  const d = useApi('/offers'); const [add, setAdd] = useState(false); const a = useAction()
  const edit = can('manage_offers') && !readOnly
  const tone = (s: string) => (s === 'active' ? 'green' : s === 'scheduled' ? 'violet' : s === 'inactive' ? 'slate' : 'red') as 'green'
  return (
    <Page title={t('Offers & coupons')} back="/more" right={edit ? <button aria-label={t('New offer')} onClick={() => setAdd(true)} className="flex h-10 w-10 items-center justify-center"><Icon n="add" /></button> : null}>
      {d.loading && !d.data && <Spinner />}{d.error && <Failed e={d.error} retry={d.reload} />}
      {d.data?.suggestion && <Card className="mb-3 bg-amber-50"><p className="text-sm">{t('{n} {cat} products have not sold in 45 days. A discount could move them.', { n: d.data.suggestion.items, cat: d.data.suggestion.category ?? '' })}</p></Card>}
      {d.data && <Card className="py-1">{d.data.offers.length === 0 ? <Empty icon="sell" text="No offers yet. Create a coupon to bring customers back." /> : d.data.offers.map((o: any) => <Row key={o.id} left={o.name} sub={`${o.code ? o.code + ' · ' : ''}${o.type === 'pct' ? o.value + '% off' : o.type === 'flat' ? rs(o.value) + ' off' : `Buy ${o.buy_qty} get ${o.get_qty}`} · ${o.used} ${t('used')}`}
        right={<div className="flex items-center gap-2"><Pill tone={tone(o.state)}>{t(o.state)}</Pill>{edit && o.state !== 'expired' && <button aria-label={t('Turn on or off')} onClick={() => a.run(() => post(`/offers/${o.id}/toggle`)).then(d.reload)} className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100"><Icon n="power_settings_new" className="text-[20px]" /></button>}</div>} />)}</Card>}
      <NewOffer open={add} onClose={() => setAdd(false)} done={() => { setAdd(false); d.reload() }} />
    </Page>)
}
function NewOffer({ open, onClose, done }: { open: boolean; onClose: () => void; done: () => void }) {
  const { t } = useI18n(); const a = useAction()
  const [f, setF] = useState({ name: '', code: '', type: 'pct', value: '', minBill: '', buyQty: '', getQty: '', limitPerCustomer: '', endsAt: '' })
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value })
  const save = async () => {
    const body: any = { name: f.name, code: f.code || undefined, type: f.type, minBillPaise: toPaise(f.minBill || '0') ?? 0, limitPerCustomer: f.limitPerCustomer ? Number(f.limitPerCustomer) : undefined, endsAt: f.endsAt ? new Date(f.endsAt + 'T23:59:59').toISOString() : undefined }
    if (f.type === 'pct') body.value = Number(f.value); else if (f.type === 'flat') body.value = toPaise(f.value) ?? 0; else { body.buyQty = Number(f.buyQty); body.getQty = Number(f.getQty) }
    const r = await a.run(() => post('/offers', body), t('Offer created')); if (r) done()
  }
  return <Sheet open={open} title="New offer" onClose={onClose}>
    <Field label="Offer name" value={f.name} onChange={set('name')} error={a.fields.name} /><Field label="Coupon code (optional)" value={f.code} onChange={e => setF({ ...f, code: e.target.value.toUpperCase() })} error={a.fields.code} />
    <Select label="Type" value={f.type} onChange={set('type')}><option value="pct">{t('Percent off')}</option><option value="flat">{t('Flat amount off')}</option><option value="bxgy">{t('Buy X get Y free')}</option></Select>
    {f.type === 'bxgy' ? <div className="grid grid-cols-2 gap-x-3"><Field label="Buy" inputMode="numeric" value={f.buyQty} onChange={set('buyQty')} error={a.fields.buyQty} /><Field label="Get free" inputMode="numeric" value={f.getQty} onChange={set('getQty')} /></div> : <Field label={f.type === 'pct' ? 'Percent (1-100)' : 'Amount (₹)'} inputMode="decimal" value={f.value} onChange={set('value')} error={a.fields.value} />}
    <div className="grid grid-cols-2 gap-x-3"><Field label="Minimum bill (₹)" inputMode="decimal" value={f.minBill} onChange={set('minBill')} /><Field label="Uses per customer" inputMode="numeric" value={f.limitPerCustomer} onChange={set('limitPerCustomer')} /></div>
    <Field label="Valid until" type="date" value={f.endsAt} onChange={set('endsAt')} error={a.fields.endsAt} />
    {a.err && !Object.keys(a.fields).length && <p role="alert" className="mb-3 text-sm font-medium text-red-600">{t(a.err.message)}</p>}
    <Btn busy={a.busy} className="w-full" onClick={save}>{t('Create offer')}</Btn></Sheet>
}
