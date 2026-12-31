import { useState } from 'react'
import { post, put, useApi } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { useKept } from '../lib/kept'
import { dmy, fromPaise, rs, toPaise, today, modeName } from '../lib/money'
import { useNavigate } from 'react-router-dom'
import { MonthCard } from './Attendance'
import {
  Btn,
  Card,
  Empty,
  ExportLink,
  Face,
  Failed,
  Field,
  HeadBtn,
  Icon,
  Page,
  Pill,
  Row,
  Section,
  Select,
  Sheet,
  Spinner,
  toast,
  useAction,
} from '../ui'
import { BranchSelect } from './Branches'

export default function Employees() {
  const { t } = useI18n()
  const { can, readOnly } = useAuth()
  const nav = useNavigate()
  const d = useApi(can('manage_employees') ? '/employees' : null)
  const [add, setAdd] = useState(false),
    [open, setOpen] = useState<any>(null)
  if (!can('manage_employees'))
    return (
      <Page title={t('Employees')} back="/more">
        <Empty icon="lock" text="Only the owner and people the owner allows can manage employees." />
      </Page>
    )
  return (
    <Page
      title={t('Employees')}
      back="/more"
      right={!readOnly ? <HeadBtn icon="person_add" label="Add" onClick={() => setAdd(true)} /> : null}
    >
      {d.loading && !d.data && <Spinner />}
      {d.error && <Failed e={d.error} retry={d.reload} />}
      {d.data?.employees.length > 0 && (
        <>
          <Btn variant="soft" className="mb-3 w-full" onClick={() => nav('/attendance')}>
            <Icon n="event_available" />
            {t('Mark attendance')}
          </Btn>
          <ExportLink m="employees" />
        </>
      )}
      {d.data && (
        <Card className="py-0">
          {d.data.employees.length === 0 ? (
            <Empty icon="badge" text="No employees yet." />
          ) : (
            d.data.employees.map((e: any) => (
              <Row
                key={e.id}
                face={<Face name={e.name} />}
                onClick={() => setOpen(e)}
                left={e.name}
                sub={
                  <>
                    <span className="capitalize">{t(e.role)}</span>
                    {e.salary_paise !== undefined && (
                      <>
                        , {rs(e.salary_paise)} {t(e.salary_type)}
                      </>
                    )}
                  </>
                }
                right={e.status === 'active' ? <Pill tone="green">{t('Active')}</Pill> : <Pill>{t('Inactive')}</Pill>}
              />
            ))
          )}
        </Card>
      )}
      <EmpForm
        open={add}
        onClose={() => setAdd(false)}
        done={() => {
          setAdd(false)
          d.reload()
        }}
      />
      {open && (
        <Detail
          e={open}
          readOnly={readOnly}
          onClose={() => {
            setOpen(null)
            d.reload()
          }}
        />
      )}
    </Page>
  )
}

function EmpForm({ open, onClose, done, e: old }: { open: boolean; onClose: () => void; done: () => void; e?: any }) {
  const { t } = useI18n()
  const a = useAction(),
    pay = useAuth().can('view_salary')
  const [f, setF, clear] = useKept(old ? null : 'employee', {
    name: old?.name ?? '',
    mobile: old?.mobile ?? '',
    role: old?.role ?? 'staff',
    salary: old?.salary_paise ? fromPaise(old.salary_paise) : '',
    salaryType: old?.salary_type ?? 'monthly',
    joiningDate: old?.joining_date ?? '',
    branchId: (old?.branch_id ?? null) as number | null,
  })
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value })
  const save = async () => {
    const salaryPaise = toPaise(f.salary || '0')
    if (salaryPaise === null) return toast(t('Enter a valid amount'), true)
    const body = {
      name: f.name,
      mobile: f.mobile || undefined,
      role: f.role,
      salaryType: f.salaryType,
      salaryPaise,
      joiningDate: f.joiningDate || undefined,
      branchId: f.branchId,
      ...(old && { address: old.address ?? undefined, notes: old.notes ?? undefined, status: old.status }),
    }
    if (await a.run(() => (old ? put(`/employees/${old.id}`, body) : post('/employees', body)), t('Saved'))) {
      clear()
      done()
    }
  }
  return (
    <Sheet open={open} title={old ? 'Edit employee' : 'Add employee'} onClose={onClose}>
      <Field label="Name" value={f.name} onChange={set('name')} error={a.fields.name} />
      <Field
        label="Mobile"
        type="tel"
        inputMode="numeric"
        maxLength={10}
        value={f.mobile}
        onChange={set('mobile')}
        error={a.fields.mobile}
      />
      <div className="grid grid-cols-2 gap-x-3">
        <Select label="Role" value={f.role} onChange={set('role')}>
          {['manager', 'cashier', 'salesperson', 'helper', 'delivery', 'accountant', 'staff'].map(r => (
            <option key={r} value={r}>
              {t(r)}
            </option>
          ))}
        </Select>
        <Field label="Joining date" type="date" max={today()} value={f.joiningDate} onChange={set('joiningDate')} />
      </div>
      {(pay || !old) && (
        <div className="grid grid-cols-2 gap-x-3">
          <Select label="Salary type" value={f.salaryType} onChange={set('salaryType')}>
            {['monthly', 'daily', 'hourly'].map(r => (
              <option key={r} value={r}>
                {t(r)}
              </option>
            ))}
          </Select>
          <Field
            label="Salary (₹)"
            inputMode="decimal"
            value={f.salary}
            onChange={set('salary')}
            hint={({ monthly: 'For one month', daily: 'For one day', hourly: 'For one hour' } as Record<string, string>)[f.salaryType]}
          />
        </div>
      )}
      <BranchSelect label="Branch" value={f.branchId} onChange={branchId => setF({ ...f, branchId })} />
      <Btn busy={a.busy} className="w-full" onClick={save}>
        {t('Save')}
      </Btn>
    </Sheet>
  )
}

