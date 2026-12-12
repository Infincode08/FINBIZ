import { Link } from 'react-router-dom'
import { dt, lastDay, rs, useApi } from '../api'
import { Card, Failed, Spinner } from '../ui'

const Tile = ({ label, v, to, tone }: { label: string; v: string | number; to?: string; tone?: string }) => { const b = <Card className={tone}><p className="text-sm text-slate-500">{label}</p><p className="tnum mt-1 text-3xl font-bold">{v}</p></Card>; return to ? <Link to={to}>{b}</Link> : b }
export default function Dashboard() {
  const d = useApi('/admin/dashboard')
  if (d.loading && !d.data) return <Spinner />
  if (d.error) return <Failed e={d.error} retry={d.reload} />
  const x = d.data, pay = x.payments
  const max = Math.max(1, ...x.revenue.monthly.map((m: any) => Number(m.total)))
  return (
    <div>
      <h1 className="mb-5 text-2xl font-bold">Dashboard</h1>
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Tile label="Total shopkeepers" v={x.shops.total} to="/shops" /><Tile label="Active" v={x.shops.active} to="/shops?status=active" />
        <Tile label="Waiting for approval" v={x.shops.pending} to="/shops?status=pending" tone={x.shops.pending ? 'bg-amber-50' : ''} /><Tile label="Expired" v={x.shops.expired} to="/shops?status=expired" tone={x.shops.expired ? 'bg-red-50' : ''} />
        <Tile label="Payments to verify" v={pay.pending?.count ?? 0} to="/payments?status=pending" tone={pay.pending?.count ? 'bg-amber-50' : ''} /><Tile label="Suspended / deactivated" v={x.shops.suspended + x.shops.deactivated} />
        <Tile label="Revenue this month" v={rs(x.revenue.thisMonthPaise)} /><Tile label="Revenue, all time" v={rs(x.revenue.totalPaise)} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card><h2 className="mb-3 font-semibold">Approved payments by month</h2>{x.revenue.monthly.length === 0 ? <p className="text-sm text-slate-500">No approved payments yet.</p> :
          <div className="flex h-40 items-end gap-2">{x.revenue.monthly.map((m: any) => <div key={m.month} className="flex flex-1 flex-col items-center justify-end gap-1"><span className="tnum text-xs">{rs(m.total)}</span><div className="w-full rounded-t bg-brand" style={{ height: `${Math.max(4, (Number(m.total) / max) * 100)}%` }} /><span className="text-xs text-slate-500">{m.month.slice(5)}</span></div>)}</div>}</Card>
        <Card><h2 className="mb-3 font-semibold">Expiring in the next 7 days</h2>{x.upcomingExpirations.length === 0 ? <p className="text-sm text-slate-500">Nobody is about to expire.</p> :
          <ul className="divide-y">{x.upcomingExpirations.map((s: any) => <li key={s.id}><Link to={`/shops/${s.id}`} className="flex justify-between py-2 text-sm hover:text-brand"><span>{s.name}<span className="text-slate-500"> · {s.mobile}</span></span><span>last day {lastDay(s.sub_expires_at)}</span></Link></li>)}</ul>}</Card>
        <Card className="lg:col-span-2"><h2 className="mb-3 font-semibold">Recent activity</h2><ul className="divide-y">{x.recentActivity.map((a: any) => <li key={a.id} className="flex justify-between py-2 text-sm"><span><b>{a.action}</b>{a.shop_name && <span className="text-slate-500"> · {a.shop_name}</span>}</span><span className="text-slate-500">{dt(a.created_at)}</span></li>)}</ul></Card>
      </div>
    </div>)
}
