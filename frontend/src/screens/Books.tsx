import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { post, useApi } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { daysAgo, toPaise, today } from '../lib/money'
import { Btn, Card, Chip, ChipRow, Empty, Failed, Field, Icon, Page, Section, Spinner, Sum, Tabs, useAction, toast } from '../ui'
import { Accountant } from './BooksMore'
import { quarterStart } from '../../../backend/src/days'
import { yearStart } from './Export'

type Line = { key: string; label: string; amount: number; accounts?: string[]; total?: boolean; info?: boolean }
const monthStart = () => today().slice(0, 8) + '01'
const shiftMonth = (m: string, n: number) => {
  const d = new Date(`${m}-01T00:00:00Z`)
  d.setUTCMonth(d.getUTCMonth() + n)
  return d.toISOString().slice(0, 7)
}
export type Range = [string, string]

/** The dates every statement is asked for. */
export function useRange(init = 'm') {
  const [k, setK] = useState(init),
    [from, setFrom] = useState(monthStart()),
    [to, setTo] = useState(today())
  const last = shiftMonth(today().slice(0, 7), -1)
  const range: Range =
    k === 'm'
      ? [monthStart(), today()]
      : k === 'p'
        ? [`${last}-01`, new Date(Date.parse(`${monthStart()}T00:00:00Z`) - 86400000).toISOString().slice(0, 10)]
        : k === 'q'
          ? [quarterStart(today()), today()]
          : k === 'y'
            ? [yearStart(), today()]
            : [from, to]
  return { range, pick: <RangePick k={k} setK={setK} from={from} to={to} setFrom={setFrom} setTo={setTo} /> }
}
function RangePick({
  k,
  setK,
  from,
  to,
  setFrom,
  setTo,
}: {
  k: string
  setK: (v: string) => void
  from: string
  to: string
  setFrom: (v: string) => void
  setTo: (v: string) => void
}) {
  const { t } = useI18n()
  return (
    <>
      <ChipRow className="mb-3">
        {(
          [
            ['m', 'This month'],
            ['p', 'Last month'],
            ['q', 'This quarter'],
            ['y', 'This financial year'],
            ['c', 'Custom'],
          ] as const
        ).map(([v, l]) => (
          <Chip key={v} on={k === v} onClick={() => setK(v)}>
            {t(l)}
          </Chip>
        ))}
      </ChipRow>
      {k === 'c' && (
        <Card className="mb-4">
          <div className="-mb-4 grid grid-cols-2 gap-3">
            <Field label="From" type="date" value={from} max={to} onChange={e => e.target.value && setFrom(e.target.value)} />
            <Field label="To" type="date" value={to} max={today()} onChange={e => e.target.value && setTo(e.target.value)} />
          </div>
        </Card>
      )}
    </>
  )
}

export default function Books() {
  const { t } = useI18n()
  const [sp, setSp] = useSearchParams()
  const tab = sp.get('tab') ?? 'balance',
    d = useApi('/books')
  const b = d.data
  return (
    <Page
      title={t('Accounts')}
      back="/more"
      tools={
        b?.open ? (
          <Tabs
            value={tab}
            onChange={v => setSp({ tab: v }, { replace: true })}
            items={[
              ['balance', 'Balance sheet'],
              ['records', 'Records'],
              ['ca', 'GST & CA'],
            ]}
          />
        ) : undefined
      }
    >
      {d.loading && !b && <Spinner />}
      {d.error && <Failed e={d.error} retry={d.reload} />}
      {b && !b.open && <Setup canEdit={b.canEdit} done={d.reload} />}
      {b?.catchingUp && (
        <p className="mb-3 rounded-lg bg-amber-100 p-3 text-[15px] text-amber-950">
          {t('The accounts are still being written from your older records. Open this screen again in a moment.')}
        </p>
      )}
      {b?.open && (tab === 'balance' ? <Balance /> : <Accountant tab={tab} books={b} />)}
    </Page>
  )
}

