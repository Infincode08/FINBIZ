import { useState } from 'react'
import { type AdjustmentKind, ADJUSTMENTS, NEEDS, NOT_BY_HAND } from '../../../../backend/src/books'
import { post, useApi } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import { dmy, modeName, rs, today, toPaise } from '../../lib/money'
import { Btn, Card, Confirm, Empty, errMsg, Field, Icon, Pill, Row, Select, Sheet, TextBtn, toast, useAction } from '../../ui'
import { accountsOf, type Books, Loading, MODES } from './shared'

export function Adjustments({ books }: { books: Books }) {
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
