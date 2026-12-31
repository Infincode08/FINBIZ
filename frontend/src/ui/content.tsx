// Cards, rows, pills and charts.
import { type ReactNode, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useT } from '../lib/i18n'
import { rs } from '../lib/money'
import { waLink } from '../lib/receipt'
import { Icon } from './icons'

// ---- basics ----
/** A white card on the pale page. One card holds one subject; its lines are ruled inside it. */
export const Card = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <div
    className={`rounded-xl border border-slate-200 px-4 ${/\bpy-/.test(className) ? '' : 'py-4'} ${/\bbg-/.test(className) ? '' : 'bg-white'} ${className}`}
  >
    {children}
  </div>
)
export const Section = ({ title, right, children }: { title: string; right?: ReactNode; children: ReactNode }) => {
  const t = useT()
  return (
    <section className="mb-6">
      <div className="mb-2 flex min-h-6 items-center justify-between gap-3">
        <h2 className="text-base font-semibold">{t(title)}</h2>
        {right}
      </div>
      {children}
    </section>
  )
}

/** Green is paid or done, red is money due or stopped, amber is partly there. Everything else is plain words. */
export const Pill = ({ tone = 'slate', children }: { tone?: 'slate' | 'green' | 'red' | 'amber' | 'violet'; children: ReactNode }) => {
  const c = {
    slate: 'text-slate-500',
    green: 'rounded bg-green-100 px-1.5 text-green-800',
    red: 'rounded bg-red-100 px-1.5 text-red-800',
    amber: 'rounded bg-amber-100 px-1.5 text-amber-900',
    violet: 'rounded bg-brand-soft px-1.5 text-brand',
  }[tone]
  return <span className={`inline-block py-0.5 text-[13px] font-medium leading-tight ${c}`}>{children}</span>
}
export function Empty({ icon = 'inbox', text, action }: { icon?: string; text: string; action?: ReactNode }) {
  const t = useT()
  return (
    <div className="flex flex-col items-center gap-3 py-10 text-center text-slate-600">
      <Icon n={icon} className="text-[36px] text-slate-400" />
      <p className="max-w-xs text-[15px]">{t(text)}</p>
      {action}
    </div>
  )
}
export function Failed({ e, retry }: { e: ApiError; retry?: () => void }) {
  const t = useT()
  return (
    <div role="alert" className="mb-4 rounded-lg bg-red-50 p-4 text-[15px] text-red-800">
      <p className="font-medium">{t(e.message)}</p>
      {retry && (
        <button onClick={retry} className="mt-2 font-semibold underline">
          {t('Try again')}
        </button>
      )}
    </div>
  )
}
export const Row = ({
  face,
  left,
  sub,
  right,
  onClick,
}: {
  face?: ReactNode
  left: ReactNode
  sub?: ReactNode
  right?: ReactNode
  onClick?: () => void
}) => {
  const c = 'flex w-full items-center gap-3 border-b border-slate-200 py-3 text-left last:border-0'
  const body = (
    <>
      {face}
      <div className="min-w-0 flex-1">
        <div className="truncate font-medium">{left}</div>
        {sub && <div className="truncate text-sm text-slate-500">{sub}</div>}
      </div>
      {right && <div className="shrink-0 text-right">{right}</div>}
    </>
  )
  return onClick ? (
    <button type="button" onClick={onClick} className={`${c} active:bg-slate-50`}>
      {body}
    </button>
  ) : (
    <div className={c}>{body}</div>
  )
}
/** One line of an account: name left, amount right. `rule` draws the line above a total. */
export const Sum = ({ l, v, bold, rule, tone = '' }: { l: string; v: number | string; bold?: boolean; rule?: boolean; tone?: string }) => {
  const t = useT()
  return (
    <div
      className={`flex justify-between gap-4 py-1 text-[15px] ${bold ? 'font-semibold' : 'text-slate-600'} ${rule ? 'mt-1 border-t border-slate-300 pt-2' : ''} ${tone}`}
    >
      <span>{t(l)}</span>
      <span className="tnum">{typeof v === 'string' && !/^-?\d+$/.test(v) ? v : rs(v)}</span>
    </div>
  )
}

/** Money per day or month. The figure for the chosen bar is written above the plot; tap another bar to read it. */
export function Bars({ data }: { data: { label: string; name?: string; value: number }[] }) {
  const [pick, setPick] = useState<number | null>(null)
  const max = Math.max(1, ...data.map(d => d.value)),
    at = Math.min(pick ?? data.length - 1, data.length - 1),
    every = Math.ceil(data.length / 8)
  return (
    <div>
      <p className="mb-3 flex items-baseline justify-between">
        <span className="text-sm text-slate-500">{data[at].name ?? data[at].label}</span>
        <span className="tnum text-lg font-semibold">{rs(data[at].value)}</span>
      </p>
      <div className="flex h-32 gap-0.5 border-b border-slate-300">
        {data.map((d, i) => (
          <button
            type="button"
            key={i}
            onClick={() => setPick(i)}
            onMouseEnter={() => setPick(i)}
            aria-label={`${d.name ?? d.label}: ${rs(d.value)}`}
            className="flex h-full min-w-0 flex-1 items-end justify-center"
          >
            <span
              className={`block w-full max-w-7 rounded-t ${i === at ? 'bg-brand' : 'bg-brand-tint'}`}
              style={{ height: `${Math.max(1, (d.value / max) * 100)}%` }}
            />
          </button>
        ))}
      </div>
      <div className="mt-1 flex gap-0.5" aria-hidden="true">
        {data.map((d, i) => (
          <span key={i} className="min-w-0 flex-1 overflow-visible whitespace-nowrap text-center text-xs text-slate-500">
            {i % every === 0 ? d.label : ''}
          </span>
        ))}
      </div>
    </div>
  )
}

export const SupportLinks = ({ s }: { s: { phone?: string; whatsapp?: string; email?: string } }) => (
  <>
    {(
      [
        ['call', s.phone, `tel:${s.phone}`],
        ['chat', s.whatsapp && `WhatsApp ${s.whatsapp}`, waLink(s.whatsapp, '')],
        ['mail', s.email, `mailto:${s.email}`],
      ] as const
    )
      .filter(x => x[1])
      .map(([ic, l, href]) => (
        <a
          key={ic}
          href={href}
          target={ic === 'chat' ? '_blank' : undefined}
          rel="noopener"
          className="flex h-14 items-center gap-3 border-b border-slate-200 font-medium last:border-0 active:bg-slate-50"
        >
          <Icon n={ic} className="text-brand" />
          {l}
        </a>
      ))}
  </>
)

/** GST stays ₹0 until the shop says it is GST registered, whatever rate its products have. Says so where people look for it. */
export function GstOff({ className = '' }: { className?: string }) {
  const { me, can } = useAuth()
  const t = useT()
  if (!me || me.shop.gst_mode === 'regular') return null
  return (
    <p className={`text-[15px] text-amber-900 ${className}`}>
      {t(
        me.shop.gst_mode === 'composition'
          ? 'Composition shops do not charge GST on bills, so this stays ₹0.'
          : 'GST is off for this shop, so bills charge ₹0 GST.',
      )}
      {can('manage_settings') && me.shop.gst_mode !== 'composition' && (
        <>
          {' '}
          <Link to="/settings" className="font-semibold text-brand underline">
            {t('Turn on GST')}
          </Link>
        </>
      )}
    </p>
  )
}
