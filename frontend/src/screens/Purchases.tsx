import { useState } from 'react'
import { del, post, useApi } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { useKept } from '../lib/kept'
import { dmy, fromPaise, modeName, rs, toPaise, today } from '../lib/money'
import {
  Btn,
  Card,
  Chip,
  ChipRow,
  Confirm,
  Empty,
  errMsg,
  ExportLink,
  Failed,
  Field,
  HeadBtn,
  Icon,
  IconBtn,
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
} from '../ui'

const tone = (s: string) =>
  (({ received: 'green', partial: 'amber', cancelled: 'red', draft: 'slate', ordered: 'violet' }) as const)[s as 'received'] ?? 'slate'
export default function Purchases() {
  const { t } = useI18n()
  const { can, readOnly } = useAuth()
  const d = useApi('/purchases'),
    sup = useApi('/suppliers')
  const [make, setMake] = useState(false),
    [recv, setRecv] = useState<any>(null),
    [sheet, setSheet] = useState(false),
    [acct, setAcct] = useState<any>(null)
  const a = useAction()
  const edit = can('manage_purchases') && !readOnly
  return (
    <Page title={t('Purchases')} back="/more" right={edit ? <HeadBtn icon="add" label="New order" onClick={() => setMake(true)} /> : null}>
      {d.loading && !d.data && <Spinner />}
      {d.error && <Failed e={d.error} retry={d.reload} />}
      {d.data?.purchases.length > 0 && <ExportLink m="purchases" />}
      {d.data && (
        <Section title="Orders">
          <Card className="py-0">
            {d.data.purchases.length === 0 ? (
              <Empty icon="local_shipping" text="No purchase orders yet." />
            ) : (
              d.data.purchases.map((p: any) => (
                <Row
                  key={p.id}
                  onClick={() => setRecv(p)}
                  left={p.supplier_name ?? t('No supplier')}
                  sub={`${p.po_no ?? 'PO'}, ${dmy(p.bill_date)}, ${p.lines.length} ${t('products')}`}
                  right={
                    <>
                      <div className="tnum font-semibold">{rs(p.total)}</div>
                      <Pill tone={tone(p.status)}>
                        <span className="capitalize">{t(p.status)}</span>
                      </Pill>
                    </>
                  }
                />
              ))
            )}
          </Card>
          {edit && (
            <button
              disabled={a.busy}
              className="mt-2 flex h-12 items-center gap-2 text-left text-[15px] font-semibold text-brand disabled:opacity-50"
              onClick={async () => {
                const r = await a.run(() => post('/purchases/drafts'))
                if (r) {
                  toast(t('{n} draft orders created for low-stock items', { n: r.drafts.length }))
                  d.reload()
                }
              }}
            >
              <Icon n="playlist_add" />
              {t('Draft orders for low stock')}
            </button>
          )}
        </Section>
      )}
      <Section title="Suppliers" right={edit ? <TextBtn onClick={() => setSheet(true)}>{t('Add supplier')}</TextBtn> : undefined}>
        <Card className="py-0">
          {sup.data?.suppliers.length ? (
            sup.data.suppliers.map((s: any) => (
              <Row
                key={s.id}
                onClick={() => setAcct(s)}
                left={s.name}
                sub={s.mobile}
                right={
                  s.owed ? (
                    <>
                      <div className={`tnum font-semibold ${s.owed > 0 ? 'text-amber-800' : 'text-green-800'}`}>{rs(Math.abs(s.owed))}</div>
                      <Pill>{t(s.owed > 0 ? 'You owe' : 'Paid in advance')}</Pill>
                    </>
                  ) : undefined
                }
              />
            ))
          ) : (
            <Empty icon="handshake" text="No suppliers yet." />
          )}
        </Card>
      </Section>
      <NewOrder
        open={make}
        suppliers={sup.data?.suppliers ?? []}
        onClose={() => setMake(false)}
        done={() => {
          setMake(false)
          d.reload()
        }}
      />
      {recv && (
        <Receive
          p={recv}
          edit={edit}
          onClose={() => setRecv(null)}
          done={() => {
            setRecv(null)
            d.reload()
            sup.reload()
          }}
        />
      )}
      {acct && (
        <Account
          s={acct}
          edit={edit}
          onClose={() => setAcct(null)}
          done={() => {
            sup.reload()
            d.reload()
          }}
        />
      )}
      <SupplierSheet
        open={sheet}
        onClose={() => setSheet(false)}
        done={() => {
          setSheet(false)
          sup.reload()
        }}
      />
    </Page>
  )
}

