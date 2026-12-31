import { Link, useNavigate } from 'react-router-dom'
import { useApi } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { hm, rs } from '../lib/money'
import { Card, Empty, Face, Failed, Icon, Page, Row, Section, Spinner, Tile } from '../ui'
import { useAssistant } from './Assistant'
import { statusPill } from './Bills'
import SampleData from './Sample'

const MODE: Record<string, string> = {
  cash: 'Cash received',
  upi: 'UPI received',
  card: 'Card received',
  bank: 'Bank received',
  other: 'Other received',
}

export default function Home() {
  const { t, lang } = useI18n()
  const nav = useNavigate()
  const { me, can, on } = useAuth()
  const d = useApi('/dashboard')
  const n = useApi('/notifications?limit=1'),
    assistant = useAssistant()
  const bell = (
    <Link
      to="/notifications"
      aria-label={t('Notifications')}
      className="relative -mr-2 flex h-11 w-11 items-center justify-center rounded-lg active:bg-white/10"
    >
      <Icon n="notifications" />
      {n.data?.unread > 0 && (
        <span className="absolute right-1 top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-600 px-1 text-xs font-semibold">
          {n.data.unread}
        </span>
      )}
    </Link>
  )
  const x = d.data,
    trend = x?.insights.find((i: any) => i.kind === 'trend')
  const date = new Date().toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', { weekday: 'long', day: 'numeric', month: 'long' })
  const links = (
    [
      ['/bills', 'receipt_long', 'Bills', true],
      ['/stock/new', 'add_box', 'Add item', can('edit_stock')],
      ['/purchases', 'local_shipping', 'Purchases', can('manage_purchases') && on('purchases')],
      ['/expenses', 'payments', 'Expenses', can('manage_expenses') && on('expenses')],
      ['/reports', 'bar_chart', 'Reports', can('view_reports') && on('reports')],
      ['/analysis', 'monitoring', 'Analysis', can('view_reports') && can('see_profit') && on('reports')],
      ['/pnl', 'finance', 'Profit & loss', can('view_reports') && can('see_profit') && on('reports')],
      ['/books', 'menu_book', 'Accounts', can('view_reports') && can('see_profit') && on('reports')],
      ['/offers', 'sell', 'Offers', can('manage_offers') && on('offers')],
      ['/employees', 'badge', 'Employees', can('manage_employees') && on('employees')],
      ['/printer', 'print', 'Printer', true],
    ] as const
  ).filter(a => a[3])
  return (
    <Page hero title={me?.shop.name ?? 'INFINCODE'} right={bell}>
      {d.loading && !x && <Spinner />}
      {d.error && <Failed e={d.error} retry={d.reload} />}
      {x && (
        <>
          <Card className="mb-3">
            <div className="flex justify-between text-sm text-slate-500">
              <span>{t("Today's sales")}</span>
              <span>{date}</span>
            </div>
            <p className="tnum mt-1 text-[40px] font-semibold leading-none tracking-tight">{rs(x.today.sales)}</p>
            <p className="mb-3 mt-2 text-[15px] text-slate-600">
              {x.today.bills} {t('bills')}
              {x.today.profit !== undefined && (
                <>
                  , {t('gross profit')} <span className="tnum font-semibold text-green-800">{rs(x.today.profit)}</span>
                </>
              )}
            </p>
            <dl className={`grid ${x.received.length % 2 ? 'grid-cols-2' : 'grid-cols-3'} gap-x-3 gap-y-3 border-t border-slate-200 pt-3`}>
              {x.received.length === 0 && <Fig l="Cash received" v={x.cashToday} tone="text-green-800" />}
              {x.received.map((r: any) => (
                <Fig key={r.mode} l={MODE[r.mode] ?? r.mode} v={r.total} tone="text-green-800" />
              ))}
              {x.expensesToday !== undefined && <Fig l="Expenses" v={x.expensesToday} tone="text-red-700" />}
            </dl>
            {trend && (
              <Link to="/reports" className="-mb-2 mt-3 flex min-h-11 items-center gap-2 border-t border-slate-200 text-[15px]">
                <Icon
                  n={trend.pct < 0 ? 'trending_down' : 'trending_up'}
                  className={`text-[22px] ${trend.pct < 0 ? 'text-red-700' : 'text-green-800'}`}
                />
                <span className="flex-1">{t('Sales compared to last week')}</span>
                <b className={`tnum font-semibold ${trend.pct < 0 ? 'text-red-700' : 'text-green-800'}`}>
                  {trend.pct > 0 ? '+' : ''}
                  {trend.pct}%
                </b>
              </Link>
            )}
          </Card>
          {assistant && (
            <Link
              to="/assistant"
              className="mb-3 flex min-h-14 items-center gap-3 rounded-xl border border-purple-300 bg-purple-100 px-4 active:bg-purple-200"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white text-purple-700">
                <Icon n="forum" className="text-[22px]" />
              </span>
              <span className="flex-1 font-medium text-purple-950">{t('AI assistant')}</span>
              <Icon n="chevron_right" className="-mr-2 text-[22px] text-purple-500" />
            </Link>
          )}
          {(x.udhaarDue > 0 || x.lowStock > 0) && (
            <div className="mb-3 flex gap-3">
              {x.udhaarDue > 0 && (
                <Look to="/customers?segment=due" l="Udhaar to collect" v={rs(x.udhaarDue)} tone="border-red-200 bg-red-50 text-red-700" />
              )}
              {x.lowStock > 0 && (
                <Look
                  to="/stock?filter=low"
                  l="Low stock items"
                  v={String(x.lowStock)}
                  tone="border-amber-200 bg-amber-50 text-amber-900"
                />
              )}
            </div>
          )}
          <Card className="mb-6 grid grid-cols-4 gap-y-2 !px-2 py-3">
            {links.map(([to, ic, l]) => (
              <Link
                key={to}
                to={to}
                className="flex min-h-[72px] flex-col items-center justify-center gap-1.5 rounded-lg text-center text-[13px] font-medium leading-tight active:bg-slate-100"
              >
                <Tile n={ic} />
                {t(l)}
              </Link>
            ))}
          </Card>
          <Section
            title="Recent bills"
            right={
              <Link to="/bills" className="text-[15px] font-semibold text-brand">
                {t('See all')}
              </Link>
            }
          >
            <Card className="py-0">
              {x.recent.length === 0 ? (
                <>
                  <Empty icon="receipt_long" text="No bills yet. Make your first bill." />
                  {!me?.shop.sample && <SampleData className="mb-4 w-full" onDone={d.reload} />}
                </>
              ) : (
                x.recent.map((b: any) => (
                  <Row
                    key={b.id}
                    face={<Face name={b.customer_name} />}
                    onClick={() => nav(`/bills/${b.id}`)}
                    left={b.customer_name || t('Walk-in customer')}
                    sub={`${b.bill_no}, ${hm(b.created_at)}`}
                    right={
                      <>
                        <div className={`tnum font-semibold ${b.status === 'cancelled' ? 'text-slate-500 line-through' : ''}`}>
                          {rs(b.total)}
                        </div>
                        {statusPill(b, t)}
                      </>
                    }
                  />
                ))
              )}
            </Card>
          </Section>
        </>
      )}
    </Page>
  )
}
const Fig = ({ l, v, tone }: { l: string; v: number; tone: string }) => {
  const { t } = useI18n()
  return (
    <div className="min-w-0">
      <dt className="truncate text-[13px] text-slate-500">{t(l)}</dt>
      <dd className={`tnum font-semibold ${tone}`}>{rs(v)}</dd>
    </div>
  )
}
const Look = ({ to, l, v, tone }: { to: string; l: string; v: string; tone: string }) => {
  const { t } = useI18n()
  return (
    <Link to={to} className={`flex min-w-0 flex-1 items-center justify-between rounded-xl border px-4 py-3 ${tone}`}>
      <span className="min-w-0">
        <span className="block text-[13px] text-slate-700">{t(l)}</span>
        <span className="tnum block text-xl font-semibold leading-tight">{v}</span>
      </span>
      <Icon n="chevron_right" className="-mr-2 text-[22px]" />
    </Link>
  )
}
