import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useApi } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import { dmy, rs, today } from '../../lib/money'
import { Btn, Card, Empty, Field, Icon, Pill, Row, Select, Sheet, Sum } from '../../ui'
import { useRange } from './range'
import { accountsOf, type Books, Loading, side } from './shared'

export function Journal() {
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
export function Ledger({ books }: { books: Books }) {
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

export function Trial() {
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
