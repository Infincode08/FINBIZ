import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ADJUSTMENTS, NEEDS, ACCOUNTS, NOT_BY_HAND, type AdjustmentKind } from '../../../backend/src/books'
import { Donut } from '../charts'
import { download, get, post, put, useApi } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { dmy, fromPaise, modeName, rs, toPaise, today } from '../lib/money'
import { saveFile } from '../lib/native'
import { tablesPdf } from '../lib/tablesPdf'
import {
  Btn,
  Card,
  Chip,
  ChipRow,
  Confirm,
  Empty,
  errMsg,
  Failed,
  Field,
  Icon,
  Pill,
  Row,
  Section,
  Select,
  Sheet,
  Spinner,
  Sum,
  TextBtn,
  toast,
  useAction,
} from '../ui'
import { useRange } from './Books'

const MODES = ['cash', 'upi', 'card', 'bank', 'other']
type Books = { startsOn: string; lockedTo: string | null; canEdit: boolean; heads: { id: number; name: string; kind: string }[] }

export function Accountant({ tab, books }: { tab: string; books: Books }) {
  const [sp] = useSearchParams()
  const { t } = useI18n()
  const [sub, setSub] = useState(sp.get('account') ? 'ledger' : '')
  const items =
    tab === 'records'
      ? [
          ['journal', 'Journal'],
          ['ledger', 'Ledger'],
          ['trial', 'Trial balance'],
          ['adjust', 'Adjustments'],
        ]
      : [
          ['gst', 'GST'],
          ['pack', 'CA pack'],
          ['bank', 'Bank matching'],
          ['budgets', 'Budgets'],
          ['unusual', 'Unusual'],
          ['years', 'Year closing'],
        ]
  const at = items.some(i => i[0] === sub) ? sub : items[0][0]
  return (
    <>
      <ChipRow className="mb-4">
        {items.map(([k, l]) => (
          <Chip key={k} on={at === k} onClick={() => setSub(k)}>
            {t(l)}
          </Chip>
        ))}
      </ChipRow>
      {at === 'journal' ? (
        <Journal />
      ) : at === 'ledger' ? (
        <Ledger books={books} />
      ) : at === 'trial' ? (
        <Trial />
      ) : at === 'adjust' ? (
        <Adjustments books={books} />
      ) : at === 'gst' ? (
        <Gst />
      ) : at === 'pack' ? (
        <Pack />
      ) : at === 'bank' ? (
        <Bank canEdit={books.canEdit} />
      ) : at === 'budgets' ? (
        <Budgets canEdit={books.canEdit} />
      ) : at === 'unusual' ? (
        <Unusual />
      ) : (
        <Years canEdit={books.canEdit} />
      )}
    </>
  )
}
const Loading = ({ d }: { d: { loading: boolean; data?: unknown; error?: any; reload: () => void } }) => (
  <>
    {d.loading && !d.data && <Spinner />}
    {d.error && <Failed e={d.error} retry={d.reload} />}
  </>
)
const side = (n: number) => `${rs(Math.abs(n))} ${n < 0 ? 'Cr' : 'Dr'}`