function Detail({ e, readOnly, onClose }: { e: any; readOnly: boolean; onClose: () => void }) {
  const { t } = useI18n()
  const { can } = useAuth()
  const pay = can('view_salary')
  const d = useApi(`/employees/${e.id}`)
  const a = useAction()
  const [amt, setAmt] = useState(''),
    [period, setPeriod] = useState(today().slice(0, 7)),
    [mode, setMode] = useState('cash'),
    [n, setN] = useState(0),
    [edit, setEdit] = useState(false)
  if (edit) return <EmpForm open e={d.data?.employee ?? e} onClose={() => setEdit(false)} done={onClose} />
  return (
    <Sheet open title={e.name} onClose={onClose}>
      <Section title="Attendance">
        <MonthCard
          key={n}
          id={e.id}
          onDue={
            !readOnly && pay
              ? (m, left) => {
                  setPeriod(m)
                  setAmt(fromPaise(left))
                  document.getElementById('pay')?.scrollIntoView({ behavior: 'smooth' })
                }
              : undefined
          }
        />
      </Section>
      {!readOnly && pay && (
        <div id="pay">
          <Section title="Pay salary">
            <div className="grid grid-cols-2 gap-x-3">
              <Field
                label="Amount (₹)"
                inputMode="decimal"
                value={amt}
                onChange={x => setAmt(x.target.value)}
                error={a.fields.amountPaise}
              />
              <Field label="For month" type="month" value={period} onChange={x => setPeriod(x.target.value)} />
            </div>
            <Select label="Paid by" value={mode} onChange={x => setMode(x.target.value)}>
              {['cash', 'upi', 'bank', 'other'].map(m => (
                <option key={m} value={m}>
                  {t(modeName(m))}
                </option>
              ))}
            </Select>
            <Btn
              busy={a.busy}
              className="w-full"
              onClick={async () => {
                const v = toPaise(amt)
                if (!v) return toast(t('Enter a valid amount'), true)
                const r = await a.run(
                  () => post(`/employees/${e.id}/salary`, { amountPaise: v, period, paidOn: today(), mode }),
                  t('Salary recorded as an expense'),
                )
                if (r) {
                  setAmt('')
                  d.reload()
                  setN(n + 1)
                }
              }}
            >
              {t('Record salary payment')}
            </Btn>
          </Section>
        </div>
      )}
      {pay && (
        <Section title="Salary history">
          {d.data?.payments.length ? (
            d.data.payments.map((p: any) => (
              <Row
                key={p.id}
                left={p.period}
                sub={`${dmy(p.paid_on)}, ${t(modeName(p.mode))}`}
                right={<span className="tnum font-semibold">{rs(p.amount)}</span>}
              />
            ))
          ) : (
            <p className="text-sm text-slate-500">{t('No payments yet.')}</p>
          )}
        </Section>
      )}
      {!readOnly && (
        <Btn variant="ghost" className="mb-3 w-full" onClick={() => setEdit(true)}>
          <Icon n="edit" />
          {t('Edit employee')}
        </Btn>
      )}
      {!readOnly && e.status === 'active' && (
        <Btn
          variant="ghost"
          className="w-full !text-red-700"
          busy={a.busy}
          onClick={async () => {
            const r = await a.run(() => post(`/employees/${e.id}/deactivate`), t('Marked inactive'))
            if (r) onClose()
          }}
        >
          {t('Mark as left')}
        </Btn>
      )}
    </Sheet>
  )
}
