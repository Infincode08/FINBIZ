import { useState } from 'react'
import { post, useApi } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import { rs } from '../../lib/money'
import { Btn, Card, Icon, Pill, Row, Sheet, Sum, useAction } from '../../ui'
import { Loading } from './shared'

export function Years({ canEdit }: { canEdit: boolean }) {
  const { t } = useI18n()
  const d = useApi('/books/years'),
    a = useAction(),
    [open, setOpen] = useState<any>(null),
    list = useApi(open && !open.closed ? `/books/years/${open.to}/checklist` : null)
  const act = async (path: string) => {
    if (await a.run(() => post(path, { to: open.to }), t('Saved'))) {
      setOpen(null)
      d.reload()
    }
  }
  return (
    <>
      <p className="mb-3 text-[15px] text-slate-600">
        {t('Closing a year locks it: nothing dated in it can be added, changed or cancelled.')}
      </p>
      <Loading d={d} />
      {d.data && (
        <Card className="py-0">
          {d.data.years.map((y: any) => (
            <Row
              key={y.to}
              onClick={() => setOpen(y)}
              left={y.name}
              sub={y.closed ? `${t('Profit')} ${rs(y.summary?.profit)}` : t(y.over ? 'Ready to check' : 'Running')}
              right={y.closed ? <Pill tone="green">{t('Closed')}</Pill> : <Icon n="chevron_right" className="text-slate-400" />}
            />
          ))}
        </Card>
      )}
      {open && (
        <Sheet open title={open.name} onClose={() => setOpen(null)}>
          {open.closed ? (
            <>
              <Sum l="Revenue" v={open.summary?.revenue ?? 0} />
              <Sum l="Profit" v={open.summary?.profit ?? 0} bold />
              {canEdit && (
                <Btn variant="ghost" busy={a.busy} className="mt-3 w-full !text-red-700" onClick={() => act('/books/reopen')}>
                  {t('Reopen this year')}
                </Btn>
              )}
            </>
          ) : (
            <>
              <Loading d={list} />
              {list.data?.checks.map((c: any) => (
                <div key={c.label} className="flex items-center gap-3 border-b border-slate-200 py-2">
                  <Icon
                    n={c.ok ? 'check_circle' : c.must ? 'cancel' : 'warning'}
                    className={c.ok ? 'text-green-700' : c.must ? 'text-red-700' : 'text-amber-700'}
                  />
                  <span className="text-[15px]">
                    {t(c.label)}
                    {!c.ok && c.count ? ` (${c.count})` : ''}
                  </span>
                </div>
              ))}
              {canEdit && list.data && (
                <Btn
                  busy={a.busy}
                  className="mt-3 w-full"
                  disabled={list.data.checks.some((c: any) => c.must && !c.ok)}
                  onClick={() => act('/books/close')}
                >
                  {t('Close the year')}
                </Btn>
              )}
            </>
          )}
        </Sheet>
      )}
    </>
  )
}
