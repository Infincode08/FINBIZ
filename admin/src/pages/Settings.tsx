import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import { api, post, put, rs, toPaise, useApi } from '../api'
import type { Admin } from '../main'
import { AuthImg, Btn, Card, Failed, Field, Head, Section, Spinner, toast, useAction } from '../ui'

export default function Settings({ admin, reload }: { admin: Admin; reload: () => void }) {
  const d = useApi('/admin/settings')
  if (d.loading && !d.data) return <Spinner />
  if (d.error) return <Failed e={d.error} retry={d.reload} />
  const { settings, plans } = d.data
  return (
    <div className="max-w-3xl space-y-10">
      <div className="-mb-4">
        <Head title="Settings" />
      </div>
      <PaymentCard v={settings.payment ?? {}} reload={d.reload} />
      <Plans plans={plans} reload={d.reload} />
      <Support v={settings.support ?? {}} reload={d.reload} />
      <Security admin={admin} reload={reload} />
    </div>
  )
}

function PaymentCard({ v, reload }: { v: any; reload: () => void }) {
  const [f, setF] = useState({ upiId: v.upiId ?? '', payeeName: v.payeeName ?? '', instructions: v.instructions ?? '' })
  const a = useAction(),
    q = useAction()
  const [ver, setVer] = useState(0)
  return (
    <Section title="How shopkeepers pay you" hint="They pay this UPI ID, then send you the UTR. Nothing activates until you approve.">
      <Card>
        <div className="grid gap-x-4 sm:grid-cols-2">
          <Field label="UPI ID" value={f.upiId} onChange={e => setF({ ...f, upiId: e.target.value })} error={a.fields.upiId} />
          <Field
            label="Payee name"
            value={f.payeeName}
            onChange={e => setF({ ...f, payeeName: e.target.value })}
            error={a.fields.payeeName}
          />
        </div>
        <Field label="Instructions (optional)" value={f.instructions} onChange={e => setF({ ...f, instructions: e.target.value })} />
        <Btn
          busy={a.busy}
          onClick={async () => {
            const r = await a.run(() => put('/admin/settings/payment', f), 'Saved')
            if (r) reload()
          }}
        >
          Save payment details
        </Btn>
        <div className="mt-6 border-t border-slate-200 pt-5">
          <p className="mb-2 font-medium">UPI QR code</p>
          {v.qrFileId ? (
            <AuthImg
              key={ver}
              path={`/admin/files/${v.qrFileId}`}
              alt="Current payment QR"
              className="mb-3 h-40 w-40 rounded-lg border object-contain"
            />
          ) : (
            <p className="mb-3 text-slate-600">No QR code uploaded yet.</p>
          )}
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            aria-label="Upload QR"
            onChange={async e => {
              const file = e.target.files?.[0]
              if (!file) return
              const r = await q.run(
                () => api('/admin/settings/payment/qr', { method: 'POST', raw: file, contentType: file.type }),
                'QR uploaded',
              )
              if (r) {
                setVer(x => x + 1)
                reload()
              }
            }}
            className="block w-full file:mr-3 file:h-10 file:rounded-lg file:border-0 file:bg-brand-soft file:px-4 file:font-semibold file:text-brand"
          />
        </div>
      </Card>
    </Section>
  )
}
function Support({ v, reload }: { v: any; reload: () => void }) {
  const [f, setF] = useState({ email: v.email ?? '', phone: v.phone ?? '', whatsapp: v.whatsapp ?? '' })
  const a = useAction()
  return (
    <Section title="Support contact" hint="Shown to shopkeepers in the app under Help & support.">
      <Card>
        <div className="grid gap-x-4 sm:grid-cols-3">
          <Field label="Email" type="email" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} />
          <Field label="Phone" type="tel" value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} />
          <Field label="WhatsApp" type="tel" value={f.whatsapp} onChange={e => setF({ ...f, whatsapp: e.target.value })} />
        </div>
        <Btn
          busy={a.busy}
          onClick={async () => {
            const r = await a.run(() => put('/admin/settings/support', f), 'Saved')
            if (r) reload()
          }}
        >
          Save support contact
        </Btn>
      </Card>
    </Section>
  )
}
function Plans({ plans, reload }: { plans: any[]; reload: () => void }) {
  const [edit, setEdit] = useState<Record<number, { name: string; days: string; price: string; active: boolean }>>({})
  const a = useAction()
  const cur = (p: any) =>
    edit[p.id] ?? { name: p.name, days: String(p.duration_days), price: String(p.price_paise / 100), active: p.active }
  const set = (p: any, k: string, val: string | boolean) => setEdit({ ...edit, [p.id]: { ...cur(p), [k]: val } })
  return (
    <Section title="Plans and prices" hint="Changes apply to new payments only. Past payments keep their price.">
      <Card>
        <div className="space-y-4 divide-y divide-slate-200 sm:-mb-4 sm:space-y-0 sm:divide-y-0">
          {plans.map(p => {
            const c = cur(p)
            return (
              <div key={p.id} className="grid grid-cols-2 items-end gap-x-3 pt-4 first:pt-0 sm:grid-cols-6 sm:pt-0">
                <div className="sm:col-span-2">
                  <Field label="Name" value={c.name} onChange={e => set(p, 'name', e.target.value)} />
                </div>
                <Field label="Days" type="number" value={c.days} onChange={e => set(p, 'days', e.target.value)} />
                <Field label="Price (₹)" inputMode="decimal" value={c.price} onChange={e => set(p, 'price', e.target.value)} />
                <label className="mb-4 flex h-10 items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={c.active}
                    onChange={e => set(p, 'active', e.target.checked)}
                    className="h-5 w-5 rounded border-slate-400 text-brand"
                  />
                  On sale
                </label>
                <Btn
                  className="mb-4"
                  busy={a.busy}
                  variant="soft"
                  onClick={async () => {
                    const price = toPaise(c.price)
                    if (!price) return toast('Enter a valid price', true)
                    const r = await a.run(
                      () =>
                        put(`/admin/plans/${p.id}`, { name: c.name, durationDays: Number(c.days), pricePaise: price, active: c.active }),
                      `Saved ${rs(price)} plan`,
                    )
                    if (r) reload()
                  }}
                >
                  Save
                </Btn>
              </div>
            )
          })}
        </div>
      </Card>
    </Section>
  )
}
function Security({ admin, reload }: { admin: Admin; reload: () => void }) {
  const [pw, setPw] = useState({ currentPassword: '', password: '' })
  const a = useAction(),
    m = useAction(),
    c = useAction()
  const [mfa, setMfa] = useState<{ secret: string; otpauth: string } | null>(null),
    [img, setImg] = useState(''),
    [code, setCode] = useState('')
  useEffect(() => {
    if (mfa) QRCode.toDataURL(mfa.otpauth, { margin: 1, width: 200 }).then(setImg)
  }, [mfa])
  return (
    <Section title="Your sign-in">
      <Card>
        <p className="font-medium">
          Two-step sign in is <span className={admin.mfa ? 'text-green-800' : 'text-amber-800'}>{admin.mfa ? 'on' : 'off'}</span>
        </p>
        <p className="mb-3 text-sm text-slate-600">Asks for a code from an authenticator app each time you sign in.</p>
        {!admin.mfa && !mfa && (
          <Btn
            variant="soft"
            busy={m.busy}
            onClick={async () => {
              const r = await m.run(() => post('/admin/auth/mfa/start'))
              if (r) setMfa(r)
            }}
          >
            Turn on two-step sign in
          </Btn>
        )}
        {mfa && (
          <div className="mb-4 rounded-lg bg-slate-100 p-4">
            <p className="mb-2">Scan this with Google Authenticator, Authy or similar, then type the 6-digit code.</p>
            {img && <img src={img} alt="Authenticator QR code" className="mb-2 h-48 w-48" />}
            <p className="mb-2 break-all text-sm text-slate-600">
              Or enter this key by hand: <span className="font-medium">{mfa.secret}</span>
            </p>
            <Field
              label="6-digit code"
              inputMode="numeric"
              maxLength={6}
              value={code}
              onChange={e => setCode(e.target.value.replace(/\D/g, ''))}
              error={c.fields.code}
            />
            <Btn
              busy={c.busy}
              onClick={async () => {
                const r = await c.run(() => post('/admin/auth/mfa/confirm', { code }), 'Two-step sign in is on')
                if (r) {
                  setMfa(null)
                  reload()
                }
              }}
            >
              Confirm
            </Btn>
          </div>
        )}
        <h3 className="mb-3 mt-6 border-t border-slate-200 pt-5 font-medium">Change password</h3>
        <div className="grid gap-x-4 sm:grid-cols-2">
          <Field
            label="Current password"
            type="password"
            autoComplete="current-password"
            value={pw.currentPassword}
            onChange={e => setPw({ ...pw, currentPassword: e.target.value })}
          />
          <Field
            label="New password"
            type="password"
            autoComplete="new-password"
            value={pw.password}
            onChange={e => setPw({ ...pw, password: e.target.value })}
            error={a.fields.password}
            hint="At least 8 characters with letters and numbers. Other sessions are signed out."
          />
        </div>
        <Btn
          busy={a.busy}
          onClick={async () => {
            const r = await a.run(() => post('/admin/auth/password', pw), 'Password changed')
            if (r) setPw({ currentPassword: '', password: '' })
          }}
        >
          Change password
        </Btn>
      </Card>
    </Section>
  )
}
