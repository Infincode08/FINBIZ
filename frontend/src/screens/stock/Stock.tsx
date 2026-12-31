// The list of products.
import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useApi } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { useI18n } from '../../lib/i18n'
import { rs } from '../../lib/money'
import { isNative, listen, scanCode } from '../../lib/native'
import { Btn, Card, Empty, ExportLink, Face, Failed, HeadBtn, Icon, IconBtn, Page, Pill, Row, Search, Spinner, Tabs, toast } from '../../ui'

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
