import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api, day, dt, lastDay, post, put, rs, saveCsv, useApi } from '../api'
import { Btn, Card, Failed, Field, Modal, Pager, Pill, Select, Spinner, statusTone, toast, errMsg, useAction } from '../ui'

const TABS = ['Overview', 'Subscription', 'Payments', 'Data', 'Activity'] as const
const RES = ['items', 'customers', 'bills', 'expenses', 'employees', 'purchases', 'payments']
const MONEY = /(_paise|^total$|^paid$|^amount$|amount_paid|^cost$)/
type Act = 'approve' | 'reject' | 'suspend' | 'reactivate' | 'deactivate' | 'activate'

export default function ShopDetail() {
  const { id } = useParams(); const d = useApi(`/admin/shops/${id}`)
  const [tab, setTab] = useState<(typeof TABS)[number]>('Overview'), [act, setAct] = useState<Act | null>(null), [reason, setReason] = useState('')
  const a = useAction()
  if (d.loading && !d.data) return <Spinner />
  if (d.error) return <Failed e={d.error} retry={d.reload} />
  const { shop: s, owner, counts, team, modules, payments, subscriptionEvents, recentActivity } = d.data
  const expired = s.status === 'active' && (!s.sub_expires_at || new Date(s.sub_expires_at) <= new Date())
  const shown = expired ? 'expired' : s.status
  const actions: Act[] = ({ pending: ['approve', 'reject'], active: ['suspend', 'deactivate'], suspended: ['reactivate', 'deactivate'], deactivated: ['reactivate'], rejected: [] } as Record<string, Act[]>)[s.status] ?? []
  const needsReason = act === 'reject' || act === 'suspend' || act === 'deactivate'
  const go = async () => { const r = await a.run(() => post(`/admin/shops/${id}/action`, { action: act, reason: reason || undefined }), 'Done'); if (r) { setAct(null); setReason(''); d.reload() } }
  return (
    <div>
      <Link to="/shops" className="text-sm text-brand hover:underline">← All shopkeepers</Link>
      <div className="mb-5 mt-2 flex flex-wrap items-start justify-between gap-3">
        <div><h1 className="text-2xl font-bold">{s.name}</h1><p className="text-sm text-slate-500">{owner?.name} · {owner?.email} · {s.mobile} · {s.city}</p></div>
        <div className="flex items-center gap-2"><Pill tone={statusTone(shown)}>{shown}</Pill>{actions.map(x => <Btn key={x} variant={x === 'approve' || x === 'reactivate' ? 'primary' : 'ghost'} onClick={() => setAct(x)} className={x === 'reject' || x === 'deactivate' || x === 'suspend' ? '!text-red-600' : ''}>{x[0].toUpperCase() + x.slice(1)}</Btn>)}</div>
      </div>
      {s.status_reason && <p className="mb-4 rounded-lg bg-slate-100 p-3 text-sm">Note shown to the shopkeeper: {s.status_reason}</p>}
      <div className="mb-4 flex gap-1 overflow-x-auto border-b">{TABS.map(t => <button key={t} onClick={() => setTab(t)} className={`-mb-px shrink-0 border-b-2 px-4 py-2 text-sm font-medium ${tab === t ? 'border-brand text-brand' : 'border-transparent text-slate-500'}`}>{t}{t === 'Payments' && payments.some((p: any) => p.status === 'pending') ? ' •' : ''}</button>)}</div>

      {tab === 'Overview' && <div className="grid gap-4 lg:grid-cols-2">
        <Card><h2 className="mb-3 font-semibold">Usage</h2><dl className="grid grid-cols-2 gap-3 text-sm">{[['Products', counts.items], ['Customers', counts.customers], ['Bills', counts.bills], ['Total sales', rs(counts.sales)], ['Employees', counts.employees], ['Last bill', dt(counts.last_bill_at)], ['Last seen', dt(counts.last_seen_at)], ['Joined', day(s.created_at)]].map(([k, v]) => <div key={String(k)}><dt className="text-slate-500">{k}</dt><dd className="font-semibold">{v}</dd></div>)}</dl></Card>
        <Card><h2 className="mb-3 font-semibold">Team</h2><ul className="divide-y text-sm">{team.map((m: any) => <li key={m.email} className="flex justify-between py-2"><span>{m.name} <span className="text-slate-500">{m.email}</span></span><span>{m.role}{!m.active && ' (off)'}</span></li>)}</ul></Card>
        <Card className="lg:col-span-2"><Modules id={id!} modules={modules} reload={d.reload} /></Card></div>}

      {tab === 'Subscription' && <div className="grid gap-4 lg:grid-cols-2"><Card><h2 className="mb-1 font-semibold">Subscription</h2><p className="mb-3 text-sm text-slate-500">Last valid day: <b className="text-slate-900">{lastDay(s.sub_expires_at)}</b>{s.sub_starts_at && <> · started {day(s.sub_starts_at)}</>}</p><SubForm id={id!} status={s.status} reload={d.reload} /></Card>
        <Card><h2 className="mb-3 font-semibold">History</h2><ul className="max-h-96 divide-y overflow-y-auto text-sm">{subscriptionEvents.map((e: any) => <li key={e.id} className="py-2"><div className="flex justify-between"><b>{e.action}</b><span className="text-slate-500">{dt(e.created_at)}</span></div>{(e.from_expires_at || e.to_expires_at) && <div className="text-slate-500">{lastDay(e.from_expires_at)} → {lastDay(e.to_expires_at)}</div>}{e.note && <div className="text-slate-600">{e.note}</div>}<div className="text-xs text-slate-400">{e.admin_email ?? 'system'}</div></li>)}</ul></Card></div>}

      {tab === 'Payments' && <Card className="overflow-x-auto !p-0"><table className="w-full min-w-[560px] text-left text-sm"><thead className="border-b bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="p-3">Submitted</th><th className="p-3">UTR</th><th className="p-3">Amount</th><th className="p-3">Status</th></tr></thead><tbody>
        {payments.length === 0 && <tr><td colSpan={4} className="p-6 text-center text-slate-500">No payments yet.</td></tr>}{payments.map((p: any) => <tr key={p.id} className="border-b last:border-0"><td className="p-3">{dt(p.created_at)}</td><td className="p-3"><Link to={`/payments?open=${p.id}`} className="font-mono text-brand hover:underline">{p.utr}</Link></td><td className="p-3 tnum">{rs(p.amount_paise)}</td><td className="p-3"><Pill tone={statusTone(p.status)}>{p.status}</Pill></td></tr>)}</tbody></table></Card>}

      {tab === 'Data' && <DataTab id={id!} />}
      {tab === 'Activity' && <Card><ul className="divide-y text-sm">{recentActivity.map((l: any) => <li key={l.id} className="flex justify-between py-2"><span><b>{l.action}</b> <span className="text-slate-500">{l.actor_type}</span></span><span className="text-slate-500">{dt(l.created_at)}</span></li>)}</ul><Link to={`/audit?shopId=${id}`} className="mt-3 inline-block text-sm text-brand hover:underline">Full audit log for this shop →</Link></Card>}

      {act && <Modal title={`${act[0].toUpperCase() + act.slice(1)} ${s.name}?`} onClose={() => setAct(null)}>
        <p className="mb-3 text-sm text-slate-600">{act === 'approve' ? 'The shop can sign in and see everything, but needs a subscription (approved payment or time you grant) to make changes.' : act === 'reject' ? 'The shopkeeper is signed out and cannot use the app.' : act === 'deactivate' ? 'All sessions end now. The shop is blocked until you reactivate it.' : act === 'suspend' ? 'The shop becomes view-only.' : 'The shop returns to active.'}</p>
        {needsReason && <Field label="Reason (the shopkeeper can see this)" value={reason} onChange={e => setReason(e.target.value)} error={a.fields.reason} />}
        <div className="flex justify-end gap-2"><Btn variant="ghost" onClick={() => setAct(null)}>Cancel</Btn><Btn busy={a.busy} variant={needsReason ? 'danger' : 'primary'} onClick={go}>Confirm</Btn></div></Modal>}
    </div>)
}

