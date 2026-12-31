import { useState } from 'react'
import { isDemo } from '../demo'
import { del, post, useApi } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { Btn, Confirm, errMsg, Icon, Tile, toast } from '../ui'

const OWN: Record<string, string> = {
  bills: 'Bills',
  purchases: 'Purchases',
  expenses: 'Expenses',
  items: 'Products',
  customers: 'Customers',
  employees: 'Employees',
}

/** Fills this shop with sample records so every feature can be tried, or takes them out again. Only the owner sees it. */
export default function SampleData({ row, className, onDone }: { row?: boolean; className?: string; onDone: () => void }) {
  const { t } = useI18n(),
    { me, refresh, readOnly } = useAuth()
  const [open, setOpen] = useState(false)
  const on = !!me?.shop.sample,
    state = useApi(open && on ? '/sample' : null)
  if (me?.role !== 'owner' || readOnly || isDemo()) return null
  const own = Object.entries((state.data?.own ?? {}) as Record<string, number>)
  const go = async () => {
    try {
      await (on ? del(`/sample${own.length ? '?own=yes' : ''}`) : post('/sample'))
      await refresh()
      setOpen(false)
      toast(t(on ? 'Sample data removed' : 'Sample data added'))
      onDone()
    } catch (e) {
      toast(errMsg(e), true)
      if (on) state.reload() // someone may have added a record while this was open
    }
  }
  const label = t(on ? 'Remove sample data' : 'Add sample data')
  return (
    <>
      {row ? (
        <button onClick={() => setOpen(true)} className={className}>
          <Tile n="science" />
          <span className="flex-1">{label}</span>
          <Icon n="chevron_right" className="-mr-1 text-[22px] text-slate-400" />
        </button>
      ) : (
        <Btn variant="ghost" className={className} onClick={() => setOpen(true)}>
          {label}
        </Btn>
      )}
      <Confirm
        open={open}
        title={on ? 'Remove sample data?' : 'Add sample data?'}
        text={
          on
            ? 'The shop goes back to how it was just before the sample data was added.'
            : 'For testing. Your shop gets about four months of made-up products, bills, purchases, staff and accounts, all marked as sample. Your own records stay, and you can take the sample data out again in More.'
        }
        ok={on ? 'Remove' : 'Add'}
        danger={on}
        onClose={() => setOpen(false)}
        onOk={go}
      >
        {on ? (
          own.length > 0 && (
            <p className="mb-4 rounded-lg bg-red-50 p-3 text-[15px] text-red-800">
              {t('What you entered since then is removed too:')} <b>{own.map(([k, n]) => `${t(OWN[k])} ${n}`).join(', ')}</b>
            </p>
          )
        ) : (
          <p className="mb-4 text-sm text-slate-600">
            {t('The sample phone numbers are made up and may belong to someone. Do not call or message them.')}
            {!me.shop.gstin && ` ${t('A sample GST number is filled in, so GST can be tested.')}`}
          </p>
        )}
      </Confirm>
    </>
  )
}
