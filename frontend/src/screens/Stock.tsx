import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { del, get, post, put, useApi } from '../lib/api'
import { netPrice } from '../../../backend/src/bill'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { useKept } from '../lib/kept'
import { fromPaise, rs, toPaise } from '../lib/money'
import { escposLabels, labelsPdf, type Label } from '../lib/labels'
import { isNative, listen, printBytes, saveFile, savedPrinter, scanCode } from '../lib/native'
import {
  Btn,
  Card,
  Confirm,
  Empty,
  errMsg,
  ExportLink,
  Face,
  Failed,
  Field,
  GstOff,
  HeadBtn,
  Icon,
  IconBtn,
  Page,
  Pill,
  Row,
  Search,
  Section,
  Select,
  Sheet,
  Spinner,
  Sum,
  Tabs,
  toast,
  useAction,
} from '../ui'

export function Stock() {
  const { t, lang } = useI18n()
  const nav = useNavigate()
  const { can, readOnly } = useAuth()
  const [sp, setSp] = useSearchParams()
  const filter = sp.get('filter') ?? ''
  const [q, setQ] = useState('')
  const d = useApi(`/items?limit=200${q ? `&q=${encodeURIComponent(q)}` : ''}${filter ? `&filter=${filter}` : ''}`)
  const scan = async () => {
    try {
      const c = await scanCode()
      if (c) setQ(c.replace(/^INFQ1\|([A-Z0-9]+).*$/i, '$1'))
    } catch (e: any) {
      toast(e.message, true)
    }
  }
  const voice = async () => {
    try {
      const s = await listen(lang)
      if (s) setQ(s)
    } catch (e: any) {
      toast(e.message, true)
    }
  }
  const edit = can('edit_stock') && !readOnly,
    s = d.data?.summary
  return (
    <Page
      title={t('Stock')}
      right={
        edit ? (
          <div className="flex">
            {s?.count > 0 && <HeadBtn icon="qr_code_2" label="Print QR" onClick={() => nav('/stock/labels')} />}
            <HeadBtn icon="add" label="Add item" onClick={() => nav('/stock/new')} />
          </div>
        ) : null
      }
      tools={
        <div className="pt-3">
          <Search value={q} onChange={setQ} placeholder="Search name, SKU, barcode">
            <IconBtn icon="mic" label="Voice search" onClick={voice} className="text-slate-600" />
            {isNative && <IconBtn icon="qr_code_scanner" label="Scan" onClick={scan} className="text-brand" />}
          </Search>
          <Tabs
            value={filter}
            onChange={k => setSp(k ? { filter: k } : {})}
            items={[
              ['', 'All'],
              ['low', s ? `${t('Low')} (${s.low})` : 'Low'],
              ['out', s ? `${t('Out of stock')} (${s.out})` : 'Out of stock'],
              ['in', 'In stock'],
            ]}
          />
        </div>
      }
    >
      {d.loading && !d.data && <Spinner />}
      {d.error && <Failed e={d.error} retry={d.reload} />}
      {d.data && (
        <>
          <div className="mb-3 flex items-baseline justify-between text-[15px] text-slate-600">
            <span>
              {s.count} {t('products')}
            </span>
            {s.stock_value !== undefined && (
              <span>
                {t('Stock value at cost')} <b className="tnum font-semibold text-slate-900">{rs(s.stock_value)}</b>
              </span>
            )}
          </div>
          {s.count > 0 && <ExportLink m="inventory" />}
          <Card className="py-0">
            {d.data.items.length === 0 ? (
              <Empty
                icon="inventory_2"
                text="No products here yet."
                action={edit ? <Btn onClick={() => nav('/stock/new')}>{t('Add product')}</Btn> : undefined}
              />
            ) : (
              d.data.items.map((i: any) => (
                <Row
                  key={i.id}
                  face={<Face square name={i.name} />}
                  onClick={() => nav(`/stock/${i.id}`)}
                  left={i.name}
                  sub={[i.sku, i.category].filter(Boolean).join(', ') || undefined}
                  right={
                    <>
                      <div className="tnum font-semibold">{rs(i.price_paise)}</div>
                      {i.stock <= 0 ? (
                        <Pill tone="red">{t('Out of stock')}</Pill>
                      ) : i.stock <= i.low_stock_at ? (
                        <Pill tone="amber">
                          {i.stock} {t('left')}
                        </Pill>
                      ) : (
                        <Pill>
                          {i.stock} {t('in stock')}
                        </Pill>
                      )}
                    </>
                  }
                />
              ))
            )}
          </Card>
          {edit && (
            <div className="mt-4">
              {s.count > 0 && (
                <button onClick={() => nav('/stock/labels')} className="flex h-12 items-center gap-2 text-[15px] font-semibold text-brand">
                  <Icon n="qr_code_2" />
                  {t('Print QR labels')}
                </button>
              )}
              <button onClick={() => nav('/stock/import')} className="flex h-12 items-center gap-2 text-[15px] font-semibold text-brand">
                <Icon n="upload_file" />
                {t('Import products from CSV')}
              </button>
            </div>
          )}
        </>
      )}
    </Page>
  )
}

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