function SubForm({ id, status, reload }: { id: string; status: string; reload: () => void }) {
  const [mode, setMode] = useState('extend'), [n, setN] = useState('1'), [unit, setUnit] = useState('months'), [last, setLast] = useState(''), [note, setNote] = useState(''); const a = useAction()
  if (status === 'rejected') return <p className="text-sm text-slate-500">Rejected shops cannot have a subscription.</p>
  const body: any = { mode, note: note || undefined }
  if (mode === 'extend') body[unit] = Number(n); if (mode === 'set_expiry') body.lastDay = last
  return <div><Select label="What do you want to do?" value={mode} onChange={e => setMode(e.target.value)}><option value="extend">Add time (from the current last day, or from today if it has lapsed)</option><option value="set_expiry">Set an exact last valid day</option><option value="expire_now">End the subscription now</option></Select>
    {mode === 'extend' && <div className="grid grid-cols-2 gap-3"><Field label="How many" type="number" min={1} value={n} onChange={e => setN(e.target.value)} /><Select label="Unit" value={unit} onChange={e => setUnit(e.target.value)}><option value="months">Months</option><option value="days">Days</option></Select></div>}
    {mode === 'set_expiry' && <Field label="Last valid day" type="date" value={last} onChange={e => setLast(e.target.value)} hint="The shop works through the end of this day (shop time)." error={a.fields.lastDay} />}
    <Field label="Note (optional)" value={note} onChange={e => setNote(e.target.value)} />
    <Btn busy={a.busy} variant={mode === 'expire_now' ? 'danger' : 'primary'} onClick={async () => { if (mode === 'expire_now' && !confirm('End this subscription right now? The shop becomes view-only.')) return; const r = await a.run(() => post(`/admin/shops/${id}/subscription`, body), 'Subscription updated'); if (r) reload() }}>Apply</Btn></div>
}

