import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useApi } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { daysAgo, dmy, rs, today } from '../lib/money'
import { Bars, Card, Empty, Failed, Field, GstOff, HeadBtn, Page, Row, Section, Spinner, Sum, Tabs } from '../ui'

export default function Reports() {
  const { t } = useI18n()
  const { can } = useAuth()
  const nav = useNavigate()
  const [k, setK] = useState('7'),
    [from, setFrom] = useState(daysAgo(30)),
    [to, setTo] = useState(today())
  const r =
    k === '0' ? [today(), today()] : k === '7' ? [daysAgo(6), today()] : k === 'm' ? [today().slice(0, 8) + '01', today()] : [from, to]
  const ok = can('view_reports') && can('see_profit')
  const d = useApi(ok ? `/reports?from=${r[0]}&to=${r[1]}` : null)
  if (!ok)
    return (
      <Page title={t('Reports')} back="/more">
        <Empty icon="lock" text="Reports are only for the owner and people the owner allows." />
      </Page>
    )
  const x = d.data
  return (
    <Page
      title={t('Reports')}
      back="/more"
      right={can('export_data') ? <HeadBtn icon="download" label="Export" onClick={() => nav(`/export?from=${r[0]}&to=${r[1]}`)} /> : null}
      tools={
        <Tabs
          value={k}
          onChange={setK}
          items={[
            ['0', 'Today'],
            ['7', 'Last 7 days'],
            ['m', 'This month'],
            ['c', 'Custom'],
          ]}
        />
      }
    >
      {k === 'c' && (
        <Card className="mb-6">
          <div className="-mb-4 grid grid-cols-2 gap-3">
            <Field label="From" type="date" value={from} max={to} onChange={e => setFrom(e.target.value)} />
            <Field label="To" type="date" value={to} max={today()} onChange={e => setTo(e.target.value)} />
          </div>
        </Card>
      )}
      {d.loading && !x && <Spinner />}
      {d.error && <Failed e={d.error} retry={d.reload} />}
      {x && (
        <>
          <Section title="Profit & loss">
            <Card>
              <Sum l="Sales (before GST)" v={x.revenue} />
              <Sum l="Cost of goods sold" v={-x.costOfGoods} />
              {x.directExpenses > 0 && <Sum l="Material, labour and packaging" v={-x.directExpenses} />}
              {!!x.stockLoss && <Sum l="Stock lost, damaged or miscounted" v={-x.stockLoss} />}
              <Sum l="Gross profit" v={x.grossProfit} bold rule />
              <Sum l="Expenses" v={-(x.expenses - (x.badDebts ?? 0))} />
              {x.badDebts > 0 && <Sum l="Udhaar given up" v={-x.badDebts} />}
              {!!x.roundOff && <Sum l="Round-off" v={x.roundOff} />}
              <div className="mt-2 flex items-baseline justify-between border-y-[3px] border-double border-slate-900 py-2 font-semibold">
                <span>{t('Net profit')}</span>
                <span className={`tnum text-2xl leading-tight ${x.netProfit < 0 ? 'text-red-700' : 'text-green-800'}`}>
                  {rs(x.netProfit)}
                </span>
              </div>
              <p className="mt-3 text-[13px] text-slate-500">
                {x.bills} {t('bills')}. {t('Billed to customers (with GST)')}: {rs(x.billed)}. {t('GST collected is not your income.')}{' '}
                {t('Depreciation and other entries made in Accounts are counted only in Profit & loss.')}
              </p>
            </Card>
          </Section>
          {x.daily.length > 1 && (
            <Section title="Sales by day">
              <Card>
                <Bars
                  key={r.join()}
                  data={x.daily.map((dd: any) => ({ label: String(Number(dd.day.slice(8))), name: dmy(dd.day), value: Number(dd.sales) }))}
                />
              </Card>
            </Section>
          )}
          {x.topItems.length > 0 && (
            <Section title="Top products by profit">
              <Card className="py-0">
                {x.topItems.slice(0, 10).map((i: any) => (
                  <Row
                    key={i.name}
                    left={i.name}
                    sub={`${i.qty} ${t('sold')}, ${i.margin_pct}% ${t('margin')}`}
                    right={
                      <>
                        <div className="tnum font-semibold">{rs(i.profit)}</div>
                        <div className="tnum text-sm text-slate-500">
                          {t('Sales')} {rs(i.sales)}
                        </div>
                      </>
                    }
                  />
                ))}
              </Card>
            </Section>
          )}
          {x.byCategory.length > 0 && (
            <Section title="Sales by category">
              <Card className="py-0">
                {x.byCategory.map((c: any) => (
                  <Row
                    key={c.category}
                    left={c.category}
                    right={
                      <>
                        <div className="tnum font-semibold">{rs(c.sales)}</div>
                        <div className="tnum text-sm text-slate-500">
                          {t('Profit')} {rs(c.profit)}
                        </div>
                      </>
                    }
                  />
                ))}
              </Card>
            </Section>
          )}
          {x.expensesByCategory?.length > 0 && (
            <Section title="Expenses by category">
              <Card>
                {x.expensesByCategory.map((c: any) => (
                  <Sum key={c.category} l={c.category} v={c.total} />
                ))}
              </Card>
            </Section>
          )}
          <Section title="GST collected">
            <Card>
              <Sum l="CGST" v={x.gst.cgst} />
              <Sum l="SGST" v={x.gst.sgst} />
              <Sum l="IGST" v={x.gst.igst} />
              <GstOff className="mt-2" />
            </Card>
          </Section>
          <Section title="Money position">
            <Card>
              <Sum l="Udhaar outstanding" v={x.creditOutstanding} />
              <Sum l="Stock value (at cost)" v={x.inventoryValue.atCost} />
              <Sum l="Stock value (at selling price)" v={x.inventoryValue.atPrice} />
              <Sum l="Purchases received" v={x.purchasesReceived} />
            </Card>
          </Section>
        </>
      )}
    </Page>
  )
}