function Journal() {
  const { t } = useI18n()
  const { range, pick } = useRange(),
    [offset, setOffset] = useState(0),
    [open, setOpen] = useState<number | null>(null)
  const d = useApi(`/books/journal?from=${range[0]}&to=${range[1]}&offset=${offset}`)
  const entries: any[][] = []
  for (const r of d.data?.rows ?? []) {
    const last = entries.at(-1)
    if (last && last[0].id === r.id) last.push(r)
    else entries.push([r])
  }
  return (
    <>
      {pick}
      <Loading d={d} />
      {d.data && !entries.length && <Empty icon="menu_book" text="No entries in these dates." />}
      {entries.map(e => (
        <button
          key={`${e[0].id}-${e[0].account}`}
          type="button"
          onClick={() => setOpen(e[0].id)}
          className="mb-2 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-left active:bg-slate-50"
        >
          <div className="flex justify-between gap-2 text-[13px] text-slate-500">
            <span>
              #{e[0].entry_no}, {dmy(e[0].day)}
            </span>
            {e[0].reverses_id && <Pill tone="amber">{t('Correction')}</Pill>}
          </div>
          <p className="text-[15px] font-medium">{e[0].narration}</p>
          {e.map((l, i) => (
            <div key={i} className="flex justify-between gap-3 text-sm">
              <span className={`min-w-0 truncate ${l.credit ? 'pl-4' : ''}`}>{t(l.name)}</span>
              <span className="tnum">{l.debit ? `${rs(l.debit)} Dr` : `${rs(l.credit)} Cr`}</span>
            </div>
          ))}
        </button>
      ))}
      {(offset > 0 || d.data?.more) && (
        <div className="flex justify-between">
          <Btn variant="ghost" disabled={!offset} onClick={() => setOffset(Math.max(0, offset - 300))}>
            {t('Newer')}
          </Btn>
          <Btn variant="ghost" disabled={!d.data?.more} onClick={() => setOffset(offset + 300)}>
            {t('Older')}
          </Btn>
        </div>
      )}
      {open && <Entry id={open} onClose={() => setOpen(null)} />}
    </>
  )
}
/** One entry with the document it came from: the last step of every drill-down. */
function Entry({ id, onClose }: { id: number; onClose: () => void }) {
  const { t } = useI18n()
  const d = useApi(`/books/entry/${id}`),
    x = d.data
  return (
    <Sheet open title="Entry" onClose={onClose}>
      <Loading d={d} />
      {x && (
        <>
          <p className="text-sm text-slate-500">
            #{x.entry.entry_no}, {dmy(x.entry.day)}
            {x.entry.by ? `, ${x.entry.by}` : ''}
          </p>
          <p className="mb-2 font-medium">{x.entry.narration}</p>
          {x.lines.map((l: any, i: number) => (
            <Sum key={i} l={l.name} v={l.debit ? `${rs(l.debit)} Dr` : `${rs(l.credit)} Cr`} />
          ))}
          {x.billId && (
            <a href={`#/bills/${x.billId}`} className="mt-3 flex h-11 items-center gap-2 font-semibold text-brand">
              <Icon n="receipt_long" />
              {t('Open the bill')}
            </a>
          )}
        </>
      )}
    </Sheet>
  )
}

const accountsOf = (books: Books) => [
  ...Object.entries(ACCOUNTS).map(([k, v]) => [k, v[0] as string]),
  ...books.heads.map(h => [`exp:${h.id}`, h.name]),
]
function Ledger({ books }: { books: Books }) {
  const { t } = useI18n()
  const [sp] = useSearchParams()
  const { range, pick } = useRange(),
    [account, setAccount] = useState(sp.get('account') ?? '1000'),
    [open, setOpen] = useState<number | null>(null)
  const linked = sp.get('account') === account && sp.get('from'),
    r = linked ? [sp.get('from')!, sp.get('to')!] : range
  const d = useApi(`/books/ledger/${account}?from=${r[0]}&to=${r[1]}`),
    x = d.data
  return (
    <>
      {linked ? (
        <p className="mb-3 text-sm text-slate-500">
          {dmy(r[0])} – {dmy(r[1])}
        </p>
      ) : (
        pick
      )}
      <Select label="Account" value={account} onChange={e => setAccount(e.target.value)}>
        {accountsOf(books).map(([k, l]) => (
          <option key={k} value={k}>
            {t(l)}
          </option>
        ))}
      </Select>
      <Loading d={d} />
      {x && (
        <Card className="py-0">
          <Row left={t('Balance at the start')} right={<span className="tnum font-semibold">{side(x.opening)}</span>} />
          {x.lines.map((l: any, i: number) => (
            <Row
              key={i}
              onClick={() => setOpen(l.id)}
              left={l.narration}
              sub={`${dmy(l.day)}, #${l.entry_no}`}
              right={
                <>
                  <div className="tnum font-semibold">{side(l.amount)}</div>
                  <div className="tnum text-[13px] text-slate-500">{side(l.balance)}</div>
                </>
              }
            />
          ))}
          <Row left={t('Balance at the end')} right={<span className="tnum font-semibold">{side(x.closing)}</span>} />
          {x.more && <p className="py-2 text-sm text-amber-900">{t('Only the first 2,000 lines are shown. Choose shorter dates.')}</p>}
        </Card>
      )}
      {open && <Entry id={open} onClose={() => setOpen(null)} />}
    </>
  )
}

