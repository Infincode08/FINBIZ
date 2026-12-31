import { useState } from 'react'
import { post, put, useApi } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useNavigate } from 'react-router-dom'
import { useI18n } from '../lib/i18n'
import { rs } from '../lib/money'
import { useKept } from '../lib/kept'
import {
  Btn,
  Card,
  Chip,
  ChipRow,
  Empty,
  Failed,
  Field,
  HeadBtn,
  Page,
  Pill,
  Row,
  Section,
  Select,
  Sheet,
  Spinner,
  Switch,
  TextBtn,
  toast,
  useAction,
  errMsg,
} from '../ui'
import { BranchSelect } from './Branches'

const PERMS = [
  'create_bill',
  'edit_price',
  'discount_above_10',
  'cancel_bill',
  'see_profit',
  'edit_stock',
  'manage_customers',
  'record_payment',
  'manage_expenses',
  'manage_purchases',
  'manage_offers',
  'manage_employees',
  'view_salary',
  'view_reports',
  'export_data',
  'manage_settings',
]
const LABEL: Record<string, string> = {
  create_bill: 'Create bills',
  edit_price: 'Change prices in a bill',
  discount_above_10: 'Discount above 10%',
  cancel_bill: 'Cancel bills',
  see_profit: 'See profit and cost',
  edit_stock: 'Edit stock and products',
  manage_customers: 'Manage customers',
  record_payment: 'Receive udhaar payments',
  manage_expenses: 'Manage expenses',
  manage_purchases: 'Manage purchases',
  manage_offers: 'Manage offers',
  manage_employees: 'Manage employees',
  view_salary: 'See salaries',
  view_reports: 'View reports',
  export_data: 'Export data',
  manage_settings: 'Change shop settings',
}

export default function Team() {
  const { t } = useI18n()
  const { me, readOnly } = useAuth()
  const nav = useNavigate(),
    locked = me?.team?.on === false
  const d = useApi(me?.role === 'owner' && !locked ? '/team' : null),
    pm = useApi(me?.role === 'owner' && !locked ? '/permissions' : null),
    sub = useApi(locked ? '/subscription' : null)
  const [add, setAdd] = useState(false),
    [role, setRole] = useState<'manager' | 'cashier' | 'staff'>('cashier')
  const a = useAction()
  if (me?.role !== 'owner')
    return (
      <Page title={t('Team')} back="/more">
        <Empty icon="lock" text="Only the shop owner manages the team." />
      </Page>
    )
  if (locked) {
    const plans = (sub.data?.plans ?? []).filter((p: any) => p.price_paise >= me!.team!.minPaise)
    return (
      <Page title={t('Team & permissions')} back="/more">
        <Card>
          <Empty
            icon="lock"
            text="Give your staff their own sign-in and choose what each role can do. This comes with a bigger plan."
            action={
              <>
                {plans.length > 0 && (
                  <p className="text-[15px] font-medium text-slate-800">
                    {t('Available in')}: {plans.map((p: any) => `${p.name} (${rs(p.price_paise)})`).join(', ')}
                  </p>
                )}
                <Btn onClick={() => nav('/subscription')}>{t('See plans')}</Btn>
              </>
            }
          />
        </Card>
      </Page>
    )
  }
  const allowed = (r: string, p: string) => pm.data?.permissions.find((x: any) => x.role === r && x.permission === p)?.allowed ?? false
  const flip = async (p: string, v: boolean) => {
    try {
      await put('/permissions', { permissions: [{ role, permission: p, allowed: v }] })
      pm.reload()
    } catch (e) {
      toast(errMsg(e), true)
    }
  }
  return (
    <Page
      title={t('Team & permissions')}
      back="/more"
      right={!readOnly ? <HeadBtn icon="person_add" label="Invite" onClick={() => setAdd(true)} /> : null}
    >
      {d.loading && !d.data && <Spinner />}
      {d.error && <Failed e={d.error} retry={d.reload} />}
      {d.data && (
        <Section title="People who can sign in">
          <Card className="py-0">
            {d.data.members.map((m: any) => (
              <Row
                key={m.id}
                left={m.name}
                sub={m.role === 'owner' ? m.email : `${t(m.role[0].toUpperCase() + m.role.slice(1))}, ${m.email}`}
                right={
                  m.role === 'owner' ? (
                    <Pill>{t('Owner')}</Pill>
                  ) : (
                    <TextBtn
                      disabled={readOnly}
                      onClick={() =>
                        put(`/team/${m.id}`, { active: !m.active })
                          .then(d.reload)
                          .catch(e => toast(errMsg(e), true))
                      }
                    >
                      {m.active ? t('Turn off') : t('Turn on')}
                    </TextBtn>
                  )
                }
              />
            ))}
          </Card>
        </Section>
      )}
      <Section title="What each role can do">
        <ChipRow className="mb-3">
          {(['manager', 'cashier', 'staff'] as const).map(r => (
            <Chip key={r} on={role === r} onClick={() => setRole(r)}>
              {t(r[0].toUpperCase() + r.slice(1))}
            </Chip>
          ))}
        </ChipRow>
        <Card className="py-0">
          {PERMS.map(p => (
            <Switch key={p} label={LABEL[p]} disabled={readOnly} checked={allowed(role, p)} onChange={e => flip(p, e.target.checked)} />
          ))}
        </Card>
      </Section>
      {d.data?.members
        .filter((m: any) => m.role !== 'owner')
        .map((m: any) => (
          <BranchSelect
            key={m.id}
            label={`${t('Works in')}: ${m.name}`}
            value={m.branch_id ?? null}
            onChange={branchId =>
              put(`/team/${m.id}`, { branchId })
                .then(d.reload)
                .catch(e => toast(errMsg(e), true))
            }
          />
        ))}
      <Invite
        open={add}
        onClose={() => setAdd(false)}
        done={() => {
          setAdd(false)
          d.reload()
        }}
        a={a}
      />
    </Page>
  )
}
function Invite({ open, onClose, done, a }: { open: boolean; onClose: () => void; done: () => void; a: ReturnType<typeof useAction> }) {
  const { t } = useI18n()
  const [f, setF] = useKept('invite', { name: '', email: '', role: 'cashier' })
  return (
    <Sheet open={open} title="Invite a team member" onClose={onClose}>
      <p className="mb-3 text-sm text-slate-600">
        {t('They get an email with a code. On the sign-in screen they tap "Forgot password / first login" and set their own password.')}
      </p>
      <Field label="Name" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} error={a.fields.name} />
      <Field label="Email" type="email" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} error={a.fields.email} />
      <Select label="Role" value={f.role} onChange={e => setF({ ...f, role: e.target.value })}>
        {['manager', 'cashier', 'staff'].map(r => (
          <option key={r} value={r}>
            {t(r)}
          </option>
        ))}
      </Select>
      <Btn
        busy={a.busy}
        className="w-full"
        onClick={async () => {
          const r = await a.run(() => post('/team', f), t('Invitation sent'))
          if (r) {
            setF({ name: '', email: '', role: 'cashier' })
            done()
          }
        }}
      >
        {t('Send invitation')}
      </Btn>
    </Sheet>
  )
}
