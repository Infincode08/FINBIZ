import { Link, useNavigate } from 'react-router-dom'
import { useApi } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useT } from '../lib/i18n'
import { hm, rs } from '../lib/money'
import { Card, Empty, Failed, Icon, Page, Pill, Row, Section, Spinner } from '../ui'

export default function Home() {
  const t = useT(); const nav = useNavigate(); const { me, can, on } = useAuth()
  const d = useApi('/dashboard'); const n = useApi('/notifications?limit=1')
  const bell = <Link to="/notifications" aria-label={t('Notifications')} className="relative flex h-10 w-10 items-center justify-center rounded-full active:bg-white/10"><Icon n="notifications" />{n.data?.unread > 0 && <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold">{n.data.unread}</span>}</Link>
  const x = d.data
  return (
    <Page title={me?.shop.name ?? 'INFINCODE'} right={bell}>
      {d.loading && !x && <Spinner />}
      {d.error && <Failed e={d.error} retry={d.reload} />}
      {x && <>
        <Card className="relative mb-4 overflow-hidden bg-gradient-to-br from-brand via-[#4332b8] to-brand-dark p-5 text-white ring-0">
          <div className="pointer-events-none absolute -right-8 -top-10 h-36 w-36 rounded-full bg-white/10" /><div className="pointer-events-none absolute -bottom-12 right-10 h-28 w-28 rounded-full bg-gold/25 blur-xl" />
          <p className="relative text-sm text-white/70">{t("Today's sales")}</p>
          <p className="tnum relative mt-1 font-display text-4xl font-semibold">{rs(x.today.sales)}</p>
          <p className="mt-1 text-sm text-white/80">{x.today.bills} {t('bills')}{x.today.profit !== undefined && <> · {t('Profit')} {rs(x.today.profit)}</>}</p>
        </Card>
        <div className="mb-5 grid grid-cols-2 gap-3">
          <Stat label="Cash received today" v={rs(x.cashToday)} />
          <Stat label="Udhaar to collect" v={rs(x.udhaarDue)} tone={x.udhaarDue > 0 ? 'amber' : undefined} to="/customers?segment=due" />
          <Stat label="Expenses today" v={rs(x.expensesToday)} to={on('expenses') ? '/expenses' : undefined} />
          <Stat label="Low stock items" v={String(x.lowStock)} tone={x.lowStock > 0 ? 'red' : undefined} to="/stock?filter=low" />
        </div>
        <Section title="Quick actions"><div className="grid grid-cols-4 gap-2 text-center text-xs font-medium">
          {([['/billing', 'add_shopping_cart', 'New bill', can('create_bill')], ['/stock/new', 'add_box', 'Add item', can('edit_stock')], ['/expenses', 'payments', 'Expense', can('manage_expenses') && on('expenses')], ['/reports', 'bar_chart', 'Reports', can('view_reports') && on('reports')]] as const)
            .filter(a => a[3]).map(([to, ic, l]) => <button key={to} onClick={() => nav(to)} className="flex flex-col items-center gap-1 rounded-2xl bg-white p-3 shadow-sm ring-1 ring-slate-100 active:bg-brand-soft"><Icon n={ic} className="text-[26px] text-brand" />{t(l)}</button>)}
        </div></Section>
        {x.insights.length > 0 && <Section title="Worth a look">{x.insights.map((i: any) => <Link key={i.kind} to={i.link} className={`mb-2 flex items-center gap-3 rounded-2xl p-3 ${i.tone === 'danger' ? 'bg-red-50 text-red-900' : i.tone === 'success' ? 'bg-green-50 text-green-900' : 'bg-amber-50 text-amber-900'}`}>
          <Icon n={i.kind === 'trend' ? (i.pct < 0 ? 'trending_down' : 'trending_up') : i.kind === 'udhaar' ? 'account_balance_wallet' : 'warning'} />
          <span className="text-sm font-medium">{i.kind === 'low_stock' ? t('{n} products are low on stock', { n: i.count }) : i.kind === 'udhaar' ? t('Customers owe you {amt}', { amt: rs(i.amount) }) : t('Sales this week are {pct}% {dir} than last week', { pct: Math.abs(i.pct), dir: i.pct < 0 ? t('lower') : t('higher') })}</span></Link>)}</Section>}
        <Section title="Recent bills" right={<Link to="/bills" className="text-sm font-medium text-brand">{t('See all')}</Link>}>
          <Card className="py-1">{x.recent.length === 0 ? <Empty icon="receipt_long" text="No bills yet. Make your first bill." /> : x.recent.map((b: any) => <Row key={b.id} onClick={() => nav(`/bills/${b.id}`)} left={b.customer_name || b.bill_no} sub={`${b.bill_no} · ${hm(b.created_at)}`}
            right={<><div className="tnum font-semibold">{rs(b.total)}</div>{b.status === 'cancelled' ? <Pill tone="red">{t('Cancelled')}</Pill> : b.payment_status !== 'paid' ? <Pill tone="amber">{t('Due')}</Pill> : <Pill tone="green">{t('Paid')}</Pill>}</>} />)}</Card>
        </Section></>}
    </Page>)
}
const Stat = ({ label, v, tone, to }: { label: string; v: string; tone?: 'amber' | 'red'; to?: string }) => {
  const t = useT()
  const body = <Card className={tone === 'amber' ? 'bg-amber-50' : tone === 'red' ? 'bg-red-50' : ''}><p className="text-xs text-slate-500">{t(label)}</p><p className="tnum mt-1 text-xl font-bold">{v}</p></Card>
  return to ? <Link to={to}>{body}</Link> : body
}