function Trial() {
  const { t } = useI18n()
  const [on, setOn] = useState(today())
  const d = useApi(`/books/trial-balance?on=${on}`),
    x = d.data
  return (
    <>
      <Card className="mb-4">
        <div className="-mb-4">
          <Field label="As on" type="date" value={on} max={today()} onChange={e => e.target.value && setOn(e.target.value)} />
        </div>
      </Card>
      <Loading d={d} />
      {x && (
        <Card className="!px-0 !py-0">
          <table className="w-full text-[14px]">
            <thead className="bg-violet-100 text-[13px]">
              <tr>
                <th className="py-2 pl-3 text-left">{t('Account')}</th>
                <th className="px-2 text-right">{t('Debit')}</th>
                <th className="pr-3 text-right">{t('Credit')}</th>
              </tr>
            </thead>
            <tbody>
              {x.rows.map((r: any) => (
                <tr key={r.account} className="border-t border-slate-200">
                  <td className="py-2 pl-3">{t(r.name)}</td>
                  <td className="tnum px-2 text-right">{r.debit ? rs(r.debit) : ''}</td>
                  <td className="tnum pr-3 text-right">{r.credit ? rs(r.credit) : ''}</td>
                </tr>
              ))}
              <tr className="border-t-2 border-slate-900 font-semibold">
                <td className="py-2 pl-3">{t('Total')}</td>
                <td className="tnum px-2 text-right">{rs(x.debit)}</td>
                <td className="tnum pr-3 text-right">{rs(x.credit)}</td>
              </tr>
            </tbody>
          </table>
        </Card>
      )}
      {x && (
        <p className={`mt-3 text-[15px] font-medium ${x.equal ? 'text-green-800' : 'text-red-700'}`}>
          {t(x.equal ? 'Debit equals credit.' : 'Debit and credit differ. Please tell your CA.')}
        </p>
      )}
    </>
  )
}

