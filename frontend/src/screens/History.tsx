import { useState } from 'react'
import { useApi } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { dmy, hm, rs } from '../lib/money'
import { Btn, Card, Empty, Failed, Page, Spinner } from '../ui'

const WHAT: Record<string, string> = {
  'expense.update': 'Expense changed',
  'expense.delete': 'Expense deleted',
  'salary.delete': 'Salary payment cancelled',
  'item.update': 'Product changed',
  'bill.cancel': 'Bill cancelled',
  'bill.return': 'Goods returned on a bill',
  'purchase.return': 'Goods returned to supplier',
  'supplier_payment.delete': 'Supplier payment deleted',
  'attendance.change': 'Attendance changed',
  'books.open': 'Accounts set up',
  'books.close': 'Year closed',
  'books.reopen': 'Year reopened',
  'adjustment.create': 'Accounts entry added',
  'adjustment.cancel': 'Accounts entry cancelled',
}
const MONEY = /(amount|price|cost|total|salary|paise|refund|profit|^mrp|^cash|^bank|^other$|^loans|^gst(Credit|Due)$|^fixedAssets)/i
const show = (k: string, v: unknown) =>
  v === null || v === undefined || v === ''
    ? '–'
    : typeof v === 'number' && MONEY.test(k)
      ? rs(v)
      : typeof v === 'object'
        ? JSON.stringify(v)
        : String(v)
/** "price_paise" → "price" */
const word = (k: string) =>
  k
    .replace(/_paise$|Paise$/, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/_/g, ' ')
    .toLowerCase()
function details(meta: Record<string, any> | null, t: (s: string) => string): string[] {
  if (!meta) return []
  const { from, to, ...rest } = meta
  if (from && to && typeof from === 'object')
    return [
      ...(rest.name ? [String(rest.name)] : []),
      ...Object.keys(to)
        .filter(k => String(from[k]) !== String(to[k]) && k !== 'categoryId')
        .map(k => `${t(word(k))}: ${show(k, from[k])} → ${show(k, to[k])}`),
    ]
  return Object.entries(meta)
    .filter(([k, v]) => !/id$/i.test(k) && typeof v !== 'object')
    .map(([k, v]) => `${t(word(k))}: ${show(k, v)}`)
}

export default function History() {
  const { t } = useI18n()
  const { me } = useAuth()
  const [pages, setPages] = useState<number[]>([])
  const before = pages.at(-1)
  const d = useApi(me?.role === 'owner' ? `/history${before ? `?before=${before}` : ''}` : null)
  if (me?.role !== 'owner')
    return (
      <Page title={t('Edit history')} back="/more">
        <Empty icon="lock" text="Only the shop owner can see the edit history." />
      </Page>
    )
  return (
    <Page title={t('Edit history')} back="/more">
      {d.loading && !d.data && <Spinner />}
      {d.error && <Failed e={d.error} retry={d.reload} />}
      {d.data && (
        <>
          <Card className="py-0">
            {d.data.rows.length === 0 ? (
              <Empty icon="history" text="Nothing has been changed or deleted." />
            ) : (
              d.data.rows.map((r: any) => (
                <div key={r.id} className="border-b border-slate-200 py-3 last:border-0">
                  <p className="font-medium">{t(WHAT[r.action] ?? r.action)}</p>
                  <p className="text-[13px] text-slate-500">
                    {r.by ?? t('Someone')}, {dmy(r.created_at)} {hm(r.created_at)}
                  </p>
                  {details(r.meta, t).map((l, i) => (
                    <p key={i} className="break-words text-sm text-slate-600">
                      {l}
                    </p>
                  ))}
                </div>
              ))
            )}
          </Card>
          <div className="mt-3 flex justify-between">
            <Btn variant="ghost" disabled={!pages.length} onClick={() => setPages(pages.slice(0, -1))}>
              {t('Newer')}
            </Btn>
            <Btn variant="ghost" disabled={!d.data.more} onClick={() => setPages([...pages, d.data.rows.at(-1).id])}>
              {t('Older')}
            </Btn>
          </div>
        </>
      )}
    </Page>
  )
}
