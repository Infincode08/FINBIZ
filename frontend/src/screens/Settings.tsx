import { useEffect, useRef, useState } from 'react'
import { put, useApi } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { Btn, Empty, Field, Page, Select, Spinner, useAction } from '../ui'

export default function Settings() {
  const { t } = useI18n(); const { can, refresh, readOnly } = useAuth()
  const d = useApi(can('manage_settings') ? '/shop' : null); const a = useAction()
  const [f, setF] = useState<Record<string, any>>({}); const loaded = useRef(false)
  useEffect(() => { if (d.data && !loaded.current) { loaded.current = true; const s = d.data.shop; setF({ name: s.name, ownerName: s.owner_name ?? '', email: s.email ?? '', mobile: s.mobile ?? '', whatsapp: s.whatsapp ?? '', address: s.address ?? '', city: s.city ?? '', businessType: s.business_type ?? '', gstMode: s.gst_mode, gstin: s.gstin ?? '', pricesIncludeGst: !!s.prices_include_gst, billPrefix: s.bill_prefix ?? '', billFooter: s.bill_footer ?? '', invoiceTerms: s.invoice_terms ?? '', invoiceSize: s.invoice_size ?? '80mm', allowNegativeStock: !!s.allow_negative_stock }) } }, [d.data])
  if (!can('manage_settings')) return <Page title={t('Shop settings')} back="/more"><Empty icon="lock" text="Only the owner can change shop settings." /></Page>
  if (!d.data) return <Page title={t('Shop settings')} back="/more"><Spinner /></Page>
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.type === 'checkbox' ? (e.target as HTMLInputElement).checked : e.target.value })
  return (
    <Page title={t('Shop settings')} back="/more" nav={false}>
      <form onSubmit={e => { e.preventDefault(); a.run(() => put('/shop', f), t('Saved')).then(r => r && refresh()) }}><fieldset disabled={readOnly}>
        <Field label="Shop name" value={f.name ?? ''} onChange={set('name')} error={a.fields.name} /><Field label="Owner name" value={f.ownerName ?? ''} onChange={set('ownerName')} />
        <div className="grid grid-cols-2 gap-x-3"><Field label="Mobile" type="tel" inputMode="numeric" maxLength={10} value={f.mobile ?? ''} onChange={set('mobile')} error={a.fields.mobile} /><Field label="WhatsApp" type="tel" inputMode="numeric" maxLength={10} value={f.whatsapp ?? ''} onChange={set('whatsapp')} error={a.fields.whatsapp} /></div>
        <Field label="Address" value={f.address ?? ''} onChange={set('address')} /><div className="grid grid-cols-2 gap-x-3"><Field label="City" value={f.city ?? ''} onChange={set('city')} /><Field label="Business type" value={f.businessType ?? ''} onChange={set('businessType')} /></div>
        <h2 className="mb-2 mt-4 font-semibold">GST</h2>
        <Select label="GST registration" value={f.gstMode ?? 'none'} onChange={set('gstMode')}><option value="none">{t('Not registered (no GST on bills)')}</option><option value="regular">{t('Regular')}</option><option value="composition">{t('Composition')}</option></Select>
        {f.gstMode !== 'none' && <><Field label="GSTIN" value={f.gstin ?? ''} onChange={e => setF({ ...f, gstin: e.target.value.toUpperCase() })} maxLength={15} error={a.fields.gstin} /><label className="mb-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={!!f.pricesIncludeGst} onChange={set('pricesIncludeGst')} className="h-5 w-5 rounded text-brand" />{t('My selling prices already include GST')}</label></>}
        <h2 className="mb-2 mt-4 font-semibold">{t('Bills')}</h2>
        <div className="grid grid-cols-2 gap-x-3"><Field label="Bill number prefix" value={f.billPrefix ?? ''} onChange={set('billPrefix')} error={a.fields.billPrefix} /><Select label="Paper size" value={f.invoiceSize ?? '80mm'} onChange={set('invoiceSize')}><option value="58mm">58 mm</option><option value="80mm">80 mm</option><option value="a4">A4</option></Select></div>
        <Field label="Footer line on bills" value={f.billFooter ?? ''} onChange={set('billFooter')} /><Field label="Terms on bills" value={f.invoiceTerms ?? ''} onChange={set('invoiceTerms')} />
        <label className="mb-4 flex items-center gap-2 text-sm"><input type="checkbox" checked={!!f.allowNegativeStock} onChange={set('allowNegativeStock')} className="h-5 w-5 rounded text-brand" />{t('Allow selling when stock is zero')}</label>
        </fieldset>
        {a.err && !Object.keys(a.fields).length && <p role="alert" className="mb-3 text-sm font-medium text-red-600">{t(a.err.message)}</p>}
        {!readOnly && <Btn type="submit" busy={a.busy} className="w-full">{t('Save settings')}</Btn>}
      </form>
    </Page>)
}
