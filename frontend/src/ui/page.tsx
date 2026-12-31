// The frame of a screen: header, tabs at the bottom, swiping.
import { type ReactNode, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { isDemo } from '../demo'
import { useAuth } from '../lib/auth'
import { useT } from '../lib/i18n'
import { Icon } from './icons'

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
