import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { dt, lastDay, post, rs, saveCsv, toPaise, useApi } from '../api'
import { AuthImg, Btn, Card, Failed, Field, Modal, Pager, Pill, Spinner, statusTone, toast, errMsg, useAction } from '../ui'

export default function Payments() {
  const [sp, setSp] = useSearchParams(); const status = sp.get('status') ?? 'pending'
  const [q, setQ] = useState(''), [page, setPage] = useState(0), [open, setOpen] = useState<number | null>(sp.get('open') ? Number(sp.get('open')) : null)
  const d = useApi(`/admin/payments?limit=25&offset=${page * 25}${status !== 'all' ? `&status=${status}` : ''}${q ? `&q=${encodeURIComponent(q)}` : ''}`)
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><h1 className="text-2xl font-bold">Payments</h1><Btn variant="soft" onClick={() => saveCsv('/admin/payments.csv', 'payments.csv').catch(e => toast(errMsg(e), true))}>Export CSV</Btn></div>
      <div className="mb-4 flex flex-wrap items-center gap-2"><input value={q} onChange={e => { setQ(e.target.value); setPage(0) }} placeholder="Search UTR or shop" aria-label="Search" className="h-10 w-full rounded-lg border-slate-300 text-sm sm:w-64" />
        {['pending', 'approved', 'rejected', 'all'].map(f => <button key={f} onClick={() => { setSp({ status: f }); setPage(0) }} className={`h-9 rounded-full px-4 text-sm font-medium capitalize ${status === f ? 'bg-brand text-white' : 'bg-white ring-1 ring-slate-200'}`}>{f}</button>)}</div>
      {d.loading && !d.data && <Spinner />}{d.error && <Failed e={d.error} retry={d.reload} />}
      {d.data && <Card className="overflow-x-auto !p-0"><table className="w-full min-w-[720px] text-left text-sm"><thead className="border-b bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="p-3">Submitted</th><th className="p-3">Shop</th><th className="p-3">UTR</th><th className="p-3">Plan amount</th><th className="p-3">Status</th><th className="p-3" /></tr></thead>
        <tbody>{d.data.payments.length === 0 && <tr><td colSpan={6} className="p-8 text-center text-slate-500">{status === 'pending' ? 'Nothing waiting for you. 🎉' : 'No payments.'}</td></tr>}
          {d.data.payments.map((p: any) => <tr key={p.id} className="border-b last:border-0 hover:bg-slate-50"><td className="p-3">{dt(p.created_at)}</td><td className="p-3"><Link to={`/shops/${p.shop_id}`} className="font-semibold text-brand hover:underline">{p.shop_name}</Link><div className="text-xs text-slate-500">{p.shop_mobile}</div></td><td className="p-3 font-mono">{p.utr}</td><td className="p-3 tnum">{rs(p.amount_paise)} · {p.duration_days}d</td><td className="p-3"><Pill tone={statusTone(p.status)}>{p.status}</Pill></td><td className="p-3 text-right"><Btn variant={p.status === 'pending' ? 'primary' : 'ghost'} onClick={() => setOpen(p.id)}>{p.status === 'pending' ? 'Review' : 'View'}</Btn></td></tr>)}</tbody></table></Card>}
      {d.data && <Pager total={d.data.total} page={page} size={25} set={setPage} />}
      {open && <Review id={open} onClose={() => { setOpen(null); sp.delete('open'); setSp(sp) }} done={() => { setOpen(null); d.reload() }} />}
    </div>)
}

function Review({ id, onClose, done }: { id: number; onClose: () => void; done: () => void }) {
  const d = useApi(`/admin/payments/${id}`); const a = useAction()
  const [amt, setAmt] = useState(''), [days, setDays] = useState(''), [note, setNote] = useState(''), [mode, setMode] = useState<'approve' | 'reject'>('approve')
  const p = d.data?.payment
  useEffect(() => { if (p) { setAmt(String(p.amount_paise / 100)); setDays(String(p.duration_days)) } }, [p])
  if (!p) return <Modal title="Payment" onClose={onClose}>{d.error ? <Failed e={d.error} /> : <Spinner />}</Modal>
  const pending = p.status === 'pending'
  const approve = async () => { const v = toPaise(amt); if (!v) return toast('Enter the amount you actually received', true); const r = await a.run(() => post(`/admin/payments/${id}/approve`, { amountPaise: v, days: days ? Number(days) : undefined, note: note || undefined })); if (r) { toast(`Approved. Valid until ${lastDay(r.expiresAt)}`); done() } }
  const reject = async () => { const r = await a.run(() => post(`/admin/payments/${id}/reject`, { note }), 'Payment rejected'); if (r) done() }
  return <Modal title={`Payment ${p.utr}`} onClose={onClose}>
    <dl className="mb-4 grid grid-cols-2 gap-3 text-sm"><div><dt className="text-slate-500">Shop</dt><dd className="font-semibold">{p.shop_name}</dd></div><div><dt className="text-slate-500">Owner</dt><dd>{p.owner_name} · {p.shop_mobile}</dd></div>
      <div><dt className="text-slate-500">Plan</dt><dd>{rs(p.amount_paise)} for {p.duration_days} days</dd></div><div><dt className="text-slate-500">Current last day</dt><dd>{lastDay(p.sub_expires_at)}</dd></div>
      <div><dt className="text-slate-500">Submitted</dt><dd>{dt(p.created_at)}</dd></div><div><dt className="text-slate-500">Status</dt><dd><Pill tone={statusTone(p.status)}>{p.status}</Pill></dd></div></dl>
    {d.data.screenshotUrl ? <div className="mb-4"><p className="mb-1 text-sm font-medium">Payment screenshot</p><AuthImg path={d.data.screenshotUrl} alt="Payment screenshot" className="max-h-72 rounded-lg border" /></div> : <p className="mb-4 text-sm text-slate-500">No screenshot was attached.</p>}
    {p.admin_note && <p className="mb-4 rounded-lg bg-slate-100 p-3 text-sm">Note: {p.admin_note}</p>}
    {pending ? <>
      <div className="mb-3 flex gap-2"><button onClick={() => setMode('approve')} className={`h-9 rounded-full px-4 text-sm font-medium ${mode === 'approve' ? 'bg-brand text-white' : 'bg-slate-100'}`}>Approve</button><button onClick={() => setMode('reject')} className={`h-9 rounded-full px-4 text-sm font-medium ${mode === 'reject' ? 'bg-red-600 text-white' : 'bg-slate-100'}`}>Reject</button></div>
      {mode === 'approve' ? <><p className="mb-3 text-sm text-slate-600">Approve only after you see this UTR in your bank. This starts or extends the subscription.</p><div className="grid grid-cols-2 gap-3"><Field label="Amount received (₹)" inputMode="decimal" value={amt} onChange={e => setAmt(e.target.value)} error={a.fields.amountPaise} /><Field label="Days to grant" type="number" value={days} onChange={e => setDays(e.target.value)} /></div><Field label="Note (optional)" value={note} onChange={e => setNote(e.target.value)} /><Btn busy={a.busy} className="w-full" onClick={approve}>Approve and activate</Btn></>
        : <><Field label="Reason (the shopkeeper will see this)" value={note} onChange={e => setNote(e.target.value)} error={a.fields.note} /><Btn busy={a.busy} variant="danger" className="w-full" onClick={reject}>Reject payment</Btn></>}</> : null}
  </Modal>
}
