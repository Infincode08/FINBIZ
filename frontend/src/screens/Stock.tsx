import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { del, download, get, post, put, useApi } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { fromPaise, rs, toPaise } from '../lib/money'
import { isNative, listen, scanCode } from '../lib/native'
import { Btn, Card, Chip, Confirm, Empty, errMsg, Failed, Field, Icon, Page, Pill, Row, Select, Sheet, Spinner, toast, useAction } from '../ui'

export function Stock() {
  const { t, lang } = useI18n(); const nav = useNavigate(); const { can, readOnly } = useAuth()
  const [sp, setSp] = useSearchParams(); const filter = sp.get('filter') ?? ''
  const [q, setQ] = useState('')
  const d = useApi(`/items?limit=200${q ? `&q=${encodeURIComponent(q)}` : ''}${filter ? `&filter=${filter}` : ''}`)
  const scan = async () => { try { const c = await scanCode(); if (c) setQ(c) } catch (e: any) { toast(e.message, true) } }
  const voice = async () => { try { const s = await listen(lang); if (s) setQ(s) } catch (e: any) { toast(e.message, true) } }
  return (
    <Page title={t('Stock')} right={can('edit_stock') && !readOnly ? <button aria-label={t('Add item')} onClick={() => nav('/stock/new')} className="flex h-10 w-10 items-center justify-center rounded-full active:bg-white/10"><Icon n="add" /></button> : null}>
      <div className="mb-3 flex items-center gap-1 rounded-xl bg-white px-3 ring-1 ring-slate-200"><Icon n="search" className="text-slate-400" /><input value={q} onChange={e => setQ(e.target.value)} placeholder={t('Search name, SKU, barcode')} className="h-12 min-w-0 flex-1 border-0 bg-transparent p-0 focus:ring-0" />
        <button onClick={voice} aria-label={t('Voice search')} className="flex h-10 w-10 items-center justify-center text-slate-500"><Icon n="mic" /></button>{isNative && <button onClick={scan} aria-label={t('Scan')} className="flex h-10 w-10 items-center justify-center text-brand"><Icon n="qr_code_scanner" /></button>}</div>
      <div className="no-scrollbar mb-3 flex gap-2 overflow-x-auto">{[['', 'All'], ['in', 'In stock'], ['low', 'Low'], ['out', 'Out of stock']].map(([k, l]) => <Chip key={k} on={filter === k} onClick={() => setSp(k ? { filter: k } : {})}>{t(l)}</Chip>)}</div>
      {d.loading && !d.data && <Spinner />}{d.error && <Failed e={d.error} retry={d.reload} />}
      {d.data && <>
        <div className="mb-3 grid grid-cols-3 gap-2 text-center"><Card className="p-3"><p className="text-xs text-slate-500">{t('Products')}</p><p className="font-bold">{d.data.summary.count}</p></Card><Card className="p-3"><p className="text-xs text-slate-500">{t('Low')}</p><p className="font-bold text-amber-700">{d.data.summary.low}</p></Card><Card className="p-3"><p className="text-xs text-slate-500">{t('Out')}</p><p className="font-bold text-red-600">{d.data.summary.out}</p></Card></div>
        {d.data.summary.stock_value !== undefined && <p className="mb-3 text-sm text-slate-500">{t('Stock value at cost')}: <b className="tnum text-slate-800">{rs(d.data.summary.stock_value)}</b></p>}
        <Card className="py-1">{d.data.items.length === 0 ? <Empty icon="inventory_2" text="No products here yet." action={can('edit_stock') && !readOnly ? <div className="flex gap-2"><Btn onClick={() => nav('/stock/new')}>{t('Add product')}</Btn><Btn variant="ghost" onClick={() => nav('/stock/import')}>{t('Import CSV')}</Btn></div> : undefined} /> :
          d.data.items.map((i: any) => <Row key={i.id} onClick={() => nav(`/stock/${i.id}`)} left={i.name} sub={[i.sku, i.category].filter(Boolean).join(' · ') || ' '} right={<><div className="tnum font-semibold">{rs(i.price_paise)}</div>{i.stock <= 0 ? <Pill tone="red">{t('Out')}</Pill> : i.stock <= i.low_stock_at ? <Pill tone="amber">{i.stock} {t('left')}</Pill> : <span className="text-xs text-slate-500">{i.stock} {t('in stock')}</span>}</>} />)}</Card>
        {can('edit_stock') && <Btn variant="soft" className="mt-4 w-full" onClick={() => nav('/stock/import')}><Icon n="upload_file" />{t('Import products from CSV')}</Btn>}</>}
    </Page>)
}

