import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { put } from '../lib/api'
import { useAuth } from '../lib/auth'
import { isDemo, resetDemo } from '../lib/demo'
import { useI18n } from '../lib/i18n'
import { Card, Confirm, Icon, Page, Section } from '../ui'

type Item = [to: string, icon: string, label: string, show: boolean, note?: string]
const LINE = 'flex h-14 w-full items-center gap-3 border-b border-slate-200 text-left last:border-0'

export default function More() {
  const { t, lang, setLang } = useI18n(); const nav = useNavigate(); const { me, can, on, signOut } = useAuth()
  const [out, setOut] = useState(false), [wipe, setWipe] = useState(false)
  const left = me?.access.level === 'full' && me.access.daysLeft !== null ? `${me.access.daysLeft} ${t('days left')}` : undefined
  // Grouped by the job being done, most used first.
  const groups: [string, Item[]][] = [
    ['Sales', [['/bills', 'receipt_long', 'Bills history', true], ['/reports', 'bar_chart', 'Reports', can('view_reports') && on('reports')], ['/offers', 'sell', 'Offers & coupons', can('manage_offers') && on('offers')]]],
    ['Buying and spending', [['/purchases', 'local_shipping', 'Purchases & suppliers', can('manage_purchases') && on('purchases')], ['/expenses', 'payments', 'Expenses', can('manage_expenses') && on('expenses')]]],
    ['Staff', [['/employees', 'badge', 'Employees & salary', can('manage_employees') && on('employees')], ['/team', 'admin_panel_settings', 'Team & permissions', me?.role === 'owner']]],
    ['Shop setup', [['/settings', 'storefront', 'Shop settings & GST', can('manage_settings')], ['/printer', 'print', 'Bluetooth printer', true], ['/automation', 'schedule', 'Automation & alerts', can('manage_settings')], ['/backups', 'cloud_download', 'Backup & export', can('export_data') && on('backups')]]],
  ]
  const line = ([to, ic, l, , note]: Item) => <button key={to} onClick={() => nav(to)} className={`${LINE} active:bg-slate-50`}><Icon n={ic} className="text-slate-500" /><span className="flex-1">{t(l)}</span>{note && <span className="text-sm text-slate-500">{note}</span>}<Icon n="chevron_right" className="-mr-1 text-[22px] text-slate-400" /></button>
  return (
    <Page title={t('More')}>
      {groups.map(([g, items]) => { const l = items.filter(i => i[3]); return l.length > 0 && <Section key={g} title={g}><Card className="py-0">{l.map(line)}</Card></Section> })}
      <Section title="Your account"><Card className="py-0">
        <button onClick={() => nav('/account')} className="flex w-full items-center gap-3 border-b border-slate-200 py-3 text-left active:bg-slate-50"><Icon n="person" className="text-slate-500" /><span className="min-w-0 flex-1"><span className="block truncate">{me?.user.name}</span><span className="block truncate text-sm text-slate-500">{me?.user.email}</span></span><span className="text-sm capitalize text-slate-500">{t(me?.role ?? '')}</span><Icon n="chevron_right" className="-mr-1 text-[22px] text-slate-400" /></button>
        {me?.role === 'owner' && line(['/subscription', 'workspace_premium', 'Subscription', true, left])}
        <div className={LINE}><Icon n="translate" className="text-slate-500" /><span className="flex-1">{t('Language')}</span>
          <div className="flex rounded-lg border border-slate-300">{(['en', 'hi'] as const).map(l => <button key={l} onClick={() => { setLang(l); put('/me', { language: l }).catch(() => {}) }} aria-pressed={lang === l} className={`h-10 rounded-[7px] px-3 text-[15px] font-medium ${lang === l ? 'bg-brand text-white' : 'text-slate-600'}`}>{l === 'en' ? 'English' : 'हिन्दी'}</button>)}</div></div>
        {line(['/help', 'help', 'Help & support', true])}
        {isDemo() && <button onClick={() => setWipe(true)} className={LINE}><Icon n="restart_alt" className="text-slate-500" />{t('Erase demo data')}</button>}
        <button onClick={() => setOut(true)} className={`${LINE} text-red-700`}><Icon n="logout" />{t('Sign out')}</button>
      </Card></Section>
      <p className="text-center text-[13px] text-slate-500">INFINCODE. Technology. Innovation. Growth.</p>
      <Confirm open={out} title="Sign out?" text="You will need your email and password to sign in again." ok="Sign out" onClose={() => setOut(false)} onOk={async () => { await signOut(); nav('/login', { replace: true }) }} />
      <Confirm open={wipe} title="Erase demo data?" text="Products, bills and customers you added in the demo are removed from this phone." ok="Erase" danger onClose={() => setWipe(false)} onOk={() => { resetDemo(); setWipe(false); nav('/', { replace: true }) }} />
    </Page>)
}
