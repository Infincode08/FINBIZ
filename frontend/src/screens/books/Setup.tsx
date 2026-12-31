// Opening the accounts for the first time.
import { useState } from 'react'
import { post, useApi } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import { today, toPaise } from '../../lib/money'
import { Btn, Card, Empty, Field, Sum, toast, useAction } from '../../ui'

const OPENING = [
  ['cash', 'Cash in hand'],
  ['bank', 'Money in the bank'],
  ['other', 'Other money (UPI wallet and so on)'],
  ['fixedAssets', 'Machines, furniture, vehicles'],
  ['loans', 'Loans still to repay'],
  ['gstCredit', 'GST credit carried forward'],
  ['gstDue', 'GST still to pay'],
] as const
export function Setup({ canEdit, done }: { canEdit: boolean; done: () => void }) {
  const { t } = useI18n()
  const a = useAction()
  const [month, setMonth] = useState(today().slice(0, 7)),
    [f, setF] = useState<Record<string, string>>({})
  const known = useApi(`/books/known?startsOn=${month}-01`)
  if (!canEdit) return <Empty icon="menu_book" text="The owner has to set up the accounts first." />
  const save = async () => {
    const body: Record<string, unknown> = { startsOn: `${month}-01` }
    for (const [k] of OPENING) {
      const v = toPaise(f[k] || '0')
      if (v === null) return toast(t('Enter a valid amount'), true)
      body[k] = v
    }
    if (await a.run(() => post('/books/open', body), t('Accounts are ready'))) done()
  }
  return (
    <>
      <Card className="mb-4">
        <p className="mb-3 text-[15px]">
          {t(
            'The app writes your accounts by itself from bills, purchases, expenses and payments. Tell it once what the shop had on the first day.',
          )}
        </p>
        <Field
          label="Start the accounts from"
          type="month"
          max={today().slice(0, 7)}
          value={month}
          onChange={e => e.target.value && setMonth(e.target.value)}
          hint="This date cannot be changed later."
        />
        {known.data && (
          <>
            <Sum l="Stock on that day (from your records)" v={known.data.stock} />
            <Sum l="Udhaar from customers" v={known.data.customers} />
            <Sum l="Owed to suppliers" v={known.data.suppliers} />
          </>
        )}
      </Card>
      <Card>
        {OPENING.map(([k, l]) => (
          <Field
            key={k}
            label={l}
            inputMode="decimal"
            placeholder="0"
            value={f[k] ?? ''}
            onChange={e => setF({ ...f, [k]: e.target.value })}
          />
        ))}
        <Btn busy={a.busy} className="w-full" onClick={save}>
          {t('Set up accounts')}
        </Btn>
      </Card>
    </>
  )
}
