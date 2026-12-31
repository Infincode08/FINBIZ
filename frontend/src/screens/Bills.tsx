import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { post, useApi } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { daysAgo, dmy, hm, rs, toPaise, today, modeName } from '../lib/money'
import { isNative, printBytes, savedPrinter, share, whatsappFile } from '../lib/native'
import { billPdf } from '../lib/labels'
import { escpos, receiptText, waLink } from '../lib/receipt'
import {
  Btn,
  Card,
  Chip,
  ChipRow,
  Confirm,
  Empty,
  Face,
  Failed,
  Field,
  HeadBtn,
  Icon,
  Page,
  Pill,
  Row,
  Search,
  Sheet,
  Spinner,
  Sum,
  Switch,
  Tabs,
  toast,
  useAction,
  errMsg,
} from '../ui'

const range = (k: string) => {
  const t = today()
  if (k === 'today') return `&from=${t}&to=${t}`
  if (k === 'week') return `&from=${daysAgo(6)}&to=${t}`
  return ''
}
export const statusPill = (b: any, t: (s: string) => string) =>
  b.status === 'cancelled' ? (
    <Pill>{t('Cancelled')}</Pill>
  ) : b.payment_status === 'paid' ? (
    <Pill tone="green">{t('Paid')}</Pill>
  ) : (
    <Pill tone={b.payment_status === 'partial' ? 'amber' : 'red'}>{b.payment_status === 'partial' ? t('Partly paid') : t('Unpaid')}</Pill>
  )

export function Bills() {
  const { t } = useI18n()
  const nav = useNavigate()
  const { can } = useAuth()
  const [r, setR] = useState('today'),
    [q, setQ] = useState(''),
    [ps, setPs] = useState('')
  const d = useApi(`/bills?limit=100${range(r)}${q ? `&q=${encodeURIComponent(q)}` : ''}${ps ? `&payStatus=${ps}` : ''}`)
  return (
    <Page
      title={t('Bills')}
      back="/"
      right={can('export_data') ? <HeadBtn icon="download" label="Export" onClick={() => nav(`/export?m=billing${range(r)}`)} /> : null}
      tools={
        <div className="pt-3">
          <Search value={q} onChange={setQ} placeholder="Search bill no, name or mobile" />
          <Tabs
            value={r}
            onChange={setR}
            items={[
              ['today', 'Today'],
              ['week', 'Last 7 days'],
              ['all', 'All'],
            ]}
          />
        </div>
      }
    >
      {d.loading && !d.data && <Spinner />}
      {d.error && <Failed e={d.error} retry={d.reload} />}
      {d.data && (
        <>
          <div className="mb-3 flex items-end justify-between gap-3">
            <div>
              <p className="tnum text-2xl font-semibold leading-tight">{rs(d.data.summary.total)}</p>
              <p className="text-sm text-slate-600">
                {d.data.summary.count} {t('bills')}
                {Number(d.data.summary.outstanding) > 0 && (
                  <>
                    ,{' '}
                    <span className="tnum font-medium text-red-700">
                      {rs(d.data.summary.outstanding)} {t('due')}
                    </span>
                  </>
                )}
              </p>
            </div>
            <select
              value={ps}
              onChange={e => setPs(e.target.value)}
              aria-label={t('Payment status')}
              className="h-11 rounded-lg border-slate-300 bg-white pr-9"
            >
              <option value="">{t('Paid and unpaid')}</option>
              <option value="unpaid">{t('Unpaid')}</option>
              <option value="partial">{t('Partly paid')}</option>
            </select>
          </div>
          <Card className="py-0">
            {d.data.bills.length === 0 ? (
              <Empty icon="receipt_long" text="No bills in this period." />
            ) : (
              d.data.bills.map((b: any) => (
                <Row
                  key={b.id}
                  face={<Face name={b.customer_name} />}
                  onClick={() => nav(`/bills/${b.id}`)}
                  left={b.customer_name || t('Walk-in customer')}
                  sub={`${b.bill_no}, ${r === 'today' ? '' : dmy(b.created_at) + ' '}${hm(b.created_at)}`}
                  right={
                    <>
                      <div className={`tnum font-semibold ${b.status === 'cancelled' ? 'text-slate-500 line-through' : ''}`}>
                        {rs(b.total)}
                      </div>
                      {statusPill(b, t)}
                    </>
                  }
                />
              ))
            )}
          </Card>
        </>
      )}
    </Page>
  )
}

