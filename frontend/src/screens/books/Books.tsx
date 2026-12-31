// Accounts: profit and loss, balance sheet, and the accountant’s screens.
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useApi } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import { daysAgo, today } from '../../lib/money'
import { Card, Chip, ChipRow, Failed, Field, Icon, Page, Section, Spinner, Sum, Tabs } from '../../ui'
import { Accountant } from './Accountant'
import { yearStart } from '../Export'
import { Setup } from './Setup'

type Line = { key: string; label: string; amount: number; accounts?: string[]; total?: boolean; info?: boolean }

export default function Books() {
  const { t } = useI18n()
  const [sp, setSp] = useSearchParams()
  const tab = sp.get('tab') ?? 'balance',
    d = useApi('/books')
  const b = d.data
  return (
    <Page
      title={t('Accounts')}
      back="/more"
      tools={
        b?.open ? (
          <Tabs
            value={tab}
            onChange={v => setSp({ tab: v }, { replace: true })}
            items={[
              ['balance', 'Balance sheet'],
              ['records', 'Records'],
              ['ca', 'GST & CA'],
            ]}
          />
        ) : undefined
      }
    >
      {d.loading && !b && <Spinner />}
      {d.error && <Failed e={d.error} retry={d.reload} />}
      {b && !b.open && <Setup canEdit={b.canEdit} done={d.reload} />}
      {b?.catchingUp && (
        <p className="mb-3 rounded-lg bg-amber-100 p-3 text-[15px] text-amber-950">
          {t('The accounts are still being written from your older records. Open this screen again in a moment.')}
        </p>
      )}
      {b?.open && (tab === 'balance' ? <Balance /> : <Accountant tab={tab} books={b} />)}
    </Page>
  )
}

function Balance() {
  const { t } = useI18n()
  const [on, setOn] = useState(today())
  const d = useApi(`/books/balance-sheet?on=${on}`),
    x = d.data
  const block = (title: string, rows: Line[], total: number) => (
    <Section title={title}>
      <Card>
        {rows.map(r =>
          r.accounts ? (
            <Link key={r.key} to={`/books?tab=records&account=${r.accounts[0]}&from=${yearStart(on)}&to=${on}`} className="block">
              <Sum l={r.label} v={r.amount} />
            </Link>
          ) : (
            <Sum key={r.key} l={r.label} v={r.amount} />
          ),
        )}
        <Sum l="Total" v={total} bold rule />
      </Card>
    </Section>
  )
  return (
    <>
      <Card className="mb-4">
        <div className="-mb-4">
          <Field label="As on" type="date" value={on} max={today()} onChange={e => e.target.value && setOn(e.target.value)} />
        </div>
      </Card>
      <ChipRow className="mb-3">
        <Chip on={on === today()} onClick={() => setOn(today())}>
          {t('Today')}
        </Chip>
        <Chip onClick={() => setOn(daysAgo(Number(today().slice(8))))}>{t('End of last month')}</Chip>
      </ChipRow>
      {d.loading && !x && <Spinner />}
      {d.error && <Failed e={d.error} retry={d.reload} />}
      {x && (
        <>
          {block('What the shop has', x.assets, x.totalAssets)}
          {block('What the shop owes', x.owed, x.totalOwed)}
          {block("Owner's share", x.equity, x.totalEquity)}
          <p
            className={`mb-3 flex items-center gap-2 rounded-lg p-3 text-[15px] font-medium ${x.equal ? 'bg-green-100 text-green-900' : 'bg-red-100 text-red-900'}`}
          >
            <Icon n={x.equal ? 'check_circle' : 'error'} />
            {t(
              x.equal
                ? 'Balanced: what you have equals what you owe plus your share.'
                : 'The balance sheet does not balance. Please tell your CA.',
            )}
          </p>
          {!!(x.checks.stock || x.checks.customers || x.checks.suppliers) && (
            <Card className="mb-4">
              <p className="mb-1 text-[15px] font-medium text-amber-900">{t('Differences from your stock and udhaar records')}</p>
              {(
                [
                  ['Stock', x.checks.stock],
                  ['Udhaar from customers', x.checks.customers],
                  ['Owed to suppliers', x.checks.suppliers],
                ] as const
              )
                .filter(c => c[1])
                .map(([l, v]) => (
                  <Sum key={l} l={l} v={typeof v === 'number' ? v : String(JSON.stringify(v))} />
                ))}
            </Card>
          )}
        </>
      )}
    </>
  )
}
