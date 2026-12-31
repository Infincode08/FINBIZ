import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { actionName, dt, lastDay, rs, useApi } from '../api'
import { Card, Face, Failed, Head, Section, Spinner } from '../ui'

const month = (m: string) => new Date(m + '-01T00:00').toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })
const link = 'font-semibold text-brand hover:underline'
export default function Dashboard({ mfa }: { mfa: boolean }) {
  const d = useApi('/admin/dashboard'),
    pays = useApi('/admin/payments?status=pending&limit=5'),
    regs = useApi('/admin/shops?status=pending&limit=5')
  if (d.loading && !d.data) return <Spinner />
  if (d.error) return <Failed e={d.error} retry={d.reload} />
  const x = d.data,
    payCount = x.payments.pending?.count ?? 0
  const facts: [label: string, value: string | number, tone: string, to?: string][] = [
    ['Shopkeepers', x.shops.total, '', '/shops'],
    ['Active', x.shops.active, 'text-green-800', '/shops?status=active'],
    ['Expired', x.shops.expired, x.shops.expired ? 'text-red-700' : '', '/shops?status=expired'],
    ['Suspended', x.shops.suspended, x.shops.suspended ? 'text-red-700' : '', '/shops?status=suspended'],
    ['Received this month', rs(x.revenue.thisMonthPaise), 'text-green-800'],
    ['Received in total', rs(x.revenue.totalPaise), 'text-green-800'],
  ]
  return (
    <div>
      <Head title="Dashboard" sub={new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })} />
      {!mfa && (
        <p className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-950">
          Two-step sign in is off, so a stolen password is enough to open this panel.{' '}
          <Link to="/settings" className="font-semibold underline">
            Turn it on in Settings
          </Link>
        </p>
      )}
      <Section title="Waiting for you" className="mb-8">
        <div className="grid gap-4 lg:grid-cols-2">
          <Queue title="Payments to check" n={payCount} all="/payments" empty="No payments are waiting.">
            {pays.data?.payments.map((p: any) => (
              <Item
                key={p.id}
                to={`/payments?open=${p.id}`}
                a={p.shop_name}
                b={`UTR ${p.utr}`}
                c={rs(p.amount_paise)}
                d={dt(p.created_at)}
              />
            ))}
          </Queue>
          <Queue title="Shops to approve" n={x.shops.pending} all="/shops?status=pending" empty="No new shops are waiting.">
            {regs.data?.shops.map((s: any) => (
              <Item
                key={s.id}
                to={`/shops/${s.id}`}
                a={s.name}
                b={[s.owner_name, s.city].filter(Boolean).join(', ')}
                c={s.mobile}
                d={dt(s.created_at)}
              />
            ))}
          </Queue>
        </div>
      </Section>
      <Card className="mb-8 grid grid-cols-2 gap-px overflow-hidden !bg-slate-200 p-0 sm:grid-cols-3 lg:grid-cols-6">
        {facts.map(([l, v, tone, to]) => {
          const b = (
              <>
                <span className="block text-sm text-slate-600">{l}</span>
                <span className={`tnum block text-2xl font-semibold leading-8 ${tone}`}>{v}</span>
              </>
            ),
            c = 'bg-white px-5 py-4'
          return to ? (
            <Link key={l} to={to} className={`${c} hover:bg-slate-50`}>
              {b}
            </Link>
          ) : (
            <div key={l} className={c}>
              {b}
            </div>
          )
        })}
      </Card>
      <div className="mb-8 grid gap-x-4 gap-y-8 lg:grid-cols-2">
        <Section title="Payments received">
          <Card>
            {x.revenue.monthly.length === 0 ? (
              <p className="text-slate-600">Approved payments will show here month by month.</p>
            ) : (
              <Bars data={x.revenue.monthly.map((m: any) => ({ label: month(m.month), value: Number(m.total) }))} />
            )}
          </Card>
        </Section>
        <Section title="Ending in the next 7 days">
          <Card className="p-0">
            {x.upcomingExpirations.length === 0 ? (
              <p className="p-5 text-slate-600">No subscription ends this week.</p>
            ) : (
              <ul className="divide-y divide-slate-200">
                {x.upcomingExpirations.map((s: any) => (
                  <Item key={s.id} to={`/shops/${s.id}`} a={s.name} b={s.mobile} c={lastDay(s.sub_expires_at)} d="Last day" />
                ))}
              </ul>
            )}
          </Card>
        </Section>
      </div>
      <Section
        title="Recent activity"
        right={
          <Link to="/audit" className={link}>
            Open audit log
          </Link>
        }
      >
        <Card className="overflow-x-auto p-0">
          <table className="table">
            <tbody>
              {x.recentActivity.slice(0, 8).map((a: any) => (
                <tr key={a.id}>
                  <td className="font-medium">
                    {actionName(a.action)}
                    <span className="block text-sm font-normal text-slate-600 sm:hidden">{a.shop_name}</span>
                  </td>
                  <td className="text-slate-600 max-sm:hidden">{a.shop_name}</td>
                  <td className="tnum whitespace-nowrap text-right text-slate-600">{dt(a.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </Section>
    </div>
  )
}

const Queue = ({ title, n, all, empty, children }: { title: string; n: number; all: string; empty: string; children: ReactNode }) => (
  <Card className={`p-0 ${n ? 'overflow-hidden !border-amber-300' : ''}`}>
    <div className={`flex items-center justify-between px-5 ${n ? 'bg-amber-50 py-3' : 'pb-2 pt-4'}`}>
      <h3 className="font-semibold">
        {title}
        {n > 0 && <span className="tnum ml-2 rounded bg-amber-200 px-1.5 text-amber-950">{n}</span>}
      </h3>
      {n > 0 && (
        <Link to={all} className={link}>
          See all
        </Link>
      )}
    </div>
    {n ? (
      <ul className="divide-y divide-slate-200 border-t border-slate-200">{children}</ul>
    ) : (
      <p className="px-5 pb-5 text-slate-600">{empty}</p>
    )}
  </Card>
)
const Item = ({ to, a, b, c, d }: { to: string; a: string; b: string; c: string; d: string }) => (
  <li>
    <Link to={to} className="flex items-center gap-3 px-5 py-2.5 hover:bg-slate-50">
      <Face name={a} />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{a}</span>
        <span className="block truncate text-sm text-slate-600">{b}</span>
      </span>
      <span className="shrink-0 text-right">
        <span className="tnum block font-medium">{c}</span>
        <span className="tnum block text-sm text-slate-600">{d}</span>
      </span>
    </Link>
  </li>
)

/** One series, one hue. The month you point at (or tab to) is read out above the bars; the latest month is the default. */
function Bars({ data }: { data: { label: string; value: number }[] }) {
  const [pick, setPick] = useState(data.length - 1),
    max = Math.max(1, ...data.map(d => d.value)),
    at = Math.min(pick, data.length - 1)
  return (
    <div>
      <p className="mb-3 flex items-baseline justify-between">
        <span className="text-slate-600">{data[at].label}</span>
        <span className="tnum text-xl font-semibold">{rs(data[at].value)}</span>
      </p>
      <div className="flex h-36 gap-1 border-b border-slate-300">
        {data.map((d, i) => (
          <button
            key={d.label}
            type="button"
            aria-label={`${d.label}: ${rs(d.value)}`}
            onMouseEnter={() => setPick(i)}
            onFocus={() => setPick(i)}
            onClick={() => setPick(i)}
            className="flex h-full flex-1 items-end justify-center"
          >
            <span
              className={`block w-full max-w-10 rounded-t ${i === at ? 'bg-brand' : 'bg-brand-tint'}`}
              style={{ height: `${Math.max(1, (d.value / max) * 100)}%` }}
            />
          </button>
        ))}
      </div>
      <div className="mt-1 flex gap-1" aria-hidden="true">
        {data.map(d => (
          <span key={d.label} className="flex-1 text-center text-sm text-slate-600">
            {d.label.split(' ')[0]}
          </span>
        ))}
      </div>
    </div>
  )
}
