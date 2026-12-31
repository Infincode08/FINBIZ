import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Arrow, Stat } from '../charts'
import { put, useApi } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { dmy, rs, toPaise } from '../lib/money'
import { actual, planned, SHEET, type Plan } from '../lib/pnl'
import { Btn, Card, Chip, ChipRow, Failed, Field, Page, Section, Sheet, Spinner, TextBtn, useAction, toast } from '../ui'
import { useRange } from './books/range'
import { Setup } from './books/Setup'

type Line = { key: string; label: string; amount: number; accounts?: string[]; total?: boolean; info?: boolean }
const PLAN = [
  ['revenue', 'Revenue'],
  ['cos', 'Cost of sales'],
  ['other', 'Other income'],
  ['opex', 'Operating expenses'],
  ['da', 'Depreciation & amortisation'],
  ['interest', 'Interest paid'],
  ['tax', 'Taxation'],
] as const

export default function ProfitLoss() {
  const { t } = useI18n()
  const d = useApi('/books'),
    b = d.data
  return (
    <Page title={t('Profit & loss')} back="/more">
      {d.loading && !b && <Spinner />}
      {d.error && <Failed e={d.error} retry={d.reload} />}
      {b && !b.open && <Setup canEdit={b.canEdit} done={d.reload} />}
      {b?.catchingUp && (
        <p className="mb-3 rounded-lg bg-amber-100 p-3 text-[15px] text-amber-950">
          {t('The accounts are still being written from your older records. Open this screen again in a moment.')}
        </p>
      )}
      {b?.open && <Statement canEdit={b.canEdit} />}
    </Page>
  )
}

