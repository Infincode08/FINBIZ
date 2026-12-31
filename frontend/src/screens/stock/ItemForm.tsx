// Adding or changing one product, and correcting its stock.
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { netPrice } from '../../../../backend/src/bill'
import { del, get, post, put, useApi } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { useI18n } from '../../lib/i18n'
import { useKept } from '../../lib/kept'
import { fromPaise, rs, toPaise } from '../../lib/money'
import { Btn, Card, Confirm, errMsg, Field, GstOff, Icon, Page, Section, Select, Sheet, Spinner, Sum, toast, useAction } from '../../ui'
import { LabelActions } from './Labels'

const GST = [0, 3, 5, 12, 18, 28, 40]
export function ItemForm() {
  const { t } = useI18n()
  const { id } = useParams()
  const nav = useNavigate()
  const { can, readOnly, me } = useAuth()
  const isNew = !id
  const cur = useApi(isNew ? null : `/items/${id}`)
  const sup = useApi('/suppliers')
  const [f, setF, clear] = useKept<Record<string, string>>(isNew ? 'item' : null, { gstRate: '0', lowStockAt: '5', initialStock: '0' })
  const loaded = useRef(false)
  useEffect(() => {
    if (cur.data && !loaded.current) {
      loaded.current = true
      const i = cur.data.item
      setF({
        name: i.name,
        sku: i.sku ?? '',
        barcode: i.barcode ?? '',
        category: i.category ?? '',
        brand: i.brand ?? '',
        hsn: i.hsn ?? '',
        size: i.size ?? '',
        color: i.color ?? '',
        gstRate: String(i.gst_rate),
        cost: fromPaise(i.cost_paise ?? 0),
        mrp: fromPaise(i.mrp_paise),
        price: fromPaise(i.price_paise),
        lowStockAt: String(i.low_stock_at),
        supplierId: i.supplier_id ? String(i.supplier_id) : '',
      })
    }
  }, [cur.data])
  const a = useAction()
  const [qr, setQr] = useState<any>(null),
    [adj, setAdj] = useState(false),
    [rm, setRm] = useState(false)
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value })
  const editable = can('edit_stock') && !readOnly
  const save = async () => {
    const price = toPaise(f.price ?? '')
    if (price === null) return toast(t('Enter a valid selling price'), true)
    const body: any = {
      name: f.name,
      sku: f.sku || undefined,
      barcode: f.barcode || undefined,
      category: f.category || undefined,
      brand: f.brand || undefined,
      hsn: f.hsn || undefined,
      size: f.size || undefined,
      color: f.color || undefined,
      gstRate: Number(f.gstRate),
      pricePaise: price,
      mrpPaise: toPaise(f.mrp || '0') ?? 0,
      costPaise: toPaise(f.cost || '0') ?? 0,
      lowStockAt: Number(f.lowStockAt || 0),
      supplierId: f.supplierId ? Number(f.supplierId) : null,
    }
    if (isNew) body.initialStock = Number(f.initialStock || 0)
    const r = await a.run(() => (isNew ? post('/items', body) : put(`/items/${id}`, body)), t('Saved'))
    if (r) {
      if (isNew) clear()
      nav('/stock', { replace: true })
    }
  }
  if (!isNew && cur.loading && !cur.data)
    return (
      <Page title={t('Product')} back="/stock" nav={false}>
        <Spinner />
      </Page>
    )
  const price = toPaise(f.price ?? ''),
    cost = toPaise(f.cost || '0') ?? 0
  // GST inside the price is the government's, so profit is counted without it
  const net = netPrice(price ?? 0, Number(f.gstRate || 0), me?.shop.gst_mode === 'regular' && me.shop.prices_include_gst),
    margin = net ? Math.round(((net - cost) * 1000) / net) / 10 : null
  const i = cur.data?.item
  const two = 'grid grid-cols-2 gap-x-3'
  return (
    <Page
      hero={!isNew}
      title={isNew ? t('Add product') : f.name || t('Product')}
      back="/stock"
      nav={false}
      foot={
        editable && (
          <Btn type="submit" form="item" busy={a.busy} className="w-full">
            {t('Save product')}
          </Btn>
        )
      }
    >
      {!isNew && i && (
        <Card className="mb-6 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm text-slate-500">{t('In stock')}</p>
            <p className={`tnum text-2xl font-semibold leading-tight ${i.stock <= i.low_stock_at ? 'text-red-700' : ''}`}>{i.stock}</p>
          </div>
          {editable && (
            <div className="flex gap-2">
              <Btn
                variant="ghost"
                onClick={async () => {
                  try {
                    setQr(await get(`/qr/items/${id}`))
                  } catch (e) {
                    toast(errMsg(e), true)
                  }
                }}
              >
                <Icon n="qr_code_2" />
                {t('QR label')}
              </Btn>
              <Btn variant="soft" onClick={() => setAdj(true)}>
                {t('Adjust stock')}
              </Btn>
            </div>
          )}
        </Card>
      )}
      <form
        id="item"
        onSubmit={e => {
          e.preventDefault()
          save()
        }}
      >
        <fieldset disabled={!editable}>
          <Section title="Product">
            <Card>
              <Field label="Product name" value={f.name ?? ''} onChange={set('name')} error={a.fields.name} />
              <div className={two}>
                <Field label="Category" value={f.category ?? ''} onChange={set('category')} />
                <Field label="Brand" value={f.brand ?? ''} onChange={set('brand')} />
              </div>
              <div className={`${two} -mb-4`}>
                <Field label="Size" value={f.size ?? ''} onChange={set('size')} />
                <Field label="Colour" value={f.color ?? ''} onChange={set('color')} />
              </div>
            </Card>
          </Section>
          <Section title="Price and GST">
            <Card>
              <div className={two}>
                <Field
                  label="Selling price (₹)"
                  inputMode="decimal"
                  value={f.price ?? ''}
                  onChange={set('price')}
                  error={a.fields.pricePaise}
                />
                {can('see_profit') && <Field label="Cost price (₹)" inputMode="decimal" value={f.cost ?? ''} onChange={set('cost')} />}
              </div>
              {can('see_profit') && margin !== null && price && (
                <p className={`-mt-1 mb-4 text-[15px] font-medium ${net - cost >= 0 ? 'text-green-800' : 'text-red-700'}`}>
                  {t('Profit')} {rs(net - cost)}, {margin}% {t('margin')}
                  {net !== price && `, ${t('without GST')}`}
                </p>
              )}
              <div className={two}>
                <Field label="MRP (₹)" inputMode="decimal" value={f.mrp ?? ''} onChange={set('mrp')} />
                <Select label="GST rate" value={f.gstRate} onChange={set('gstRate')}>
                  {GST.map(g => (
                    <option key={g} value={g}>
                      {g}%
                    </option>
                  ))}
                </Select>
              </div>
              {f.gstRate !== '0' && <GstOff className="-mt-1 mb-4" />}
              <div className="-mb-4">
                <Field label="HSN code" inputMode="numeric" value={f.hsn ?? ''} onChange={set('hsn')} error={a.fields.hsn} />
              </div>
            </Card>
          </Section>
          <Section title="Stock and supplier">
            <Card>
              <div className={two}>
                {isNew && <Field label="Opening stock" inputMode="numeric" value={f.initialStock ?? ''} onChange={set('initialStock')} />}
                <Field label="Low stock alert at" inputMode="numeric" value={f.lowStockAt ?? ''} onChange={set('lowStockAt')} />
              </div>
              {!isNew && i?.branches && (
                <div className="mb-3">
                  {i.branches.map((b: any) => (
                    <Sum key={b.id ?? 0} l={b.name} v={String(b.qty)} />
                  ))}
                </div>
              )}
              <div className="-mb-4">
                <Select label="Supplier" value={f.supplierId ?? ''} onChange={set('supplierId')}>
                  <option value="">{t('None')}</option>
                  {sup.data?.suppliers?.map((s: any) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              </div>
            </Card>
          </Section>
          <Section title="Codes">
            <Card>
              <div className={`${two} -mb-4`}>
                <Field label="SKU" value={f.sku ?? ''} onChange={set('sku')} error={a.fields.sku} />
                <Field label="Barcode" value={f.barcode ?? ''} onChange={set('barcode')} />
              </div>
            </Card>
          </Section>
        </fieldset>
        {a.err && !Object.keys(a.fields).length && (
          <p role="alert" className="mb-3 text-[15px] font-medium text-red-700">
            {t(a.err.message)}
          </p>
        )}
      </form>
      {!isNew && i && editable && (
        <button onClick={() => setRm(true)} className="h-11 text-[15px] font-semibold text-red-700">
          {t('Delete this product')}
        </button>
      )}
      <AdjustSheet
        open={adj}
        id={id}
        onClose={() => setAdj(false)}
        done={() => {
          setAdj(false)
          cur.reload()
        }}
      />
      <Sheet open={!!qr} title="Product QR label" onClose={() => setQr(null)}>
        {qr && (
          <>
            <div className="mx-auto w-56 rounded-lg border border-slate-300 p-3" dangerouslySetInnerHTML={{ __html: qr.svg }} />
            <p className="mt-2 text-center font-medium">{qr.name}</p>
            <p className="mb-3 text-center text-sm text-slate-500">
              {rs(qr.pricePaise)}
              {qr.sku ? `, ${qr.sku}` : ''}
            </p>
            <LabelActions count={1} load={async () => [qr]} />
          </>
        )}
      </Sheet>
      <Confirm
        open={rm}
        title="Delete this product?"
        text="It disappears from the shop, but old bills keep it. Stock left will be forgotten."
        ok="Delete"
        danger
        onClose={() => setRm(false)}
        onOk={async () => {
          try {
            await del(`/items/${id}?confirm=with-stock`)
            toast(t('Deleted'))
            setRm(false)
            nav('/stock', { replace: true })
          } catch (e) {
            toast(errMsg(e), true)
          }
        }}
      />
    </Page>
  )
}

function AdjustSheet({ open, id, onClose, done }: { open: boolean; id?: string; onClose: () => void; done: () => void }) {
  const { t } = useI18n()
  const [n, setN] = useState(''),
    [note, setNote] = useState(''),
    [kind, setKind] = useState('adjust')
  const a = useAction()
  return (
    <Sheet open={open} title="Adjust stock" onClose={onClose}>
      <Select label="Why is the stock changing?" value={kind} onChange={e => setKind(e.target.value)}>
        {(
          [
            ['adjust', 'Correction'],
            ['count', 'Counted the stock'],
            ['damage', 'Damaged or expired'],
            ['theft', 'Stolen or missing'],
            ['own_use', 'Used by the shop or family'],
            ['added', 'Added without a purchase'],
          ] as const
        ).map(([k, l]) => (
          <option key={k} value={k}>
            {t(l)}
          </option>
        ))}
      </Select>
      <Field
        label="Change (use − to reduce)"
        inputMode="numeric"
        value={n}
        onChange={e => setN(e.target.value)}
        hint="Example: 10 adds ten, -3 removes three"
        error={a.fields.change}
      />
      <Field label="Note" value={note} onChange={e => setNote(e.target.value)} error={a.fields.note} />
      <Btn
        busy={a.busy}
        className="w-full"
        onClick={async () => {
          const c = Number(n.replace('−', '-'))
          if (!Number.isInteger(c) || !c) return toast(t('Enter a whole number'), true)
          const r = await a.run(
            () => post(`/items/${id}/adjust`, { change: c, note: note.trim() || t('Stock change'), kind }),
            t('Stock updated'),
          )
          if (r) {
            setN('')
            setNote('')
            done()
          }
        }}
      >
        {t('Save')}
      </Btn>
    </Sheet>
  )
}
