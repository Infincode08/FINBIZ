import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
} from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { ApiError } from './lib/api'
import { useAuth } from './lib/auth'
import { isDemo } from './lib/demo'
import { useT } from './lib/i18n'
import { rs } from './lib/money'
import { waLink } from './lib/receipt'

export const Icon = ({ n, className = '' }: { n: string; className?: string }) => (
  <span className={`material-symbols-outlined ${className}`} aria-hidden="true">
    {n}
  </span>
)

export const Mark = ({ className = '' }: { className?: string }) => (
  <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
    <rect width="32" height="32" rx="7" fill="#0B55C4" />
    <path fill="#fff" d="M9 6h14v20l-2.33-2-2.34 2L16 24l-2.33 2-2.34-2L9 26z" />
    <path fill="#0A2550" d="M13 10h6v2h-2v6h2v2h-6v-2h2v-6h-2z" />
  </svg>
)

// ---- toast (one at a time, no library) ----
let push: (m: string, bad?: boolean) => void = () => {}
export const toast = (m: string, bad = false) => push(m, bad)
export const errMsg = (e: unknown) => (e instanceof ApiError ? e.message : 'Something went wrong. Try again.')
export function Toaster() {
  const tr = useT()
  const [t, set] = useState<{ m: string; bad: boolean } | null>(null)
  useEffect(() => {
    push = (m, bad = false) => {
      set({ m, bad })
      setTimeout(() => set(null), 3500)
    }
  }, [])
  return t ? (
    <div
      role="status"
      className={`fixed inset-x-4 bottom-24 z-[60] mx-auto max-w-md rounded-lg px-4 py-3 text-[15px] font-medium text-white ${t.bad ? 'bg-red-700' : 'bg-brand-dark'}`}
    >
      {tr(t.m)}
    </div>
  ) : null
}

// ---- layout ----
/** `tools` (search, filters) stays under the title while the list scrolls. `foot` is the screen's main action, always in thumb reach.
 * `hero` runs the title bar's blue down behind the first card, on screens that open with one key figure. */
export function Page({
  title,
  back,
  right,
  children,
  nav = true,
  tools,
  foot,
  hero,
}: {
  title: string
  back?: string
  right?: ReactNode
  children: ReactNode
  nav?: boolean
  tools?: ReactNode
  foot?: ReactNode
  hero?: boolean
}) {
  const go = useNavigate()
  const { me } = useAuth()
  const t = useT()
  // Return to wherever the person came from; `back` is only the fallback when the screen was opened directly.
  const goBack = () => (window.history.state?.idx > 0 ? go(-1) : go(back!))
  const swipe = useSwipeTabs(nav && !foot && !!me)
  return (
    <div className="mx-auto flex min-h-full max-w-2xl flex-col" {...swipe}>
      <header className="sticky top-0 z-30">
        <div className="bg-brand pt-safe text-white">
          <div className="flex h-14 items-center gap-1 px-4">
            {back && (
              <button
                onClick={goBack}
                aria-label={t('Back')}
                className="-ml-3 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg active:bg-white/10"
              >
                <Icon n="arrow_back" />
              </button>
            )}
            <h1 className="min-w-0 flex-1 truncate text-xl font-semibold">{title}</h1>
            {right}
          </div>
        </div>
        {tools && <div className="bg-brand px-4">{tools}</div>}
        {isDemo() && (
          <p className="bg-amber-100 px-4 py-1 text-center text-[13px] font-medium text-amber-950">
            {t('Demo mode: your data stays on this phone only')}
          </p>
        )}
        {me && me.access.level !== 'full' && <ReadOnlyBar />}
      </header>
      <main className={`relative flex-1 px-4 ${hero ? 'pt-1' : 'pt-4'} ${nav || foot ? 'pb-28' : 'pb-8'}`}>
        {hero && <div className="absolute inset-x-0 top-0 -z-10 h-20 bg-brand" />}
        {children}
      </main>
      {foot && (
        <div className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-2xl border-t border-slate-200 bg-white pb-safe">
          <div className="px-4 py-3">{foot}</div>
        </div>
      )}
      {nav && !foot && me && <BottomNav />}
    </div>
  )
}
/** An action in the title bar: always an icon with its name, never a bare symbol. */
export const HeadBtn = ({ icon, label, onClick }: { icon: string; label: string; onClick: () => void }) => {
  const t = useT()
  return (
    <button
      onClick={onClick}
      className="-mr-2 flex h-11 shrink-0 items-center gap-1 rounded-lg px-2 text-[15px] font-semibold active:bg-white/10"
    >
      <Icon n={icon} className="text-[22px]" />
      {t(label)}
    </button>
  )
}

