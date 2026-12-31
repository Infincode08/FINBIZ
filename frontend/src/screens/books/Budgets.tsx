import { useState } from 'react'
import { Donut } from '../../charts'
import { put, useApi } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import { dmy, fromPaise, rs, toPaise } from '../../lib/money'
import { Btn, Card, Empty, Icon, toast, useAction } from '../../ui'
import { Loading } from './shared'

export function Budgets({ canEdit }: { canEdit: boolean }) {
  const { t } = useI18n()
  const d = useApi('/books/budgets'),
    a = useAction(),
    [f, setF] = useState<Record<string, string>>({})
  const rows: { name: string; limit: number; spent: number }[] = d.data?.rows ?? []
  const save = async () => {
    const budgets = Object.entries(f).map(([name, v]) => ({ name, limit: toPaise(v || '0') }))
    if (budgets.some(b => b.limit === null)) return toast(t('Enter a valid amount'), true)
    if (await a.run(() => put('/books/budgets', { budgets }), t('Saved'))) {
      setF({})
      d.reload()
    }
  }
  return (
    <>
      <Loading d={d} />
      {rows.some(r => r.spent > 0) && (
        <Card className="mb-4">
          <Donut data={rows.map(r => ({ name: r.name, value: r.spent }))} total="Spent this month" />
        </Card>
      )}
      {d.data && (
        <Card>
          {rows.map(r => {
            const over = r.limit > 0 && r.spent > r.limit
            return (
              <div key={r.name} className="border-b border-slate-200 py-2 last:border-0">
                <div className="flex items-center justify-between gap-3">
                  <span className="min-w-0 truncate font-medium">{r.name}</span>
                  {canEdit ? (
                    <input
                      inputMode="decimal"
                      aria-label={`${t('Monthly budget')}: ${r.name}`}
                      placeholder={t('No limit')}
                      value={f[r.name] ?? (r.limit ? fromPaise(r.limit) : '')}
                      onChange={e => setF({ ...f, [r.name]: e.target.value })}
                      className="h-10 w-28 rounded-lg border-slate-300 text-right"
                    />
                  ) : (
                    <span className="tnum">{r.limit ? rs(r.limit) : t('No limit')}</span>
                  )}
                </div>
                <p className={`text-sm ${over ? 'font-medium text-red-700' : 'text-slate-500'}`}>
                  {t('Spent')} {rs(r.spent)}
                  {over && `, ${t('over by')} ${rs(r.spent - r.limit)}`}
                </p>
                {r.limit > 0 && (
                  <div className="mt-1 h-2 rounded-full bg-slate-100">
                    <div
                      className={`h-2 rounded-full ${over ? 'bg-red-600' : 'bg-brand'}`}
                      style={{ width: `${Math.min(100, (r.spent * 100) / r.limit)}%` }}
                    />
                  </div>
                )}
              </div>
            )
          })}
          {canEdit && (
            <Btn busy={a.busy} disabled={!Object.keys(f).length} className="mt-3 w-full" onClick={save}>
              {t('Save budgets')}
            </Btn>
          )}
        </Card>
      )}
    </>
  )
}

export function Unusual() {
  const { t } = useI18n()
  const d = useApi('/books/unusual')
  const words = (r: any) =>
    r.kind === 'head_up'
      ? t('This month {a}, usually about {b}', { a: rs(r.amount), b: rs(r.usual) })
      : r.kind === 'twice'
        ? t('{a} entered twice within a few days. Check that it was paid twice.', { a: rs(r.amount) })
        : r.kind === 'dearer'
          ? t('Bought at {a} each, earlier {b}', { a: rs(r.amount), b: rs(r.usual) })
          : t('Sold {a} below cost in the last 30 days', { a: rs(r.amount) })
  return (
    <>
      <Loading d={d} />
      {d.data && (
        <Card className="py-0">
          {!d.data.rows.length ? (
            <Empty icon="task_alt" text="Nothing unusual found." />
          ) : (
            d.data.rows.map((r: any, i: number) => (
              <div key={i} className="flex gap-3 border-b border-slate-200 py-3 last:border-0">
                <Icon n="warning" className="text-amber-700" />
                <div className="min-w-0">
                  <p className="font-medium">{r.name}</p>
                  <p className="text-sm text-slate-600">
                    {words(r)}
                    {r.day ? ` (${dmy(r.day)})` : ''}
                  </p>
                </div>
              </div>
            ))
          )}
        </Card>
      )}
    </>
  )
}
