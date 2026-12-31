// QR labels to print or share.
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { post, useApi } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import { escposLabels, type Label, labelsPdf } from '../../lib/labels'
import { rs } from '../../lib/money'
import { isNative, printBytes, savedPrinter, saveFile } from '../../lib/native'
import { Btn, Card, Empty, Failed, Field, Icon, Page, Search, Spinner, toast, useAction } from '../../ui'

// ---- QR labels ----
/** Copies, then PDF or thermal printer. `load` fetches the labels only when a button is pressed. */
export function LabelActions({ count, load }: { count: number; load: () => Promise<Label[]> }) {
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
