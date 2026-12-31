// Adding many products from a file.
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { post } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import { toPaise } from '../../lib/money'
import { saveFile } from '../../lib/native'
import { Btn, Card, Page, Select, toast, useAction } from '../../ui'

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
