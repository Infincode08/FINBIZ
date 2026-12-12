import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import { api, post, put, rs, toPaise, useApi } from '../api'
import type { Admin } from '../main'
import { AuthImg, Btn, Card, Failed, Field, Spinner, toast, useAction } from '../ui'

export default function Settings({ admin, reload }: { admin: Admin; reload: () => void }) {
  const d = useApi('/admin/settings')
  if (d.loading && !d.data) return <Spinner />
  if (d.error) return <Failed e={d.error} retry={d.reload} />
  const { settings, plans } = d.data
  return (
    <div><h1 className="mb-5 text-2xl font-bold">Settings</h1>
      <div className="grid gap-4 lg:grid-cols-2">
        <PaymentCard v={settings.payment ?? {}} reload={d.reload} /><Support v={settings.support ?? {}} reload={d.reload} />
        <Plans plans={plans} reload={d.reload} /><Security admin={admin} reload={reload} /></div></div>)
}

function PaymentCard({ v, reload }: { v: any; reload: () => void }) {
  const [f, setF] = useState({ upiId: v.upiId ?? '', payeeName: v.payeeName ?? '', instructions: v.instructions ?? '' }); const a = useAction(), q = useAction(); const [ver, setVer] = useState(0)
  return <Card><h2 className="mb-1 font-semibold">Payment details shown to shopkeepers</h2><p className="mb-3 text-sm text-slate-500">Shopkeepers pay this UPI ID, then send you the UTR. Nothing activates until you approve.</p>
    <Field label="UPI ID" value={f.upiId} onChange={e => setF({ ...f, upiId: e.target.value })} error={a.fields.upiId} /><Field label="Payee name" value={f.payeeName} onChange={e => setF({ ...f, payeeName: e.target.value })} error={a.fields.payeeName} /><Field label="Instructions (optional)" value={f.instructions} onChange={e => setF({ ...f, instructions: e.target.value })} />
    <Btn busy={a.busy} onClick={async () => { const r = await a.run(() => put('/admin/settings/payment', f), 'Saved'); if (r) reload() }}>Save</Btn>
    <div className="mt-5 border-t pt-4"><p className="mb-2 text-sm font-medium">UPI QR code image</p>{v.qrFileId ? <AuthImg key={ver} path={`/admin/files/${v.qrFileId}`} alt="Current payment QR" className="mb-3 h-40 w-40 rounded-lg border object-contain" /> : <p className="mb-2 text-sm text-slate-500">No QR uploaded yet.</p>}
      <input type="file" accept="image/png,image/jpeg,image/webp" aria-label="Upload QR" onChange={async e => { const file = e.target.files?.[0]; if (!file) return; const r = await q.run(() => api('/admin/settings/payment/qr', { method: 'POST', raw: file, contentType: file.type }), 'QR uploaded'); if (r) { setVer(x => x + 1); reload() } }} className="block w-full text-sm" /></div></Card>
}
function Support({ v, reload }: { v: any; reload: () => void }) {
  const [f, setF] = useState({ email: v.email ?? '', phone: v.phone ?? '', whatsapp: v.whatsapp ?? '' }); const a = useAction()
  return <Card><h2 className="mb-3 font-semibold">Support contact (shown in the app)</h2><Field label="Support email" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} /><Field label="Support phone" value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} /><Field label="Support WhatsApp" value={f.whatsapp} onChange={e => setF({ ...f, whatsapp: e.target.value })} />
    <Btn busy={a.busy} onClick={async () => { const r = await a.run(() => put('/admin/settings/support', f), 'Saved'); if (r) reload() }}>Save</Btn></Card>
}
function Plans({ plans, reload }: { plans: any[]; reload: () => void }) {
  const [edit, setEdit] = useState<Record<number, { name: string; days: string; price: string; active: boolean }>>({}); const a = useAction()
  const cur = (p: any) => edit[p.id] ?? { name: p.name, days: String(p.duration_days), price: String(p.price_paise / 100), active: p.active }
  const set = (p: any, k: string, val: string | boolean) => setEdit({ ...edit, [p.id]: { ...cur(p), [k]: val } })
  return <Card className="lg:col-span-2"><h2 className="mb-1 font-semibold">Plans and prices</h2><p className="mb-3 text-sm text-slate-500">Changes apply to new payments only. Past payments keep the price they were made at.</p>
    <div className="space-y-2">{plans.map(p => { const c = cur(p); return <div key={p.id} className="grid grid-cols-2 items-end gap-3 sm:grid-cols-6"><div className="sm:col-span-2"><Field label="Name" value={c.name} onChange={e => set(p, 'name', e.target.value)} /></div><Field label="Days" type="number" value={c.days} onChange={e => set(p, 'days', e.target.value)} /><Field label="Price (₹)" inputMode="decimal" value={c.price} onChange={e => set(p, 'price', e.target.value)} />
      <label className="mb-3 flex h-10 items-center gap-2 text-sm"><input type="checkbox" checked={c.active} onChange={e => set(p, 'active', e.target.checked)} className="h-4 w-4 rounded text-brand" />On sale</label>
      <Btn className="mb-3" busy={a.busy} variant="soft" onClick={async () => { const price = toPaise(c.price); if (!price) return toast('Enter a valid price', true); const r = await a.run(() => put(`/admin/plans/${p.id}`, { name: c.name, durationDays: Number(c.days), pricePaise: price, active: c.active }), `Saved ${rs(price)} plan`); if (r) reload() }}>Save</Btn></div> })}</div></Card>
}
function Security({ admin, reload }: { admin: Admin; reload: () => void }) {
  const [pw, setPw] = useState({ currentPassword: '', password: '' }); const a = useAction(), m = useAction(), c = useAction()
  const [mfa, setMfa] = useState<{ secret: string; otpauth: string } | null>(null), [img, setImg] = useState(''), [code, setCode] = useState('')
  useEffect(() => { if (mfa) QRCode.toDataURL(mfa.otpauth, { margin: 1, width: 200 }).then(setImg) }, [mfa])
  return <Card><h2 className="mb-3 font-semibold">Your sign-in security</h2>
    <p className="mb-3 text-sm">Two-step sign in (authenticator app): <b className={admin.mfa ? 'text-green-700' : 'text-amber-700'}>{admin.mfa ? 'ON' : 'OFF'}</b></p>
    {!admin.mfa && !mfa && <Btn variant="soft" busy={m.busy} onClick={async () => { const r = await m.run(() => post('/admin/auth/mfa/start')); if (r) setMfa(r) }}>Turn on two-step sign in</Btn>}
    {mfa && <div className="mb-4 rounded-lg bg-slate-50 p-3"><p className="mb-2 text-sm">Scan this with Google Authenticator, Authy or similar, then type the 6-digit code.</p>{img && <img src={img} alt="Authenticator QR code" className="mb-2 h-48 w-48" />}<p className="mb-2 break-all text-xs text-slate-500">Or enter this key by hand: <span className="font-mono">{mfa.secret}</span></p>
      <Field label="6-digit code" inputMode="numeric" maxLength={6} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} error={c.fields.code} /><Btn busy={c.busy} onClick={async () => { const r = await c.run(() => post('/admin/auth/mfa/confirm', { code }), 'Two-step sign in is ON'); if (r) { setMfa(null); reload() } }}>Confirm</Btn></div>}
    <h3 className="mb-2 mt-4 text-sm font-semibold">Change password</h3><Field label="Current password" type="password" autoComplete="current-password" value={pw.currentPassword} onChange={e => setPw({ ...pw, currentPassword: e.target.value })} /><Field label="New password" type="password" autoComplete="new-password" value={pw.password} onChange={e => setPw({ ...pw, password: e.target.value })} error={a.fields.password} hint="At least 8 characters with letters and numbers. Other sessions are signed out." />
    <Btn busy={a.busy} onClick={async () => { const r = await a.run(() => post('/admin/auth/password', pw), 'Password changed'); if (r) setPw({ currentPassword: '', password: '' }) }}>Change password</Btn></Card>
}