function Modules({ id, modules, reload }: { id: string; modules: { module: string; enabled: boolean }[]; reload: () => void }) {
  return <div><h2 className="mb-1 font-semibold">Features for this shop</h2><p className="mb-3 text-sm text-slate-500">Turned off features disappear for the shopkeeper and are blocked by the server.</p>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">{modules.map(m => <label key={m.module} className="flex items-center gap-2 rounded-lg bg-slate-50 p-2 text-sm capitalize"><input type="checkbox" checked={m.enabled} onChange={async e => { try { await put(`/admin/shops/${id}/modules`, { [m.module]: e.target.checked }); reload() } catch (x) { toast(errMsg(x), true) } }} className="h-4 w-4 rounded text-brand" />{m.module}</label>)}</div></div>
}

function DataTab({ id }: { id: string }) {
  const [res, setRes] = useState('bills'), [page, setPage] = useState(0)
  const d = useApi(`/admin/shops/${id}/data/${res}?limit=25&offset=${page * 25}`)
  const cols: string[] = d.data?.rows[0] ? Object.keys(d.data.rows[0]) : []
  const fmt = (c: string, v: unknown) => (v == null ? '—' : MONEY.test(c) ? rs(v as number) : /(_at|_on|date)$/.test(c) ? dt(v as string) : String(v))
  return <div><div className="mb-3 flex flex-wrap items-center gap-2">{RES.map(r => <button key={r} onClick={() => { setRes(r); setPage(0) }} className={`h-9 rounded-full px-4 text-sm font-medium capitalize ${res === r ? 'bg-brand text-white' : 'bg-white ring-1 ring-slate-200'}`}>{r}</button>)}
    <Btn variant="soft" className="ml-auto" onClick={() => saveCsv(`/admin/shops/${id}/data/${res}?format=csv`, `shop${id}-${res}.csv`).catch(e => toast(errMsg(e), true))}>Export CSV</Btn></div>
    <p className="mb-2 text-xs text-slate-500">Read-only view. Every view and export is written to the audit log.</p>
    {d.loading && !d.data && <Spinner />}{d.error && <Failed e={d.error} retry={d.reload} />}
    {d.data && <Card className="overflow-x-auto !p-0"><table className="w-full text-left text-sm"><thead className="border-b bg-slate-50 text-xs uppercase text-slate-500"><tr>{cols.map(c => <th key={c} className="whitespace-nowrap p-3">{c.replace(/_/g, ' ')}</th>)}</tr></thead><tbody>{d.data.rows.length === 0 && <tr><td className="p-6 text-center text-slate-500">Nothing here.</td></tr>}{d.data.rows.map((r: any, i: number) => <tr key={i} className="border-b last:border-0">{cols.map(c => <td key={c} className="whitespace-nowrap p-3">{fmt(c, r[c])}</td>)}</tr>)}</tbody></table></Card>}
    {d.data && <Pager total={d.data.total} page={page} size={25} set={setPage} />}</div>
}
void api
