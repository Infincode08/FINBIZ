// Buttons, fields and choices.
import {
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react'
import { useT } from '../lib/i18n'
import { Icon } from './icons'

export const TextBtn = ({ className = '', ...p }: ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button
    type="button"
    {...p}
    className={`-my-2 py-2 text-[15px] font-semibold text-brand active:underline disabled:opacity-50 ${className}`}
  />
)
export function Btn({
  variant = 'primary',
  busy,
  className = '',
  children,
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' | 'danger' | 'soft' | 'green'; busy?: boolean }) {
  const v = {
    primary: 'bg-brand text-white active:bg-brand-dark',
    ghost: 'border border-slate-300 bg-white text-slate-900 active:bg-slate-100',
    danger: 'bg-red-700 text-white active:bg-red-800',
    soft: 'bg-brand-soft text-brand active:bg-brand-tint',
    green: 'bg-green-700 text-white active:bg-green-800',
  }[variant]
  return (
    <button
      {...p}
      disabled={p.disabled || busy}
      className={`inline-flex h-12 items-center justify-center gap-2 rounded-lg px-4 text-base font-semibold disabled:opacity-50 ${v} ${className}`}
    >
      {busy && <Icon n="progress_activity" className="animate-spin text-[20px]" />}
      {children}
    </button>
  )
}
const input = (error?: string) =>
  `h-12 w-full rounded-lg border bg-white px-3 ${error ? 'border-red-600' : 'border-slate-300'} focus:border-brand focus:ring-1 focus:ring-brand disabled:bg-slate-100 disabled:text-slate-600`
export function Field({
  label,
  error,
  hint,
  ...p
}: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string; hint?: string }) {
  const t = useT(),
    [show, setShow] = useState(false),
    pw = p.type === 'password'
  return (
    <label className="mb-4 block">
      <span className="mb-1 block text-sm font-medium text-slate-700">{t(label)}</span>
      {pw ? (
        <span className="relative block">
          <input {...p} type={show ? 'text' : 'password'} className={`${input(error)} pr-12`} />
          <button
            type="button"
            onClick={() => setShow(!show)}
            aria-label={t(show ? 'Hide password' : 'Show password')}
            aria-pressed={show}
            className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-slate-500"
          >
            <Icon n={show ? 'visibility_off' : 'visibility'} className="text-[22px]" />
          </button>
        </span>
      ) : (
        <input {...p} className={input(error)} />
      )}
      {hint && !error && <span className="mt-1 block text-[13px] text-slate-500">{t(hint)}</span>}
      {error && <span className="mt-1 block text-[13px] font-medium text-red-700">{t(error)}</span>}
    </label>
  )
}
export function Select({ label, error, children, ...p }: SelectHTMLAttributes<HTMLSelectElement> & { label: string; error?: string }) {
  const t = useT()
  return (
    <label className="mb-4 block">
      <span className="mb-1 block text-sm font-medium text-slate-700">{t(label)}</span>
      <select {...p} className={input(error)}>
        {children}
      </select>
      {error && <span className="mt-1 block text-[13px] font-medium text-red-700">{t(error)}</span>}
    </label>
  )
}
/** An on/off setting: the words on the left, the switch on the right. */
export const Switch = ({ label, hint, ...p }: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { label: string; hint?: string }) => {
  const t = useT()
  return (
    <label className="flex min-h-12 items-center justify-between gap-4 border-b border-slate-200 py-2 last:border-0">
      <span>
        <span className="block text-[15px]">{t(label)}</span>
        {hint && <span className="block text-[13px] text-slate-500">{t(hint)}</span>}
      </span>
      <span className="relative h-7 w-12 shrink-0">
        <input
          type="checkbox"
          role="switch"
          {...p}
          className="peer h-7 w-12 cursor-pointer appearance-none rounded-full border-0 bg-slate-300 !bg-none checked:bg-brand focus:ring-brand disabled:opacity-50"
        />
        <span className="pointer-events-none absolute left-0.5 top-0.5 h-6 w-6 rounded-full bg-white transition-transform peer-checked:translate-x-5" />
      </span>
    </label>
  )
}
/** Pick one of a few values inside a form (payment method, attendance). */
export const Chip = ({ on, children, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { on?: boolean }) => (
  <button
    type="button"
    aria-pressed={!!on}
    {...p}
    className={`h-11 shrink-0 rounded-lg border px-4 text-[15px] font-medium ${on ? 'border-brand bg-brand-soft text-brand' : 'border-slate-300 bg-white text-slate-700'}`}
  >
    {children}
  </button>
)
/** A row that slides sideways: an arrow on the side says there is more, and the chosen one is kept in view. */
function Slider({ children, scroller, edge, wrap = '' }: { children: ReactNode; scroller: string; edge: string; wrap?: string }) {
  const ref = useRef<HTMLDivElement>(null),
    chosen = useRef<HTMLElement | null>(null),
    [more, setMore] = useState({ left: false, right: false })
  const look = useCallback(() => {
    const el = ref.current
    if (!el) return
    const left = el.scrollLeft > 4,
      right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4
    setMore(m => (m.left === left && m.right === right ? m : { left, right }))
  }, [])
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const on = el.querySelector<HTMLElement>('[aria-pressed=true]')
    if (on && on !== chosen.current)
      el.scrollTo?.({ left: on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2, behavior: chosen.current ? 'smooth' : 'auto' })
    chosen.current = on
    look()
  })
  useEffect(() => {
    const el = ref.current
    if (!el || !window.ResizeObserver) return
    const o = new ResizeObserver(look)
    o.observe(el)
    return () => o.disconnect()
  }, [look])
  // The arrows only help a finger; a keyboard or screen reader already reaches every button.
  const arrow = (side: 'left' | 'right') =>
    more[side] && (
      <button
        type="button"
        tabIndex={-1}
        aria-hidden="true"
        onClick={() => ref.current?.scrollBy({ left: (side === 'left' ? -0.7 : 0.7) * ref.current.clientWidth, behavior: 'smooth' })}
        className={`absolute inset-y-0 flex w-11 items-center ${side === 'left' ? 'left-0 justify-start bg-gradient-to-r' : 'right-0 justify-end bg-gradient-to-l'} ${edge}`}
      >
        <Icon n={`chevron_${side}`} className="text-[22px]" />
      </button>
    )
  return (
    <div className={`relative ${wrap}`} data-noswipe>
      <div ref={ref} onScroll={look} className={`no-scrollbar relative flex overflow-x-auto ${scroller}`}>
        {children}
      </div>
      {arrow('left')}
      {arrow('right')}
    </div>
  )
}
/** Chips joined into one sliding bar. */
export const ChipRow = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <Slider
    wrap={`overflow-hidden rounded-xl border border-slate-200 bg-slate-100 ${className}`}
    scroller="chips gap-1 p-1"
    edge="from-slate-100 via-slate-100 to-transparent text-slate-600"
  >
    {children}
  </Slider>
)
/** Filter a whole screen: one row of tabs under the title, on the blue. */
export const Tabs = ({
  items,
  value,
  onChange,
}: {
  items: readonly (readonly [string, string])[]
  value: string
  onChange: (v: string) => void
}) => {
  const t = useT()
  return (
    <Slider wrap="-mx-4" scroller="gap-5 px-4" edge="from-brand via-brand to-transparent text-white">
      {items.map(([k, l]) => (
        <button
          key={k}
          type="button"
          aria-pressed={value === k}
          onClick={() => onChange(k)}
          className={`h-11 shrink-0 border-b-[3px] text-[15px] font-medium focus-visible:outline-white ${value === k ? 'border-white font-semibold text-white' : 'border-transparent text-white/85'}`}
        >
          {t(l)}
        </button>
      ))}
    </Slider>
  )
}
export const Search = ({
  value,
  onChange,
  placeholder,
  children,
}: {
  value: string
  onChange: (v: string) => void
  placeholder: string
  children?: ReactNode
}) => {
  const t = useT()
  return (
    <div className="flex items-center rounded-lg bg-white pl-3 text-slate-900 focus-within:ring-2 focus-within:ring-brand-tint">
      <Icon n="search" className="text-[22px] text-slate-500" />
      <input
        type="search"
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={t(placeholder)}
        aria-label={t(placeholder)}
        className="h-11 min-w-0 flex-1 border-0 bg-transparent px-2 placeholder:text-slate-500 focus:ring-0"
      />
      {children}
    </div>
  )
}
export const IconBtn = ({
  icon,
  label,
  className = '',
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & { icon: string; label: string }) => {
  const t = useT()
  return (
    <button
      type="button"
      aria-label={t(label)}
      {...p}
      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg active:bg-slate-200 ${className}`}
    >
      <Icon n={icon} />
    </button>
  )
}
