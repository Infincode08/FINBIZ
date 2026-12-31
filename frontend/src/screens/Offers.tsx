import { useState } from 'react'
import { post, useApi } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { useKept } from '../lib/kept'
import { rs, toPaise } from '../lib/money'
import {
  Btn,
  Card,
  Chip,
  ChipRow,
  Empty,
  ExportLink,
  Failed,
  Field,
  HeadBtn,
  IconBtn,
  Page,
  Pill,
  Row,
  Select,
  Sheet,
  Search,
  Spinner,
  useAction,
} from '../ui'

export default function Offers() {
  const { t } = useI18n()
  const { can, readOnly } = useAuth()
  const d = useApi('/offers')
  const [add, setAdd] = useState(false)
  const a = useAction()
  const edit = can('manage_offers') && !readOnly
  const tone = (s: string) => (s === 'active' ? 'green' : s === 'scheduled' ? 'violet' : s === 'inactive' ? 'slate' : 'red') as 'green'
  return (
    <Page
      title={t('Offers & coupons')}
      back="/more"
      right={edit ? <HeadBtn icon="add" label="New offer" onClick={() => setAdd(true)} /> : null}
    >
      {d.loading && !d.data && <Spinner />}
      {d.error && <Failed e={d.error} retry={d.reload} />}
      {d.data?.suggestion && (
        <Card className="mb-4 bg-amber-50">
          <p className="text-[15px]">
            {t('{n} {cat} products have not sold in 45 days. A discount could move them.', {
              n: d.data.suggestion.items,
              cat: d.data.suggestion.category ?? '',
            })}
          </p>
        </Card>
      )}
      {d.data?.offers.length > 0 && <ExportLink m="offers" />}
      {d.data && (
        <Card className="py-0">
          {d.data.offers.length === 0 ? (
            <Empty icon="sell" text="No offers yet. Create a coupon to bring customers back." />
          ) : (
            d.data.offers.map((o: any) => (
              <Row
                key={o.id}
                left={o.name}
                sub={`${o.code ? o.code + ', ' : ''}${o.type === 'pct' ? o.value + '% off' : o.type === 'flat' ? rs(Math.round(Number(o.value) * 100)) + ' off' : `Buy ${o.buy_qty} get ${o.get_qty}`}${o.applies_to === 'items' ? `, ${t('{n} products', { n: o.item_ids?.length ?? 0 })}` : ''}, ${o.used} ${t('used')}`}
                right={
                  <div className="flex items-center gap-2">
                    <Pill tone={tone(o.state)}>
                      <span className="capitalize">{t(o.state)}</span>
                    </Pill>
                    {edit && o.state !== 'expired' && (
                      <IconBtn
                        icon="power_settings_new"
                        label="Turn on or off"
                        className="-mr-2 text-slate-600"
                        onClick={() => a.run(() => post(`/offers/${o.id}/toggle`)).then(d.reload)}
                      />
                    )}
                  </div>
                }
              />
            ))
          )}
        </Card>
      )}
      <NewOffer
        open={add}
        onClose={() => setAdd(false)}
        done={() => {
          setAdd(false)
          d.reload()
        }}
      />
    </Page>
  )
}
function NewOffer({ open, onClose, done }: { open: boolean; onClose: () => void; done: () => void }) {
  const { t } = useI18n()
  const a = useAction()
  const [{ only, picked, ...f }, setAll, clear] = useKept('offer', {
    name: '',
    code: '',
    type: 'pct',
    value: '',
    minBill: '',
    buyQty: '',
    getQty: '',
    limitPerCustomer: '',
    endsAt: '',
    only: false,
    picked: [] as { id: number; name: string }[],
  })
  const setF = (x: typeof f) => setAll(v => ({ ...v, ...x })),
    setOnly = (only: boolean) => setAll(v => ({ ...v, only }))
  const setPicked = (fn: (p: { id: number; name: string }[]) => { id: number; name: string }[]) =>
    setAll(v => ({ ...v, picked: fn(v.picked) }))
  const [q, setQ] = useState('')
  const found = useApi(only ? `/items?limit=30${q ? `&q=${encodeURIComponent(q)}` : ''}` : null)
  const toggle = (it: { id: number; name: string }) =>
    setPicked(p => (p.some(x => x.id === it.id) ? p.filter(x => x.id !== it.id) : [...p, { id: it.id, name: it.name }]))
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value })
  const save = async () => {
    const body: any = {
      name: f.name,
      code: f.code || undefined,
      type: f.type,
      minBillPaise: toPaise(f.minBill || '0') ?? 0,
      limitPerCustomer: f.limitPerCustomer ? Number(f.limitPerCustomer) : undefined,
      endsAt: f.endsAt ? new Date(f.endsAt + 'T23:59:59').toISOString() : undefined,
      appliesTo: only ? 'items' : 'all',
      itemIds: only ? picked.map(x => x.id) : undefined,
    }
    if (f.type === 'pct') body.value = Number(f.value)
    else if (f.type === 'flat') body.value = Number(f.value) /* the server keeps a flat offer in rupees */
    else {
      body.buyQty = Number(f.buyQty)
      body.getQty = Number(f.getQty)
    }
    const r = await a.run(() => post('/offers', body), t('Offer created'))
    if (r) {
      clear()
      done()
    }
  }
  return (
    <Sheet open={open} title="New offer" onClose={onClose}>
      <Field label="Offer name" value={f.name} onChange={set('name')} error={a.fields.name} />
      <Field
        label="Coupon code (optional)"
        value={f.code}
        onChange={e => setF({ ...f, code: e.target.value.toUpperCase() })}
        error={a.fields.code}
      />
      <Select label="Type" value={f.type} onChange={set('type')}>
        <option value="pct">{t('Percent off')}</option>
        <option value="flat">{t('Flat amount off')}</option>
        <option value="bxgy">{t('Buy X get Y free')}</option>
      </Select>
      {f.type === 'bxgy' ? (
        <div className="grid grid-cols-2 gap-x-3">
          <Field label="Buy" inputMode="numeric" value={f.buyQty} onChange={set('buyQty')} error={a.fields.buyQty} />
          <Field label="Get free" inputMode="numeric" value={f.getQty} onChange={set('getQty')} />
        </div>
      ) : (
        <Field
          label={f.type === 'pct' ? 'Percent (1-100)' : 'Amount (₹)'}
          inputMode="decimal"
          value={f.value}
          onChange={set('value')}
          error={a.fields.value}
        />
      )}
      <p className="mb-2 text-[15px] font-medium">{t('Applies to')}</p>
      <ChipRow className="mb-3">
        <Chip on={!only} onClick={() => setOnly(false)}>
          {t('All products')}
        </Chip>
        <Chip on={only} onClick={() => setOnly(true)}>
          {t('Chosen products')}
        </Chip>
      </ChipRow>
      {only && (
        <div className="mb-4">
          {picked.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-2">
              {picked.map(x => (
                <Chip key={x.id} on onClick={() => toggle(x)}>
                  {x.name} ✕
                </Chip>
              ))}
            </div>
          )}
          <Search value={q} onChange={setQ} placeholder="Search products" />
          <div className="mt-2 max-h-56 overflow-y-auto rounded-lg border border-slate-200">
            {(found.data?.items ?? []).map((it: any) => {
              const on = picked.some(x => x.id === it.id)
              return (
                <label key={it.id} className="flex min-h-12 items-center gap-3 border-b border-slate-200 px-3 last:border-0">
                  <input type="checkbox" className="h-5 w-5 accent-brand" checked={on} onChange={() => toggle(it)} />
                  <span className="min-w-0 flex-1 truncate">{it.name}</span>
                  <span className="tnum text-sm text-slate-500">{rs(it.price_paise)}</span>
                </label>
              )
            })}
          </div>
          {a.fields.itemIds && (
            <p role="alert" className="mt-1 text-[13px] font-medium text-red-700">
              {t(a.fields.itemIds)}
            </p>
          )}
        </div>
      )}
      <div className="grid grid-cols-2 gap-x-3">
        <Field label="Minimum bill (₹)" inputMode="decimal" value={f.minBill} onChange={set('minBill')} />
        <Field label="Uses per customer" inputMode="numeric" value={f.limitPerCustomer} onChange={set('limitPerCustomer')} />
      </div>
      <Field label="Valid until" type="date" value={f.endsAt} onChange={set('endsAt')} error={a.fields.endsAt} />
      {a.err && !Object.keys(a.fields).length && (
        <p role="alert" className="mb-3 text-[15px] font-medium text-red-700">
          {t(a.err.message)}
        </p>
      )}
      <Btn busy={a.busy} className="w-full" onClick={save}>
        {t('Create offer')}
      </Btn>
    </Sheet>
  )
}
