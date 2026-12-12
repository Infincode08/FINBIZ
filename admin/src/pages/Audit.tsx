import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { dt, useApi } from '../api'
import { Card, Failed, Pager, Pill, Spinner } from '../ui'

export default function Audit() {
  const [sp] = useSearchParams(); const shopId = sp.get('shopId')
  const [page, setPage] = useState(0), [action, setAction] = useState(''), [actor, setActor] = useState('')
  const d = useApi(`/admin/audit?limit=50&offset=${page * 50}${shopId ? `&shopId=${shopId}` : ''}${action ? `&action=${encodeURIComponent(action)}` : ''}${actor ? `&actor=${actor}` : ''}`)
  return (
    <div>
      <h1 className="mb-4 text-2xl font-bold">Audit log{shopId && <span className="text-base font-normal text-slate-500"> · shop #{shopId}</span>}</h1>
      <div className="mb-4 flex flex-wrap gap-2"><input value={action} onChange={e => { setAction(e.target.value); setPage(0) }} placeholder="Filter by action, e.g. payment" aria-label="Action" className="h-10 w-64 rounded-lg border-slate-300 text-sm" />
        <select value={actor} onChange={e => { setActor(e.target.value); setPage(0) }} aria-label="Actor" className="h-10 rounded-lg border-slate-300 text-sm"><option value="">Everyone</option><option value="admin">Owner (you)</option><option value="user">Shopkeepers</option><option value="system">System</option></select></div>
      {d.loading && !d.data && <Spinner />}{d.error && <Failed e={d.error} retry={d.reload} />}
      {d.data && <Card className="overflow-x-auto !p-0"><table className="w-full min-w-[720px] text-left text-sm"><thead className="border-b bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="p-3">When</th><th className="p-3">Who</th><th className="p-3">Action</th><th className="p-3">Shop</th><th className="p-3">Details</th></tr></thead>
        <tbody>{d.data.logs.length === 0 && <tr><td colSpan={5} className="p-8 text-center text-slate-500">No entries.</td></tr>}{d.data.logs.map((l: any) => <tr key={l.id} className="border-b align-top last:border-0"><td className="whitespace-nowrap p-3">{dt(l.created_at)}</td><td className="p-3"><Pill tone={l.actor_type === 'admin' ? 'violet' : 'slate'}>{l.actor_type}</Pill></td><td className="p-3 font-medium">{l.action}</td><td className="p-3">{l.shop_name ?? '—'}</td><td className="max-w-xs break-words p-3 text-xs text-slate-500">{l.meta && Object.keys(l.meta).length ? JSON.stringify(l.meta) : ''}{l.ip ? ` · ${l.ip}` : ''}</td></tr>)}</tbody></table></Card>}
      {d.data && <Pager total={d.data.total} page={page} size={50} set={setPage} />}
    </div>)
}
