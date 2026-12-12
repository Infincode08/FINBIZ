import { useState } from 'react'
import { post, put, useApi } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { Btn, Card, Chip, Empty, Failed, Field, Icon, Page, Pill, Row, Section, Select, Sheet, Spinner, toast, useAction, errMsg } from '../ui'

const PERMS = ['create_bill', 'edit_price', 'discount_above_10', 'cancel_bill', 'see_profit', 'edit_stock', 'manage_customers', 'record_payment', 'manage_expenses', 'manage_purchases', 'manage_offers', 'manage_employees', 'view_salary', 'view_reports', 'export_data', 'manage_settings']
const LABEL: Record<string, string> = { create_bill: 'Create bills', edit_price: 'Change prices in a bill', discount_above_10: 'Discount above 10%', cancel_bill: 'Cancel bills', see_profit: 'See profit and cost', edit_stock: 'Edit stock and products', manage_customers: 'Manage customers', record_payment: 'Receive udhaar payments', manage_expenses: 'Manage expenses', manage_purchases: 'Manage purchases', manage_offers: 'Manage offers', manage_employees: 'Manage employees', view_salary: 'See salaries', view_reports: 'View reports', export_data: 'Export data', manage_settings: 'Change shop settings' }

export default function Team() {
  const { t } = useI18n(); const { me, readOnly } = useAuth()
  const d = useApi(me?.role === 'owner' ? '/team' : null), pm = useApi(me?.role === 'owner' ? '/permissions' : null)
  const [add, setAdd] = useState(false), [role, setRole] = useState<'manager' | 'cashier' | 'staff'>('cashier')
  const a = useAction()
  if (me?.role !== 'owner') return <Page title={t('Team')} back="/more"><Empty icon="lock" text="Only the shop owner manages the team." /></Page>
  const allowed = (r: string, p: string) => pm.data?.permissions.find((x: any) => x.role === r && x.permission === p)?.allowed ?? false
  const flip = async (p: string, v: boolean) => { try { await put('/permissions', { permissions: [{ role, permission: p, allowed: v }] }); pm.reload() } catch (e) { toast(errMsg(e), true) } }
  return (
    <Page title={t('Team & permissions')} back="/more" right={!readOnly ? <button aria-label={t('Invite')} onClick={() => setAdd(true)} className="flex h-10 w-10 items-center justify-center"><Icon n="person_add" /></button> : null}>
      {d.loading && !d.data && <Spinner />}{d.error && <Failed e={d.error} retry={d.reload} />}
      {d.data && <Card className="mb-5 py-1">{d.data.members.map((m: any) => <Row key={m.id} left={m.name} sub={`${m.email} · ${t(m.role)}`} right={m.role === 'owner' ? <Pill tone="violet">{t('Owner')}</Pill> : <button className={`text-sm font-medium ${m.active ? 'text-red-600' : 'text-green-700'}`} disabled={readOnly} onClick={() => put(`/team/${m.id}`, { active: !m.active }).then(d.reload).catch(e => toast(errMsg(e), true))}>{m.active ? t('Turn off') : t('Turn on')}</button>} />)}</Card>}
      <Section title="What each role can do"><div className="mb-3 flex gap-2">{(['manager', 'cashier', 'staff'] as const).map(r => <Chip key={r} on={role === r} onClick={() => setRole(r)}>{t(r)}</Chip>)}</div>
        <Card>{PERMS.map(p => <label key={p} className="flex items-center justify-between py-2"><span className="text-sm">{t(LABEL[p])}</span><input type="checkbox" disabled={readOnly} checked={allowed(role, p)} onChange={e => flip(p, e.target.checked)} className="h-6 w-6 rounded text-brand" /></label>)}</Card></Section>
      <Invite open={add} onClose={() => setAdd(false)} done={() => { setAdd(false); d.reload() }} a={a} />
    </Page>)
}
function Invite({ open, onClose, done, a }: { open: boolean; onClose: () => void; done: () => void; a: ReturnType<typeof useAction> }) {
  const { t } = useI18n(); const [f, setF] = useState({ name: '', email: '', role: 'cashier' })
  return <Sheet open={open} title="Invite a team member" onClose={onClose}>
    <p className="mb-3 text-sm text-slate-600">{t('They get an email with a code. On the sign-in screen they tap "Forgot password / first login" and set their own password.')}</p>
    <Field label="Name" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} error={a.fields.name} /><Field label="Email" type="email" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} error={a.fields.email} />
    <Select label="Role" value={f.role} onChange={e => setF({ ...f, role: e.target.value })}>{['manager', 'cashier', 'staff'].map(r => <option key={r} value={r}>{t(r)}</option>)}</Select>
    <Btn busy={a.busy} className="w-full" onClick={async () => { const r = await a.run(() => post('/team', f), t('Invitation sent')); if (r) { setF({ name: '', email: '', role: 'cashier' }); done() } }}>{t('Send invitation')}</Btn></Sheet>
}
