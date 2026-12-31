import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { put } from '../lib/api'
import { useAuth } from '../lib/auth'
import { isDemo, resetDemo } from '../demo'
import { useI18n } from '../lib/i18n'
import { isNative } from '../lib/native'
import { BUILD, checkUpdate } from '../lib/update'
import SampleData from './Sample'
import { Card, Confirm, errMsg, Face, Icon, Page, Row, Section, Tile, toast } from '../ui'

type Item = [to: string, icon: string, label: string, show: boolean, note?: string]
const LINE = 'flex min-h-14 w-full items-center gap-3 border-b border-slate-200 text-left last:border-0'

export default function More() {
  const { t, lang, setLang } = useI18n()
  const nav = useNavigate()
  const { me, can, on, signOut } = useAuth()
  const [out, setOut] = useState(false),
    [wipe, setWipe] = useState(false),
    [busy, setBusy] = useState(false)
  const left = me?.access.level === 'full' && me.access.daysLeft !== null ? `${me.access.daysLeft} ${t('days left')}` : undefined
  // Grouped by the job being done, most used first.
  const money = can('view_reports') && can('see_profit') && on('reports')
  const groups: [string, Item[]][] = [
    [
      'Business',
      [
        ['/analysis', 'monitoring', 'Analysis', money],
        ['/pnl', 'finance', 'Profit & loss', money],
        ['/books', 'menu_book', 'Accounts and GST', money],
        ['/assistant/business', 'lightbulb', 'Business assistant', money],
      ],
    ],
    [
      'Sales',
      [
        ['/bills', 'receipt_long', 'Bills history', true],
        ['/reports', 'bar_chart', 'Reports', can('view_reports') && on('reports')],
        ['/offers', 'sell', 'Offers & coupons', can('manage_offers') && on('offers')],
      ],
    ],
    [
      'Buying and spending',
      [
        ['/purchases', 'local_shipping', 'Purchases & suppliers', can('manage_purchases') && on('purchases')],
        ['/expenses', 'payments', 'Expenses', can('manage_expenses') && on('expenses')],
      ],
    ],
    [
      'Staff',
      [
        ['/attendance', 'event_available', 'Attendance', can('manage_employees') && on('employees')],
        ['/employees', 'badge', 'Employees & salary', can('manage_employees') && on('employees')],
        ['/team', 'admin_panel_settings', 'Team & permissions', me?.role === 'owner'],
        ['/history', 'history', 'Edit history', me?.role === 'owner'],
      ],
    ],
    [
      'Shop setup',
      [
        ['/settings', 'storefront', 'Shop settings & GST', can('manage_settings')],
        ['/branches', 'store', 'Branches', true],
        ['/printer', 'print', 'Bluetooth printer', true],
        ['/automation', 'schedule', 'Automation & alerts', can('manage_settings')],
        ['/export', 'download', 'Export to CSV', can('export_data')],
        ['/backups', 'cloud_download', 'Backup', can('export_data') && on('backups')],
      ],
    ],
  ]
  const line = ([to, ic, l, , note]: Item) => (
    <button key={to} onClick={() => nav(to)} className={`${LINE} active:bg-slate-50`}>
      <Tile n={ic} />
      <span className="flex-1">{t(l)}</span>
      {note && <span className="text-sm text-slate-500">{note}</span>}
      <Icon n="chevron_right" className="-mr-1 text-[22px] text-slate-400" />
    </button>
  )
  return (
    <Page hero title={t('More')}>
      <Card className="mb-6 py-0">
        <Row
          face={<Face name={me?.user.name} />}
          onClick={() => nav('/account')}
          left={me?.user.name}
          sub={me?.user.email}
          right={
            <span className="flex items-center text-sm capitalize text-slate-500">
              {t(me?.role ?? '')}
              <Icon n="chevron_right" className="-mr-1 text-[22px] text-slate-400" />
            </span>
          }
        />
      </Card>
      {groups.map(([g, items]) => {
        const l = items.filter(i => i[3])
        return (
          l.length > 0 && (
            <Section key={g} title={g}>
              <Card className="py-0">
                {l.map(line)}
                {g === 'Shop setup' && <SampleData row className={`${LINE} active:bg-slate-50`} onDone={() => nav('/')} />}
              </Card>
            </Section>
          )
        )
      })}
      <Section title="App and account">
        <Card className="py-0">
          {me?.role === 'owner' && line(['/subscription', 'workspace_premium', 'Subscription', true, left])}
          <div className={LINE}>
            <Tile n="translate" />
            <span className="flex-1">{t('Language')}</span>
            <div className="flex rounded-lg border border-slate-300">
              {(['en', 'hi'] as const).map(l => (
                <button
                  key={l}
                  onClick={() => {
                    setLang(l)
                    put('/me', { language: l }).catch(() => {})
                  }}
                  aria-pressed={lang === l}
                  className={`h-10 rounded-[7px] px-3 text-[15px] font-medium ${lang === l ? 'bg-brand text-white' : 'text-slate-600'}`}
                >
                  {l === 'en' ? 'English' : 'हिन्दी'}
                </button>
              ))}
            </div>
          </div>
          {line(['/help', 'help', 'Help & support', true])}
          {isDemo() && (
            <button onClick={() => setWipe(true)} className={LINE}>
              <Tile n="restart_alt" />
              {t('Erase demo data')}
            </button>
          )}
          {isNative && (
            <button
              disabled={busy}
              onClick={async () => {
                setBusy(true)
                try {
                  const u = await checkUpdate()
                  if (u) window.dispatchEvent(new CustomEvent('inf:update', { detail: u }))
                  else toast(t('You have the latest version'))
                } catch (e) {
                  toast(e instanceof Error ? e.message : errMsg(e), true)
                } finally {
                  setBusy(false)
                }
              }}
              className={`${LINE} disabled:opacity-50`}
            >
              <Tile n="system_update" />
              <span className="flex-1">{t(busy ? 'Checking…' : 'Check for updates')}</span>
              <span className="text-sm text-slate-500">{BUILD.slice(0, 7)}</span>
            </button>
          )}
          <button onClick={() => setOut(true)} className={`${LINE} text-red-700`}>
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-red-50">
              <Icon n="logout" className="text-[22px]" />
            </span>
            {t('Sign out')}
          </button>
        </Card>
      </Section>
      <p className="text-center text-[13px] text-slate-500">INFINCODE. Technology. Innovation. Growth.</p>
      <Confirm
        open={out}
        title="Sign out?"
        text="You will need your email and password to sign in again."
        ok="Sign out"
        onClose={() => setOut(false)}
        onOk={async () => {
          await signOut()
          nav('/login', { replace: true })
        }}
      />
      <Confirm
        open={wipe}
        title="Erase demo data?"
        text="Products, bills and customers you added in the demo are removed from this phone."
        ok="Erase"
        danger
        onClose={() => setWipe(false)}
        onOk={() => {
          resetDemo()
          setWipe(false)
          nav('/', { replace: true })
        }}
      />
    </Page>
  )
}
