import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { del, download, post, put, useApi } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { dmy, hm } from '../lib/money'
import { forgetPrinter, isNative, pairPrinter, printBytes, savedPrinter } from '../lib/native'
import { escpos } from '../lib/receipt'
import { Btn, Card, Empty, errMsg, Failed, Field, Icon, Page, Pill, Row, Section, Select, Sheet, Spinner, toast, useAction } from '../ui'

export function Account() {
  const { t } = useI18n(); const { me, signOut, refresh } = useAuth(); const nav = useNavigate()
  const s = useApi('/me/sessions'); const a = useAction(), b = useAction(), c = useAction()
  const [pw, setPw] = useState({ currentPassword: '', password: '', confirmPassword: '' }), [em, setEm] = useState({ newEmail: '', password: '' }), [code, setCode] = useState(''), [sent, setSent] = useState(false)
  return (
    <Page title={t('My account')} back="/more" nav={false}>
      <Card className="mb-4"><p className="font-semibold">{me?.user.name}</p><p className="text-sm text-slate-500">{me?.user.email}</p></Card>
      <Section title="Change password"><Card><Field label="Current password" type="password" autoComplete="current-password" value={pw.currentPassword} onChange={e => setPw({ ...pw, currentPassword: e.target.value })} error={a.fields.currentPassword} /><Field label="New password" type="password" autoComplete="new-password" value={pw.password} onChange={e => setPw({ ...pw, password: e.target.value })} error={a.fields.password} /><Field label="Confirm new password" type="password" value={pw.confirmPassword} onChange={e => setPw({ ...pw, confirmPassword: e.target.value })} error={a.fields.confirmPassword} />
        {a.err && !Object.keys(a.fields).length && <p className="mb-3 text-sm font-medium text-red-600">{t(a.err.message)}</p>}
        <Btn busy={a.busy} className="w-full" onClick={async () => { const r = await a.run(() => post('/me/password', pw), t('Password changed. Other devices were signed out.')); if (r) setPw({ currentPassword: '', password: '', confirmPassword: '' }) }}>{t('Change password')}</Btn></Card></Section>
      <Section title="Change email"><Card>{!sent ? <><Field label="New email" type="email" value={em.newEmail} onChange={e => setEm({ ...em, newEmail: e.target.value })} error={b.fields.newEmail} /><Field label="Your password" type="password" value={em.password} onChange={e => setEm({ ...em, password: e.target.value })} error={b.fields.password} />
        <Btn busy={b.busy} className="w-full" onClick={async () => { const r = await b.run(() => post('/me/email', em)); if (r) setSent(true) }}>{t('Send code to the new email')}</Btn></> : <><Field label="6-digit code" inputMode="numeric" maxLength={6} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} />
        <Btn busy={c.busy} className="w-full" onClick={async () => { const r = await c.run(() => post('/me/email/verify', { code }), t('Email changed')); if (r) { setSent(false); setCode(''); refresh() } }}>{t('Confirm email change')}</Btn></>}</Card></Section>
      <Section title="Signed-in devices">{s.loading && !s.data ? <Spinner /> : <Card className="py-1">{s.data?.sessions.map((x: any) => <Row key={x.id} left={x.user_agent?.slice(0, 40) || t('Device')} sub={`${dmy(x.created_at)} ${hm(x.created_at)}`} right={x.current ? <Pill tone="green">{t('This phone')}</Pill> : <button className="text-sm font-medium text-red-600" onClick={() => del(`/me/sessions/${x.id}`).then(s.reload)}>{t('Sign out')}</button>} />)}</Card>}
        <Btn variant="ghost" className="mt-3 w-full !text-red-600" onClick={async () => { await post('/auth/logout-all'); await signOut(); nav('/login') }}>{t('Sign out of all devices')}</Btn></Section>
    </Page>)
}

export function Notifications() {
  const { t } = useI18n(); const d = useApi('/notifications?limit=100'); const p = useApi('/notifications/prefs')
  useEffect(() => { if (d.data?.unread) post('/notifications/read').catch(() => {}) }, [d.data])
  const tog = (k: string, v: boolean) => put('/notifications/prefs', { [k]: v }).then(p.reload).catch(e => toast(errMsg(e), true))
  return (
    <Page title={t('Notifications')} back="/">
      {p.data && <Card className="mb-4">{[['sales_summary', 'Sales summary every 3 hours'], ['low_stock', 'Low stock alerts'], ['udhaar', 'Udhaar reminders'], ['subscription', 'Subscription reminders'], ['push', 'Push notifications on this phone']].map(([k, l]) => <label key={k} className="flex items-center justify-between py-2"><span className="text-sm">{t(l)}</span><input type="checkbox" checked={p.data.prefs[k]} onChange={e => tog(k, e.target.checked)} className="h-6 w-6 rounded text-brand" /></label>)}</Card>}
      {d.loading && !d.data && <Spinner />}{d.error && <Failed e={d.error} retry={d.reload} />}
      {d.data && <Card className="py-1">{d.data.notifications.length === 0 ? <Empty icon="notifications" text="Nothing yet. Sales summaries and alerts appear here." /> : d.data.notifications.map((n: any) => <div key={n.id} className="border-b border-slate-100 py-3 last:border-0"><p className="font-medium">{n.title}</p><p className="text-sm text-slate-600">{n.body}</p><p className="mt-0.5 text-xs text-slate-400">{dmy(n.created_at)} {hm(n.created_at)}</p></div>)}</Card>}
    </Page>)
}

