import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { lastDay, day, useApi } from '../api'
import { Card, Failed, Pager, Pill, Spinner, statusTone } from '../ui'

const FILTERS = ['', 'pending', 'active', 'expired', 'suspended', 'deactivated', 'rejected']
export default function Shops() {
  const [sp, setSp] = useSearchParams(); const status = sp.get('status') ?? ''
  const [q, setQ] = useState(''), [page, setPage] = useState(0), [sort, setSort] = useState('created')
  const d = useApi(`/admin/shops?limit=25&offset=${page * 25}&sort=${sort}${q ? `&q=${encodeURIComponent(q)}` : ''}${status ? `&status=${status}` : ''}`)
  return (
    <div>
      <h1 className="mb-4 text-2xl font-bold">Shopkeepers</h1>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <input value={q} onChange={e => { setQ(e.target.value); setPage(0) }} placeholder="Search shop, owner, email or mobile" className="h-10 w-full rounded-lg border-slate-300 text-sm sm:w-72" aria-label="Search" />
        {FILTERS.map(f => <button key={f} onClick={() => { setSp(f ? { status: f } : {}); setPage(0) }} className={`h-9 rounded-full px-4 text-sm font-medium ${status === f ? 'bg-brand text-white' : 'bg-white ring-1 ring-slate-200'}`}>{f || 'All'}</button>)}
        <select value={sort} onChange={e => setSort(e.target.value)} aria-label="Sort" className="ml-auto h-9 rounded-lg border-slate-300 text-sm"><option value="created">Newest</option><option value="expiry">Expiry date</option><option value="name">Name</option><option value="city">City</option></select>
      </div>
      {d.loading && !d.data && <Spinner />}{d.error && <Failed e={d.error} retry={d.reload} />}
      {d.data && <Card className="overflow-x-auto !p-0"><table className="w-full min-w-[720px] text-left text-sm"><thead className="border-b bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="p-3">Shop</th><th className="p-3">Owner</th><th className="p-3">City</th><th className="p-3">Status</th><th className="p-3">Last valid day</th><th className="p-3">Joined</th></tr></thead>
        <tbody>{d.data.shops.length === 0 && <tr><td colSpan={6} className="p-8 text-center text-slate-500">No shopkeepers match.</td></tr>}
          {d.data.shops.map((s: any) => <tr key={s.id} className="border-b last:border-0 hover:bg-slate-50"><td className="p-3"><Link to={`/shops/${s.id}`} className="font-semibold text-brand hover:underline">{s.name}</Link>{s.pending_payments > 0 && <span className="ml-2"><Pill tone="amber">{s.pending_payments} payment</Pill></span>}</td>
            <td className="p-3">{s.owner_name}<div className="text-xs text-slate-500">{s.owner_email} · {s.mobile}</div></td><td className="p-3">{s.city ?? '—'}</td><td className="p-3"><Pill tone={statusTone(s.display_status)}>{s.display_status}</Pill></td><td className="p-3">{lastDay(s.sub_expires_at)}</td><td className="p-3">{day(s.created_at)}</td></tr>)}</tbody></table></Card>}
      {d.data && <Pager total={d.data.total} page={page} size={25} set={setPage} />}
    </div>)
}