function Adjustments({ books }: { books: Books }) {
  const { t } = useI18n()
  const d = useApi('/books/adjustments'),
    [add, setAdd] = useState(false),
    [rm, setRm] = useState<any>(null)
  return (
    <>
      <p className="mb-3 text-[15px] text-slate-600">
        {t('Entries the app cannot know by itself: loans, money put in or taken out, machines bought, depreciation, tax.')}
      </p>
      {books.canEdit && (
        <Btn className="mb-4 w-full" onClick={() => setAdd(true)}>
          <Icon n="add" />
          {t('New entry')}
        </Btn>
      )}
      <Loading d={d} />
      {d.data && (
        <Card className="py-0">
          {!d.data.rows.length ? (
            <Empty icon="edit_note" text="No adjustments yet." />
          ) : (
            d.data.rows.map((a: any) => (
              <Row
                key={a.id}
                onClick={books.canEdit && !a.cancelled_on ? () => setRm(a) : undefined}
                left={t(ADJUSTMENTS[a.kind as AdjustmentKind])}
                sub={`${dmy(a.day)}${a.note ? `, ${a.note}` : ''}`}
                right={
                  <>
                    <div className={`tnum font-semibold ${a.cancelled_on ? 'text-slate-500 line-through' : ''}`}>{rs(a.amount)}</div>
                    {a.cancelled_on && <Pill>{t('Cancelled')}</Pill>}
                  </>
                }
              />
            ))
          )}
        </Card>
      )}
      {add && (
        <NewAdjustment
          books={books}
          onClose={() => setAdd(false)}
          done={() => {
            setAdd(false)
            d.reload()
          }}
        />
      )}
      <Confirm
        open={!!rm}
        title="Cancel this entry?"
        text="The books get an opposite entry. The old one stays in the journal."
        ok="Cancel entry"
        danger
        onClose={() => setRm(null)}
        onOk={async () => {
          try {
            await post(`/books/adjustments/${rm.id}/cancel`)
            setRm(null)
            d.reload()
          } catch (e) {
            toast(errMsg(e), true)
          }
        }}
      />
    </>
  )
}
function NewAdjustment({ books, onClose, done }: { books: Books; onClose: () => void; done: () => void }) {
  const { t } = useI18n()
  const a = useAction()
  const [f, setF] = useState({
    kind: 'capital' as AdjustmentKind,
    day: today(),
    amount: '',
    account: '',
    mode: 'cash',
    months: '',
    note: '',
  })
  const [lines, setLines] = useState([
    { account: '', side: 'dr', amount: '' },
    { account: '', side: 'cr', amount: '' },
  ])
  const need = NEEDS[f.kind],
    set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value })
  const save = async () => {
    const body: Record<string, unknown> = { kind: f.kind, day: f.day, note: f.note }
    if (f.kind === 'manual') {
      const ls = lines
        .filter(l => l.account || l.amount)
        .map(l => ({ account: l.account, amount: (toPaise(l.amount) ?? 0) * (l.side === 'dr' ? 1 : -1) }))
      if (ls.length < 2 || ls.some(l => !l.account || !l.amount)) return toast(t('Each line needs an account and an amount'), true)
      body.lines = ls
    } else {
      const v = toPaise(f.amount)
      if (!v) return toast(t('Enter a valid amount'), true)
      body.amountPaise = v
    }
    if (need.head) body.account = f.account
    if (need.mode) body.mode = f.mode
    if (need.months && f.months) body.months = Number(f.months)
    if (await a.run(() => post('/books/adjustments', body), t('Saved'))) done()
  }
  return (
    <Sheet
      open
      title="New entry"
      onClose={onClose}
      foot={
        <Btn busy={a.busy} className="w-full" onClick={save}>
          {t('Save')}
        </Btn>
      }
    >
      <Select label="What happened?" value={f.kind} onChange={set('kind')}>
        {Object.entries(ADJUSTMENTS).map(([k, l]) => (
          <option key={k} value={k}>
            {t(l)}
          </option>
        ))}
      </Select>
      {f.kind === 'prepaid' && (
        <p className="mb-3 text-sm text-amber-900">{t('First enter the payment in Expenses. This only spreads it over the months.')}</p>
      )}
      <Field label="Date" type="date" value={f.day} min={books.startsOn} max={today()} onChange={set('day')} />
      {f.kind !== 'manual' && <Field label="Amount (₹)" inputMode="decimal" value={f.amount} onChange={set('amount')} />}
      {need.head && (
        <Select label="Expense head" value={f.account} onChange={set('account')}>
          <option value="">{t('Choose…')}</option>
          {books.heads.map(h => (
            <option key={h.id} value={`exp:${h.id}`}>
              {h.name}
            </option>
          ))}
        </Select>
      )}
      {need.mode && (
        <Select label="Paid by" value={f.mode} onChange={set('mode')}>
          {MODES.map(m => (
            <option key={m} value={m}>
              {t(modeName(m))}
            </option>
          ))}
        </Select>
      )}
      {need.months && <Field label="Spread over how many months?" inputMode="numeric" value={f.months} onChange={set('months')} />}
      {f.kind === 'manual' && (
        <>
          {lines.map((l, i) => {
            const up = (p: Partial<typeof l>) => setLines(lines.map((x, j) => (j === i ? { ...x, ...p } : x)))
            return (
              <div key={i} className="mb-2 grid grid-cols-[1fr_4.5rem_6rem] gap-2">
                <select
                  aria-label={t('Account')}
                  value={l.account}
                  onChange={e => up({ account: e.target.value })}
                  className="h-11 min-w-0 rounded-lg border-slate-300"
                >
                  <option value="">{t('Account')}</option>
                  {accountsOf(books)
                    .filter(([k]) => !NOT_BY_HAND.includes(k))
                    .map(([k, n]) => (
                      <option key={k} value={k}>
                        {t(n)}
                      </option>
                    ))}
                </select>
                <select
                  aria-label={t('Debit or credit')}
                  value={l.side}
                  onChange={e => up({ side: e.target.value })}
                  className="h-11 rounded-lg border-slate-300"
                >
                  <option value="dr">Dr</option>
                  <option value="cr">Cr</option>
                </select>
                <input
                  aria-label={t('Amount (₹)')}
                  inputMode="decimal"
                  placeholder="₹"
                  value={l.amount}
                  onChange={e => up({ amount: e.target.value })}
                  className="h-11 w-full rounded-lg border-slate-300"
                />
              </div>
            )
          })}
          <TextBtn className="mb-3" onClick={() => setLines([...lines, { account: '', side: 'dr', amount: '' }])}>
            {t('Add a line')}
          </TextBtn>
        </>
      )}
      <Field label="Note" value={f.note} onChange={set('note')} />
    </Sheet>
  )
}

