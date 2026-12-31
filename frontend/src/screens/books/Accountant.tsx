// Accounts → Accountant: one door to the screens below.
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { download, get } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import { dmy } from '../../lib/money'
import { saveFile } from '../../lib/native'
import { tablesPdf } from '../../lib/tablesPdf'
import { Btn, Card, Chip, ChipRow, errMsg, Icon, Section, toast } from '../../ui'
import { useRange } from './range'
import { Adjustments } from './Adjustments'
import { Bank } from './Bank'
import { Budgets, Unusual } from './Budgets'
import { Gst } from './Gst'
import { Journal, Ledger, Trial } from './Journal'
import { type Books } from './shared'
import { Years } from './Years'

export function Accountant({ tab, books }: { tab: string; books: Books }) {
  const [sp] = useSearchParams()
  const { t } = useI18n()
  const [sub, setSub] = useState(sp.get('account') ? 'ledger' : '')
  const items =
    tab === 'records'
      ? [
          ['journal', 'Journal'],
          ['ledger', 'Ledger'],
          ['trial', 'Trial balance'],
          ['adjust', 'Adjustments'],
        ]
      : [
          ['gst', 'GST'],
          ['pack', 'CA pack'],
          ['bank', 'Bank matching'],
          ['budgets', 'Budgets'],
          ['unusual', 'Unusual'],
          ['years', 'Year closing'],
        ]
  const at = items.some(i => i[0] === sub) ? sub : items[0][0]
  return (
    <>
      <ChipRow className="mb-4">
        {items.map(([k, l]) => (
          <Chip key={k} on={at === k} onClick={() => setSub(k)}>
            {t(l)}
          </Chip>
        ))}
      </ChipRow>
      {at === 'journal' ? (
        <Journal />
      ) : at === 'ledger' ? (
        <Ledger books={books} />
      ) : at === 'trial' ? (
        <Trial />
      ) : at === 'adjust' ? (
        <Adjustments books={books} />
      ) : at === 'gst' ? (
        <Gst />
      ) : at === 'pack' ? (
        <Pack />
      ) : at === 'bank' ? (
        <Bank canEdit={books.canEdit} />
      ) : at === 'budgets' ? (
        <Budgets canEdit={books.canEdit} />
      ) : at === 'unusual' ? (
        <Unusual />
      ) : (
        <Years canEdit={books.canEdit} />
      )}
    </>
  )
}

export const Sheets = ({ tables }: { tables: any[] }) => {
  const { t } = useI18n()
  return (
    <>
      {tables.map(tb => (
        <Section key={tb.key} title={tb.title}>
          <Card className="!px-0 !py-0">
            <div className="overflow-x-auto" data-noswipe>
              <table className="w-full text-[13px]">
                <thead className="bg-violet-100">
                  <tr>
                    {tb.head.map((h: string, i: number) => (
                      <th key={i} className={`px-2 py-2 ${i ? 'text-right' : 'text-left'}`}>
                        {t(h)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {tb.rows.length === 0 ? (
                    <tr>
                      <td className="px-2 py-3 text-slate-500" colSpan={tb.head.length}>
                        {t('Nothing in these dates.')}
                      </td>
                    </tr>
                  ) : (
                    tb.rows.slice(0, 100).map((r: any[], j: number) => (
                      <tr key={j} className="border-t border-slate-200">
                        {r.map((v, i) => (
                          <td key={i} className={`px-2 py-1.5 ${i ? 'tnum whitespace-nowrap text-right' : ''}`}>
                            {typeof v === 'string' ? t(v) : v}
                          </td>
                        ))}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </Section>
      ))}
    </>
  )
}

function Pack() {
  const { t } = useI18n()
  const { range, pick } = useRange('y'),
    [busy, setBusy] = useState('')
  const q = `from=${range[0]}&to=${range[1]}`,
    name = `ca-pack-${range[0]}-to-${range[1]}`
  const run = async (k: string, f: () => Promise<unknown>) => {
    setBusy(k)
    try {
      await f()
      toast(t('File ready'))
    } catch (e) {
      toast(errMsg(e), true)
    } finally {
      setBusy('')
    }
  }
  const pdf = async () => {
    const p = await get(`/books/ca-pack?${q}`)
    await saveFile(`${name}.pdf`, await tablesPdf(`${t('CA pack')}: ${dmy(range[0])} – ${dmy(range[1])}`, p.tables))
  }
  return (
    <>
      {pick}
      <Card>
        <p className="mb-3 text-[15px] text-slate-600">
          {t('Profit & loss, balance sheet, trial balance, journal, ledgers and GST summaries for your CA, in one file.')}
        </p>
        <div className="grid gap-2">
          {(
            [
              ['pdf', 'PDF', pdf],
              ['xlsx', 'Excel', () => download(`/books/ca-pack.xlsx?${q}`, `${name}.xlsx`)],
              ['csv', 'CSV', () => download(`/books/ca-pack.csv?${q}`, `${name}.csv`)],
            ] as const
          ).map(([k, l, f]) => (
            <Btn key={k} variant={k === 'pdf' ? 'primary' : 'ghost'} busy={busy === k} disabled={!!busy} onClick={() => run(k, f)}>
              <Icon n="download" />
              {l}
            </Btn>
          ))}
        </div>
      </Card>
    </>
  )
}
