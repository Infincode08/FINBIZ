import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { post, put, useApi } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { useKept } from '../lib/kept'
import { dmy, rs, toPaise, modeName } from '../lib/money'
import { waLink } from '../lib/receipt'
import {
  Btn,
  Card,
  Chip,
  ChipRow,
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
  Search,
  Section,
  Sheet,
  Spinner,
  Tabs,
  toast,
  useAction,
} from '../ui'
import { statusPill } from './Bills'

export function Customers() {
  const { t } = useI18n()
  const nav = useNavigate()
  const { can, readOnly } = useAuth()
  const [sp, setSp] = useSearchParams()
  const seg = sp.get('segment') ?? ''
  const [q, setQ] = useState(''),
    [add, setAdd] = useState(false)
  const d = useApi(`/customers?limit=200${q ? `&q=${encodeURIComponent(q)}` : ''}${seg ? `&segment=${seg}` : ''}`)
  return (
    <Page
      title={t('Customers')}
      right={can('manage_customers') && !readOnly ? <HeadBtn icon="person_add" label="Add" onClick={() => setAdd(true)} /> : null}
      tools={
        <div className="pt-3">
          <Search value={q} onChange={setQ} placeholder="Search name or mobile" />
          <Tabs
            value={seg}
            onChange={k => setSp(k ? { segment: k } : {})}
            items={[
              ['', 'All'],
              ['due', 'Udhaar'],
              ['overdue', 'Overdue'],
              ['vip', 'VIP'],
              ['new', 'New'],
              ['inactive', 'Inactive'],
            ]}
          />
        </div>
      }
    >
      {d.loading && !d.data && <Spinner />}
      {d.error && <Failed e={d.error} retry={d.reload} />}
      {d.data && (
        <>
          <div className="mb-3 flex items-baseline justify-between text-[15px] text-slate-600">
            <span>
              {d.data.totals.customers} {t('customers')}
            </span>
            <span>
              {t('Total udhaar')}{' '}
              <b className={`tnum text-xl font-semibold ${d.data.totals.udhaar > 0 ? 'text-red-700' : 'text-slate-900'}`}>
                {rs(d.data.totals.udhaar)}
              </b>
            </span>
          </div>
          {d.data.totals.customers > 0 && <ExportLink m="customers" />}
          <Card className="py-0">
            {d.data.customers.length === 0 ? (
              <Empty icon="group" text="No customers here yet. They are added when you bill with a mobile number." />
            ) : (
              d.data.customers.map((c: any) => (
                <Row
                  key={c.id}
                  face={<Face name={c.name} />}
                  onClick={() => nav(`/customers/${c.id}`)}
                  left={c.name}
                  sub={c.mobile === c.name ? undefined : c.mobile}
                  right={
                    c.balance > 0 ? (
                      <>
                        <div className="tnum font-semibold text-red-700">{rs(c.balance)}</div>
                        <span className="text-[13px] text-slate-500">{t('udhaar')}</span>
                      </>
                    ) : (
                      <Pill>
                        {c.visits} {t('visits')}
                      </Pill>
                    )
                  }
                />
              ))
            )}
          </Card>
        </>
      )}
      <CustomerSheet
        open={add}
        onClose={() => setAdd(false)}
        done={() => {
          setAdd(false)
          d.reload()
        }}
      />
    </Page>
  )
}

function CustomerSheet({ open, onClose, done, c }: { open: boolean; onClose: () => void; done: () => void; c?: any }) {
  const { t } = useI18n()
  const a = useAction()
  const [f, setF, clear] = useKept(c ? null : 'customer', {
    name: c?.name ?? '',
    mobile: c?.mobile ?? '',
    whatsapp: c?.whatsapp ?? '',
    address: c?.address ?? '',
  })
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value })
  return (
    <Sheet open={open} title={c ? 'Edit customer' : 'Add customer'} onClose={onClose}>
      <Field label="Name" value={f.name} onChange={set('name')} error={a.fields.name} />
      <Field
        label="Mobile number"
        type="tel"
        inputMode="numeric"
        maxLength={10}
        value={f.mobile}
        onChange={set('mobile')}
        error={a.fields.mobile}
      />
      <Field
        label="WhatsApp number (if different)"
        type="tel"
        inputMode="numeric"
        maxLength={10}
        value={f.whatsapp}
        onChange={set('whatsapp')}
        error={a.fields.whatsapp}
      />
      <Field label="Address" value={f.address} onChange={set('address')} />
      {a.err && !Object.keys(a.fields).length && (
        <p role="alert" className="mb-3 text-[15px] font-medium text-red-700">
          {t(a.err.message)}
        </p>
      )}
      <Btn
        busy={a.busy}
        className="w-full"
        onClick={async () => {
          const r = await a.run(() => (c ? put(`/customers/${c.id}`, f) : post('/customers', f)), t('Saved'))
          if (r) {
            clear()
            done()
          }
        }}
      >
        {t('Save')}
      </Btn>
    </Sheet>
  )
}

