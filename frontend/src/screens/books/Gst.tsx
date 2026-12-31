import { useApi } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import { rs } from '../../lib/money'
import { Card, Sum } from '../../ui'
import { useRange } from './range'
import { Sheets } from './Accountant'
import { Loading } from './shared'

export function Gst() {
  const { t } = useI18n()
  const { range, pick } = useRange('p')
  const d = useApi(`/books/gst?from=${range[0]}&to=${range[1]}`),
    x = d.data
  return (
    <>
      {pick}
      <Loading d={d} />
      {x && (
        <>
          {x.mode !== 'regular' && (
            <p className="mb-3 rounded-lg bg-amber-100 p-3 text-[15px] text-amber-950">
              {t(
                x.mode === 'composition'
                  ? 'Composition shops pay a fixed part of turnover and claim no input tax credit.'
                  : 'GST is off for this shop.',
              )}
            </p>
          )}
          <Card className="mb-6">
            <Sum l="GST on sales" v={x.output.cgst + x.output.sgst + x.output.igst} />
            <Sum l="Input tax credit (from purchases)" v={-(x.itc.cgst + x.itc.sgst + x.itc.igst)} />
            {x.brought.cgst + x.brought.sgst + x.brought.igst > 0 && (
              <Sum l="Credit from earlier months" v={-(x.brought.cgst + x.brought.sgst + x.brought.igst)} />
            )}
            <Sum l="GST to pay" v={x.mode === 'composition' ? x.composition : x.result.payTotal} bold rule />
            {x.result.carryTotal > 0 && <Sum l="Credit carried forward" v={x.result.carryTotal} />}
            {x.mode === 'composition' && (
              <p className="mt-2 text-[13px] text-slate-500">
                {t(
                  'An estimate: 1% of turnover ({a}), the rate for shops that trade or make goods. Restaurants pay 5%, and traders leave out tax-free goods.',
                  { a: rs(x.turnover) },
                )}
              </p>
            )}
            {x.giveBack > 0 && (
              <p className="mt-2 text-[13px] text-amber-900">
                {t(
                  'Goods damaged, stolen or taken for own use get no tax credit. About {a} has to be given back; it is not taken off above. Ask your CA for the exact figure.',
                  { a: rs(x.giveBack) },
                )}
              </p>
            )}
            <p className="mt-2 text-[13px] text-slate-500">
              {t('Counted month by month. GST on expenses and machines is not in the credit; your CA adds it.')}
            </p>
          </Card>
          <Sheets tables={x.tables} />
        </>
      )}
    </>
  )
}
