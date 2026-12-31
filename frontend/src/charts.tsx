import type { ReactNode } from 'react'
import { useT } from './lib/i18n'
import { rs } from './lib/money'
import { Card, Icon } from './ui'

/** A ring with one figure in the middle: how far out of 100. The arc is one blue; the number carries the meaning. */
export function Ring({ score, label }: { score: number | null; label: string }) {
  const t = useT(),
    r = 70,
    c = 2 * Math.PI * r
  return (
    <div
      className="relative mx-auto h-44 w-44"
      role="img"
      aria-label={`${t(label)}: ${score === null ? t('Not enough records yet') : `${score}/100`}`}
    >
      <svg viewBox="0 0 176 176" className="h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="88" cy="88" r={r} fill="none" stroke="#E7F0FD" strokeWidth="18" />
        {!!score && (
          <circle
            cx="88"
            cy="88"
            r={r}
            fill="none"
            stroke={score >= 70 ? '#008a17' : '#257de0'}
            strokeWidth="18"
            strokeLinecap="round"
            strokeDasharray={`${(score / 100) * c} ${c}`}
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-sm text-slate-600">{t(label)}</span>
        <span className="tnum text-3xl font-semibold leading-tight">
          {score ?? '–'}
          <span className="text-base text-slate-500">/100</span>
        </span>
      </div>
    </div>
  )
}

export const Meter = ({ value, tone = 'bg-brand' }: { value: number; tone?: string }) => (
  <div className="h-2 rounded-full bg-slate-100" aria-hidden="true">
    <div className={`h-2 rounded-full ${tone}`} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
  </div>
)

/** A round badge with an arrow: up or down is the direction, green or red says whether that is good. Flat is grey. */
export function Arrow({ now, then, goodDown }: { now: number; then: number; goodDown?: boolean }) {
  const t = useT(),
    up = now > then,
    flat = now === then
  const good = !flat && up !== !!goodDown
  return (
    <span
      role="img"
      aria-label={t(flat ? 'No change' : `${up ? 'Up' : 'Down'}, ${good ? 'better' : 'worse'}`)}
      className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-white ${flat ? 'bg-slate-400' : good ? 'bg-green-700' : 'bg-red-700'}`}
    >
      <Icon n={flat ? 'remove' : up ? 'arrow_upward' : 'arrow_downward'} className="text-[18px]" />
    </span>
  )
}

/** A white tile with a name, a figure and how it moved. */
export const Stat = ({ icon, label, value, children }: { icon: string; label: string; value: string; children?: ReactNode }) => {
  const t = useT()
  return (
    <Card className="!px-3 py-3">
      <div className="flex items-center gap-1.5 text-[13px] text-slate-600">
        <Icon n={icon} className="text-[18px] text-brand" />
        <span className="min-w-0 truncate">{t(label)}</span>
      </div>
      <p className="tnum mt-1 truncate text-xl font-semibold leading-tight">{value}</p>
      {children}
    </Card>
  )
}

const HUES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#9aa3b2']
/** Shares of one total. At most five named slices, the rest are one "Other"; the list beside it carries every figure. */
export function Donut({ data, total: label = 'Total' }: { data: { name: string; value: number }[]; total?: string }) {
  const t = useT(),
    pos = data.filter(d => d.value > 0).sort((a, b) => b.value - a.value)
  const top = pos.length > 6 ? [...pos.slice(0, 5), { name: 'Other', value: pos.slice(5).reduce((s, d) => s + d.value, 0) }] : pos
  const sum = top.reduce((s, d) => s + d.value, 0),
    r = 46,
    c = 2 * Math.PI * r
  let at = 0
  if (!sum) return null
  return (
    <div className="flex flex-wrap items-center justify-center gap-4">
      <div className="relative h-36 w-36 shrink-0">
        <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90" aria-hidden="true">
          {top.map((d, i) => {
            const len = (d.value / sum) * c,
              o = at
            at += len
            return (
              <circle
                key={d.name}
                cx="60"
                cy="60"
                r={r}
                fill="none"
                stroke={HUES[i]}
                strokeWidth="20"
                strokeDasharray={`${Math.max(0, len - (top.length > 1 ? 2 : 0))} ${c}`}
                strokeDashoffset={-o}
              />
            )
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-[11px] text-slate-500">{t(label)}</span>
          <span className="tnum text-sm font-semibold">{rs(sum)}</span>
        </div>
      </div>
      <ul className="min-w-[180px] flex-1">
        {top.map((d, i) => (
          <li key={d.name} className="flex items-center gap-2 py-0.5 text-sm">
            <span className="h-3 w-3 shrink-0 rounded-sm" style={{ background: HUES[i] }} aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate">{t(d.name)}</span>
            <span className="tnum font-medium">{rs(d.value)}</span>
            <span className="tnum w-9 text-right text-slate-500">{Math.round((d.value * 100) / sum)}%</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Ranked horizontal bars: name and figure in words, the bar only shows size. */
export function RankBars({ data }: { data: { key: string | number; name: string; value: number; right: string; sub?: string }[] }) {
  const max = Math.max(1, ...data.map(d => Math.abs(d.value)))
  return (
    <div>
      {data.map(d => (
        <div key={d.key} className="border-b border-slate-200 py-2 last:border-0">
          <div className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 truncate text-[15px] font-medium">{d.name}</span>
            <span className="tnum shrink-0 font-semibold">{d.right}</span>
          </div>
          <div className="my-1">
            <Meter value={(Math.abs(d.value) / max) * 100} tone={d.value < 0 ? 'bg-red-600' : 'bg-brand'} />
          </div>
          {d.sub && <p className="text-[13px] text-slate-500">{d.sub}</p>}
        </div>
      ))}
    </div>
  )
}