const GST = [0, 3, 5, 12, 18, 28]
export function ItemForm() {
  const { t } = useI18n(); const { id } = useParams(); const nav = useNavigate(); const { can, readOnly } = useAuth()
  const isNew = !id
  const cur = useApi(isNew ? null : `/items/${id}`)
  const sup = useApi('/suppliers')
  const [f, setF] = useState<Record<string, string>>({ gstRate: '0', lowStockAt: '5', initialStock: '0' })
  const loaded = useRef(false)
  useEffect(() => { if (cur.data && !loaded.current) { loaded.current = true; const i = cur.data.item; setF({ name: i.name, sku: i.sku ?? '', barcode: i.barcode ?? '', category: i.category ?? '', brand: i.brand ?? '', hsn: i.hsn ?? '', size: i.size ?? '', color: i.color ?? '', gstRate: String(i.gst_rate), cost: fromPaise(i.cost_paise ?? 0), mrp: fromPaise(i.mrp_paise), price: fromPaise(i.price_paise), lowStockAt: String(i.low_stock_at), supplierId: i.supplier_id ? String(i.supplier_id) : '' }) } }, [cur.data])
  const a = useAction(); const [qr, setQr] = useState<any>(null), [adj, setAdj] = useState(false), [rm, setRm] = useState(false)
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value })
  const editable = can('edit_stock') && !readOnly
  const save = async () => {
    const price = toPaise(f.price ?? ''); if (price === null) return toast(t('Enter a valid selling price'), true)
    const body: any = { name: f.name, sku: f.sku || undefined, barcode: f.barcode || undefined, category: f.category || undefined, brand: f.brand || undefined, hsn: f.hsn || undefined, size: f.size || undefined, color: f.color || undefined, gstRate: Number(f.gstRate), pricePaise: price,
      mrpPaise: toPaise(f.mrp || '0') ?? 0, costPaise: toPaise(f.cost || '0') ?? 0, lowStockAt: Number(f.lowStockAt || 0), supplierId: f.supplierId ? Number(f.supplierId) : null }
    if (isNew) body.initialStock = Number(f.initialStock || 0)
    const r = await a.run(() => (isNew ? post('/items', body) : put(`/items/${id}`, body)), t('Saved'))
    if (r) nav('/stock', { replace: true })
  }
  if (!isNew && cur.loading && !cur.data) return <Page title={t('Product')} back="/stock" nav={false}><Spinner /></Page>
  const price = toPaise(f.price ?? ''), cost = toPaise(f.cost || '0') ?? 0
  const margin = price ? Math.round(((price - cost) * 1000) / price) / 10 : null
  const i = cur.data?.item
  return (
    <Page title={isNew ? t('Add product') : f.name || t('Product')} back="/stock" nav={false}>
      <form onSubmit={e => { e.preventDefault(); save() }}>
        <fieldset disabled={!editable}>
          <Field label="Product name" value={f.name ?? ''} onChange={set('name')} error={a.fields.name} />
          <div className="grid grid-cols-2 gap-x-3"><Field label="Selling price (₹)" inputMode="decimal" value={f.price ?? ''} onChange={set('price')} error={a.fields.pricePaise} />{can('see_profit') && <Field label="Cost price (₹)" inputMode="decimal" value={f.cost ?? ''} onChange={set('cost')} />}</div>
          {can('see_profit') && margin !== null && price && <p className={`-mt-1 mb-3 text-sm font-medium ${price - cost >= 0 ? 'text-green-700' : 'text-red-600'}`}>{t('Profit')} {rs(price - cost)} · {margin}% {t('margin')}</p>}
          <div className="grid grid-cols-2 gap-x-3"><Field label="MRP (₹)" inputMode="decimal" value={f.mrp ?? ''} onChange={set('mrp')} /><Select label="GST rate" value={f.gstRate} onChange={set('gstRate')}>{GST.map(g => <option key={g} value={g}>{g}%</option>)}</Select></div>
          <div className="grid grid-cols-2 gap-x-3"><Field label="SKU" value={f.sku ?? ''} onChange={set('sku')} error={a.fields.sku} /><Field label="Barcode" value={f.barcode ?? ''} onChange={set('barcode')} /></div>
          <div className="grid grid-cols-2 gap-x-3"><Field label="Category" value={f.category ?? ''} onChange={set('category')} /><Field label="Brand" value={f.brand ?? ''} onChange={set('brand')} /></div>
          <div className="grid grid-cols-2 gap-x-3"><Field label="Size" value={f.size ?? ''} onChange={set('size')} /><Field label="Colour" value={f.color ?? ''} onChange={set('color')} /></div>
          <div className="grid grid-cols-2 gap-x-3"><Field label="HSN code" inputMode="numeric" value={f.hsn ?? ''} onChange={set('hsn')} error={a.fields.hsn} /><Field label="Low stock alert at" inputMode="numeric" value={f.lowStockAt ?? ''} onChange={set('lowStockAt')} /></div>
          {isNew && <Field label="Opening stock" inputMode="numeric" value={f.initialStock ?? ''} onChange={set('initialStock')} />}
          <Select label="Supplier" value={f.supplierId ?? ''} onChange={set('supplierId')}><option value="">{t('None')}</option>{sup.data?.suppliers?.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>
        </fieldset>
        {a.err && !Object.keys(a.fields).length && <p role="alert" className="mb-3 text-sm font-medium text-red-600">{t(a.err.message)}</p>}
        {editable && <Btn type="submit" busy={a.busy} className="w-full">{t('Save product')}</Btn>}
      </form>
      {!isNew && i && <div className="mt-5 grid grid-cols-2 gap-3">
        <Card className="col-span-2 flex items-center justify-between"><div><p className="text-xs text-slate-500">{t('In stock')}</p><p className="tnum text-2xl font-bold">{i.stock}</p></div>{editable && <Btn variant="soft" onClick={() => setAdj(true)}>{t('Adjust stock')}</Btn>}</Card>
        {editable && <Btn variant="ghost" onClick={async () => { try { setQr(await get(`/qr/items/${id}`)) } catch (e) { toast(errMsg(e), true) } }}><Icon n="qr_code_2" />{t('QR label')}</Btn>}
        {editable && <Btn variant="ghost" className="!text-red-600" onClick={() => setRm(true)}><Icon n="delete" />{t('Delete')}</Btn>}</div>}
      <AdjustSheet open={adj} id={id} onClose={() => setAdj(false)} done={() => { setAdj(false); cur.reload() }} />
      <Sheet open={!!qr} title="Product QR label" onClose={() => setQr(null)}>{qr && <><div className="mx-auto w-56 rounded-xl border p-3" dangerouslySetInnerHTML={{ __html: qr.svg }} /><p className="mt-2 text-center font-medium">{qr.name}</p><p className="text-center text-sm text-slate-500">{rs(qr.pricePaise)}{qr.sku ? ` · ${qr.sku}` : ''}</p>
        <Btn variant="soft" className="mt-3 w-full" onClick={() => { const w = window.open('', '_blank'); w?.document.write(`<body style="font-family:sans-serif;text-align:center">${qr.svg}<h3>${String(qr.name).replace(/</g, '&lt;')}</h3><p>${rs(qr.pricePaise)}</p><script>print()</script>`) }}>{t('Print label')}</Btn></>}</Sheet>
      <Confirm open={rm} title="Delete this product?" text="It disappears from the shop, but old bills keep it. Stock left will be forgotten." ok="Delete" danger onClose={() => setRm(false)} onOk={async () => { try { await del(`/items/${id}?confirm=with-stock`); toast(t('Deleted')); setRm(false); nav('/stock', { replace: true }) } catch (e) { toast(errMsg(e), true) } }} />
    </Page>)
}