function SupplierSheet({ open, onClose, done }: { open: boolean; onClose: () => void; done: () => void }) {
  const { t } = useI18n()
  const a = useAction()
  const [f, setF] = useKept('supplier', { name: '', mobile: '' })
  return (
    <Sheet open={open} title="Add supplier" onClose={onClose}>
      <Field label="Name" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} error={a.fields.name} />
      <Field
        label="Mobile"
        type="tel"
        inputMode="numeric"
        maxLength={10}
        value={f.mobile}
        onChange={e => setF({ ...f, mobile: e.target.value })}
      />
      <Btn
        busy={a.busy}
        className="w-full"
        onClick={async () => {
          const r = await a.run(() => post('/suppliers', f), t('Saved'))
          if (r) {
            setF({ name: '', mobile: '' })
            done()
          }
        }}
      >
        {t('Save')}
      </Btn>
    </Sheet>
  )
}

function NewOrder({ open, suppliers, onClose, done }: { open: boolean; suppliers: any[]; onClose: () => void; done: () => void }) {
  const { t } = useI18n()
  const a = useAction()
  const [q, setQ] = useState(''),
    [sup, setSup] = useState(''),
    [gstType, setGstType] = useState('none'),
    [inter, setInter] = useState(false),
    [lines, setLines] = useState<{ itemId: number; name: string; qty: string; cost: string; gst: string }[]>([])
  const items = useApi(open && q.length > 0 ? `/items?limit=8&q=${encodeURIComponent(q)}` : null)
  return (
    <Sheet open={open} title="New purchase order" onClose={onClose}>
      <Select label="Supplier" value={sup} onChange={e => setSup(e.target.value)}>
        <option value="">{t('None')}</option>
        {suppliers.map(s => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </Select>
      <Select label="GST on the supplier's bill" value={gstType} onChange={e => setGstType(e.target.value)}>
        <option value="none">{t('No GST bill')}</option>
        <option value="included">{t('Cost includes GST')}</option>
        <option value="extra">{t('GST is added on top of the cost')}</option>
      </Select>
      {gstType !== 'none' && (
        <Switch label="Supplier is in another state (IGST)" checked={inter} onChange={e => setInter(e.target.checked)} />
      )}
      <Field label="Add product" placeholder={t('Search product')} value={q} onChange={e => setQ(e.target.value)} />
      {items.data?.items.map((i: any) => (
        <button
          key={i.id}
          type="button"
          className="block h-11 w-full border-b border-slate-200 text-left text-[15px] font-medium active:bg-slate-50"
          onClick={() => {
            if (!lines.some(l => l.itemId === i.id))
              setLines([
                ...lines,
                {
                  itemId: i.id,
                  name: i.name,
                  qty: '1',
                  cost: i.cost_paise ? String(i.cost_paise / 100) : '',
                  gst: String(Number(i.gst_rate) || 0),
                },
              ])
            setQ('')
          }}
        >
          {i.name}
        </button>
      ))}
      {lines.map((l, i) => (
        <div key={l.itemId} className="mb-2 flex items-center gap-2">
          <span className="min-w-0 flex-1 truncate text-sm">{l.name}</span>
          <input
            aria-label={t('Quantity')}
            inputMode="numeric"
            value={l.qty}
            onChange={e => setLines(lines.map((x, j) => (j === i ? { ...x, qty: e.target.value } : x)))}
            className="h-11 w-16 rounded-lg border-slate-300"
          />
          <input
            aria-label={t('Cost (₹)')}
            inputMode="decimal"
            placeholder="₹"
            value={l.cost}
            onChange={e => setLines(lines.map((x, j) => (j === i ? { ...x, cost: e.target.value } : x)))}
            className="h-11 w-20 rounded-lg border-slate-300"
          />
          {gstType !== 'none' && (
            <input
              aria-label={t('GST %')}
              inputMode="decimal"
              value={l.gst}
              onChange={e => setLines(lines.map((x, j) => (j === i ? { ...x, gst: e.target.value } : x)))}
              className="h-11 w-14 rounded-lg border-slate-300"
            />
          )}
          <IconBtn icon="close" label="Remove" className="-mx-1 text-slate-500" onClick={() => setLines(lines.filter((_, j) => j !== i))} />
        </div>
      ))}
      <Btn
        busy={a.busy}
        disabled={!lines.length}
        className="mt-2 w-full"
        onClick={async () => {
          const ls = lines.map(l => ({
            itemId: l.itemId,
            qty: Number(l.qty),
            costPaise: toPaise(l.cost || '0'),
            ...(gstType !== 'none' && { gstRate: Number(l.gst) || 0 }),
          }))
          if (ls.some(l => !Number.isInteger(l.qty) || l.qty < 1 || l.costPaise === null))
            return toast(t('Check quantity and cost on every line'), true)
          const r = await a.run(
            () =>
              post('/purchases', { supplierId: sup ? Number(sup) : undefined, billDate: today(), gstType, interState: inter, lines: ls }),
            t('Order created'),
          )
          if (r) {
            setLines([])
            done()
          }
        }}
      >
        {t('Create order')}
      </Btn>
    </Sheet>
  )
}

const Modes = ({ value, onChange }: { value: string; onChange: (m: string) => void }) => {
  const { t } = useI18n()
  return (
    <ChipRow className="mb-4">
      {['cash', 'upi', 'card', 'bank'].map(m => (
        <Chip key={m} on={value === m} onClick={() => onChange(m)}>
          {t(modeName(m))}
        </Chip>
      ))}
    </ChipRow>
  )
}

function Receive({ p, edit, onClose, done }: { p: any; edit: boolean; onClose: () => void; done: () => void }) {
  const { t } = useI18n()
  const a = useAction()
  const open = ['draft', 'ordered', 'partial'].includes(p.status),
    pending = (p.received_total ?? 0) - (p.returned ?? 0) - p.paid
  const [qty, setQty] = useState<Record<number, string>>({}),
    [paid, setPaid] = useState(''),
    [mode, setMode] = useState('cash'),
    [on, setOn] = useState(today()),
    [step, setStep] = useState<'' | 'pay' | 'back'>('')
  const [key] = useState(() => crypto.randomUUID()) // a retry of the same receipt can never add stock twice
  const canReturn = p.lines.some((l: any) => l.received > (l.returned ?? 0))
  if (step === 'pay')
    return <Pay title={p.po_no ?? 'Order'} path={`/purchases/${p.id}/pay`} due={pending} onClose={() => setStep('')} done={done} />
  if (step === 'back') return <SendBack p={p} onClose={() => setStep('')} done={done} />
  return (
    <Sheet open title={p.po_no ?? 'Order'} onClose={onClose}>
      <p className="mb-2 text-sm text-slate-500">
        {p.supplier_name ?? t('No supplier')}, {rs(p.total)}, {t('Paid')} {rs(p.paid)}
        {p.returned > 0 && (
          <>
            , {t('Returned')} {rs(p.returned)}
          </>
        )}
      </p>
      {p.lines.map((l: any) => (
        <div key={l.id} className="mb-2 flex items-center gap-2 border-b border-slate-200 pb-2">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{l.name}</p>
            <p className="text-[13px] text-slate-500">
              {t('Ordered')} {l.qty}, {t('Received')} {l.received}
              {l.returned > 0 && `, ${t('Returned')} ${l.returned}`}
            </p>
          </div>
          {open && edit && l.received < l.qty && (
            <input
              aria-label={t('Receive now')}
              inputMode="numeric"
              placeholder={String(l.qty - l.received)}
              value={qty[l.id] ?? ''}
              onChange={e => setQty({ ...qty, [l.id]: e.target.value })}
              className="h-11 w-20 rounded-lg border-slate-300"
            />
          )}
        </div>
      ))}
      {edit && pending > 0 && (
        <Btn variant="green" className="mb-3 w-full" onClick={() => setStep('pay')}>
          {t('Pay supplier')}, {rs(pending)}
        </Btn>
      )}
      {edit && canReturn && (
        <Btn variant="ghost" className="mb-3 w-full" onClick={() => setStep('back')}>
          {t('Return goods to supplier')}
        </Btn>
      )}
      {open && edit && (
        <>
          <Field label="Date received" type="date" max={today()} value={on} onChange={e => e.target.value && setOn(e.target.value)} />
          <Field label="Paid to supplier now (₹)" inputMode="decimal" value={paid} onChange={e => setPaid(e.target.value)} />
          {paid && <Modes value={mode} onChange={setMode} />}
          <Btn
            busy={a.busy}
            className="w-full"
            onClick={async () => {
              const ls = p.lines
                .map((l: any) => ({
                  lineId: l.id,
                  qty: qty[l.id] === undefined || qty[l.id] === '' ? l.qty - l.received : Number(qty[l.id]),
                }))
                .filter((l: any) => l.qty > 0)
              if (!ls.length || ls.some((l: any) => !Number.isInteger(l.qty))) return toast(t('Enter whole numbers'), true)
              const r = await a.run(
                () =>
                  post(`/purchases/${p.id}/receive`, {
                    idempotencyKey: key,
                    lines: ls,
                    paidPaise: toPaise(paid || '0') ?? 0,
                    mode,
                    receivedOn: on,
                  }),
                t('Stock updated'),
              )
              if (r) done()
            }}
          >
            {t('Receive goods')}
          </Btn>
          <Btn
            variant="ghost"
            busy={a.busy}
            className="mt-2 w-full !text-red-700"
            onClick={async () => {
              const r = await a.run(() => post(`/purchases/${p.id}/cancel`), t('Order cancelled'))
              if (r) done()
            }}
          >
            {t('Cancel order')}
          </Btn>
        </>
      )}
    </Sheet>
  )
}

function Pay({ title, path, due, onClose, done }: { title: string; path: string; due: number; onClose: () => void; done: () => void }) {
  const { t } = useI18n()
  const a = useAction()
  const [amt, setAmt] = useState(due > 0 ? fromPaise(due) : ''),
    [mode, setMode] = useState('cash'),
    [on, setOn] = useState(today()),
    [ref, setRef] = useState('')
  return (
    <Sheet open title={title} onClose={onClose}>
      <Field label="Amount (₹)" inputMode="decimal" value={amt} onChange={e => setAmt(e.target.value)} error={a.fields.amountPaise} />
      <Modes value={mode} onChange={setMode} />
      <Field label="Date paid" type="date" max={today()} value={on} onChange={e => e.target.value && setOn(e.target.value)} />
      <Field label="Cheque or transaction number (optional)" value={ref} onChange={e => setRef(e.target.value)} />
      <Btn
        busy={a.busy}
        className="w-full"
        onClick={async () => {
          const v = toPaise(amt)
          if (!v) return toast(t('Enter a valid amount'), true)
          if (await a.run(() => post(path, { amountPaise: v, mode, paidOn: on, reference: ref || undefined }), t('Payment saved'))) done()
        }}
      >
        {t('Save payment')}
      </Btn>
    </Sheet>
  )
}

function SendBack({ p, onClose, done }: { p: any; onClose: () => void; done: () => void }) {
  const { t } = useI18n()
  const a = useAction()
  const [qty, setQty] = useState<Record<number, string>>({}),
    [note, setNote] = useState(''),
    [refund, setRefund] = useState(''),
    [mode, setMode] = useState('cash')
  const lines = p.lines.filter((l: any) => l.received > (l.returned ?? 0))
  const save = async () => {
    const ls = lines.map((l: any) => ({ lineId: l.id, qty: Number(qty[l.id] || 0) })).filter((l: any) => l.qty !== 0),
      back = toPaise(refund || '0')
    if (!ls.length || ls.some((l: any) => !Number.isInteger(l.qty) || l.qty < 0)) return toast(t('Enter whole numbers'), true)
    if (back === null) return toast(t('Enter a valid amount'), true)
    if (
      await a.run(
        () => post(`/purchases/${p.id}/return`, { lines: ls, note: note || undefined, refundPaise: back, mode, day: today() }),
        t('Return saved'),
      )
    )
      done()
  }
  return (
    <Sheet open title="Return goods to supplier" onClose={onClose}>
      {lines.map((l: any) => (
        <div key={l.id} className="mb-2 flex items-center gap-2 border-b border-slate-200 pb-2">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{l.name}</p>
            <p className="text-[13px] text-slate-500">{t('Up to {n}', { n: l.received - (l.returned ?? 0) })}</p>
          </div>
          <input
            aria-label={`${t('Quantity')}: ${l.name}`}
            inputMode="numeric"
            placeholder="0"
            value={qty[l.id] ?? ''}
            onChange={e => setQty({ ...qty, [l.id]: e.target.value })}
            className="h-11 w-20 rounded-lg border-slate-300"
          />
        </div>
      ))}
      <Field label="Note" value={note} onChange={e => setNote(e.target.value)} />
      <Field
        label="Money the supplier gave back now (₹)"
        inputMode="decimal"
        value={refund}
        onChange={e => setRefund(e.target.value)}
        hint="Leave empty if it comes off what you owe."
      />
      {refund && <Modes value={mode} onChange={setMode} />}
      <Btn busy={a.busy} className="w-full" onClick={save}>
        {t('Save return')}
      </Btn>
    </Sheet>
  )
}

/** Everything bought from, returned to and paid to one supplier, with what is owed after each line. */
function Account({ s, edit, onClose, done }: { s: any; edit: boolean; onClose: () => void; done: () => void }) {
  const { t } = useI18n()
  const d = useApi(`/suppliers/${s.id}/account`),
    x = d.data,
    [pay, setPay] = useState(false),
    [rm, setRm] = useState<any>(null)
  if (pay)
    return (
      <Pay
        title={s.name}
        path={`/suppliers/${s.id}/pay`}
        due={x?.owed ?? 0}
        onClose={() => setPay(false)}
        done={() => {
          setPay(false)
          d.reload()
          done()
        }}
      />
    )
  return (
    <Sheet
      open
      title={s.name}
      onClose={onClose}
      foot={
        edit ? (
          <Btn className="w-full" onClick={() => setPay(true)}>
            {t('Pay supplier')}
          </Btn>
        ) : undefined
      }
    >
      {d.loading && !x && <Spinner />}
      {d.error && <Failed e={d.error} retry={d.reload} />}
      {x && (
        <>
          <p className="mb-2 text-[15px]">
            {t(x.owed >= 0 ? 'You owe' : 'Paid in advance')} <b className="tnum">{rs(Math.abs(x.owed))}</b>
          </p>
          {!x.rows.length && <Empty icon="receipt_long" text="Nothing bought from this supplier yet." />}
          {[...x.rows].reverse().map((r: any, i: number) => (
            <Row
              key={i}
              onClick={edit && r.kind === 'paid' && r.id ? () => setRm(r) : undefined}
              left={t(r.kind === 'received' ? 'Goods received' : r.kind === 'returned' ? 'Goods returned' : 'Payment')}
              sub={[dmy(r.day), r.po_no, r.mode && t(modeName(r.mode)), r.reference].filter(Boolean).join(', ')}
              right={
                <>
                  <div className="tnum font-semibold">{rs(r.amount)}</div>
                  <div className="tnum text-[13px] text-slate-500">
                    {t('Balance')} {rs(r.balance)}
                  </div>
                </>
              }
            />
          ))}
        </>
      )}
      <Confirm
        open={!!rm}
        title="Delete this payment?"
        text="The amount becomes owed again. This is kept in the edit history."
        ok="Delete"
        danger
        onClose={() => setRm(null)}
        onOk={async () => {
          try {
            await del(`/suppliers/payments/${rm.id}`)
            setRm(null)
            d.reload()
            done()
          } catch (e) {
            toast(errMsg(e), true)
          }
        }}
      />
    </Sheet>
  )
}