export function Printer() {
  const { t } = useI18n(); const [p, setP] = useState(savedPrinter()); const a = useAction()
  return (
    <Page title={t('Bluetooth printer')} back="/more" nav={false}>
      {!isNative && <Card className="mb-4 bg-amber-50 text-sm">{t('Printer pairing works in the installed Android/iOS app, not in a browser.')}</Card>}
      <Card className="mb-4">{p ? <><p className="font-semibold">{p.name}</p><p className="text-xs text-slate-500">{p.id}</p></> : <p className="text-slate-500">{t('No printer paired yet.')}</p>}</Card>
      <div className="grid gap-3"><Btn busy={a.busy} onClick={async () => { const r = await a.run(pairPrinter); if (r) setP(r) }}><Icon n="bluetooth_searching" />{t(p ? 'Pair a different printer' : 'Find and pair printer')}</Btn>
        {p && <Btn variant="soft" busy={a.busy} onClick={() => a.run(() => printBytes(escpos(['INFINCODE', 'Test print', 'If you can read this,', 'your printer works.', '--------------------------------'])), t('Test page sent'))}><Icon n="print" />{t('Print a test page')}</Btn>}
        {p && <Btn variant="ghost" onClick={() => { forgetPrinter(); setP(null) }}>{t('Forget this printer')}</Btn>}</div>
      <p className="mt-4 text-xs text-slate-500">{t('Works with Bluetooth Low Energy thermal printers (58 mm and 80 mm). Older printers that use classic Bluetooth may not appear. Hindi text prints as plain English letters on most thermal printers.')}</p>
    </Page>)
}

export function Backups() {
  const { t } = useI18n(); const d = useApi('/backups'); const a = useAction()
  const dl = async (id: number) => { try { await download(`/backups/${id}/download`, `infincode-backup-${id}.json.gz`) } catch (e) { toast(errMsg(e), true) } }
  return (
    <Page title={t('Backup & export')} back="/more" nav={false}>
      <p className="mb-3 text-sm text-slate-600">{t('A backup is a full copy of your shop data. One is made every night. You can download it any time, even after your subscription ends.')}</p>
      <Btn busy={a.busy} className="mb-4 w-full" onClick={async () => { const r = await a.run(() => post('/backups'), t('Backup created')); if (r) d.reload() }}><Icon n="backup" />{t('Back up now')}</Btn>
      {d.loading && !d.data && <Spinner />}{d.error && <Failed e={d.error} retry={d.reload} />}
      {d.data && <Card className="py-1">{d.data.backups.length === 0 ? <Empty icon="cloud_off" text="No backups yet." /> : d.data.backups.map((b: any) => <Row key={b.id} left={`${dmy(b.created_at)} ${hm(b.created_at)}`} sub={`${b.kind} · ${b.size_bytes ? Math.round(b.size_bytes / 1024) + ' KB' : ''}`} right={b.status === 'done' ? <button className="text-sm font-medium text-brand" onClick={() => dl(b.id)}>{t('Download')}</button> : <Pill tone="red">{t('Failed')}</Pill>} />)}</Card>}
      <p className="mt-4 text-xs text-slate-500">{t('To restore a backup, contact INFINCODE support. Restoring replaces current data, so it is done with you on the line.')}</p>
    </Page>)
}

export function Automation() {
  const { t } = useI18n(); const d = useApi('/automation')
  const names: Record<string, string> = { sales_summary: 'Sales summary (every 3 hours)', low_stock: 'Low stock alert (9 am)', udhaar_reminder: 'Udhaar overdue reminder (10 am)', recurring_expenses: 'Add recurring expenses (6 am)', backup: 'Nightly backup' }
  return (
    <Page title={t('Automation & alerts')} back="/more" nav={false}>
      {d.loading && !d.data && <Spinner />}{d.error && <Failed e={d.error} retry={d.reload} />}
      {d.data && <><Card className="mb-4">{d.data.rules.map((r: any) => <label key={r.key} className="flex items-center justify-between py-2"><span className="text-sm">{t(names[r.key] ?? r.key)}</span><input type="checkbox" checked={r.enabled} onChange={e => put(`/automation/${r.key}`, { enabled: e.target.checked }).then(d.reload).catch(x => toast(errMsg(x), true))} className="h-6 w-6 rounded text-brand" /></label>)}</Card>
        <Section title="Recent runs"><Card className="py-1">{d.data.log.length === 0 ? <Empty text="Nothing has run yet." /> : d.data.log.map((l: any) => <Row key={l.id} left={names[l.job]?.split(' (')[0] ?? l.job} sub={`${dmy(l.created_at ?? l.started_at)} ${hm(l.created_at ?? l.started_at)}`} right={<Pill tone={l.status === 'done' ? 'green' : 'red'}>{l.status}</Pill>} />)}</Card></Section></>}
    </Page>)
}

export function Help() {
  const { t } = useI18n(); const d = useApi('/subscription'); const sp = d.data?.support ?? {}
  return (
    <Page title={t('Help & support')} back="/more" nav={false}>
      <Card className="mb-4 text-sm">{sp.phone || sp.email || sp.whatsapp ? <>{sp.phone && <p className="py-1">📞 {sp.phone}</p>}{sp.whatsapp && <p className="py-1">💬 WhatsApp {sp.whatsapp}</p>}{sp.email && <p className="py-1">✉️ {sp.email}</p>}</> : <p className="text-slate-500">{t('Support details have not been set yet.')}</p>}</Card>
      <Section title="Quick tips"><Card className="text-sm leading-relaxed"><p className="mb-2">• {t('Tap the scan button in New bill to add a product by its QR code.')}</p><p className="mb-2">• {t('Bills save as drafts automatically. Open the folder icon to resume one.')}</p><p className="mb-2">• {t('Udhaar needs the customer mobile number.')}</p><p>• {t('If your subscription ends you can still view and export everything.')}</p></Card></Section>
    </Page>)
}
void Select; void Sheet
