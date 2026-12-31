import { useEffect } from 'react'
import { dt, useApi } from '../api'
import { Btn, Card, Failed, Head, Spinner } from '../ui'

/** While the server has no email service, the owner reads the codes here and passes them on. */
export default function Codes() {
  const d = useApi('/admin/codes'),
    { reload } = d
  useEffect(() => {
    const h = setInterval(reload, 10_000)
    return () => clearInterval(h)
  }, [reload])
  return (
    <div>
      <Head
        title="Sign-in codes"
        sub="Codes for new shops, password resets and staff invitations. Give a code only to the person who owns that email."
      >
        <Btn variant="ghost" onClick={reload}>
          Refresh
        </Btn>
      </Head>
      {d.loading && !d.data && <Spinner />}
      {d.error && <Failed e={d.error} retry={reload} />}
      {d.data && !d.data.enabled && (
        <Card>
          <p className="text-slate-600">Codes are sent by email, so there is nothing to pass on.</p>
        </Card>
      )}
      {d.data?.enabled && (
        <Card className="overflow-x-auto p-0">
          <table className="table">
            <thead>
              <tr>
                <th>Email</th>
                <th>Code</th>
                <th className="max-sm:hidden">For</th>
                <th>Valid until</th>
              </tr>
            </thead>
            <tbody>
              {d.data.codes.length === 0 && (
                <tr>
                  <td colSpan={4} className="!py-10 text-center text-slate-600">
                    No one is waiting for a code. New codes appear here by themselves.
                  </td>
                </tr>
              )}
              {d.data.codes.map((c: any) => (
                <tr key={c.id}>
                  <td className="break-all font-medium">
                    {c.email}
                    <div className="text-sm text-slate-600 sm:hidden">{c.reason}</div>
                  </td>
                  <td className="tnum text-xl font-semibold tracking-widest">{c.code}</td>
                  <td className="max-sm:hidden">{c.reason}</td>
                  <td className="tnum">{dt(c.validUntil)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  )
}
