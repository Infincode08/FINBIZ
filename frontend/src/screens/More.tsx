import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { put } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { Confirm, Icon, Page } from '../ui'

export default function More() {
  const { t, lang, setLang } = useI18n(); const nav = useNavigate(); const { me, can, on, signOut } = useAuth()
  const [out, setOut] = useState(false)
  const items: [string, string, string, boolean][] = [
    ['/subscription', 'workspace_premium', 'Subscription', me?.role === 'owner'], ['/bills', 'receipt_long', 'Bills history', true], ['/purchases', 'local_shipping', 'Purchases & suppliers', can('manage_purchases') && on('purchases')],
    ['/expenses', 'payments', 'Expenses', can('manage_expenses') && on('expenses')], ['/reports', 'bar_chart', 'Reports', can('view_reports') && on('reports')], ['/employees', 'badge', 'Employees & salary', can('manage_employees') && on('employees')],
    ['/offers', 'sell', 'Offers & coupons', can('manage_offers') && on('offers')], ['/team', 'admin_panel_settings', 'Team & permissions', me?.role === 'owner'], ['/settings', 'storefront', 'Shop settings & GST', can('manage_settings')],
    ['/printer', 'print', 'Bluetooth printer', true], ['/automation', 'schedule', 'Automation & alerts', can('manage_settings')], ['/backups', 'cloud_download', 'Backup & export', can('export_data') && on('backups')],
    ['/account', 'person', 'My account', true], ['/help', 'help', 'Help & support', true],
  ]
  return (
    <Page title={t('More')}>
      <div className="mb-4 rounded-2xl bg-white p-4 shadow-sm"><p className="font-semibold">{me?.user.name}</p><p className="text-sm text-slate-500">{me?.user.email} · {t(me?.role ?? '')}</p></div>
      <div className="mb-4 flex items-center justify-between rounded-2xl bg-white p-4 shadow-sm"><span className="flex items-center gap-3"><Icon n="translate" className="text-brand" />{t('Language')}</span>
        <div className="flex rounded-full bg-slate-100 p-1">{(['en', 'hi'] as const).map(l => <button key={l} onClick={() => { setLang(l); put('/me', { language: l }).catch(() => {}) }} aria-pressed={lang === l} className={`rounded-full px-4 py-1.5 text-sm font-medium ${lang === l ? 'bg-brand text-white' : 'text-slate-600'}`}>{l === 'en' ? 'English' : 'हिन्दी'}</button>)}</div></div>
      <div className="overflow-hidden rounded-2xl bg-white shadow-sm">{items.filter(i => i[3]).map(([to, ic, l]) => <button key={to} onClick={() => nav(to)} className="flex h-14 w-full items-center gap-3 border-b border-slate-100 px-4 text-left last:border-0 active:bg-slate-50"><Icon n={ic} className="text-brand" /><span className="flex-1">{t(l)}</span><Icon n="chevron_right" className="text-slate-300" /></button>)}</div>
      <button onClick={() => setOut(true)} className="mt-4 flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-white font-semibold text-red-600 shadow-sm"><Icon n="logout" />{t('Sign out')}</button>
      <p className="mt-6 text-center text-xs text-slate-400">INFINCODE · Technology. Innovation. Growth.</p>
      <Confirm open={out} title="Sign out?" text="You will need your email and password to sign in again." ok="Sign out" onClose={() => setOut(false)} onOk={async () => { await signOut(); nav('/login', { replace: true }) }} />
    </Page>)
}