const OPENING = [
  ['cash', 'Cash in hand'],
  ['bank', 'Money in the bank'],
  ['other', 'Other money (UPI wallet and so on)'],
  ['fixedAssets', 'Machines, furniture, vehicles'],
  ['loans', 'Loans still to repay'],
  ['gstCredit', 'GST credit carried forward'],
  ['gstDue', 'GST still to pay'],
] as const
export function Setup({ canEdit, done }: { canEdit: boolean; done: () => void }) {
  const { t } = useI18n()
  const a = useAction()
  const [month, setMonth] = useState(today().slice(0, 7)),
    [f, setF] = useState<Record<string, string>>({})
  const known = useApi(`/books/known?startsOn=${month}-01`)
  if (!canEdit) return <Empty icon="menu_book" text="The owner has to set up the accounts first." />
  const save = async () => {
    const body: Record<string, unknown> = { startsOn: `${month}-01` }
    for (const [k] of OPENING) {
      const v = toPaise(f[k] || '0')
      if (v === null) return toast(t('Enter a valid amount'), true)
      body[k] = v
    }
    if (await a.run(() => post('/books/open', body), t('Accounts are ready'))) done()
  }
  return (
    <>
      <Card className="mb-4">
        <p className="mb-3 text-[15px]">
          {t(
            'The app writes your accounts by itself from bills, purchases, expenses and payments. Tell it once what the shop had on the first day.',
          )}
        </p>
        <Field
          label="Start the accounts from"
          type="month"
          max={today().slice(0, 7)}
          value={month}
          onChange={e => e.target.value && setMonth(e.target.value)}
          hint="This date cannot be changed later."
        />
        {known.data && (
          <>
            <Sum l="Stock on that day (from your records)" v={known.data.stock} />
            <Sum l="Udhaar from customers" v={known.data.customers} />
            <Sum l="Owed to suppliers" v={known.data.suppliers} />
          </>
        )}
      </Card>
      <Card>
        {OPENING.map(([k, l]) => (
          <Field
            key={k}
            label={l}
            inputMode="decimal"
            placeholder="0"
            value={f[k] ?? ''}
            onChange={e => setF({ ...f, [k]: e.target.value })}
          />
        ))}
        <Btn busy={a.busy} className="w-full" onClick={save}>
          {t('Set up accounts')}
        </Btn>
      </Card>
    </>
  )
}

function Balance() {
  const { t } = useI18n()
  const [on, setOn] = useState(today())
  const d = useApi(`/books/balance-sheet?on=${on}`),
    x = d.data
  const block = (title: string, rows: Line[], total: number) => (
    <Section title={title}>
      <Card>
        {rows.map(r =>
          r.accounts ? (
            <Link key={r.key} to={`/books?tab=records&account=${r.accounts[0]}&from=${yearStart(on)}&to=${on}`} className="block">
              <Sum l={r.label} v={r.amount} />
            </Link>
          ) : (
            <Sum key={r.key} l={r.label} v={r.amount} />
          ),
        )}
        <Sum l="Total" v={total} bold rule />
      </Card>
    </Section>
  )
  return (
    <>
      <Card className="mb-4">
        <div className="-mb-4">
          <Field label="As on" type="date" value={on} max={today()} onChange={e => e.target.value && setOn(e.target.value)} />
        </div>
      </Card>
      <ChipRow className="mb-3">
        <Chip on={on === today()} onClick={() => setOn(today())}>
          {t('Today')}
        </Chip>
        <Chip onClick={() => setOn(daysAgo(Number(today().slice(8))))}>{t('End of last month')}</Chip>
      </ChipRow>
      {d.loading && !x && <Spinner />}
      {d.error && <Failed e={d.error} retry={d.reload} />}
      {x && (
        <>
          {block('What the shop has', x.assets, x.totalAssets)}
          {block('What the shop owes', x.owed, x.totalOwed)}
          {block("Owner's share", x.equity, x.totalEquity)}
          <p
            className={`mb-3 flex items-center gap-2 rounded-lg p-3 text-[15px] font-medium ${x.equal ? 'bg-green-100 text-green-900' : 'bg-red-100 text-red-900'}`}
          >
            <Icon n={x.equal ? 'check_circle' : 'error'} />
            {t(
              x.equal
                ? 'Balanced: what you have equals what you owe plus your share.'
                : 'The balance sheet does not balance. Please tell your CA.',
            )}
          </p>
          {!!(x.checks.stock || x.checks.customers || x.checks.suppliers) && (
            <Card className="mb-4">
              <p className="mb-1 text-[15px] font-medium text-amber-900">{t('Differences from your stock and udhaar records')}</p>
              {(
                [
                  ['Stock', x.checks.stock],
                  ['Udhaar from customers', x.checks.customers],
                  ['Owed to suppliers', x.checks.suppliers],
                ] as const
              )
                .filter(c => c[1])
                .map(([l, v]) => (
                  <Sum key={l} l={l} v={typeof v === 'number' ? v : String(JSON.stringify(v))} />
                ))}
            </Card>
          )}
        </>
      )}
    </>
  )
}