export function BillDetail() {
  const { t } = useI18n()
  const { id } = useParams()
  const nav = useNavigate()
  const { can, readOnly } = useAuth()
  const d = useApi(`/bills/${id}`)
  const [pay, setPay] = useState(false),
    [cancel, setCancel] = useState(false),
    [back, setBack] = useState(false)
  const [amt, setAmt] = useState(''),
    [mode, setMode] = useState('cash'),
    [why, setWhy] = useState('')
  const a = useAction(),
    p = useAction()
  if (d.loading && !d.data)
    return (
      <Page title={t('Bill')} back="/bills" nav={false}>
        <Spinner />
      </Page>
    )
  if (d.error)
    return (
      <Page title={t('Bill')} back="/bills" nav={false}>
        <Failed e={d.error} retry={d.reload} />
      </Page>
    )
  const { bill: b, lines, shop, payments } = d.data
  const due = b.total - (b.returned ?? 0) - b.amount_paid
  const { returns = [] } = d.data,
    returnable = lines.filter((l: any) => l.qty > (l.returned_qty ?? 0))
  const text = receiptText(d.data, 32).join('\n')
  const doPrint = async () => {
    const w = shop.invoice_size === '80mm' ? 48 : 32
    await p.run(() => printBytes(escpos(receiptText(d.data, w))), t('Sent to printer'))
  }
  // WhatsApp opens on the customer's chat with the bill PDF attached; the shopkeeper only taps send.
  const doPdf = async () => {
    try {
      await whatsappFile(`${b.bill_no}.pdf`, await billPdf(d.data), b.customer_whatsapp || b.customer_mobile, `${shop.name}: ${b.bill_no}`)
    } catch (e: any) {
      if (e?.name !== 'AbortError') toast(errMsg(e), true)
    }
  }
  const doShare = async () => {
    try {
      await share(text, b.bill_no)
    } catch (e: any) {
      if (e?.name !== 'AbortError') toast(errMsg(e), true)
    }
  }
  const live = b.status === 'active',
    cell = 'py-2 align-top'
  return (
    <Page
      title={t('Bill')}
      back="/bills"
      nav={false}
      foot={
        due > 0 && live && can('record_payment') ? (
          <Btn
            variant="green"
            className="w-full"
            disabled={readOnly}
            onClick={() => {
              setAmt(String(due / 100))
              setPay(true)
            }}
          >
            {t('Receive payment')}, {rs(due)}
          </Btn>
        ) : (
          can('create_bill') && (
            <Btn className="w-full" onClick={() => nav('/billing')}>
              <Icon n="add" />
              {t('New bill')}
            </Btn>
          )
        )
      }
    >
      <div className="mx-auto max-w-sm" style={{ filter: 'drop-shadow(0 1px 2px rgb(33 20 61 / .18))' }}>
        <article className="paper bg-white px-5 pt-5">
          <header className="border-b border-dashed border-slate-400 pb-3 text-center">
            <p className="text-lg font-semibold leading-tight">{shop.name}</p>
            <p className="text-sm text-slate-600">{[shop.address, shop.city].filter(Boolean).join(', ')}</p>
            {shop.mobile && <p className="tnum text-sm text-slate-600">{shop.mobile}</p>}
            {shop.gstin && <p className="text-sm text-slate-600">GSTIN {shop.gstin}</p>}
          </header>
          <div className="flex justify-between gap-3 border-b border-dashed border-slate-400 py-3 text-sm">
            <div className="min-w-0">
              <p className="truncate font-medium">{b.customer_name || t('Walk-in customer')}</p>
              {b.customer_mobile !== b.customer_name && <p className="tnum text-slate-600">{b.customer_mobile}</p>}
            </div>
            <div className="shrink-0 text-right">
              <p className="font-medium">{b.bill_no}</p>
              <p className="text-slate-600">
                {dmy(b.created_at)}, {hm(b.created_at)}
              </p>
            </div>
          </div>
          <table className="my-2 w-full text-[15px]">
            <thead className="text-left text-[13px] text-slate-500">
              <tr>
                <th className="py-1 font-medium">{t('Item')}</th>
                <th className="px-2 text-right font-medium">{t('Qty')}</th>
                <th className="text-right font-medium">{t('Amount')}</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l: any) => (
                <tr key={l.id}>
                  <td className={cell}>
                    {l.name}
                    <span className="tnum block text-[13px] text-slate-500">
                      {rs(l.price_paise)}
                      {l.gst_rate ? `, GST ${l.gst_rate}%` : ''}
                      {l.discount_paise ? `, −${rs(l.discount_paise)}` : ''}
                    </span>
                  </td>
                  <td className={`${cell} tnum px-2 text-right`}>{l.qty}</td>
                  <td className={`${cell} tnum text-right`}>{rs(l.price_paise * l.qty - (l.discount_paise ?? 0))}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="border-t border-dashed border-slate-400 pt-2">
            {(
              [
                ['Subtotal', b.subtotal],
                ['Discount', -b.discount],
                ['CGST', b.cgst],
                ['SGST', b.sgst],
                ['IGST', b.igst],
                ['Round off', b.round_off],
              ] as const
            )
              .filter(r => r[1])
              .map(([l, v]) => (
                <Sum key={l} l={l} v={v} />
              ))}
          </div>
          <div className="mt-2 flex items-baseline justify-between border-y-[3px] border-double border-slate-900 py-2 font-semibold">
            <span>{t('Total')}</span>
            <span className={`tnum text-2xl leading-tight ${live ? '' : 'line-through'}`}>{rs(b.total)}</span>
          </div>
          {returns.map((r: any) => (
            <div key={r.note_no} className="border-b border-dashed border-slate-400 py-2 text-sm">
              <p className="font-medium">
                {t('Returned')} {r.note_no}, {dmy(r.created_at)}
              </p>
              {r.lines.map((l: any, i: number) => (
                <p key={i} className="text-slate-600">
                  {l.qty} × {l.name}
                  {l.restocked ? '' : ` (${t('not put back in stock')})`}
                </p>
              ))}
              <Sum l="Value returned" v={-r.total} />
              {r.refund > 0 && (
                <p className="text-slate-600">
                  {t('Money given back')} {rs(r.refund)} ({t(modeName(r.mode))})
                </p>
              )}
              <p className="text-slate-500">{r.reason}</p>
            </div>
          ))}
          <div className="pt-2">
            {payments?.map((x: any) => (
              <Sum
                key={x.id}
                l={`${t(modeName(x.mode))}${x.kind === 'refund' ? ` (${t('refund')})` : ''}, ${dmy(x.received_at)}`}
                v={x.amount}
              />
            ))}
            {live && due > 0 && <Sum l="Due" v={due} bold tone="text-red-700" />}
            {live && due <= 0 && <p className="py-1 text-[15px] font-semibold text-green-800">{t('Paid in full')}</p>}
            {!live && (
              <p className="py-1 text-[15px] font-medium text-red-700">
                {t('Cancelled')}: {b.cancel_reason}
              </p>
            )}
          </div>
          {shop.bill_footer && <p className="pt-2 text-center text-sm text-slate-600">{shop.bill_footer}</p>}
        </article>
      </div>
      <div className="mx-auto mt-4 grid max-w-sm grid-cols-3 gap-2">
        {(
          [
            ['chat', 'WhatsApp', isNative ? doPdf : () => window.open(waLink(b.customer_whatsapp || b.customer_mobile, text), '_blank')],
            ['share', 'Share', doShare],
            ['print', savedPrinter() ? 'Print' : 'Set up printer', savedPrinter() ? doPrint : () => nav('/printer')],
          ] as const
        ).map(([ic, l, go]) => (
          <button
            key={l}
            disabled={l === 'Print' && p.busy}
            onClick={go}
            className="flex min-h-16 flex-col items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-1 text-center text-sm font-medium active:bg-slate-100 disabled:opacity-50"
          >
            <Icon n={ic} className="text-[22px] text-brand" />
            {t(l)}
          </button>
        ))}
      </div>
      {live && (b.profit !== undefined || can('cancel_bill')) && (
        <div className="mx-auto mt-6 max-w-sm border-t border-slate-300 pt-2">
          {b.profit !== undefined && (
            <>
              <Sum l="Your profit on this bill" v={b.profit} bold />
              <p className="text-[13px] text-slate-500">{t('Not printed or shared with the customer.')}</p>
            </>
          )}
          {can('cancel_bill') && returnable.length > 0 && (
            <button
              disabled={readOnly}
              onClick={() => setBack(true)}
              className="mr-6 mt-3 h-11 text-[15px] font-semibold text-brand disabled:opacity-50"
            >
              {t('Take back some items')}
            </button>
          )}
          {can('cancel_bill') && !returns.length && (
            <button
              disabled={readOnly}
              onClick={() => setCancel(true)}
              className="mt-3 h-11 text-[15px] font-semibold text-red-700 disabled:opacity-50"
            >
              {t('Cancel this bill')}
            </button>
          )}
        </div>
      )}
      {back && (
        <ReturnSheet
          id={id!}
          lines={returnable}
          onClose={() => setBack(false)}
          done={() => {
            setBack(false)
            d.reload()
          }}
        />
      )}
      <Sheet open={pay} title="Receive payment" onClose={() => setPay(false)}>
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
            const r = await a.run(() => post(`/bills/${id}/payments`, { amountPaise: v, mode }), t('Payment saved'))
            if (r) {
              setPay(false)
              d.reload()
            }
          }}
        >
          {t('Save payment')}
        </Btn>
      </Sheet>
      <Confirm
        open={cancel}
        title="Cancel this bill?"
        text="Stock goes back and money received is recorded as a refund. The bill stays in your history."
        ok="Cancel bill"
        danger
        onClose={() => setCancel(false)}
        children={
          <input
            value={why}
            onChange={e => setWhy(e.target.value)}
            placeholder={t('Reason for cancelling')}
            aria-label={t('Reason for cancelling')}
            className="mb-4 h-12 w-full rounded-lg border-slate-300"
          />
        }
        onOk={async () => {
          if (why.trim().length < 3) return toast(t('Write a reason'), true)
          const r = await a.run(() => post(`/bills/${id}/cancel`, { reason: why }), t('Bill cancelled'))
          if (r) {
            setCancel(false)
            d.reload()
            nav(`/bills/${id}`, { replace: true })
          }
        }}
      />
    </Page>
  )
}