function ReadOnlyBar() {
  const { me } = useAuth()
  const t = useT()
  const r = me!.access.reason
  const msg =
    r === 'pending_approval'
      ? 'Waiting for approval. You can look around but not change anything yet.'
      : r === 'expired'
        ? 'Subscription ended. View and export only. Renew to continue.'
        : r === 'suspended'
          ? 'This shop is suspended. View only.'
          : 'View only.'
  return (
    <NavLink to="/subscription" className="block bg-amber-300 px-4 py-2 text-[13px] font-medium text-amber-950">
      {t(msg)} <span className="font-semibold underline">{t('Open subscription')}</span>
    </NavLink>
  )
}

const TABS = [
  ['/', 'home', 'Home'],
  ['/stock', 'inventory_2', 'Stock'],
  ['/billing', 'add', 'New bill'],
  ['/customers', 'group', 'Customers'],
  ['/more', 'menu', 'More'],
] as const
/** New bill sits in the middle, under the thumb: it is what the shop does all day. */
/** Swipe sideways anywhere to move between the bottom-bar pages (New bill is an action, so it is skipped). Leaves alone
 * anything that scrolls or is dragged sideways itself: tables, sliders, text boxes, open sheets. */
const SWIPE = ['/', '/stock', '/customers', '/more']
function useSwipeTabs(on: boolean) {
  const go = useNavigate(),
    { pathname } = useLocation()
  const [start, setStart] = useState<{ x: number; y: number } | null>(null)
  const i = SWIPE.indexOf(pathname)
  if (!on || i < 0) return {}
  const sideways = (el: Element | null) => {
    for (; el && el !== document.body; el = el.parentElement) {
      if (el.matches('input,textarea,select,[role=slider],[role=dialog],.fixed.inset-0,[data-noswipe]')) return true
      if (el instanceof HTMLElement && el.scrollWidth > el.clientWidth + 2 && /auto|scroll/.test(getComputedStyle(el).overflowX))
        return true
    }
    return false
  }
  return {
    onTouchStart: (e: React.TouchEvent) =>
      setStart(e.touches.length === 1 && !sideways(e.target as Element) ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null),
    onTouchEnd: (e: React.TouchEvent) => {
      const s = start
      setStart(null)
      if (!s) return
      const dx = e.changedTouches[0].clientX - s.x,
        dy = e.changedTouches[0].clientY - s.y
      if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 1.5) return
      const to = SWIPE[i + (dx < 0 ? 1 : -1)]
      if (to) go(to)
    },
  }
}