function AdjustSheet({ open, id, onClose, done }: { open: boolean; id?: string; onClose: () => void; done: () => void }) {
  const { t } = useI18n(); const [n, setN] = useState(''), [note, setNote] = useState(''); const a = useAction()
  return <Sheet open={open} title="Adjust stock" onClose={onClose}>
    <Field label="Change (use − to reduce)" inputMode="numeric" value={n} onChange={e => setN(e.target.value)} hint="Example: 10 adds ten, -3 removes three" error={a.fields.change} />
    <Field label="Reason" value={note} onChange={e => setNote(e.target.value)} error={a.fields.note} />
    <Btn busy={a.busy} className="w-full" onClick={async () => { const c = Number(n.replace('−', '-')); if (!Number.isInteger(c) || !c) return toast(t('Enter a whole number'), true); const r = await a.run(() => post(`/items/${id}/adjust`, { change: c, note }), t('Stock updated')); if (r) { setN(''); setNote(''); done() } }}>{t('Save')}</Btn></Sheet>
}

// ---- CSV import: pick file → map columns → preview (nothing saved) → confirm ----
const FIELDS: [string, string][] = [['name', 'Product name'], ['pricePaise', 'Selling price'], ['costPaise', 'Cost price'], ['mrpPaise', 'MRP'], ['initialStock', 'Opening stock'], ['sku', 'SKU'], ['barcode', 'Barcode'], ['category', 'Category'], ['brand', 'Brand'], ['size', 'Size'], ['color', 'Colour'], ['hsn', 'HSN'], ['gstRate', 'GST rate'], ['lowStockAt', 'Low stock alert'], ['supplierName', 'Supplier']]
const GUESS: Record<string, RegExp> = { name: /^(product\s*)?(name|item)/i, pricePaise: /(sell|sale|price|rate)/i, costPaise: /(cost|purchase)/i, mrpPaise: /mrp/i, initialStock: /(stock|qty|quantity)/i, sku: /sku/i, barcode: /(barcode|ean)/i, category: /categ/i, brand: /brand/i, size: /size/i, color: /colou?r/i, hsn: /hsn/i, gstRate: /gst|tax/i, lowStockAt: /low/i, supplierName: /supplier|vendor/i }

function parseCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = [], cur = '', q = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++ } else q = false } else cur += c }
    else if (c === '"') q = true
    else if (c === ',') { row.push(cur); cur = '' }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); if (row.some(x => x.trim())) rows.push(row); row = []; cur = '' }
    else cur += c
  }
  row.push(cur); if (row.some(x => x.trim())) rows.push(row)
  return rows
}
const MONEY = new Set(['pricePaise', 'costPaise', 'mrpPaise'])

export function ImportCsv() {
  const { t } = useI18n(); const nav = useNavigate()
  const [rows, setRows] = useState<string[][]>([]), [map, setMap] = useState<Record<string, number>>({}), [dup, setDup] = useState<'skip' | 'update'>('skip'), [res, setRes] = useState<any>(null), [done, setDone] = useState<any>(null)
  const a = useAction()
  const onFile = async (f?: File) => {
    if (!f) return
    if (f.size > 5_000_000) return toast(t('File is too big (5 MB max)'), true)
    const r = parseCsv((await f.text()).replace(/^﻿/, '')); if (r.length < 2) return toast(t('The file has no data rows'), true)
    setRows(r); setRes(null); setDone(null)
    const m: Record<string, number> = {}; r[0].forEach((h, i) => { for (const [k, re] of Object.entries(GUESS)) if (m[k] === undefined && re.test(h.trim())) { m[k] = i; break } }); setMap(m)
  }
  const payload = () => rows.slice(1).map(r => { const o: Record<string, unknown> = {}; for (const [k, i] of Object.entries(map)) { const v = (r[i] ?? '').trim(); if (v === '') continue
    if (MONEY.has(k)) { const p = toPaise(v.replace(/[₹\s]/g, '')); o[k] = p ?? v } else if (['initialStock', 'gstRate', 'lowStockAt'].includes(k)) o[k] = Number(v.replace('%', '')); else o[k] = v } return o })
  const run = async (commit: boolean) => { const r = await a.run(() => post('/items/import', { rows: payload(), commit, onDuplicate: dup })); if (r) commit ? setDone(r) : setRes(r) }
  const sample = 'Product name,Selling price,Cost price,Opening stock,SKU,Category,GST rate\nCotton Shirt,799,450,20,SH-001,Shirts,5\n'
  return (
    <Page title={t('Import products')} back="/stock" nav={false}>
      {done ? <Card><p className="text-lg font-bold text-green-700">{t('Import finished')}</p><p className="mt-1 text-sm">{done.summary.created} {t('added')} · {done.summary.updated} {t('updated')} · {done.summary.duplicate} {t('skipped')} · {done.summary.error} {t('errors')}</p>{done.results.length > 0 && <ErrList r={done.results} />}<Btn className="mt-4 w-full" onClick={() => nav('/stock')}>{t('Done')}</Btn></Card> : <>
        <Card className="mb-3"><p className="mb-2 text-sm text-slate-600">{t('Choose a CSV file. You will see a preview before anything is saved.')}</p>
          <input type="file" accept=".csv,text/csv" onChange={e => onFile(e.target.files?.[0])} className="block w-full text-sm" />
          <button className="mt-2 text-sm font-medium text-brand" onClick={() => { const u = URL.createObjectURL(new Blob([sample], { type: 'text/csv' })); const x = document.createElement('a'); x.href = u; x.download = 'products-sample.csv'; x.click() }}>{t('Download a sample file')}</button></Card>
        {rows.length > 0 && <>
          <Card className="mb-3"><p className="mb-2 font-semibold">{t('Match your columns')} <span className="font-normal text-slate-500">({rows.length - 1} {t('rows')})</span></p>
            {FIELDS.map(([k, l]) => <label key={k} className="mb-2 flex items-center gap-2"><span className="w-32 shrink-0 text-sm">{t(l)}{(k === 'name' || k === 'pricePaise') && ' *'}</span>
              <select value={map[k] ?? ''} onChange={e => setMap(m => { const n = { ...m }; if (e.target.value === '') delete n[k]; else n[k] = Number(e.target.value); return n })} className="h-10 min-w-0 flex-1 rounded-lg border-slate-300 text-sm"><option value="">{t('— skip —')}</option>{rows[0].map((h, i) => <option key={i} value={i}>{h || `Column ${i + 1}`}</option>)}</select></label>)}
            <Select label="If the product already exists" value={dup} onChange={e => setDup(e.target.value as any)}><option value="skip">{t('Skip it')}</option><option value="update">{t('Update it')}</option></Select>
            <Btn busy={a.busy} disabled={map.name === undefined || map.pricePaise === undefined} className="w-full" onClick={() => run(false)}>{t('Preview import')}</Btn></Card>
          {res && <Card><p className="font-semibold">{t('Preview')}</p><p className="mt-1 text-sm">{res.summary.new} {t('new')} · {res.summary.update} {t('to update')} · {res.summary.duplicate} {t('duplicates')} · <span className={res.summary.error ? 'font-semibold text-red-600' : ''}>{res.summary.error} {t('errors')}</span></p>
            {res.results.filter((r: any) => r.status === 'error' || r.status === 'duplicate').length > 0 && <ErrList r={res.results.filter((r: any) => r.status === 'error' || r.status === 'duplicate')} />}
            <Btn busy={a.busy} disabled={res.summary.new + res.summary.update === 0} className="mt-3 w-full" onClick={() => run(true)}>{t('Import {n} products', { n: res.summary.new + res.summary.update })}</Btn>
            {res.summary.error > 0 && <p className="mt-2 text-xs text-slate-500">{t('Rows with errors are skipped. Fix them in your file and import again.')}</p>}</Card>}</>}</>}
    </Page>)
}
const LABELS = Object.fromEntries(FIELDS)
const plain = (e: string) => e.replace(/^(\w+): /, (_, k) => (LABELS[k] ? `${LABELS[k]}: ` : `${k}: `)).replace(/Invalid input: expected number, received string/, 'must be a number').replace(/Invalid input: expected string, received number/, 'must be text')
const ErrList = ({ r }: { r: any[] }) => { const { t } = useI18n(); return <div className="mt-2 max-h-60 overflow-y-auto rounded-lg bg-slate-50 p-2 text-xs">{r.map((x, i) => <p key={i} className="py-0.5"><b>{t('Row')} {x.row}</b>{x.name ? ` (${x.name})` : ''}: {x.status === 'duplicate' ? t('already exists') : x.errors?.map(plain).join('; ')}</p>)}</div> }
void download