function Statement({ canEdit }: { canEdit: boolean }) {
  const { t } = useI18n()
  const { range, pick } = useRange(),
    [by, setBy] = useState('none'),
    [against, setAgainst] = useState<'' | 'plan' | 'before'>(''),
    [editing, setEditing] = useState(false)
  const d = useApi(`/books/pnl?from=${range[0]}&to=${range[1]}&by=${by}`),
    budget = useApi('/books/budgets')
  const x = d.data,
    plan: Plan = budget.data?.plan ?? {},
    hasPlan = Object.keys(plan).length > 0
  const mode = against || (hasPlan ? 'plan' : 'before')
  const months =
    (Number(range[1].slice(0, 4)) - Number(range[0].slice(0, 4))) * 12 + Number(range[1].slice(5, 7)) - Number(range[0].slice(5, 7)) + 1
  const now = x && actual(x.rows)
  const then = mode === 'plan' ? (hasPlan ? planned(plan, months) : null) : x?.previous ? actual(x.previous.rows) : null
  const show = (v: number | null, pct?: boolean) => (v === null ? '–' : pct ? `${v.toFixed(2)}%` : rs(v))
  const cost = (v: number) => -v // the line-by-line table shows the size of a cost, not its sign
  const rows: Line[] = x?.rows ?? []
  const amount = (r: Line, v: number) => (r.total || r.key === 'revenue' || /^(4000|4030|4100|4200|closing)$/.test(r.key) ? v : cost(v))
  const link = (r: Line) =>
    r.accounts?.length === 1 ? `/books?tab=records&account=${r.accounts[0]}&from=${range[0]}&to=${range[1]}` : null
  return (
    <>
      {pick}
      {d.loading && !x && <Spinner />}
      {d.error && <Failed e={d.error} retry={d.reload} />}
      {now && (
        <>
          {range[0] < x.startsOn && (
            <p className="mb-3 text-[13px] text-slate-500">{t('Counted from {a}, the day your accounts start.', { a: dmy(x.startsOn) })}</p>
          )}
          <div className="mb-4 grid grid-cols-2 gap-3">
            <Stat icon="sell" label="Revenue" value={rs(now.revenue)} />
            <Stat icon="savings" label="Net profit" value={rs(now.pat)} />
          </div>
          {x.salesWithoutCost > 0 && (
            <p className="mb-3 rounded-lg bg-amber-100 p-3 text-[15px] text-amber-950">
              {t('Goods sold for {a} in these dates have no cost price, so profit looks higher than it is.', { a: rs(x.salesWithoutCost) })}{' '}
              <Link to="/analysis?tab=products" className="font-semibold underline">
                {t('See them')}
              </Link>
            </p>
          )}
          <Section
            title="Profit & loss statement"
            right={canEdit ? <TextBtn onClick={() => setEditing(true)}>{t(hasPlan ? 'Change plan' : 'Set your plan')}</TextBtn> : undefined}
          >
            <ChipRow className="mb-2">
              <Chip on={mode === 'plan'} onClick={() => setAgainst('plan')}>
                {t('Against plan')}
              </Chip>
              <Chip on={mode === 'before'} onClick={() => setAgainst('before')}>
                {t('Against earlier')}
              </Chip>
            </ChipRow>
            <Card className="!px-0 !py-0">
              <table className="w-full text-[13px]">
                <thead className="bg-violet-100 text-left text-slate-700">
                  <tr>
                    <th className="rounded-tl-xl py-2.5 pl-3 font-semibold">{t('P&L statement')}</th>
                    <th className="px-1 text-right font-semibold">{t(mode === 'plan' ? 'Planned' : 'Before')}</th>
                    <th className="px-1 text-right font-semibold">{t('Actual')}</th>
                    <th className="w-10 rounded-tr-xl pr-2">
                      <span className="sr-only">{t('Change')}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {SHEET.map(([key, label, goodDown, pct, bold]) => {
                    const v = now[key],
                      w = then ? then[key] : null
                    if (key === 'nonOp' && !v) return null
                    return (
                      <tr key={key} className={`border-t border-slate-200 ${bold ? 'bg-slate-50 font-semibold' : ''}`}>
                        <td className="py-2.5 pl-3">{t(label)}</td>
                        <td className="tnum px-1 text-right text-slate-500">{show(w, pct)}</td>
                        <td className="tnum px-1 text-right">{show(v, pct)}</td>
                        <td className="pr-2 text-right">{v !== null && w !== null && <Arrow now={v} then={w} goodDown={goodDown} />}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </Card>
            <p className="mt-2 text-[13px] text-slate-500">
              {mode === 'plan'
                ? t(
                    hasPlan
                      ? 'The plan is for one month. Longer periods show it times the number of months.'
                      : 'No plan yet. Set what you expect in a month to compare with it.',
                  )
                : x.previous
                  ? `${t('Before')}: ${dmy(x.previous.from)} – ${dmy(x.previous.to)}`
                  : t('Nothing to compare with before the accounts started.')}
            </p>
          </Section>

          <Section title="Every line">
            <Card className="py-1">
              {rows.map(r => {
                const to = link(r)
                const label = <span className={r.total ? 'font-semibold' : r.info ? 'italic text-slate-500' : 'pl-2'}>{t(r.label)}</span>
                const inner = (
                  <div className="flex justify-between gap-3 py-1.5 text-[14px]">
                    {label}
                    <span className={`tnum ${r.total ? 'font-semibold' : ''}`}>{rs(amount(r, r.amount))}</span>
                  </div>
                )
                return to ? (
                  <Link key={r.key} to={to} className="block text-brand">
                    {inner}
                  </Link>
                ) : (
                  <div key={r.key}>{inner}</div>
                )
              })}
            </Card>
          </Section>

          <Section title="Side by side">
            <ChipRow className="mb-2">
              {(
                [
                  ['none', 'Off'],
                  ['month', 'Monthly'],
                  ['quarter', 'Quarterly'],
                  ['year', 'Yearly'],
                  ['branch', 'Branches'],
                ] as const
              ).map(([v, l]) => (
                <Chip key={v} on={by === v} onClick={() => setBy(v)}>
                  {t(l)}
                </Chip>
              ))}
            </ChipRow>
            {x.columns.length > 0 && (
              <Card className="!px-0 !py-0">
                <div className="overflow-x-auto" data-noswipe>
                  <table className="w-full whitespace-nowrap text-[13px]">
                    <thead className="bg-violet-100">
                      <tr>
                        <th className="sticky left-0 bg-violet-100 py-2 pl-3 text-left">{t('Line')}</th>
                        {x.columns.map((c: any) => (
                          <th key={c.label} className="px-2 text-right">
                            {c.label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map(r => (
                        <tr key={r.key} className={`border-t border-slate-200 ${r.total ? 'font-semibold' : ''}`}>
                          <td className="sticky left-0 bg-white py-1.5 pl-3">{t(r.label)}</td>
                          {x.columns.map((c: any) => (
                            <td key={c.label} className="tnum px-2 text-right">
                              {rs(amount(r, c.rows.find((z: Line) => z.key === r.key)?.amount ?? 0))}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            )}
          </Section>
        </>
      )}
      {editing && (
        <PlanSheet
          plan={plan}
          close={() => setEditing(false)}
          done={() => {
            setEditing(false)
            setAgainst('plan')
            budget.reload()
          }}
        />
      )}
    </>
  )
}

function PlanSheet({ plan, close, done }: { plan: Plan; close: () => void; done: () => void }) {
  const { t } = useI18n()
  const a = useAction()
  const [f, setF] = useState<Record<string, string>>(Object.fromEntries(PLAN.map(([k]) => [k, plan[k] ? String(plan[k]! / 100) : ''])))
  const save = async () => {
    const budgets = PLAN.map(([k]) => ({ name: `plan:${k}`, limit: toPaise(f[k] || '0') }))
    if (budgets.some(x => x.limit === null)) return toast(t('Enter a valid amount'), true)
    if (await a.run(() => put('/books/budgets', { budgets }), t('Saved'))) done()
  }
  return (
    <Sheet
      open
      title={t('Plan for one month')}
      onClose={close}
      foot={
        <Btn className="w-full" busy={a.busy} onClick={save}>
          {t('Save plan')}
        </Btn>
      }
    >
      {PLAN.map(([k, l]) => (
        <Field key={k} label={l} inputMode="decimal" placeholder="0" value={f[k]} onChange={e => setF({ ...f, [k]: e.target.value })} />
      ))}
    </Sheet>
  )
}