// ---- QR labels ----
/** Copies, then PDF or thermal printer. `load` fetches the labels only when a button is pressed. */
function LabelActions({ count, load }: { count: number; load: () => Promise<Label[]> }) {
  const { t } = useI18n()
  const nav = useNavigate()
  const a = useAction()
  const [n, setN] = useState('1')
  const go = async (out: (l: Label[]) => Promise<unknown>, ok?: string) => {
    const copies = Number(n)
    if (!Number.isInteger(copies) || copies < 1 || copies * count > 1000)
      return toast(t('Enter a number of copies. At most 1,000 labels at a time.'), true)
    await a.run(async () => out((await load()).flatMap(l => Array<Label>(copies).fill(l))), ok)
  }
  return (
    <>
      <Field label="Copies of each label" inputMode="numeric" value={n} onChange={e => setN(e.target.value)} />
      <Btn busy={a.busy} disabled={!count} className="w-full" onClick={() => go(async l => saveFile('qr-labels.pdf', await labelsPdf(l)))}>
        <Icon n="picture_as_pdf" />
        {t('Save as PDF')}
      </Btn>
      <p className="mt-2 text-[13px] text-slate-500">{t('A4 page with 24 stickers (70 × 37 mm). Print it at actual size.')}</p>
      {isNative && (
        <Btn
          variant="soft"
          busy={a.busy}
          disabled={!count}
          className="mt-3 w-full"
          onClick={() => (savedPrinter() ? go(l => printBytes(escposLabels(l)), t('Sent to printer')) : nav('/printer'))}
        >
          <Icon n="print" />
          {t(savedPrinter() ? 'Print on Bluetooth printer' : 'Set up printer')}
        </Btn>
      )}
    </>
  )
}

export function Labels() {
  const { t } = useI18n()
  const [q, setQ] = useState(''),
    [sel, setSel] = useState<number[]>([])
  const d = useApi(`/items?limit=200${q ? `&q=${encodeURIComponent(q)}` : ''}`)
  const shown: number[] = d.data?.items.map((i: any) => i.id) ?? [],
    all = shown.length > 0 && shown.every(i => sel.includes(i))
  return (
    <Page
      title={t('QR labels')}
      back="/stock"
      nav={false}
      tools={
        <div className="pb-3 pt-3">
          <Search value={q} onChange={setQ} placeholder="Search name, SKU, barcode" />
        </div>
      }
    >
      {d.loading && !d.data && <Spinner />}
      {d.error && <Failed e={d.error} retry={d.reload} />}
      {d.data &&
        (shown.length === 0 ? (
          <Empty icon="inventory_2" text="No products here yet." />
        ) : (
          <>
            <Card className="mb-4">
              <p className="mb-3 font-semibold">{t('{n} products chosen', { n: sel.length })}</p>
              <LabelActions count={sel.length} load={async () => (await post('/qr/labels', { itemIds: sel })).labels} />
            </Card>
            <Card className="py-0">
              <Tick
                label={t('Choose all shown')}
                on={all}
                set={v => setSel(s => (v ? [...new Set([...s, ...shown])].slice(0, 500) : s.filter(i => !shown.includes(i))))}
              />
              {d.data.items.map((i: any) => (
                <Tick
                  key={i.id}
                  label={i.name}
                  sub={rs(i.price_paise)}
                  on={sel.includes(i.id)}
                  set={v => setSel(s => (v ? [...s, i.id].slice(0, 500) : s.filter(x => x !== i.id)))}
                />
              ))}
            </Card>
            {d.data.total > shown.length && (
              <p className="mt-3 text-sm text-slate-600">
                {t('Showing the first 200 products. Search to find the others; your choices are kept.')}
              </p>
            )}
          </>
        ))}
    </Page>
  )
}
const Tick = ({ label, sub, on, set }: { label: string; sub?: string; on: boolean; set: (v: boolean) => void }) => (
  <label className="flex min-h-12 items-center gap-3 border-b border-slate-200 py-2 last:border-0">
    <input type="checkbox" checked={on} onChange={e => set(e.target.checked)} className="h-5 w-5 rounded border-slate-400 text-brand" />
    <span className="min-w-0 flex-1 truncate">{label}</span>
    {sub && <span className="tnum text-sm text-slate-500">{sub}</span>}
  </label>
)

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

