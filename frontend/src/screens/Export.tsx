import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { SECTIONS } from '../../../backend/src/exports'
import { download } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { daysAgo, today } from '../lib/money'
import { Btn, Card, Chip, ChipRow, Empty, errMsg, Field, Icon, Page, Section, toast } from '../ui'

const MODULE: Record<string, string> = {
  billing: 'Bills',
  inventory: 'Stock',
  customers: 'Customers',
  purchases: 'Purchases & suppliers',
  expenses: 'Expenses',
  employees: 'Employees',
  offers: 'Offers & coupons',
}
/** Financial year: April to March. */
export const yearStart = (d = today()) => `${Number(d.slice(0, 4)) - (d.slice(5, 7) < '04' ? 1 : 0)}-04-01`

export default function Export() {
  const { t } = useI18n()
  const { can, on } = useAuth()
  const [sp] = useSearchParams(),
    only = sp.get('m')
  const [from, setFrom] = useState(sp.get('from') ?? today().slice(0, 8) + '01'),
    [to, setTo] = useState(sp.get('to') ?? today()),
    [busy, setBusy] = useState('')
  const list = SECTIONS.filter(s => on(s.module) && (!s.perm || can(s.perm)) && (!only || s.module === only || s.key === only))
  const get = async (file: string) => {
    setBusy(file)
    try {
      await download(`/export/${file}.csv?from=${from}&to=${to}`, `${file}-${from}-to-${to}.csv`)
      toast(t('File ready'))
    } catch (e) {
      toast(errMsg(e), true)
    } finally {
      setBusy('')
    }
  }
  const excel = async () => {
    setBusy('xlsx')
    try {
      await download(`/export/all.xlsx?from=${from}&to=${to}`, `all-${from}-to-${to}.xlsx`)
      toast(t('File ready'))
    } catch (e) {
      toast(errMsg(e), true)
    } finally {
      setBusy('')
    }
  }
  if (!can('export_data'))
    return (
      <Page title={t('Export')} back="/more">
        <Empty icon="lock" text="Only the owner and people the owner allows can export data." />
      </Page>
    )
  const ranges = [
    ['Today', today()],
    ['This month', today().slice(0, 8) + '01'],
    ['Last 90 days', daysAgo(89)],
    ['This financial year', yearStart()],
    ['All time', '2020-01-01'],
  ] as const
  return (
    <Page title={t('Export')} back="/more" nav={false}>
      <Card className="mb-6">
        <ChipRow className="mb-3">
          {ranges.map(([l, f]) => (
            <Chip
              key={l}
              on={from === f && to === today()}
              onClick={() => {
                setFrom(f)
                setTo(today())
              }}
            >
              {t(l)}
            </Chip>
          ))}
        </ChipRow>
        <div className="-mb-4 grid grid-cols-2 gap-3">
          <Field label="From" type="date" value={from} max={to} onChange={e => e.target.value && setFrom(e.target.value)} />
          <Field label="To" type="date" value={to} min={from} onChange={e => e.target.value && setTo(e.target.value)} />
        </div>
      </Card>
      {!only && (
        <Section title="Everything in one file">
          <Card>
            <p className="mb-3 text-[15px] text-slate-600">
              {t('One CSV with every module below, each under its own heading. It opens in Excel and Google Sheets.')}
            </p>
            <Btn className="w-full" busy={busy === 'all'} disabled={!!busy} onClick={() => get('all')}>
              <Icon n="download" />
              {t('Download all modules')}
            </Btn>
            <Btn variant="ghost" className="mt-2 w-full" busy={busy === 'xlsx'} disabled={!!busy} onClick={excel}>
              <Icon n="table_view" />
              {t('Download all as Excel (one sheet each)')}
            </Btn>
          </Card>
        </Section>
      )}
      {[...new Set(list.map(s => s.module))].map(m => (
        <Section key={m} title={MODULE[m]}>
          <Card className="py-0">
            {list
              .filter(s => s.module === m)
              .map(s => (
                <button
                  key={s.key}
                  disabled={!!busy}
                  onClick={() => get(s.key)}
                  className="flex min-h-14 w-full items-center gap-3 border-b border-slate-200 text-left last:border-0 active:bg-slate-50 disabled:opacity-60"
                >
                  <span className="flex-1">{t(s.title)}</span>
                  <Icon
                    n={busy === s.key ? 'progress_activity' : 'download'}
                    className={`text-brand ${busy === s.key ? 'animate-spin' : ''}`}
                  />
                </button>
              ))}
          </Card>
        </Section>
      ))}
      <p className="text-sm text-slate-600">
        {t('Products, customers, suppliers, employees and offers are listed as they are now. The other files hold only the dates above.')}
      </p>
    </Page>
  )
}
