import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { actionName, actorName, dt, useApi } from '../api'
import { Card, Failed, Head, Pager, Spinner } from '../ui'

const GROUPS = [
  ['', 'All actions'],
  ['login', 'Sign-ins'],
  ['password', 'Passwords'],
  ['payment', 'Payments'],
  ['shop.', 'Shops'],
  ['settings', 'Settings'],
  ['export', 'Exports'],
  ['item', 'Products'],
  ['bill', 'Bills'],
  ['team', 'Team'],
  ['permissions', 'Permissions'],
]
/** The saved details as short text: { fields: ['name', 'city'] } gives "Fields: name, city". */
const say = (v: unknown): string =>
  Array.isArray(v)
    ? v.map(say).join(', ')
    : v && typeof v === 'object'
      ? details(v as Record<string, unknown>)
      : /^\d{4}-\d\d-\d\dT/.test(String(v))
        ? dt(String(v))
        : String(v).replace(/^[a-z]+([A-Z][a-z]+)+$/, s => s.replace(/[A-Z]/g, c => ' ' + c.toLowerCase()))
const details = (m: Record<string, unknown>) =>
  Object.entries(m)
    .filter(([, v]) => v != null && v !== '')
    .map(([k, v]) => `${actionName(k.replace(/([A-Z])/g, ' $1').toLowerCase())}: ${say(v)}`)
    .join('; ')

export default function Audit() {
  const [sp] = useSearchParams()
  const shopId = sp.get('shopId')
  const [page, setPage] = useState(0),
    [action, setAction] = useState(''),
    [actor, setActor] = useState('')
  const d = useApi(
    `/admin/audit?limit=50&offset=${page * 50}${shopId ? `&shopId=${shopId}` : ''}${action ? `&action=${encodeURIComponent(action)}` : ''}${actor ? `&actor=${actor}` : ''}`,
  )
  return (
    <div>
      <Head
        title="Audit log"
        sub={
          shopId ? (
            <>
              Shop {d.data?.logs[0]?.shop_name ?? `#${shopId}`}.{' '}
              <Link to="/audit" className="font-medium text-white underline">
                Show all shops
              </Link>
            </>
          ) : (
            'Who did what, and when. Entries cannot be edited.'
          )
        }
      >
        <select
          value={action}
          onChange={e => {
            setAction(e.target.value)
            setPage(0)
          }}
          aria-label="Action"
          className="h-10 rounded-lg border-slate-300 text-[15px]"
        >
          {GROUPS.map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </select>
        <select
          value={actor}
          onChange={e => {
            setActor(e.target.value)
            setPage(0)
          }}
          aria-label="Who"
          className="h-10 rounded-lg border-slate-300 text-[15px]"
        >
          <option value="">Everyone</option>
          <option value="admin">You (owner)</option>
          <option value="user">Shopkeepers</option>
          <option value="system">System</option>
        </select>
      </Head>
      {d.loading && !d.data && <Spinner />}
      {d.error && <Failed e={d.error} retry={d.reload} />}
      {d.data && (
        <Card className="overflow-x-auto p-0">
          <table className="table sm:min-w-[760px]">
            <thead>
              <tr>
                <th>When</th>
                <th>What happened</th>
                <th className="max-sm:hidden">Who</th>
                <th>Shop</th>
                <th className="max-sm:hidden">Network address</th>
              </tr>
            </thead>
            <tbody>
              {d.data.logs.length === 0 && (
                <tr>
                  <td colSpan={5} className="!py-10 text-center text-slate-600">
                    No entries.
                  </td>
                </tr>
              )}
              {d.data.logs.map((l: any) => (
                <tr key={l.id}>
                  <td className="tnum min-w-28 sm:whitespace-nowrap">{dt(l.created_at)}</td>
                  <td className="max-w-md">
                    <span className="font-medium">{actionName(l.action)}</span>
                    {l.meta && Object.keys(l.meta).length > 0 && <p className="break-words text-sm text-slate-600">{details(l.meta)}</p>}
                  </td>
                  <td className="whitespace-nowrap max-sm:hidden">{actorName(l.actor_type)}</td>
                  <td>
                    {l.shop_name && (
                      <Link to={`/shops/${l.shop_id}`} className="text-brand hover:underline">
                        {l.shop_name}
                      </Link>
                    )}
                  </td>
                  <td className="tnum text-sm text-slate-600 max-sm:hidden">{l.ip}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      {d.data && <Pager total={d.data.total} page={page} size={50} set={setPage} />}
    </div>
  )
}
