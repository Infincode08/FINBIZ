import { useState } from 'react'
import { download, useApi } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { daysAgo, rs, today } from '../lib/money'
import { Bars, Card, Chip, Empty, errMsg, Failed, Field, Icon, Page, Row, Section, Spinner, toast } from '../ui'

const ago = daysAgo
export default function Reports() {
  const { t } = useI18n(); const { can } = useAuth()
  const [k, setK] = useState('7'), [from, setFrom] = useState(ago(30)), [to, setTo] = useState(today())
  const r = k === '0' ? [today(), today()] : k === '7' ? [ago(6), today()] : k === 'm' ? [today().slice(0, 8) + '01', today()] : [from, to]
  const ok = can('view_reports') && can('see_profit')
  const d = useApi(ok ? `/reports?from=${r[0]}&to=${r[1]}` : null)
  if (!ok) return <Page title={t('Reports')}><Empty icon="lock" text="Reports are only for the owner and people the owner allows." /></Page>
  const x = d.data
  return (
    <Page title={t('Reports')} right={can('export_data') ? <button aria-label={t('Export CSV')} onClick={() => download(`/reports/sales.csv?from=${r[0]}&to=${r[1]}`, 'sales.csv').catch(e => toast(errMsg(e), true))} className="flex h-10 w-10 items-center justify-center"><Icon n="download" /></button> : null}>
      <div className="no-scrollbar mb-3 flex gap-2 overflow-x-auto">{[['0', 'Today'], ['7', 'Last 7 days'], ['m', 'This month'], ['c', 'Custom']].map(([v, l]) => <Chip key={v} on={k === v} onClick={() => setK(v)}>{t(l)}</Chip>)}</div>
      {k === 'c' && <div className="grid grid-cols-2 gap-3"><Field label="From" type="date" value={from} max={to} onChange={e => setFrom(e.target.value)} /><Field label="To" type="date" value={to} max={today()} onChange={e => setTo(e.target.value)} /></div>}
      {d.loading && !x && <Spinner />}{d.error && <Failed e={d.error} retry={d.reload} />}
      {x && <>
        <Card className={`mb-4 ${x.netProfit < 0 ? 'bg-red-50' : 'bg-green-50'}`}><p className="text-sm text-slate-600">{t('Net profit')}</p><p className={`tnum text-3xl font-bold ${x.netProfit < 0 ? 'text-red-700' : 'text-green-700'}`}>{rs(x.netProfit)}</p><p className="text-xs text-slate-500">{t('After cost of goods and all expenses')} · {x.bills} {t('bills')}</p></Card>
        <Section title="Profit & loss"><Card className="text-sm">
          <P l="Sales (before GST)" v={x.revenue} bold /><P l="Cost of goods sold" v={-x.costOfGoods} /><P l="Gross profit" v={x.grossProfit} bold line /><P l="Expenses" v={-x.expenses} /><P l="Net profit" v={x.netProfit} bold line />
          <p className="mt-2 text-xs text-slate-500">{t('Billed to customers (with GST)')}: {rs(x.billed)}. {t('GST collected is not your income.')}</p></Card></Section>
        {x.daily.length > 1 && <Section title="Sales by day"><Card><Bars data={x.daily.map((dd: any) => ({ label: dd.day.slice(8), value: Number(dd.sales) / 100 }))} /></Card></Section>}
        <Section title="GST collected"><Card className="text-sm"><P l="CGST" v={x.gst.cgst} /><P l="SGST" v={x.gst.sgst} /><P l="IGST" v={x.gst.igst} /></Card></Section>
        {x.topItems.length > 0 && <Section title="Top products by profit"><Card className="py-1">{x.topItems.slice(0, 10).map((i: any) => <Row key={i.name} left={i.name} sub={`${i.qty} ${t('sold')} · ${i.margin_pct}% ${t('margin')}`} right={<><div className="tnum font-semibold">{rs(i.profit)}</div><div className="tnum text-xs text-slate-500">{rs(i.sales)}</div></>} />)}</Card></Section>}
        {x.byCategory.length > 0 && <Section title="By category"><Card className="py-1">{x.byCategory.map((c: any) => <Row key={c.category} left={c.category} right={<><div className="tnum font-semibold">{rs(c.sales)}</div><div className="tnum text-xs text-green-700">{rs(c.profit)}</div></>} />)}</Card></Section>}
        {x.expensesByCategory?.length > 0 && <Section title="Expenses by category"><Card className="py-1">{x.expensesByCategory.map((c: any) => <Row key={c.category} left={c.category} right={<span className="tnum font-semibold">{rs(c.total)}</span>} />)}</Card></Section>}
        <Section title="Money position"><Card className="text-sm"><P l="Stock value (at cost)" v={x.inventoryValue.atCost} /><P l="Stock value (at selling price)" v={x.inventoryValue.atPrice} /><P l="Udhaar outstanding" v={x.creditOutstanding} /><P l="Purchases received" v={x.purchasesReceived} /></Card></Section></>}
    </Page>)
}
const P = ({ l, v, bold, line }: { l: string; v: number | string; bold?: boolean; line?: boolean }) => { const { t } = useI18n(); return <div className={`flex justify-between py-1 ${bold ? 'font-bold' : ''} ${line ? 'mt-1 border-t pt-2' : ''}`}><span>{t(l)}</span><span className="tnum">{rs(v)}</span></div> }