function BottomNav() {
  const t = useT()
  const { can } = useAuth()
  const tabs = TABS.filter(x => x[0] !== '/billing' || can('create_bill'))
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-2xl border-t border-slate-200 bg-white pb-safe" aria-label="Main">
      <ul className="flex">
        {tabs.map(([to, icon, label]) => (
          <li key={to} className="flex-1">
            <NavLink
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium ${isActive || to === '/billing' ? 'text-brand' : 'text-slate-500'}`
              }
            >
              {({ isActive }) => (
                <>
                  {to === '/billing' ? (
                    <span className="-mt-6 flex h-14 w-14 items-center justify-center rounded-full border-4 border-white bg-brand text-white">
                      <Icon n={icon} className="text-[30px]" />
                    </span>
                  ) : (
                    <Icon
                      n={icon}
                      className={`flex h-8 w-14 items-center justify-center rounded-full text-[24px] ${isActive ? 'icon-fill bg-brand-soft' : ''}`}
                    />
                  )}
                  {t(label)}
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}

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
export const Spinner = () => (
  <div className="flex justify-center py-10">
    <Icon n="progress_activity" className="animate-spin text-[32px] text-brand" />
  </div>
)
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
const TINTS = ['bg-blue-100 text-blue-800', 'bg-teal-100 text-teal-800', 'bg-violet-100 text-violet-800', 'bg-orange-100 text-orange-800']
/** Initials of a person (round) or a product (`square`), always in the same colour, so a name is found faster in a long list. */
export const Face = ({ name, square }: { name?: string | null; square?: boolean }) => {
  const words = (name ?? '').split(/\s+/).filter(w => /^\p{L}/u.test(w)),
    key = [...(name ?? '')].reduce((n, c) => n + c.codePointAt(0)!, 0)
  return (
    <span
      aria-hidden="true"
      className={`flex h-10 w-10 shrink-0 items-center justify-center text-[15px] font-semibold uppercase ${square ? 'rounded-lg' : 'rounded-full'} ${words.length ? TINTS[key % TINTS.length] : 'bg-slate-100 text-slate-500'}`}
    >
      {words.length ? (
        words
          .slice(0, 2)
          .map(w => [...w][0])
          .join('')
      ) : (
        <Icon n={square ? 'inventory_2' : 'person'} className="text-[22px]" />
      )}
    </span>
  )
}
/** Opens the export page for one module (or one file) with these dates filled in. */
export const ExportLink = ({ m, from, to }: { m: string; from?: string; to?: string }) => {
  const t = useT(),
    { can } = useAuth()
  return can('export_data') ? (
    <div className="mb-2 flex justify-end">
      <Link
        to={`/export?m=${m}${from ? `&from=${from}` : ''}${to ? `&to=${to}` : ''}`}
        className="flex h-9 items-center gap-1 text-[15px] font-semibold text-brand active:underline"
      >
        <Icon n="download" className="text-[20px]" />
        {t('Export CSV')}
      </Link>
    </div>
  ) : null
}
/** A menu or shortcut icon on its pale blue tile. */
export const Tile = ({ n }: { n: string }) => (
  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
    <Icon n={n} className="text-[22px]" />
  </span>
)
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

/** `foot` keeps the sheet's main action visible however long the form is. */
export function Sheet({
  open,
  title,
  onClose,
  children,
  foot,
}: {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  foot?: ReactNode
}) {
  const t = useT()
  useEffect(() => {
    if (!open) return
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-brand-dark/60" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t(title)}
        onClick={e => e.stopPropagation()}
        className="sheet-in flex max-h-[92%] w-full max-w-2xl flex-col rounded-t-2xl bg-white pb-safe"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 py-2 pl-4 pr-2">
          <h2 className="min-w-0 truncate text-lg font-semibold">{t(title)}</h2>
          <IconBtn icon="close" label="Close" onClick={onClose} />
        </div>
        <div className="overflow-y-auto px-4 py-4">{children}</div>
        {foot && <div className="shrink-0 border-t border-slate-200 px-4 py-3">{foot}</div>}
      </div>
    </div>
  )
}

/** Asks before doing something that cannot be undone. */
export function Confirm({
  open,
  title,
  text,
  ok,
  danger,
  onOk,
  onClose,
  children,
}: {
  open: boolean
  title: string
  text: string
  ok: string
  danger?: boolean
  onOk: () => void | Promise<void>
  onClose: () => void
  children?: ReactNode
}) {
  const t = useT()
  const [busy, setBusy] = useState(false)
  return (
    <Sheet open={open} title={title} onClose={onClose}>
      <p className="mb-4 text-[15px] text-slate-600">{t(text)}</p>
      {children}
      <div className="grid grid-cols-2 gap-3">
        <Btn variant="ghost" onClick={onClose}>
          {t('Cancel')}
        </Btn>
        <Btn
          variant={danger ? 'danger' : 'primary'}
          busy={busy}
          onClick={async () => {
            setBusy(true)
            try {
              await onOk()
            } finally {
              setBusy(false)
            }
          }}
        >
          {t(ok)}
        </Btn>
      </div>
    </Sheet>
  )
}

/** Run an API action with a busy flag and an error toast. */
export function useAction() {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<ApiError | null>(null)
  const run = async <T,>(fn: () => Promise<T>, okMsg?: string): Promise<T | undefined> => {
    setBusy(true)
    setErr(null)
    try {
      const r = await fn()
      if (okMsg) toast(okMsg)
      return r
    } catch (e) {
      if (e instanceof ApiError) setErr(e)
      toast(errMsg(e), true)
    } finally {
      setBusy(false)
    }
  }
  return { busy, err, run, fields: err?.fields ?? {} }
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