export function CustomerDetail() {
  const { t } = useI18n()
  const { id } = useParams()
  const nav = useNavigate()
  const { can, readOnly, me } = useAuth()
  const d = useApi(`/customers/${id}`)
  const [pay, setPay] = useState(false),
    [edit, setEdit] = useState(false),
    [amt, setAmt] = useState(''),
    [mode, setMode] = useState('cash')
  const a = useAction()
  if (d.loading && !d.data)
    return (
      <Page title={t('Customer')} back="/customers" nav={false}>
        <Spinner />
      </Page>
    )
  if (d.error)
    return (
      <Page title={t('Customer')} back="/customers" nav={false}>
        <Failed e={d.error} retry={d.reload} />
      </Page>
    )
  const { customer: c, ledger, bills } = d.data
  const remind = () =>
    window.open(
      waLink(
        c.whatsapp || c.mobile,
        t('Namaste {name}, a gentle reminder from {shop}: {amt} is pending. Thank you!', {
          name: c.name,
          shop: me?.shop.name ?? '',
          amt: rs(c.balance),
        }),
      ),
      '_blank',
    )
  return (
    <Page
      hero
      title={c.name}
      back="/customers"
      nav={false}
      right={can('manage_customers') ? <HeadBtn icon="edit" label="Edit" onClick={() => setEdit(true)} /> : null}
      foot={
        c.balance > 0 && (
          <div className="flex gap-3">
            <Btn variant="ghost" className="flex-1" onClick={remind}>
              {t('WhatsApp reminder')}
            </Btn>
            {can('record_payment') && (
              <Btn
                variant="green"
                className="flex-1"
                disabled={readOnly}
                onClick={() => {
                  setAmt(String(c.balance / 100))
                  setPay(true)
                }}
              >
                {t('Receive payment')}
              </Btn>
            )}
          </div>
        )
      }
    >
      <Card className="mb-6">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-sm text-slate-500">{t('Udhaar balance')}</p>
            <p className={`tnum text-3xl font-semibold leading-tight ${c.balance > 0 ? 'text-red-700' : ''}`}>{rs(c.balance)}</p>
          </div>
          <a
            href={`tel:${c.mobile}`}
            className="flex h-11 items-center gap-2 rounded-lg border border-slate-300 px-3 text-[15px] font-semibold text-brand"
          >
            <Icon n="call" className="text-[20px]" />
            <span className="tnum">{c.mobile}</span>
          </a>
        </div>
        <p className="mt-2 text-[15px] text-slate-600">
          {c.visits} {t('visits')}, {t('spent')} <span className="tnum">{rs(c.spent)}</span>
        </p>
      </Card>
      <Section title="Khata ledger">
        <Card className="py-0">
          {ledger.length === 0 ? (
            <Empty icon="menu_book" text="No entries yet." />
          ) : (
            ledger.map((e: any) => (
              <Row
                key={e.id}
                left={e.note || (e.amount > 0 ? t('Credit given') : t('Payment received'))}
                sub={dmy(e.created_at)}
                right={
                  <>
                    <div className={`tnum font-semibold ${e.amount > 0 ? 'text-red-700' : 'text-green-800'}`}>
                      {e.amount > 0 ? '+' : ''}
                      {rs(e.amount)}
                    </div>
                    <div className="tnum text-[13px] text-slate-500">
                      {t('Bal')} {rs(e.balance)}
                    </div>
                  </>
                }
              />
            ))
          )}
        </Card>
      </Section>
      <Section title="Bills">
        <Card className="py-0">
          {bills.length === 0 ? (
            <Empty icon="receipt_long" text="No bills yet." />
          ) : (
            bills.map((b: any) => (
              <Row
                key={b.id}
                onClick={() => nav(`/bills/${b.id}`)}
                left={b.bill_no}
                sub={dmy(b.created_at)}
                right={
                  <>
                    <div className="tnum font-semibold">{rs(b.total)}</div>
                    {statusPill(b, t)}
                  </>
                }
              />
            ))
          )}
        </Card>
      </Section>
      <Sheet open={pay} title="Receive payment" onClose={() => setPay(false)}>
        <p className="mb-3 text-sm text-slate-600">{t('Payment is applied to the oldest unpaid bills first.')}</p>
        <Field label="Amount (₹)" inputMode="decimal" value={amt} onChange={e => setAmt(e.target.value)} error={a.fields.amountPaise} />
        <ChipRow className="mb-3">
          {['cash', 'upi', 'card', 'bank'].map(m => (
            <Chip key={m} on={mode === m} onClick={() => setMode(m)}>
              {t(modeName(m))}
            </Chip>
          ))}
        </ChipRow>
        <Btn
          busy={a.busy}
          className="w-full"
          onClick={async () => {
            const v = toPaise(amt)
            if (!v) return toast(t('Enter a valid amount'), true)
            const r = await a.run(() => post(`/customers/${id}/payments`, { amountPaise: v, mode }), t('Payment saved'))
            if (r) {
              setPay(false)
              d.reload()
            }
          }}
        >
          {t('Save payment')}
        </Btn>
      </Sheet>
      {edit && (
        <CustomerSheet
          open
          c={c}
          onClose={() => setEdit(false)}
          done={() => {
            setEdit(false)
            d.reload()
          }}
        />
      )}
    </Page>
  )
}
