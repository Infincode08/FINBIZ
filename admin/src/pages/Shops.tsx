import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { lastDay, day, useApi } from '../api'
import { Card, Face, Failed, Head, Pager, Pill, Search, Spinner, statusTone, Tabs } from '../ui'

const FILTERS: [string, string][] = [
  ['', 'All'],
  ['pending', 'Waiting for approval'],
  ['active', 'Active'],
  ['expired', 'Expired'],
  ['suspended', 'Suspended'],
  ['deactivated', 'Deactivated'],
  ['rejected', 'Rejected'],
]
export default function Shops() {
  const [sp, setSp] = useSearchParams()
  const status = sp.get('status') ?? ''
  const [q, setQ] = useState(''),
    [page, setPage] = useState(0),
    [sort, setSort] = useState('created')
  const d = useApi(
    `/admin/shops?limit=25&offset=${page * 25}&sort=${sort}${q ? `&q=${encodeURIComponent(q)}` : ''}${status ? `&status=${status}` : ''}`,
  )
  return (
    <div>
      <Head
        title="Shopkeepers"
        tabs={
          <Tabs
            bar
            items={FILTERS}
            value={status}
            onChange={f => {
              setSp(f ? { status: f } : {})
              setPage(0)
            }}
          />
        }
      >
        <Search
          label="Search shop, owner, email or mobile"
          value={q}
          onChange={v => {
            setQ(v)
            setPage(0)
          }}
        />
        <select
          value={sort}
          onChange={e => setSort(e.target.value)}
          aria-label="Sort by"
          className="h-10 rounded-lg border-slate-300 text-[15px]"
        >
          <option value="created">Newest first</option>
          <option value="expiry">Last valid day</option>
          <option value="name">Name</option>
          <option value="city">City</option>
        </select>
      </Head>
      {d.loading && !d.data && <Spinner />}
      {d.error && <Failed e={d.error} retry={d.reload} />}
      {d.data && (
        <Card className="overflow-x-auto p-0">
          <table className="table sm:min-w-[760px]">
            <thead>
              <tr>
                <th>Shop</th>
                <th className="max-sm:hidden">Owner</th>
                <th className="max-sm:hidden">City</th>
                <th>Status</th>
                <th>Last valid day</th>
                <th className="max-sm:hidden">Joined</th>
              </tr>
            </thead>
            <tbody>
              {d.data.shops.length === 0 && (
                <tr>
                  <td colSpan={6} className="!py-10 text-center text-slate-600">
                    {q ? 'No shopkeeper matches your search.' : 'No shopkeepers here.'}
                  </td>
                </tr>
              )}
              {d.data.shops.map((s: any) => (
                <tr key={s.id}>
                  <td>
                    <div className="flex gap-3">
                      <span className="max-sm:hidden">
                        <Face name={s.name} />
                      </span>
                      <div>
                        <Link to={`/shops/${s.id}`} className="font-semibold text-brand hover:underline">
                          {s.name}
                        </Link>
                        {s.pending_payments > 0 && (
                          <Link to="/payments" className="block text-sm font-medium text-amber-800 hover:underline">
                            Payment to check
                          </Link>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="max-sm:hidden">
                    {s.owner_name}
                    <div className="text-sm text-slate-600">{s.owner_email}</div>
                    <div className="tnum text-sm text-slate-600">{s.mobile}</div>
                  </td>
                  <td className="max-sm:hidden">{s.city ?? ''}</td>
                  <td>
                    <Pill tone={statusTone(s.display_status)}>{s.display_status}</Pill>
                  </td>
                  <td className="tnum whitespace-nowrap">{lastDay(s.sub_expires_at)}</td>
                  <td className="tnum whitespace-nowrap max-sm:hidden">{day(s.created_at)}</td>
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
