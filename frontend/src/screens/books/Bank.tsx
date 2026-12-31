import { useState } from 'react'
import { post, useApi } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import { dmy, rs } from '../../lib/money'
import { Btn, Card, Empty, Row, Sheet, toast, useAction } from '../../ui'
import { Loading } from './shared'

export function Bank({ canEdit }: { canEdit: boolean }) {
  const { t } = useI18n()
  const d = useApi('/books/bank'),
    a = useAction(),
    x = d.data
  const [pick, setPick] = useState<any>(null),
    [chosen, setChosen] = useState<number[]>([])
  const upload = async (file?: File) => {
    if (!file) return
    const r = await a.run(async () => post('/books/bank/import', { text: await file.text() }))
    if (r) {
      toast(t('{n} new lines added', { n: (r as any).added }))
      d.reload()
    }
  }
  const match = async (matches: { lineId: number; entryIds: number[] }[]) => {
    if (await a.run(() => post('/books/bank/match', { matches }), t('Matched'))) {
      setPick(null)
      d.reload()
    }
  }
  const suggested = x
    ? Object.entries(x.suggested as Record<string, number[]>).map(([id, entryIds]) => ({ lineId: Number(id), entryIds }))
    : []
  return (
    <>
      {canEdit && (
        <Card className="mb-4">
          <p className="mb-2 text-[15px]">
            {t('Download the statement from your bank as CSV and add it here. The app looks for the same amounts in your books.')}
          </p>
          <input
            type="file"
            accept=".csv,text/csv"
            aria-label={t('Bank statement (CSV)')}
            disabled={a.busy}
            onChange={e => {
              upload(e.target.files?.[0])
              e.target.value = ''
            }}
            className="block w-full text-[15px]"
          />
        </Card>
      )}
      <Loading d={d} />
      {x && (
        <>
          <p className="mb-2 text-[15px] text-slate-600">{t('{a} matched, {b} still open', { a: x.matched, b: x.open.length })}</p>
          {canEdit && suggested.length > 0 && (
            <Btn className="mb-3 w-full" busy={a.busy} onClick={() => match(suggested)}>
              {t('Match the {n} that agree', { n: suggested.length })}
            </Btn>
          )}
          <Card className="py-0">
            {x.open.length === 0 ? (
              <Empty icon="account_balance" text="No open bank lines." />
            ) : (
              x.open.map((l: any) => (
                <Row
                  key={l.id}
                  onClick={
                    canEdit
                      ? () => {
                          setPick(l)
                          setChosen(x.suggested[l.id] ?? [])
                        }
                      : undefined
                  }
                  left={l.description}
                  sub={`${dmy(l.day)}${x.suggested[l.id] ? `, ${t('match found')}` : ''}`}
                  right={<span className={`tnum font-semibold ${l.amount < 0 ? 'text-red-700' : 'text-green-800'}`}>{rs(l.amount)}</span>}
                />
              ))
            )}
          </Card>
        </>
      )}
      {pick && (
        <Sheet
          open
          title="Match this line"
          onClose={() => setPick(null)}
          foot={
            <div className="grid grid-cols-2 gap-3">
              <Btn
                variant="ghost"
                busy={a.busy}
                onClick={async () => {
                  if (await a.run(() => post(`/books/bank/${pick.id}`, { status: 'ignored' }))) {
                    setPick(null)
                    d.reload()
                  }
                }}
              >
                {t('Ignore line')}
              </Btn>
              <Btn
                busy={a.busy}
                disabled={x.book.filter((b: any) => chosen.includes(b.id)).reduce((s: number, b: any) => s + b.amount, 0) !== pick.amount}
                onClick={() => match([{ lineId: pick.id, entryIds: chosen }])}
              >
                {t('Match')}
              </Btn>
            </div>
          }
        >
          <p className="mb-2 font-medium">
            {pick.description}: <span className="tnum">{rs(pick.amount)}</span>
          </p>
          {x.book
            .filter((b: any) => Math.sign(b.amount) === Math.sign(pick.amount))
            .map((b: any) => (
              <label key={b.id} className="flex min-h-12 items-center gap-3 border-b border-slate-200">
                <input
                  type="checkbox"
                  checked={chosen.includes(b.id)}
                  onChange={e => setChosen(e.target.checked ? [...chosen, b.id] : chosen.filter(i => i !== b.id))}
                  className="rounded border-slate-300 text-brand"
                />
                <span className="min-w-0 flex-1 truncate text-sm">
                  {dmy(b.day)} {b.narration}
                </span>
                <span className="tnum">{rs(b.amount)}</span>
              </label>
            ))}
        </Sheet>
      )}
    </>
  )
}
