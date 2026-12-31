// The dates every statement is asked for.
import { useState } from 'react'
import { quarterStart } from '../../../../backend/src/days'
import { useI18n } from '../../lib/i18n'
import { today } from '../../lib/money'
import { Card, Chip, ChipRow, Field } from '../../ui'
import { yearStart } from '../Export'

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
