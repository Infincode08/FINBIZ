import { useEffect, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { dt, lastDay, post, rs, saveCsv, toPaise, useApi } from '../api'
import {
  AuthImg,
  Btn,
  Card,
  Face,
  Failed,
  Field,
  Head,
  Modal,
  Pager,
  Pill,
  Search,
  Spinner,
  statusTone,
  Tabs,
  toast,
  errMsg,
  useAction,
} from '../ui'

export default function Payments() {
  const [sp, setSp] = useSearchParams()
  const status = sp.get('status') ?? 'pending'
  const [q, setQ] = useState(''),
    [page, setPage] = useState(0),
    [open, setOpen] = useState<number | null>(sp.get('open') ? Number(sp.get('open')) : null)
  const d = useApi(
    `/admin/payments?limit=25&offset=${page * 25}${status !== 'all' ? `&status=${status}` : ''}${q ? `&q=${encodeURIComponent(q)}` : ''}`,
  )
  return (
    <div>
      <Head
        title="Payments"
        tabs={
          <Tabs
            bar
            items={[
              ['pending', 'To check'],
              ['approved', 'Approved'],
              ['rejected', 'Rejected'],
              ['all', 'All'],
            ]}
            value={status}
            onChange={f => {
              setSp({ status: f })
              setPage(0)
            }}
          />
        }
      >
        <Search
          label="Search UTR or shop"
          value={q}
          onChange={v => {
            setQ(v)
            setPage(0)
          }}
        />
        <Btn variant="ghost" onClick={() => saveCsv('/admin/payments.csv', 'payments.csv').catch(e => toast(errMsg(e), true))}>
          Export CSV
        </Btn>
      </Head>
      {d.loading && !d.data && <Spinner />}
      {d.error && <Failed e={d.error} retry={d.reload} />}
      {d.data && (
        <Card className="overflow-x-auto p-0">
          <table className="table sm:min-w-[760px]">
            <thead>
              <tr>
                <th className="max-sm:hidden">Submitted</th>
                <th>Shop</th>
                <th className="max-sm:hidden">UTR</th>
                <th className="max-sm:hidden">Plan</th>
                <th className="!text-right">Amount</th>
                <th className="max-sm:hidden">Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {d.data.payments.length === 0 && (
                <tr>
                  <td colSpan={7} className="!py-10 text-center text-slate-600">
                    {q
                      ? 'No payment matches your search.'
                      : status === 'pending'
                        ? 'No payments are waiting for you.'
                        : 'No payments here.'}
                  </td>
                </tr>
              )}
              {d.data.payments.map((p: any) => (
                <tr key={p.id}>
                  <td className="tnum whitespace-nowrap max-sm:hidden">{dt(p.created_at)}</td>
                  <td>
                    <div className="flex gap-3">
                      <span className="max-sm:hidden">
                        <Face name={p.shop_name} />
                      </span>
                      <div>
                        <Link to={`/shops/${p.shop_id}`} className="font-semibold text-brand hover:underline">
                          {p.shop_name}
                        </Link>
                        <div className="tnum text-sm text-slate-600">{p.shop_mobile}</div>
                        <div className="tnum text-sm text-slate-600 sm:hidden">UTR {p.utr}</div>
                      </div>
                    </div>
                  </td>
                  <td className="tnum max-sm:hidden">{p.utr}</td>
                  <td className="max-sm:hidden">{p.duration_days} days</td>
                  <td className="tnum text-right font-semibold">{rs(p.amount_paise)}</td>
                  <td className="max-sm:hidden">
                    <Pill tone={statusTone(p.status)}>{p.status}</Pill>
                  </td>
                  <td className="text-right">
                    <Btn variant={p.status === 'pending' ? 'primary' : 'ghost'} className="!h-9" onClick={() => setOpen(p.id)}>
                      {p.status === 'pending' ? 'Check' : 'View'}
                    </Btn>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      {d.data && <Pager total={d.data.total} page={page} size={25} set={setPage} />}
      {open && (
        <Review
          id={open}
          onClose={() => {
            setOpen(null)
            sp.delete('open')
            setSp(sp)
          }}
          done={() => {
            setOpen(null)
            d.reload()
          }}
        />
      )}
    </div>
  )
}

function Review({ id, onClose, done }: { id: number; onClose: () => void; done: () => void }) {
  const d = useApi(`/admin/payments/${id}`)
  const a = useAction()
  const [amt, setAmt] = useState(''),
    [days, setDays] = useState(''),
    [note, setNote] = useState(''),
    [mode, setMode] = useState<'approve' | 'reject'>('approve')
  const p = d.data?.payment
  useEffect(() => {
    if (p) {
      setAmt(String(p.amount_paise / 100))
      setDays(String(p.duration_days))
    }
  }, [p])
  if (!p)
    return (
      <Modal title="Payment" onClose={onClose}>
        {d.error ? <Failed e={d.error} /> : <Spinner />}
      </Modal>
    )
  const pending = p.status === 'pending'
  const approve = async () => {
    const v = toPaise(amt)
    if (!v) return toast('Enter the amount you actually received', true)
    const r = await a.run(() =>
      post(`/admin/payments/${id}/approve`, { amountPaise: v, days: days ? Number(days) : undefined, note: note || undefined }),
    )
    if (r) {
      toast(`Approved. Valid until ${lastDay(r.expiresAt)}`)
      done()
    }
  }
  const reject = async () => {
    const r = await a.run(() => post(`/admin/payments/${id}/reject`, { note }), 'Payment rejected')
    if (r) done()
  }
  const row = (k: string, v: ReactNode) => (
    <div className="flex justify-between gap-4 py-2">
      <dt className="text-slate-600">{k}</dt>
      <dd className="tnum text-right font-medium">{v}</dd>
    </div>
  )
  return (
    <Modal title={pending ? 'Check this payment' : 'Payment'} onClose={onClose}>
      <dl className="mb-4 divide-y divide-slate-200 border-y border-slate-200">
        {row('UTR', <span className="text-lg font-semibold">{p.utr}</span>)}
        {row('Amount', <span className="text-lg font-semibold">{rs(p.amount_paise)}</span>)}
        {row('Plan', `${p.duration_days} days`)}
        {row('Shop', p.shop_name)}
        {row('Owner', `${p.owner_name}, ${p.shop_mobile}`)}
        {row('Current last day', lastDay(p.sub_expires_at))}
        {row('Submitted', dt(p.created_at))}
        {!pending && row('Status', <Pill tone={statusTone(p.status)}>{p.status}</Pill>)}
      </dl>
      {d.data.screenshotUrl ? (
        <div className="mb-4">
          <p className="mb-1 font-medium">Payment screenshot</p>
          <AuthImg path={d.data.screenshotUrl} alt="Payment screenshot" className="max-h-72 rounded-lg border" />
        </div>
      ) : (
        <p className="mb-4 text-slate-600">No screenshot was attached.</p>
      )}
      {p.admin_note && <p className="mb-4 rounded-lg bg-slate-100 p-3">Note: {p.admin_note}</p>}
      {pending ? (
        <>
          <Tabs
            items={[
              ['approve', 'Approve'],
              ['reject', 'Reject'],
            ]}
            value={mode}
            onChange={m => setMode(m as typeof mode)}
          />
          {mode === 'approve' ? (
            <>
              <p className="mb-4 text-slate-700">
                Approve only after you see this UTR in your bank account. The subscription starts or extends straight away.
              </p>
              <div className="grid grid-cols-2 gap-3">
                <Field
                  label="Amount received (₹)"
                  inputMode="decimal"
                  value={amt}
                  onChange={e => setAmt(e.target.value)}
                  error={a.fields.amountPaise}
                />
                <Field label="Days to grant" type="number" value={days} onChange={e => setDays(e.target.value)} />
              </div>
              <Field label="Note (optional)" value={note} onChange={e => setNote(e.target.value)} />
              <Btn busy={a.busy} variant="green" className="w-full" onClick={approve}>
                Approve and activate
              </Btn>
            </>
          ) : (
            <>
              <Field
                label="Reason (the shopkeeper will see this)"
                value={note}
                onChange={e => setNote(e.target.value)}
                error={a.fields.note}
              />
              <Btn busy={a.busy} variant="danger" className="w-full" onClick={reject}>
                Reject payment
              </Btn>
            </>
          )}
        </>
      ) : null}
    </Modal>
  )
}