const Sheets = ({ tables }: { tables: any[] }) => {
  const { t } = useI18n()
  return (
    <>
      {tables.map(tb => (
        <Section key={tb.key} title={tb.title}>
          <Card className="!px-0 !py-0">
            <div className="overflow-x-auto" data-noswipe>
              <table className="w-full text-[13px]">
                <thead className="bg-violet-100">
                  <tr>
                    {tb.head.map((h: string, i: number) => (
                      <th key={i} className={`px-2 py-2 ${i ? 'text-right' : 'text-left'}`}>
                        {t(h)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {tb.rows.length === 0 ? (
                    <tr>
                      <td className="px-2 py-3 text-slate-500" colSpan={tb.head.length}>
                        {t('Nothing in these dates.')}
                      </td>
                    </tr>
                  ) : (
                    tb.rows.slice(0, 100).map((r: any[], j: number) => (
                      <tr key={j} className="border-t border-slate-200">
                        {r.map((v, i) => (
                          <td key={i} className={`px-2 py-1.5 ${i ? 'tnum whitespace-nowrap text-right' : ''}`}>
                            {typeof v === 'string' ? t(v) : v}
                          </td>
                        ))}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </Section>
      ))}
    </>
  )
}

function Gst() {
  const { t } = useI18n()
  const { range, pick } = useRange('p')
  const d = useApi(`/books/gst?from=${range[0]}&to=${range[1]}`),
    x = d.data
  return (
    <>
      {pick}
      <Loading d={d} />
      {x && (
        <>
          {x.mode !== 'regular' && (
            <p className="mb-3 rounded-lg bg-amber-100 p-3 text-[15px] text-amber-950">
              {t(
                x.mode === 'composition'
                  ? 'Composition shops pay a fixed part of turnover and claim no input tax credit.'
                  : 'GST is off for this shop.',
              )}
            </p>
          )}
          <Card className="mb-6">
            <Sum l="GST on sales" v={x.output.cgst + x.output.sgst + x.output.igst} />
            <Sum l="Input tax credit (from purchases)" v={-(x.itc.cgst + x.itc.sgst + x.itc.igst)} />
            {x.brought.cgst + x.brought.sgst + x.brought.igst > 0 && (
              <Sum l="Credit from earlier months" v={-(x.brought.cgst + x.brought.sgst + x.brought.igst)} />
            )}
            <Sum l="GST to pay" v={x.mode === 'composition' ? x.composition : x.result.payTotal} bold rule />
            {x.result.carryTotal > 0 && <Sum l="Credit carried forward" v={x.result.carryTotal} />}
            {x.mode === 'composition' && (
              <p className="mt-2 text-[13px] text-slate-500">
                {t(
                  'An estimate: 1% of turnover ({a}), the rate for shops that trade or make goods. Restaurants pay 5%, and traders leave out tax-free goods.',
                  { a: rs(x.turnover) },
                )}
              </p>
            )}
            {x.giveBack > 0 && (
              <p className="mt-2 text-[13px] text-amber-900">
                {t(
                  'Goods damaged, stolen or taken for own use get no tax credit. About {a} has to be given back; it is not taken off above. Ask your CA for the exact figure.',
                  { a: rs(x.giveBack) },
                )}
              </p>
            )}
            <p className="mt-2 text-[13px] text-slate-500">
              {t('Counted month by month. GST on expenses and machines is not in the credit; your CA adds it.')}
            </p>
          </Card>
          <Sheets tables={x.tables} />
        </>
      )}
    </>
  )
}

function Pack() {
  const { t } = useI18n()
  const { range, pick } = useRange('y'),
    [busy, setBusy] = useState('')
  const q = `from=${range[0]}&to=${range[1]}`,
    name = `ca-pack-${range[0]}-to-${range[1]}`
  const run = async (k: string, f: () => Promise<unknown>) => {
    setBusy(k)
    try {
      await f()
      toast(t('File ready'))
    } catch (e) {
      toast(errMsg(e), true)
    } finally {
      setBusy('')
    }
  }
  const pdf = async () => {
    const p = await get(`/books/ca-pack?${q}`)
    await saveFile(`${name}.pdf`, await tablesPdf(`${t('CA pack')}: ${dmy(range[0])} – ${dmy(range[1])}`, p.tables))
  }
  return (
    <>
      {pick}
      <Card>
        <p className="mb-3 text-[15px] text-slate-600">
          {t('Profit & loss, balance sheet, trial balance, journal, ledgers and GST summaries for your CA, in one file.')}
        </p>
        <div className="grid gap-2">
          {(
            [
              ['pdf', 'PDF', pdf],
              ['xlsx', 'Excel', () => download(`/books/ca-pack.xlsx?${q}`, `${name}.xlsx`)],
              ['csv', 'CSV', () => download(`/books/ca-pack.csv?${q}`, `${name}.csv`)],
            ] as const
          ).map(([k, l, f]) => (
            <Btn key={k} variant={k === 'pdf' ? 'primary' : 'ghost'} busy={busy === k} disabled={!!busy} onClick={() => run(k, f)}>
              <Icon n="download" />
              {l}
            </Btn>
          ))}
        </div>
      </Card>
    </>
  )
}

function Bank({ canEdit }: { canEdit: boolean }) {
  const { t } = useI18n()
  const d = useApi('/books/bank'),
    a = useAction(),
    x = d.data
  const [pick, setPick] = useState<any>(null),
    [chosen, setChosen] = useState<number[]>([])
  const upload = async (file?: File) => {
    if (!file) return
    const r = await a.run(async () => post('/books/bank/import', { text: await file.text() }))
    if (r) {
      toast(t('{n} new lines added', { n: (r as any).added }))
      d.reload()
    }
  }
  const match = async (matches: { lineId: number; entryIds: number[] }[]) => {
    if (await a.run(() => post('/books/bank/match', { matches }), t('Matched'))) {
      setPick(null)
      d.reload()
    }
  }
  const suggested = x
    ? Object.entries(x.suggested as Record<string, number[]>).map(([id, entryIds]) => ({ lineId: Number(id), entryIds }))
    : []
  return (
    <>
      {canEdit && (
        <Card className="mb-4">
          <p className="mb-2 text-[15px]">
            {t('Download the statement from your bank as CSV and add it here. The app looks for the same amounts in your books.')}
          </p>
          <input
            type="file"
            accept=".csv,text/csv"
            aria-label={t('Bank statement (CSV)')}
            disabled={a.busy}
            onChange={e => {
              upload(e.target.files?.[0])
              e.target.value = ''
            }}
            className="block w-full text-[15px]"
          />
        </Card>
      )}
      <Loading d={d} />
      {x && (
        <>
          <p className="mb-2 text-[15px] text-slate-600">{t('{a} matched, {b} still open', { a: x.matched, b: x.open.length })}</p>
          {canEdit && suggested.length > 0 && (
            <Btn className="mb-3 w-full" busy={a.busy} onClick={() => match(suggested)}>
              {t('Match the {n} that agree', { n: suggested.length })}
            </Btn>
          )}
          <Card className="py-0">
            {x.open.length === 0 ? (
              <Empty icon="account_balance" text="No open bank lines." />
            ) : (
              x.open.map((l: any) => (
                <Row
                  key={l.id}
                  onClick={
                    canEdit
                      ? () => {
                          setPick(l)
                          setChosen(x.suggested[l.id] ?? [])
                        }
                      : undefined
                  }
                  left={l.description}
                  sub={`${dmy(l.day)}${x.suggested[l.id] ? `, ${t('match found')}` : ''}`}
                  right={<span className={`tnum font-semibold ${l.amount < 0 ? 'text-red-700' : 'text-green-800'}`}>{rs(l.amount)}</span>}
                />
              ))
            )}
          </Card>
        </>
      )}
      {pick && (
        <Sheet
          open
          title="Match this line"
          onClose={() => setPick(null)}
          foot={
            <div className="grid grid-cols-2 gap-3">
              <Btn
                variant="ghost"
                busy={a.busy}
                onClick={async () => {
                  if (await a.run(() => post(`/books/bank/${pick.id}`, { status: 'ignored' }))) {
                    setPick(null)
                    d.reload()
                  }
                }}
              >
                {t('Ignore line')}
              </Btn>
              <Btn
                busy={a.busy}
                disabled={x.book.filter((b: any) => chosen.includes(b.id)).reduce((s: number, b: any) => s + b.amount, 0) !== pick.amount}
                onClick={() => match([{ lineId: pick.id, entryIds: chosen }])}
              >
                {t('Match')}
              </Btn>
            </div>
          }
        >
          <p className="mb-2 font-medium">
            {pick.description}: <span className="tnum">{rs(pick.amount)}</span>
          </p>
          {x.book
            .filter((b: any) => Math.sign(b.amount) === Math.sign(pick.amount))
            .map((b: any) => (
              <label key={b.id} className="flex min-h-12 items-center gap-3 border-b border-slate-200">
                <input
                  type="checkbox"
                  checked={chosen.includes(b.id)}
                  onChange={e => setChosen(e.target.checked ? [...chosen, b.id] : chosen.filter(i => i !== b.id))}
                  className="rounded border-slate-300 text-brand"
                />
                <span className="min-w-0 flex-1 truncate text-sm">
                  {dmy(b.day)} {b.narration}
                </span>
                <span className="tnum">{rs(b.amount)}</span>
              </label>
            ))}
        </Sheet>
      )}
    </>
  )
}

function Budgets({ canEdit }: { canEdit: boolean }) {
  const { t } = useI18n()
  const d = useApi('/books/budgets'),
    a = useAction(),
    [f, setF] = useState<Record<string, string>>({})
  const rows: { name: string; limit: number; spent: number }[] = d.data?.rows ?? []
  const save = async () => {
    const budgets = Object.entries(f).map(([name, v]) => ({ name, limit: toPaise(v || '0') }))
    if (budgets.some(b => b.limit === null)) return toast(t('Enter a valid amount'), true)
    if (await a.run(() => put('/books/budgets', { budgets }), t('Saved'))) {
      setF({})
      d.reload()
    }
  }
  return (
    <>
      <Loading d={d} />
      {rows.some(r => r.spent > 0) && (
        <Card className="mb-4">
          <Donut data={rows.map(r => ({ name: r.name, value: r.spent }))} total="Spent this month" />
        </Card>
      )}
      {d.data && (
        <Card>
          {rows.map(r => {
            const over = r.limit > 0 && r.spent > r.limit
            return (
              <div key={r.name} className="border-b border-slate-200 py-2 last:border-0">
                <div className="flex items-center justify-between gap-3">
                  <span className="min-w-0 truncate font-medium">{r.name}</span>
                  {canEdit ? (
                    <input
                      inputMode="decimal"
                      aria-label={`${t('Monthly budget')}: ${r.name}`}
                      placeholder={t('No limit')}
                      value={f[r.name] ?? (r.limit ? fromPaise(r.limit) : '')}
                      onChange={e => setF({ ...f, [r.name]: e.target.value })}
                      className="h-10 w-28 rounded-lg border-slate-300 text-right"
                    />
                  ) : (
                    <span className="tnum">{r.limit ? rs(r.limit) : t('No limit')}</span>
                  )}
                </div>
                <p className={`text-sm ${over ? 'font-medium text-red-700' : 'text-slate-500'}`}>
                  {t('Spent')} {rs(r.spent)}
                  {over && `, ${t('over by')} ${rs(r.spent - r.limit)}`}
                </p>
                {r.limit > 0 && (
                  <div className="mt-1 h-2 rounded-full bg-slate-100">
                    <div
                      className={`h-2 rounded-full ${over ? 'bg-red-600' : 'bg-brand'}`}
                      style={{ width: `${Math.min(100, (r.spent * 100) / r.limit)}%` }}
                    />
                  </div>
                )}
              </div>
            )
          })}
          {canEdit && (
            <Btn busy={a.busy} disabled={!Object.keys(f).length} className="mt-3 w-full" onClick={save}>
              {t('Save budgets')}
            </Btn>
          )}
        </Card>
      )}
    </>
  )
}

function Unusual() {
  const { t } = useI18n()
  const d = useApi('/books/unusual')
  const words = (r: any) =>
    r.kind === 'head_up'
      ? t('This month {a}, usually about {b}', { a: rs(r.amount), b: rs(r.usual) })
      : r.kind === 'twice'
        ? t('{a} entered twice within a few days. Check that it was paid twice.', { a: rs(r.amount) })
        : r.kind === 'dearer'
          ? t('Bought at {a} each, earlier {b}', { a: rs(r.amount), b: rs(r.usual) })
          : t('Sold {a} below cost in the last 30 days', { a: rs(r.amount) })
  return (
    <>
      <Loading d={d} />
      {d.data && (
        <Card className="py-0">
          {!d.data.rows.length ? (
            <Empty icon="task_alt" text="Nothing unusual found." />
          ) : (
            d.data.rows.map((r: any, i: number) => (
              <div key={i} className="flex gap-3 border-b border-slate-200 py-3 last:border-0">
                <Icon n="warning" className="text-amber-700" />
                <div className="min-w-0">
                  <p className="font-medium">{r.name}</p>
                  <p className="text-sm text-slate-600">
                    {words(r)}
                    {r.day ? ` (${dmy(r.day)})` : ''}
                  </p>
                </div>
              </div>
            ))
          )}
        </Card>
      )}
    </>
  )
}

function Years({ canEdit }: { canEdit: boolean }) {
  const { t } = useI18n()
  const d = useApi('/books/years'),
    a = useAction(),
    [open, setOpen] = useState<any>(null),
    list = useApi(open && !open.closed ? `/books/years/${open.to}/checklist` : null)
  const act = async (path: string) => {
    if (await a.run(() => post(path, { to: open.to }), t('Saved'))) {
      setOpen(null)
      d.reload()
    }
  }
  return (
    <>
      <p className="mb-3 text-[15px] text-slate-600">
        {t('Closing a year locks it: nothing dated in it can be added, changed or cancelled.')}
      </p>
      <Loading d={d} />
      {d.data && (
        <Card className="py-0">
          {d.data.years.map((y: any) => (
            <Row
              key={y.to}
              onClick={() => setOpen(y)}
              left={y.name}
              sub={y.closed ? `${t('Profit')} ${rs(y.summary?.profit)}` : t(y.over ? 'Ready to check' : 'Running')}
              right={y.closed ? <Pill tone="green">{t('Closed')}</Pill> : <Icon n="chevron_right" className="text-slate-400" />}
            />
          ))}
        </Card>
      )}
      {open && (
        <Sheet open title={open.name} onClose={() => setOpen(null)}>
          {open.closed ? (
            <>
              <Sum l="Revenue" v={open.summary?.revenue ?? 0} />
              <Sum l="Profit" v={open.summary?.profit ?? 0} bold />
              {canEdit && (
                <Btn variant="ghost" busy={a.busy} className="mt-3 w-full !text-red-700" onClick={() => act('/books/reopen')}>
                  {t('Reopen this year')}
                </Btn>
              )}
            </>
          ) : (
            <>
              <Loading d={list} />
              {list.data?.checks.map((c: any) => (
                <div key={c.label} className="flex items-center gap-3 border-b border-slate-200 py-2">
                  <Icon
                    n={c.ok ? 'check_circle' : c.must ? 'cancel' : 'warning'}
                    className={c.ok ? 'text-green-700' : c.must ? 'text-red-700' : 'text-amber-700'}
                  />
                  <span className="text-[15px]">
                    {t(c.label)}
                    {!c.ok && c.count ? ` (${c.count})` : ''}
                  </span>
                </div>
              ))}
              {canEdit && list.data && (
                <Btn
                  busy={a.busy}
                  className="mt-3 w-full"
                  disabled={list.data.checks.some((c: any) => c.must && !c.ok)}
                  onClick={() => act('/books/close')}
                >
                  {t('Close the year')}
                </Btn>
              )}
            </>
          )}
        </Sheet>
      )}
    </>
  )
}
