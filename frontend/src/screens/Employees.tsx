import { useState } from 'react'
import { post, put, useApi } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { useKept } from '../lib/kept'
import { dmy, rs, toPaise, today, modeName } from '../lib/money'
import { Btn, Card, Chip, Empty, Face, Failed, Field, HeadBtn, Page, Pill, Row, Section, Select, Sheet, Spinner, useAction } from '../ui'

export default function Employees() {
  const { t } = useI18n(); const { can, readOnly } = useAuth()
  const d = useApi(can('manage_employees') ? '/employees' : null); const [add, setAdd] = useState(false), [open, setOpen] = useState<any>(null)
  if (!can('manage_employees')) return <Page title={t('Employees')} back="/more"><Empty icon="lock" text="Only the owner and people the owner allows can manage employees." /></Page>
  return (
    <Page title={t('Employees')} back="/more" right={!readOnly ? <HeadBtn icon="person_add" label="Add" onClick={() => setAdd(true)} /> : null}>
      {d.loading && !d.data && <Spinner />}{d.error && <Failed e={d.error} retry={d.reload} />}
      {d.data && <Card className="py-0">{d.data.employees.length === 0 ? <Empty icon="badge" text="No employees yet." /> : d.data.employees.map((e: any) => <Row key={e.id} face={<Face name={e.name} />} onClick={() => setOpen(e)} left={e.name} sub={<><span className="capitalize">{t(e.role)}</span>{e.salary_paise !== undefined && <>, {rs(e.salary_paise)} {t(e.salary_type)}</>}</>} right={e.status === 'active' ? <Pill tone="green">{t('Active')}</Pill> : <Pill>{t('Inactive')}</Pill>} />)}</Card>}
      <EmpForm open={add} onClose={() => setAdd(false)} done={() => { setAdd(false); d.reload() }} />
      {open && <Detail e={open} readOnly={readOnly} onClose={() => { setOpen(null); d.reload() }} />}
    </Page>)
}

function EmpForm({ open, onClose, done }: { open: boolean; onClose: () => void; done: () => void }) {
  const { t } = useI18n(); const a = useAction(); const [f, setF, clear] = useKept('employee', { name: '', mobile: '', role: 'staff', salary: '', salaryType: 'monthly' })
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value })
  return <Sheet open={open} title="Add employee" onClose={onClose}><Field label="Name" value={f.name} onChange={set('name')} error={a.fields.name} /><Field label="Mobile" type="tel" inputMode="numeric" maxLength={10} value={f.mobile} onChange={set('mobile')} error={a.fields.mobile} />
    <div className="grid grid-cols-2 gap-x-3"><Select label="Role" value={f.role} onChange={set('role')}>{['manager', 'cashier', 'staff', 'helper', 'delivery'].map(r => <option key={r} value={r}>{r}</option>)}</Select><Select label="Salary type" value={f.salaryType} onChange={set('salaryType')}>{['monthly', 'daily', 'hourly'].map(r => <option key={r} value={r}>{t(r)}</option>)}</Select></div>
    <Field label="Salary (₹)" inputMode="decimal" value={f.salary} onChange={set('salary')} />
    <Btn busy={a.busy} className="w-full" onClick={async () => { const r = await a.run(() => post('/employees', { name: f.name, mobile: f.mobile || undefined, role: f.role, salaryType: f.salaryType, salaryPaise: toPaise(f.salary || '0') ?? 0 }), t('Saved')); if (r) { clear(); done() } }}>{t('Save')}</Btn></Sheet>
}

function Detail({ e, readOnly, onClose }: { e: any; readOnly: boolean; onClose: () => void }) {
  const { t } = useI18n(); const { can } = useAuth(); const pay = can('view_salary'); const d = useApi(`/employees/${e.id}`); const a = useAction()
  const [amt, setAmt] = useState(e.salary_paise ? String(e.salary_paise / 100) : ''), [period, setPeriod] = useState(today().slice(0, 7)), [mode, setMode] = useState('cash')
  const mark = (day: string, status: string) => a.run(() => put(`/employees/${e.id}/attendance`, { day, status })).then(d.reload)
  const todayRec = d.data?.attendance.find((x: any) => String(x.day).slice(0, 10) === today())
  return <Sheet open title={e.name} onClose={onClose}>
    {!readOnly && <><Section title="Attendance today"><div className="no-scrollbar flex gap-2 overflow-x-auto">{[['present', 'Present'], ['half_day', 'Half day'], ['absent', 'Absent'], ['leave', 'Leave']].map(([s, l]) => <Chip key={s} on={todayRec?.status === s} onClick={() => mark(today(), s)}>{t(l)}</Chip>)}</div></Section>
      {pay && <Section title="Pay salary"><div className="grid grid-cols-2 gap-x-3"><Field label="Amount (₹)" inputMode="decimal" value={amt} onChange={x => setAmt(x.target.value)} error={a.fields.amountPaise} /><Field label="For month" type="month" value={period} onChange={x => setPeriod(x.target.value)} /></div>
        <Select label="Paid by" value={mode} onChange={x => setMode(x.target.value)}>{['cash', 'upi', 'bank', 'other'].map(m => <option key={m} value={m}>{t(modeName(m))}</option>)}</Select>
        <Btn busy={a.busy} className="w-full" onClick={async () => { const v = toPaise(amt); if (!v) return; const r = await a.run(() => post(`/employees/${e.id}/salary`, { amountPaise: v, period, paidOn: today(), mode }), t('Salary recorded as an expense')); if (r) d.reload() }}>{t('Record salary payment')}</Btn></Section>}</>}
    {pay && <Section title="Salary history">{d.data?.payments.length ? d.data.payments.map((p: any) => <Row key={p.id} left={p.period} sub={`${dmy(p.paid_on)}, ${p.mode}`} right={<span className="tnum font-semibold">{rs(p.amount)}</span>} />) : <p className="text-sm text-slate-500">{t('No payments yet.')}</p>}</Section>}
    {!readOnly && e.status === 'active' && <Btn variant="ghost" className="w-full !text-red-700" busy={a.busy} onClick={async () => { const r = await a.run(() => post(`/employees/${e.id}/deactivate`), t('Marked inactive')); if (r) onClose() }}>{t('Mark as left')}</Btn>}</Sheet>
}