// ---- CSV import: pick file → map columns → preview (nothing saved) → confirm ----
const FIELDS: [string, string][] = [
  ['name', 'Product name'],
  ['pricePaise', 'Selling price'],
  ['costPaise', 'Cost price'],
  ['mrpPaise', 'MRP'],
  ['initialStock', 'Opening stock'],
  ['sku', 'SKU'],
  ['barcode', 'Barcode'],
  ['category', 'Category'],
  ['brand', 'Brand'],
  ['size', 'Size'],
  ['color', 'Colour'],
  ['hsn', 'HSN'],
  ['gstRate', 'GST rate'],
  ['lowStockAt', 'Low stock alert'],
  ['supplierName', 'Supplier'],
]
const GUESS: Record<string, RegExp> = {
  name: /^(product\s*)?(name|item)/i,
  pricePaise: /(sell|sale|price|rate)/i,
  costPaise: /(cost|purchase)/i,
  mrpPaise: /mrp/i,
  initialStock: /(stock|qty|quantity)/i,
  sku: /sku/i,
  barcode: /(barcode|ean)/i,
  category: /categ/i,
  brand: /brand/i,
  size: /size/i,
  color: /colou?r/i,
  hsn: /hsn/i,
  gstRate: /gst|tax/i,
  lowStockAt: /low/i,
  supplierName: /supplier|vendor/i,
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = [],
    cur = '',
    q = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (q) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          cur += '"'
          i++
        } else q = false
      } else cur += c
    } else if (c === '"') q = true
    else if (c === ',') {
      row.push(cur)
      cur = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      row.push(cur)
      if (row.some(x => x.trim())) rows.push(row)
      row = []
      cur = ''
    } else cur += c
  }
  row.push(cur)
  if (row.some(x => x.trim())) rows.push(row)
  return rows
}
const MONEY = new Set(['pricePaise', 'costPaise', 'mrpPaise'])

