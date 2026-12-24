import { Link, useNavigate } from 'react-router-dom'
import { useApi } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { hm, rs } from '../lib/money'
import { Card, Empty, Failed, Icon, Page, Pill, Row, Section, Spinner, Sum } from '../ui'

const MODE: Record<string, string> = { cash: 'Cash received', upi: 'UPI received', card: 'Card received', bank: 'Bank received', other: 'Other received' }

export default function Home() {
  const { t, lang } = useI18n(); const nav = useNavigate(); const { me, can, on } = useAuth()
  const d = useApi('/dashboard'); const n = useApi('/notifications?limit=1')
  const bell = <Link to="/notifications" aria-label={t('Notifications')} className="relative -mr-2 flex h-11 w-11 items-center justify-center rounded-lg active:bg-white/10"><Icon n="notifications" />{n.data?.unread > 0 && <span className="absolute right-1 top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-600 px-1 text-xs font-semibold">{n.data.unread}</span>}</Link>
  const x = d.data, trend = x?.insights.find((i: any) => i.kind === 'trend')
  const date = new Date().toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', { weekday: 'long', day: 'numeric', month: 'long' })
  const links = ([['/bills', 'receipt_long', 'Bills', true], ['/stock/new', 'add_box', 'Add item', can('edit_stock')], ['/expenses', 'payments', 'Expenses', can('manage_expenses') && on('expenses')], ['/reports', 'bar_chart', 'Reports', can('view_reports') && on('reports')]] as const).filter(a => a[3])
  return (
    <Page title={me?.shop.name ?? 'INFINCODE'} right={bell}>
      {d.loading && !x && <Spinner />}
      {d.error && <Failed e={d.error} retry={d.reload} />}
      {x && <>
        <Card className="-mt-4 mb-6 border-t-0">
          <div className="flex justify-between text-sm text-slate-500"><span>{t("Today's sales")}</span><span>{date}</span></div>
          <p className="tnum mt-1 text-[40px] font-semibold leading-none tracking-tight">{rs(x.today.sales)}</p>
          <p className="mb-3 mt-2 text-[15px] text-slate-600">{x.today.bills} {t('bills')}{x.today.profit !== undefined && <>, {t('profit')} <span className="tnum font-semibold text-green-800">{rs(x.today.profit)}</span></>}</p>
          <div className="border-t border-slate-200 pt-2">
            {x.received.length === 0 && <Sum l="Cash received" v={x.cashToday} />}
            {x.received.map((r: any) => <Sum key={r.mode} l={MODE[r.mode] ?? r.mode} v={r.total} />)}
            <Sum l="Spent on expenses" v={-x.expensesToday} />
          </div>
          <div className="mt-3 flex border-t border-slate-200 pt-3">{links.map(([to, ic, l]) => <button key={to} onClick={() => nav(to)} className="flex min-h-14 flex-1 flex-col items-center justify-center gap-1 rounded-lg text-[13px] font-medium active:bg-slate-100"><Icon n={ic} className="text-[24px] text-brand" />{t(l)}</button>)}</div>
        </Card>
        {(x.udhaarDue > 0 || x.lowStock > 0 || trend) && <Section title="Needs attention"><Card className="py-0">
          {x.udhaarDue > 0 && <Look to="/customers?segment=due" l="Udhaar to collect" v={rs(x.udhaarDue)} tone="text-amber-800" />}
          {x.lowStock > 0 && <Look to="/stock?filter=low" l="Low stock items" v={String(x.lowStock)} tone="text-red-700" />}
          {trend && <Look to="/reports" l="Sales compared to last week" v={`${trend.pct > 0 ? '+' : ''}${trend.pct}%`} tone={trend.pct < 0 ? 'text-red-700' : 'text-green-800'} />}
        </Card></Section>}
        <Section title="Recent bills" right={<Link to="/bills" className="text-[15px] font-semibold text-brand">{t('See all')}</Link>}>
          <Card className="py-0">{x.recent.length === 0 ? <Empty icon="receipt_long" text="No bills yet. Make your first bill." /> : x.recent.map((b: any) => <Row key={b.id} onClick={() => nav(`/bills/${b.id}`)} left={b.customer_name || t('Walk-in customer')} sub={`${b.bill_no}, ${hm(b.created_at)}`}
            right={<><div className={`tnum font-semibold ${b.status === 'cancelled' ? 'text-slate-500 line-through' : ''}`}>{rs(b.total)}</div>{b.status === 'cancelled' ? <Pill tone="red">{t('Cancelled')}</Pill> : b.payment_status !== 'paid' ? <Pill tone="amber">{t('Due')}</Pill> : <Pill>{t('Paid')}</Pill>}</>} />)}</Card>
        </Section></>}
    </Page>)
}
const Look = ({ to, l, v, tone }: { to: string; l: string; v: string; tone: string }) => { const { t } = useI18n(); return <Link to={to} className="flex min-h-14 items-center gap-2 border-b border-slate-200 last:border-0 active:bg-slate-50"><span className="flex-1">{t(l)}</span><span className={`tnum font-semibold ${tone}`}>{v}</span><Icon n="chevron_right" className="-mr-1 text-[22px] text-slate-400" /></Link> }
