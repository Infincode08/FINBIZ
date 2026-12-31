import { useEffect, useRef, useState } from 'react'
import { put, useApi } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { Btn, Card, Empty, Field, Page, Section, Select, Spinner, Switch, useAction } from '../ui'

export default function Settings() {
  const { t } = useI18n()
  const { can, refresh, readOnly } = useAuth()
  const d = useApi(can('manage_settings') ? '/shop' : null)
  const a = useAction()
  const [f, setF] = useState<Record<string, any>>({})
  const loaded = useRef(false)
  useEffect(() => {
    if (d.data && !loaded.current) {
      loaded.current = true
      const s = d.data.shop
      setF({
        name: s.name,
        ownerName: s.owner_name ?? '',
        email: s.email ?? '',
        mobile: s.mobile ?? '',
        whatsapp: s.whatsapp ?? '',
        address: s.address ?? '',
        city: s.city ?? '',
        businessType: s.business_type ?? '',
        gstMode: s.gst_mode,
        gstin: s.gstin ?? '',
        pricesIncludeGst: !!s.prices_include_gst,
        billPrefix: s.bill_prefix ?? '',
        billFooter: s.bill_footer ?? '',
        invoiceTerms: s.invoice_terms ?? '',
        invoiceSize: s.invoice_size ?? '80mm',
        allowNegativeStock: !!s.allow_negative_stock,
      })
    }
  }, [d.data])
  if (!can('manage_settings'))
    return (
      <Page title={t('Shop settings')} back="/more">
        <Empty icon="lock" text="Only the owner can change shop settings." />
      </Page>
    )
  if (!d.data)
    return (
      <Page title={t('Shop settings')} back="/more">
        <Spinner />
      </Page>
    )
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF({ ...f, [k]: e.target.type === 'checkbox' ? (e.target as HTMLInputElement).checked : e.target.value })
  const two = 'grid grid-cols-2 gap-x-3'
  return (
    <Page
      title={t('Shop settings')}
      back="/more"
      nav={false}
      foot={
        !readOnly && (
          <Btn type="submit" form="shop" busy={a.busy} className="w-full">
            {t('Save settings')}
          </Btn>
        )
      }
    >
      <form
        id="shop"
        onSubmit={e => {
          e.preventDefault()
          a.run(() => put('/shop', f), t('Saved')).then(r => r && refresh())
        }}
      >
        <fieldset disabled={readOnly}>
          <Section title="Shop details">
            <Card>
              <Field label="Shop name" value={f.name ?? ''} onChange={set('name')} error={a.fields.name} />
              <div className={two}>
                <Field label="Owner name" value={f.ownerName ?? ''} onChange={set('ownerName')} />
                <Field label="Business type" value={f.businessType ?? ''} onChange={set('businessType')} />
              </div>
              <div className={two}>
                <Field
                  label="Mobile"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={f.mobile ?? ''}
                  onChange={set('mobile')}
                  error={a.fields.mobile}
                />
                <Field
                  label="WhatsApp"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={f.whatsapp ?? ''}
                  onChange={set('whatsapp')}
                  error={a.fields.whatsapp}
                />
              </div>
              <Field label="Address" value={f.address ?? ''} onChange={set('address')} />
              <div className="-mb-4">
                <Field label="City" value={f.city ?? ''} onChange={set('city')} />
              </div>
            </Card>
          </Section>
          <Section title="GST">
            <Card>
              <div className={f.gstMode === 'none' ? '-mb-4' : ''}>
                <Select label="GST registration" value={f.gstMode ?? 'none'} onChange={set('gstMode')}>
                  <option value="none">{t('Not registered (no GST on bills)')}</option>
                  <option value="regular">{t('Regular')}</option>
                  <option value="composition">{t('Composition')}</option>
                </Select>
              </div>
              {f.gstMode !== 'none' && (
                <>
                  <Field
                    label="GSTIN"
                    value={f.gstin ?? ''}
                    onChange={e => setF({ ...f, gstin: e.target.value.toUpperCase() })}
                    maxLength={15}
                    error={a.fields.gstin}
                  />
                  <Switch label="My selling prices already include GST" checked={!!f.pricesIncludeGst} onChange={set('pricesIncludeGst')} />
                </>
              )}
            </Card>
          </Section>
          <Section title="Bills">
            <Card>
              <div className={two}>
                <Field label="Bill number prefix" value={f.billPrefix ?? ''} onChange={set('billPrefix')} error={a.fields.billPrefix} />
                <Select label="Paper size" value={f.invoiceSize ?? '80mm'} onChange={set('invoiceSize')}>
                  <option value="58mm">58 mm</option>
                  <option value="80mm">80 mm</option>
                  <option value="a4">A4</option>
                </Select>
              </div>
              <Field label="Footer line on bills" value={f.billFooter ?? ''} onChange={set('billFooter')} />
              <Field label="Terms on bills" value={f.invoiceTerms ?? ''} onChange={set('invoiceTerms')} />
              <Switch label="Allow selling when stock is zero" checked={!!f.allowNegativeStock} onChange={set('allowNegativeStock')} />
            </Card>
          </Section>
        </fieldset>
        {a.err && !Object.keys(a.fields).length && (
          <p role="alert" className="mb-3 text-[15px] font-medium text-red-700">
            {t(a.err.message)}
          </p>
        )}
      </form>
    </Page>
  )
}