export function ImportCsv() {
  const { t } = useI18n()
  const nav = useNavigate()
  const [rows, setRows] = useState<string[][]>([]),
    [map, setMap] = useState<Record<string, number>>({}),
    [dup, setDup] = useState<'skip' | 'update'>('skip'),
    [res, setRes] = useState<any>(null),
    [done, setDone] = useState<any>(null)
  const a = useAction()
  const onFile = async (f?: File) => {
    if (!f) return
    if (f.size > 5_000_000) return toast(t('File is too big (5 MB max)'), true)
    const r = parseCsv((await f.text()).replace(/^﻿/, ''))
    if (r.length < 2) return toast(t('The file has no data rows'), true)
    setRows(r)
    setRes(null)
    setDone(null)
    const m: Record<string, number> = {}
    r[0].forEach((h, i) => {
      for (const [k, re] of Object.entries(GUESS))
        if (m[k] === undefined && re.test(h.trim())) {
          m[k] = i
          break
        }
    })
    setMap(m)
  }
  const payload = () =>
    rows.slice(1).map(r => {
      const o: Record<string, unknown> = {}
      for (const [k, i] of Object.entries(map)) {
        const v = (r[i] ?? '').trim()
        if (v === '') continue
        if (MONEY.has(k)) {
          const p = toPaise(v.replace(/[₹\s]/g, ''))
          o[k] = p ?? v
        } else if (['initialStock', 'gstRate', 'lowStockAt'].includes(k)) o[k] = Number(v.replace('%', ''))
        else o[k] = v
      }
      return o
    })
  const run = async (commit: boolean) => {
    const r = await a.run(() => post('/items/import', { rows: payload(), commit, onDuplicate: dup }))
    if (r) commit ? setDone(r) : setRes(r)
  }
  const sample = 'Product name,Selling price,Cost price,Opening stock,SKU,Category,GST rate\nCotton Shirt,799,450,20,SH-001,Shirts,5\n'
  return (
    <Page title={t('Import products')} back="/stock" nav={false}>
      {done ? (
        <Card>
          <p className="text-lg font-semibold text-green-800">{t('Import finished')}</p>
          <p className="mt-1 text-sm">
            {done.summary.created} {t('added')}, {done.summary.updated} {t('updated')}, {done.summary.duplicate} {t('skipped')},{' '}
            {done.summary.error} {t('errors')}
          </p>
          {done.results.length > 0 && <ErrList r={done.results} />}
          <Btn className="mt-4 w-full" onClick={() => nav('/stock')}>
            {t('Done')}
          </Btn>
        </Card>
      ) : (
        <>
          <Card className="mb-3">
            <p className="mb-2 text-sm text-slate-600">{t('Choose a CSV file. You will see a preview before anything is saved.')}</p>
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={e => onFile(e.target.files?.[0])}
              className="block w-full text-[15px] file:mr-3 file:h-11 file:rounded-lg file:border-0 file:bg-brand-soft file:px-4 file:font-semibold file:text-brand"
            />
            <button
              className="mt-3 text-[15px] font-semibold text-brand"
              onClick={() => a.run(() => saveFile('products-sample.csv', new Blob([sample], { type: 'text/csv' })))}
            >
              {t('Download a sample file')}
            </button>
          </Card>
          {rows.length > 0 && (
            <>
              <Card className="mb-3">
                <p className="mb-2 font-semibold">
                  {t('Match your columns')}{' '}
                  <span className="font-normal text-slate-500">
                    ({rows.length - 1} {t('rows')})
                  </span>
                </p>
                {FIELDS.map(([k, l]) => (
                  <label key={k} className="mb-2 flex items-center gap-2">
                    <span className="w-32 shrink-0 text-sm">
                      {t(l)}
                      {(k === 'name' || k === 'pricePaise') && ' *'}
                    </span>
                    <select
                      value={map[k] ?? ''}
                      onChange={e =>
                        setMap(m => {
                          const n = { ...m }
                          if (e.target.value === '') delete n[k]
                          else n[k] = Number(e.target.value)
                          return n
                        })
                      }
                      className="h-10 min-w-0 flex-1 rounded-lg border-slate-300 text-sm"
                    >
                      <option value="">{t('Skip this column')}</option>
                      {rows[0].map((h, i) => (
                        <option key={i} value={i}>
                          {h || `Column ${i + 1}`}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
                <Select label="If the product already exists" value={dup} onChange={e => setDup(e.target.value as any)}>
                  <option value="skip">{t('Skip it')}</option>
                  <option value="update">{t('Update it')}</option>
                </Select>
                <Btn
                  busy={a.busy}
                  disabled={map.name === undefined || map.pricePaise === undefined}
                  className="w-full"
                  onClick={() => run(false)}
                >
                  {t('Preview import')}
                </Btn>
              </Card>
              {res && (
                <Card>
                  <p className="font-semibold">{t('Preview')}</p>
                  <p className="mt-1 text-sm">
                    {res.summary.new} {t('new')}, {res.summary.update} {t('to update')}, {res.summary.duplicate} {t('duplicates')},{' '}
                    <span className={res.summary.error ? 'font-semibold text-red-700' : ''}>
                      {res.summary.error} {t('errors')}
                    </span>
                  </p>
                  {res.results.filter((r: any) => r.status === 'error' || r.status === 'duplicate').length > 0 && (
                    <ErrList r={res.results.filter((r: any) => r.status === 'error' || r.status === 'duplicate')} />
                  )}
                  <Btn
                    busy={a.busy}
                    disabled={res.summary.new + res.summary.update === 0}
                    className="mt-3 w-full"
                    onClick={() => run(true)}
                  >
                    {t('Import {n} products', { n: res.summary.new + res.summary.update })}
                  </Btn>
                  {res.summary.error > 0 && (
                    <p className="mt-2 text-[13px] text-slate-500">
                      {t('Rows with errors are skipped. Fix them in your file and import again.')}
                    </p>
                  )}
                </Card>
              )}
            </>
          )}
        </>
      )}
    </Page>
  )
}
const LABELS = Object.fromEntries(FIELDS)
const plain = (e: string) =>
  e
    .replace(/^(\w+): /, (_, k) => (LABELS[k] ? `${LABELS[k]}: ` : `${k}: `))
    .replace(/Invalid input: expected number, received string/, 'must be a number')
    .replace(/Invalid input: expected string, received number/, 'must be text')
const ErrList = ({ r }: { r: any[] }) => {
  const { t } = useI18n()
  return (
    <div className="mt-2 max-h-60 overflow-y-auto rounded-lg bg-slate-50 p-2 text-xs">
      {r.map((x, i) => (
        <p key={i} className="py-0.5">
          <b>
            {t('Row')} {x.row}
          </b>
          {x.name ? ` (${x.name})` : ''}: {x.status === 'duplicate' ? t('already exists') : x.errors?.map(plain).join('; ')}
        </p>
      ))}
    </div>
  )
}
