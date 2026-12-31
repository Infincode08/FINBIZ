import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { actionName, actorName, day, dt, lastDay, post, put, rs, saveCsv, useApi } from '../api'
import {
  Btn,
  Card,
  Failed,
  Field,
  Head,
  Modal,
  Pager,
  Pill,
  Section,
  Select,
  Spinner,
  statusTone,
  Tabs,
  toast,
  errMsg,
  useAction,
} from '../ui'

const TABS = ['Overview', 'Payments', 'Shop data', 'Activity'] as const
const RES = ['items', 'customers', 'bills', 'expenses', 'employees', 'purchases', 'payments']
const MONEY = /(_paise|^total$|^paid$|^amount$|amount_paid|^cost$)/
const BLOCK: Record<string, string> = {
  suspend: 'The shop becomes view-only. Nothing can be billed or changed.',
  deactivate: 'Everyone is signed out and the shop is blocked until you reactivate it.',
}
type Act = 'approve' | 'reject' | 'suspend' | 'reactivate' | 'deactivate' | 'activate'

export default function ShopDetail() {
  const { id } = useParams()
  const d = useApi(`/admin/shops/${id}`)
  const [tab, setTab] = useState<(typeof TABS)[number]>('Overview'),
    [act, setAct] = useState<Act | null>(null),
    [reason, setReason] = useState('')
  const a = useAction()
  if (d.loading && !d.data) return <Spinner />
  if (d.error) return <Failed e={d.error} retry={d.reload} />
  const { shop: s, owner, counts, team, modules, payments, subscriptionEvents, recentActivity } = d.data
  const expired = s.status === 'active' && (!s.sub_expires_at || new Date(s.sub_expires_at) <= new Date())
  const shown = expired ? 'expired' : s.status
  const actions: Act[] =
    (
      {
        pending: ['approve', 'reject'],
        active: ['suspend', 'deactivate'],
        suspended: ['reactivate', 'deactivate'],
        deactivated: ['reactivate'],
        rejected: [],
      } as Record<string, Act[]>
    )[s.status] ?? []
  const needsReason = act === 'reject' || act === 'suspend' || act === 'deactivate'
  const go = async () => {
    const r = await a.run(() => post(`/admin/shops/${id}/action`, { action: act, reason: reason || undefined }), 'Done')
    if (r) {
      setAct(null)
      setReason('')
      d.reload()
    }
  }
  return (
    <div>
      <Head
        back={
          <Link to="/shops" className="mb-1 inline-block font-medium text-white/85 hover:text-white hover:underline">
            Back to shopkeepers
          </Link>
        }
        tabs={<Tabs bar items={TABS.map(t => [t, t])} value={tab} onChange={t => setTab(t as typeof tab)} />}
        title={
          <>
            {s.name}{' '}
            <span className="ml-1 align-middle text-base">
              <Pill tone={statusTone(shown)}>{shown}</Pill>
            </span>
          </>
        }
        sub={[owner?.name, s.city].filter(Boolean).join(', ')}
      >
        {actions
          .filter(x => !BLOCK[x])
          .map(x => (
            <Btn key={x} variant={x === 'reject' ? 'ghost' : 'green'} onClick={() => setAct(x)}>
              {x[0].toUpperCase() + x.slice(1)} shop
            </Btn>
          ))}
      </Head>
      {s.status_reason && <p className="mb-4 rounded-lg bg-amber-100 p-3">Note shown to the shopkeeper: {s.status_reason}</p>}
      {payments.some((p: any) => p.status === 'pending') && (
        <Link
          to={`/payments?open=${payments.find((p: any) => p.status === 'pending').id}`}
          className="mb-4 block rounded-lg bg-amber-100 p-3 font-semibold text-amber-950 hover:underline"
        >
          This shop has sent a payment. Check it now.
        </Link>
      )}
      <Card className="mb-6 grid grid-cols-2 gap-px overflow-hidden !bg-slate-200 p-0 sm:grid-cols-4">
        {[
          ['Last valid day', lastDay(s.sub_expires_at)],
          [
            'Mobile',
            <a key="m" href={`tel:${s.mobile}`} className="text-brand hover:underline">
              {s.mobile}
            </a>,
          ],
          [
            'Email',
            <a key="e" href={`mailto:${owner?.email}`} className="break-all text-brand hover:underline">
              {owner?.email}
            </a>,
          ],
          ['Joined', day(s.created_at)],
        ].map(([k, v]) => (
          <div key={String(k)} className="bg-white px-5 py-3">
            <p className="text-sm text-slate-600">{k}</p>
            <p className="tnum font-semibold">{v}</p>
          </div>
        ))}
      </Card>
      {tab === 'Overview' && (
        <div className="space-y-8 pt-2">
          <div className="grid gap-x-4 gap-y-8 lg:grid-cols-2">
            <Section title="Subscription">
              <Card>
                <SubForm id={id!} status={s.status} reload={d.reload} />
              </Card>
            </Section>
            <Section title="Subscription history">
              <Card className="p-0">
                {subscriptionEvents.length === 0 ? (
                  <p className="p-5 text-slate-600">Nothing yet.</p>
                ) : (
                  <ul className="max-h-96 divide-y divide-slate-200 overflow-y-auto">
                    {subscriptionEvents.map((e: any) => (
                      <li key={e.id} className="px-5 py-3">
                        <div className="flex justify-between gap-3">
                          <span className="font-medium">{actionName(e.action)}</span>
                          <span className="tnum text-sm text-slate-600">{dt(e.created_at)}</span>
                        </div>
                        {e.to_expires_at && (
                          <p className="text-sm text-slate-600">
                            Last day {lastDay(e.to_expires_at)}
                            {e.from_expires_at && `, was ${lastDay(e.from_expires_at)}`}
                          </p>
                        )}
                        {e.note && <p className="text-sm text-slate-600">{e.note}</p>}
                        <p className="text-sm text-slate-500">By {e.admin_email ?? 'the system'}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </Section>
            <Section title="How much they use it">
              <Card>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
                  {[
                    ['Total sales', rs(counts.sales)],
                    ['Bills', counts.bills],
                    ['Products', counts.items],
                    ['Customers', counts.customers],
                    ['Employees', counts.employees],
                    ['Last bill', dt(counts.last_bill_at)],
                    ['Last seen', dt(counts.last_seen_at)],
                  ].map(([k, v]) => (
                    <div key={String(k)}>
                      <dt className="text-sm text-slate-600">{k}</dt>
                      <dd className="tnum font-semibold">{v}</dd>
                    </div>
                  ))}
                </dl>
              </Card>
            </Section>
            <Section title="Team">
              <Card className="p-0">
                <ul className="divide-y divide-slate-200">
                  {team.map((m: any) => (
                    <li key={m.email} className="flex justify-between gap-3 px-5 py-2.5">
                      <span className="min-w-0">
                        <span className="block font-medium">{m.name}</span>
                        <span className="block truncate text-sm text-slate-600">{m.email}</span>
                      </span>
                      <span className="capitalize text-slate-600">
                        {m.role}
                        {!m.active && ' (off)'}
                      </span>
                    </li>
                  ))}
                </ul>
              </Card>
            </Section>
          </div>
          <Modules id={id!} modules={modules} reload={d.reload} />
          {actions.some(x => BLOCK[x]) && (
            <Section title="Restrict this shop">
              <Card className="divide-y divide-slate-200 p-0">
                {actions
                  .filter(x => BLOCK[x])
                  .map(x => (
                    <div key={x} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                      <div>
                        <p className="font-medium capitalize">{x}</p>
                        <p className="text-sm text-slate-600">{BLOCK[x]}</p>
                      </div>
                      <Btn variant="ghost" className="capitalize !text-red-700" onClick={() => setAct(x)}>
                        {x}
                      </Btn>
                    </div>
                  ))}
              </Card>
            </Section>
          )}
        </div>
      )}

      {tab === 'Payments' && (
        <Card className="overflow-x-auto p-0">
          <table className="table min-w-[560px]">
            <thead>
              <tr>
                <th>Submitted</th>
                <th>UTR</th>
                <th>Status</th>
                <th className="!text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {payments.length === 0 && (
                <tr>
                  <td colSpan={4} className="!py-10 text-center text-slate-600">
                    No payments yet.
                  </td>
                </tr>
              )}
              {payments.map((p: any) => (
                <tr key={p.id}>
                  <td className="tnum">{dt(p.created_at)}</td>
                  <td>
                    <Link to={`/payments?status=${p.status}&open=${p.id}`} className="tnum font-medium text-brand hover:underline">
                      {p.utr}
                    </Link>
                  </td>
                  <td>
                    <Pill tone={statusTone(p.status)}>{p.status}</Pill>
                  </td>
                  <td className="tnum text-right font-medium">{rs(p.amount_paise)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {tab === 'Shop data' && <DataTab id={id!} />}
      {tab === 'Activity' && (
        <>
          <Card className="p-0">
            <table className="table">
              <tbody>
                {recentActivity.map((l: any) => (
                  <tr key={l.id}>
                    <td className="font-medium">{actionName(l.action)}</td>
                    <td className="text-slate-600">{actorName(l.actor_type)}</td>
                    <td className="tnum text-right text-slate-600">{dt(l.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          <Link to={`/audit?shopId=${id}`} className="mt-3 inline-block font-semibold text-brand hover:underline">
            Full audit log for this shop
          </Link>
        </>
      )}

      {act && (
        <Modal title={`${act[0].toUpperCase() + act.slice(1)} ${s.name}?`} onClose={() => setAct(null)}>
          <p className="mb-4 text-slate-700">
            {act === 'approve'
              ? 'The shop can sign in and see everything, but needs a subscription (approved payment or time you grant) to make changes.'
              : act === 'reject'
                ? 'The shopkeeper is signed out and cannot use the app.'
                : act === 'deactivate'
                  ? 'All sessions end now. The shop is blocked until you reactivate it.'
                  : act === 'suspend'
                    ? 'The shop becomes view-only.'
                    : 'The shop returns to active.'}
          </p>
          {needsReason && (
            <Field
              label="Reason (the shopkeeper can see this)"
              value={reason}
              onChange={e => setReason(e.target.value)}
              error={a.fields.reason}
            />
          )}
          <div className="flex justify-end gap-2">
            <Btn variant="ghost" onClick={() => setAct(null)}>
              Cancel
            </Btn>
            <Btn busy={a.busy} variant={needsReason ? 'danger' : 'primary'} onClick={go}>
              {act[0].toUpperCase() + act.slice(1)}
            </Btn>
          </div>
        </Modal>
      )}
    </div>
  )
}

function SubForm({ id, status, reload }: { id: string; status: string; reload: () => void }) {
  const [mode, setMode] = useState('extend'),
    [n, setN] = useState('1'),
    [unit, setUnit] = useState('months'),
    [last, setLast] = useState(''),
    [note, setNote] = useState('')
  const a = useAction()
  const [sure, setSure] = useState(false)
  if (status === 'rejected') return <p className="text-slate-600">Rejected shops cannot have a subscription.</p>
  const body: any = { mode, note: note || undefined }
  if (mode === 'extend') body[unit] = Number(n)
  if (mode === 'set_expiry') body.lastDay = last
  const apply = async () => {
    const r = await a.run(() => post(`/admin/shops/${id}/subscription`, body), 'Subscription updated')
    if (r) {
      setSure(false)
      reload()
    }
  }
  return (
    <div>
      <Select label="Change" value={mode} onChange={e => setMode(e.target.value)}>
        <option value="extend">Add time</option>
        <option value="set_expiry">Set an exact last valid day</option>
        <option value="expire_now">End the subscription now</option>
      </Select>
      {mode === 'extend' && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Field label="How many" type="number" min={1} value={n} onChange={e => setN(e.target.value)} />
            <Select label="Unit" value={unit} onChange={e => setUnit(e.target.value)}>
              <option value="months">Months</option>
              <option value="days">Days</option>
            </Select>
          </div>
          <p className="-mt-2 mb-4 text-sm text-slate-600">Added after the current last day, or from today if it has ended.</p>
        </>
      )}
      {mode === 'set_expiry' && (
        <Field
          label="Last valid day"
          type="date"
          value={last}
          onChange={e => setLast(e.target.value)}
          hint="The shop works through the end of this day (shop time)."
          error={a.fields.lastDay}
        />
      )}
      <Field label="Note (optional)" value={note} onChange={e => setNote(e.target.value)} />
      <Btn
        busy={a.busy}
        variant={mode === 'expire_now' ? 'danger' : 'primary'}
        onClick={() => (mode === 'expire_now' ? setSure(true) : apply())}
      >
        {{ extend: 'Add time', set_expiry: 'Set last day', expire_now: 'End subscription' }[mode]}
      </Btn>
      {sure && (
        <Modal title="End this subscription now?" onClose={() => setSure(false)}>
          <p className="mb-4 text-slate-700">The shop becomes view-only straight away.</p>
          <div className="flex justify-end gap-2">
            <Btn variant="ghost" onClick={() => setSure(false)}>
              Keep it
            </Btn>
            <Btn variant="danger" busy={a.busy} onClick={apply}>
              End subscription
            </Btn>
          </div>
        </Modal>
      )}
    </div>
  )
}

const MODULE: Record<string, string> = { whatsapp: 'WhatsApp', qr: 'QR codes' }
function Modules({ id, modules, reload }: { id: string; modules: { module: string; enabled: boolean }[]; reload: () => void }) {
  return (
    <Section title="Features for this shop" hint="A feature you turn off disappears from the shopkeeper's app.">
      <Card>
        <div className="grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-3 lg:grid-cols-4">
          {modules.map(m => (
            <label key={m.module} className="flex min-h-10 cursor-pointer items-center gap-2.5 capitalize">
              <input
                type="checkbox"
                checked={m.enabled}
                onChange={async e => {
                  try {
                    await put(`/admin/shops/${id}/modules`, { [m.module]: e.target.checked })
                    reload()
                  } catch (x) {
                    toast(errMsg(x), true)
                  }
                }}
                className="h-5 w-5 rounded border-slate-400 text-brand"
              />
              {MODULE[m.module] ?? m.module}
            </label>
          ))}
        </div>
      </Card>
    </Section>
  )
}

function DataTab({ id }: { id: string }) {
  const [res, setRes] = useState('bills'),
    [page, setPage] = useState(0)
  const d = useApi(`/admin/shops/${id}/data/${res}?limit=25&offset=${page * 25}`)
  const cols: string[] = d.data?.rows[0] ? Object.keys(d.data.rows[0]) : []
  const fmt = (c: string, v: unknown) =>
    v == null ? '—' : MONEY.test(c) ? rs(v as number) : /(_at|_on|date)$/.test(c) ? dt(v as string) : String(v)
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <select
          value={res}
          onChange={e => {
            setRes(e.target.value)
            setPage(0)
          }}
          aria-label="What to show"
          className="h-10 rounded-lg border-slate-300 text-[15px] capitalize"
        >
          {RES.map(r => (
            <option key={r}>{r}</option>
          ))}
        </select>
        <p className="flex-1 text-sm text-slate-600">View only. Every view and export is written to the audit log.</p>
        <Btn
          variant="ghost"
          onClick={() => saveCsv(`/admin/shops/${id}/data/${res}?format=csv`, `shop${id}-${res}.csv`).catch(e => toast(errMsg(e), true))}
        >
          Export CSV
        </Btn>
      </div>
      {d.loading && !d.data && <Spinner />}
      {d.error && <Failed e={d.error} retry={d.reload} />}
      {d.data && (
        <Card className="overflow-x-auto p-0">
          <table className="table">
            <thead>
              <tr>
                {cols.map(c => (
                  <th key={c} className="first-letter:uppercase">
                    {c.replace(/_paise$/, '').replace(/_/g, ' ')}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {d.data.rows.length === 0 && (
                <tr>
                  <td className="!py-10 text-center text-slate-600">Nothing here.</td>
                </tr>
              )}
              {d.data.rows.map((r: any, i: number) => (
                <tr key={i}>
                  {cols.map(c => (
                    <td key={c} className="tnum whitespace-nowrap">
                      {fmt(c, r[c])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      {d.data && <Pager total={d.data.total} page={page} size={25} set={setPage} />}
    </div>
  )
}