/** Some of the goods come back: the money comes off the udhaar first, the rest is given back. */
function ReturnSheet({ id, lines, onClose, done }: { id: string; lines: any[]; onClose: () => void; done: () => void }) {
  const { t } = useI18n()
  const a = useAction()
  const [qty, setQty] = useState<Record<number, string>>({}),
    [why, setWhy] = useState(''),
    [mode, setMode] = useState('cash'),
    [restock, setRestock] = useState(true)
  const save = async () => {
    const ls = lines.map(l => ({ lineId: l.id, qty: Number(qty[l.id] || 0), max: l.qty - (l.returned_qty ?? 0) })).filter(l => l.qty !== 0)
    if (!ls.length) return toast(t('Pick what came back'), true)
    if (ls.some(l => !Number.isInteger(l.qty) || l.qty < 0 || l.qty > l.max)) return toast(t('Check the quantities'), true)
    if (why.trim().length < 3) return toast(t('Write a reason'), true)
    if (
      await a.run(
        () => post(`/bills/${id}/return`, { lines: ls.map(({ lineId, qty }) => ({ lineId, qty })), reason: why, mode, restock }),
        t('Return saved'),
      )
    )
      done()
  }
  return (
    <Sheet
      open
      title="Take back some items"
      onClose={onClose}
      foot={
        <Btn busy={a.busy} className="w-full" onClick={save}>
          {t('Save return')}
        </Btn>
      }
    >
      {lines.map(l => (
        <div key={l.id} className="mb-2 flex items-center gap-2 border-b border-slate-200 pb-2">
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{l.name}</p>
            <p className="text-[13px] text-slate-500">{t('Up to {n}', { n: l.qty - (l.returned_qty ?? 0) })}</p>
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
      <Field label="Reason" value={why} onChange={e => setWhy(e.target.value)} />
      <Switch
        label="Put the goods back in stock"
        hint="Turn off if they are damaged."
        checked={restock}
        onChange={e => setRestock(e.target.checked)}
      />
      <p className="mb-1 mt-3 text-sm font-medium text-slate-700">{t('If money is given back, how?')}</p>
      <ChipRow>
        {['cash', 'upi', 'card', 'bank'].map(m => (
          <Chip key={m} on={mode === m} onClick={() => setMode(m)}>
            {t(modeName(m))}
          </Chip>
        ))}
      </ChipRow>
    </Sheet>
  )
}
