import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { change, indicators, netOf, type Pair } from '../../../backend/src/analysis'
import { Arrow, Donut, Meter, RankBars, Ring, Stat } from '../charts'
import { post, put, useApi } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { daysAgo, dmy, fromPaise, rs, toPaise, today } from '../lib/money'
import {
  Bars,
  Btn,
  Card,
  Chip,
  ChipRow,
  Empty,
  Failed,
  Field,
  Icon,
  Page,
  Row,
  Section,
  Sheet,
  Spinner,
  Tabs,
  TextBtn,
  toast,
  useAction,
} from '../ui'
import { yearStart } from './Export'

const PART_ICONS: Record<string, string> = {
  growth: 'trending_up',
  profit: 'savings',
  customers: 'group',
  cash: 'account_balance_wallet',
  udhaar: 'menu_book',
  stock: 'inventory_2',
  expenses: 'payments',
  team: 'event_available',
}
const pc = (v: number | null) => (v === null ? '–' : `${v}%`)

export default function Analysis() {
  const { t } = useI18n()
  const { can } = useAuth()
  const [sp, setSp] = useSearchParams()
  const tab = sp.get('tab') === 'products' ? 'products' : 'overall'
  if (!can('view_reports') || !can('see_profit'))
    return (
      <Page title={t('Analysis')} back="/more">
        <Empty icon="lock" text="Reports are only for the owner and people the owner allows." />
      </Page>
    )
  return (
    <Page
      title={t('Analysis')}
      back="/more"
      tools={
        <Tabs
          value={tab}
          onChange={v => setSp({ tab: v }, { replace: true })}
          items={[
            ['overall', 'Overall'],
            ['products', 'Products'],
          ]}
        />
      }
    >
      {tab === 'overall' ? <Overall /> : <Products />}
    </Page>
  )
}

function Overall() {
  const { t, lang } = useI18n()
  const { can } = useAuth()
  const d = useApi('/analysis/overall'),
    a = useApi(`/advice?lang=${lang}`)
  const [key, setKey] = useState<Pair['key']>('month'),
    [metric, setMetric] = useState<'sales' | 'net' | 'expenses'>('sales'),
    [hand, setHand] = useState(false)
  if (d.loading && !d.data) return <Spinner />
  if (d.error) return <Failed e={d.error} retry={d.reload} />
  const x = d.data,
    pair: Pair = x.pairs.find((p: Pair) => p.key === key),
    { now, then } = indicators(pair),
    h = a.data?.health
  const card = (
    icon: string,
    label: string,
    value: string | null,
    n: number | null,
    o: number | null,
    goodDown?: boolean,
    asPoints?: boolean,
  ) => {
    const c = n === null || o === null ? null : asPoints ? Math.round((n - o) * 10) / 10 : change(n, o)
    return (
      <Stat icon={icon} label={label} value={value ?? '–'}>
        <div className="mt-1 flex items-center gap-1.5">
          {c === null ? (
            <span className="text-[13px] text-slate-500">{t('Nothing to compare')}</span>
          ) : (
            <>
              <Arrow now={n!} then={o!} goodDown={goodDown} />
              <span className="tnum text-[13px] font-medium">
                {c > 0 ? '+' : ''}
                {c}
                {asPoints ? ` ${t('points')}` : '%'}
              </span>
            </>
          )}
        </div>
      </Stat>
    )
  }
  const versus =
    key === 'day'
      ? 'Compared with yesterday up to this time'
      : key === 'month'
        ? 'Compared with the same days of last month'
        : 'Compared with the same days of last year'
  return (
    <>
      {h && (
        <Section title="Business health">
          <Card>
            <Ring score={h.score} label="Business health" />
            <p className="mt-2 text-center text-[13px] text-slate-500">
              {t('Worked out from your own records. A part without enough records is left out.')}
            </p>
          </Card>
          <div className="mt-3 grid grid-cols-2 gap-3">
            {h.parts.map((p: any) => (
              <Card key={p.key} className="!px-3 py-3">
                <div className="flex items-center gap-2">
                  <Icon n={PART_ICONS[p.key]} className="text-[20px] text-brand" />
                  <span className="min-w-0 text-sm font-medium leading-tight">{t(p.label)}</span>
                </div>
                <div className="mt-2">
                  <Meter value={p.score ?? 0} tone={p.score >= 70 ? 'bg-green-700' : p.score >= 40 ? 'bg-brand' : 'bg-red-600'} />
                </div>
                <p className="tnum mt-1 text-sm font-semibold">{p.score === null ? '–' : `${p.score}%`}</p>
                <p className="text-[12px] leading-snug text-slate-500">{p.why}</p>
              </Card>
            ))}
          </div>
          <Link
            to="/assistant/business"
            className="mt-3 flex min-h-14 items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 active:bg-slate-50"
          >
            <Icon n="lightbulb" className="text-brand" />
            <span className="flex-1 font-medium">{t('What should I do next?')}</span>
            <Icon n="chevron_right" className="text-slate-400" />
          </Link>
        </Section>
      )}

      <Section title="Compare">
        <ChipRow className="mb-2">
          {(
            [
              ['day', 'Today'],
              ['month', 'This month'],
              ['year', 'This financial year'],
            ] as const
          ).map(([k, l]) => (
            <Chip key={k} on={key === k} onClick={() => setKey(k)}>
              {t(l)}
            </Chip>
          ))}
        </ChipRow>
        <p className="mb-2 text-[13px] text-slate-500">
          {t(versus)}
          {(pair.then.byHand || pair.now.byHand) &&
            `. ${t('Includes figures typed in by you.')} ${t('Bills and profit of those months are not known.')}`}
        </p>
        <div className="grid grid-cols-2 gap-3">
          {card('sell', 'Sales', rs(now.sales), now.sales, then.sales)}
          {card('receipt_long', 'Bills', now.bills === null ? null : String(now.bills), now.bills, then.bills)}
          {card('shopping_bag', 'Average bill', now.average === null ? null : rs(now.average), now.average, then.average)}
          {card('percent', 'Gross margin', pc(now.margin), now.margin, then.margin, false, true)}
          {card('payments', 'Expenses as part of sales', pc(now.expenseShare), now.expenseShare, then.expenseShare, true, true)}
          {card('savings', 'Net profit', now.net === null ? null : rs(now.net), now.net, then.net)}
          {card(
            'menu_book',
            'Udhaar pending',
            rs(x.udhaar.now),
            key === 'month' ? x.udhaar.now : null,
            key === 'month' ? x.udhaar.start : null,
            true,
          )}
          {card(
            'inventory_2',
            'Stock value',
            rs(x.stock.now),
            key === 'month' && x.stock.start !== null ? x.stock.now : null,
            key === 'month' ? x.stock.start : null,
            true,
          )}
        </div>
        <p className="mt-2 text-[13px] text-slate-500">
          {t('Sales include GST; margin and profit are counted without it.')}{' '}
          {t('Depreciation and other entries made in Accounts are counted only in Profit & loss.')}
        </p>
      </Section>

      <Section title="Month by month">
        <Card>
          <ChipRow className="mb-3">
            {(
              [
                ['sales', 'Sales'],
                ['net', 'Net profit'],
                ['expenses', 'Expenses'],
              ] as const
            ).map(([k, l]) => (
              <Chip key={k} on={metric === k} onClick={() => setMetric(k)}>
                {t(l)}
              </Chip>
            ))}
          </ChipRow>
          <Bars
            key={metric}
            data={x.months
              .filter((m: any) => metric !== 'net' || !m.byHand)
              .map((m: any) => ({
                label: new Date(`${m.month}-01`).toLocaleDateString('en-IN', { month: 'short' }),
                name:
                  new Date(`${m.month}-01`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }) +
                  (m.byHand ? ` (${t('typed in')})` : ''),
                value: metric === 'net' ? (netOf(m) ?? 0) : m[metric],
              }))}
          />
          {metric === 'net' && (
            <p className="mt-2 text-[13px] text-slate-500">{t('A month with a loss shows as a flat bar; tap it to read the figure.')}</p>
          )}
        </Card>
      </Section>

      {x.branches.length > 0 && (
        <Section title="Branches this month">
          <Card>
            <RankBars
              data={x.branches.map((b: any) => ({
                key: b.id ?? 0,
                name: b.name,
                value: b.now.sales,
                right: rs(b.now.sales),
                sub: `${t('Profit after expenses')} ${rs(netOf(b.now)!)}${change(b.now.sales, b.then.sales) === null ? '' : `, ${change(b.now.sales, b.then.sales)! > 0 ? '+' : ''}${change(b.now.sales, b.then.sales)}% ${t('on last month')}`}`,
              }))}
            />
          </Card>
        </Section>
      )}

      {can('manage_settings') && (
        <Section title="Sales before this app">
          <Card>
            <p className="text-[15px] text-slate-600">
              {t('Type in the monthly sales and expenses from before you started, so there is something to compare with.')}
            </p>
            <TextBtn className="mt-2" onClick={() => setHand(true)}>
              {t('Enter figures')}
            </TextBtn>
          </Card>
        </Section>
      )}
      {hand && (
        <HistorySheet
          rows={x.hand}
          onClose={() => setHand(false)}
          done={() => {
            setHand(false)
            d.reload()
          }}
        />
      )}
    </>
  )
}

function HistorySheet({
  rows,
  onClose,
  done,
}: {
  rows: { month: string; sales: number; expenses: number }[]
  onClose: () => void
  done: () => void
}) {
  const { t } = useI18n()
  const a = useAction()
  const months = Array.from({ length: 24 }, (_, i) => {
    const d = new Date(`${today().slice(0, 7)}-01T00:00:00Z`)
    d.setUTCMonth(d.getUTCMonth() - i - 1)
    return d.toISOString().slice(0, 7)
  })
  const [f, setF] = useState<Record<string, [string, string]>>(() =>
    Object.fromEntries(
      months.map(m => {
        const r = rows.find(x => x.month === m)
        return [m, r ? [fromPaise(r.sales), fromPaise(r.expenses)] : ['', '']]
      }),
    ),
  )
  const save = async () => {
    const list = months.map(m => ({ month: m, sales: toPaise(f[m][0] || '0'), expenses: toPaise(f[m][1] || '0') }))
    if (list.some(l => l.sales === null || l.expenses === null)) return toast(t('Enter a valid amount'), true)
    const older = rows.filter(r => !months.includes(r.month))
    if (await a.run(() => put('/analysis/history', { months: [...older, ...list] }), t('Saved'))) done()
  }
  return (
    <Sheet
      open
      title="Sales before this app"
      onClose={onClose}
      foot={
        <Btn busy={a.busy} className="w-full" onClick={save}>
          {t('Save')}
        </Btn>
      }
    >
      <div className="mb-1 grid grid-cols-[5rem_1fr_1fr] gap-2 text-[13px] text-slate-500">
        <span>{t('Month')}</span>
        <span>{t('Sales')} (₹)</span>
        <span>{t('Expenses')} (₹)</span>
      </div>
      {months.map(m => (
        <div key={m} className="mb-2 grid grid-cols-[5rem_1fr_1fr] items-center gap-2">
          <span className="text-sm">{new Date(`${m}-01`).toLocaleDateString('en-IN', { month: 'short', year: '2-digit' })}</span>
          {[0, 1].map(i => (
            <input
              key={i}
              inputMode="decimal"
              aria-label={`${m} ${t(i ? 'Expenses' : 'Sales')}`}
              value={f[m][i]}
              onChange={e => {
                const v = [...f[m]] as [string, string]
                v[i] = e.target.value
                setF({ ...f, [m]: v })
              }}
              className="h-11 w-full rounded-lg border-slate-300"
            />
          ))}
        </div>
      ))}
    </Sheet>
  )
}

function Products() {
  const { t } = useI18n()
  const { can, readOnly } = useAuth()
  const [range, setRange] = useState('90'),
    [from, setFrom] = useState(daysAgo(89)),
    [to, setTo] = useState(today())
  const r =
    range === '30' ? [daysAgo(29), today()] : range === '90' ? [daysAgo(89), today()] : range === 'y' ? [yearStart(), today()] : [from, to]
  const d = useApi(`/analysis/products?from=${r[0]}&to=${r[1]}`),
    a = useAction()
  const [by, setBy] = useState<'bySales' | 'byQty' | 'byProfit'>('bySales'),
    [end, setEnd] = useState<'best' | 'worst'>('best'),
    [limits, setLimits] = useState<{ deadDays: string; slowDays: string } | null>(null),
    [made, setMade] = useState<number[]>([])
  const x = d.data
  const offer = (p: any) =>
    a.run(async () => {
      await post('/offers', {
        name: `${t('Clearance')}: ${p.name}`.slice(0, 80),
        type: 'pct',
        value: p.off,
        appliesTo: 'items',
        itemIds: [p.id],
        active: false,
      })
      setMade(m => [...m, p.id])
      return true
    }, t('Offer prepared. Switch it on in Offers to start it.'))
  const stuck = (title: string, l: any, note: string) =>
    l.count > 0 && (
      <Section title={title}>
        <Card className="py-0">
          <p className="border-b border-slate-200 py-3 text-[15px]">
            <b className="tnum">{rs(l.stuck)}</b> {t('is stuck in {n} products', { n: l.count })}. {t(note)}
          </p>
          {l.rows.slice(0, 30).map((p: any) => (
            <div key={p.id} className="border-b border-slate-200 py-3 last:border-0">
              <div className="flex justify-between gap-3">
                <span className="min-w-0 truncate font-medium">{p.name}</span>
                <span className="tnum shrink-0 font-semibold">{rs(p.stuck)}</span>
              </div>
              <p className="text-[13px] text-slate-500">
                {p.stock} {t('in stock')}, {p.lastSold ? `${t('last sold')} ${dmy(p.lastSold)}` : t('never sold')}
              </p>
              {p.off > 0 && can('manage_offers') && !readOnly ? (
                made.includes(p.id) ? (
                  <Link to="/offers" className="text-[15px] font-semibold text-green-800">
                    {t('Offer prepared, open Offers')}
                  </Link>
                ) : (
                  <TextBtn disabled={a.busy} className="!my-0" onClick={() => offer(p)}>
                    {t('Prepare {n}% off offer', { n: p.off })}
                  </TextBtn>
                )
              ) : !p.cost ? (
                <p className="text-[13px] text-amber-900">{t('Add a cost price to get a discount suggestion.')}</p>
              ) : null}
            </div>
          ))}
        </Card>
      </Section>
    )
  const rank = x?.[by][end] ?? []
  return (
    <>
      <ChipRow className="mb-3">
        {(
          [
            ['30', 'Last 30 days'],
            ['90', 'Last 90 days'],
            ['y', 'This financial year'],
            ['c', 'Custom'],
          ] as const
        ).map(([k, l]) => (
          <Chip key={k} on={range === k} onClick={() => setRange(k)}>
            {t(l)}
          </Chip>
        ))}
      </ChipRow>
      {range === 'c' && (
        <Card className="mb-6">
          <div className="-mb-4 grid grid-cols-2 gap-3">
            <Field label="From" type="date" value={from} max={to} onChange={e => e.target.value && setFrom(e.target.value)} />
            <Field label="To" type="date" value={to} max={today()} onChange={e => e.target.value && setTo(e.target.value)} />
          </div>
        </Card>
      )}
      {d.loading && !x && <Spinner />}
      {d.error && <Failed e={d.error} retry={d.reload} />}
      {x && (
        <>
          <div className="mb-6 grid grid-cols-2 gap-3">
            <Stat icon="sell" label="Sales (before GST)" value={rs(x.total.sales)} />
            <Stat icon="savings" label="Gross profit" value={rs(x.total.profit)} />
            <Stat icon="shopping_bag" label="Pieces sold" value={String(x.total.qty)} />
            <Stat icon="inventory_2" label="Products sold" value={String(x.total.products)} />
          </div>
          {!x.total.products && <Empty icon="bar_chart" text="No sales in these dates." />}
          {x.categories.length > 0 && (
            <Section title="Sales by category">
              <Card>
                <Donut data={x.categories.map((c: any) => ({ name: c.category, value: c.sales }))} total="Sales" />
              </Card>
            </Section>
          )}
          {x.categories.some((c: any) => c.profit > 0) && (
            <Section title="Profit by category">
              <Card>
                <Donut data={x.categories.map((c: any) => ({ name: c.category, value: c.profit }))} total="Profit" />
              </Card>
            </Section>
          )}
          {x.branches.length > 1 && (
            <Section title="Sales by branch">
              <Card>
                <RankBars
                  data={x.branches.map((b: any) => ({
                    key: b.name,
                    name: b.name,
                    value: b.sales,
                    right: rs(b.sales),
                    sub: `${b.qty} ${t('sold')}, ${t('Profit')} ${rs(b.profit)}`,
                  }))}
                />
              </Card>
            </Section>
          )}
          {x.total.products > 0 && (
            <Section title="Best and worst products">
              <Card>
                <ChipRow className="mb-2">
                  {(
                    [
                      ['bySales', 'By sales'],
                      ['byQty', 'By quantity'],
                      ['byProfit', 'By profit'],
                    ] as const
                  ).map(([k, l]) => (
                    <Chip key={k} on={by === k} onClick={() => setBy(k)}>
                      {t(l)}
                    </Chip>
                  ))}
                </ChipRow>
                <ChipRow className="mb-2">
                  <Chip on={end === 'best'} onClick={() => setEnd('best')}>
                    {t('Best')}
                  </Chip>
                  <Chip on={end === 'worst'} onClick={() => setEnd('worst')}>
                    {t('Worst')}
                  </Chip>
                </ChipRow>
                <RankBars
                  data={rank.map((p: any) => ({
                    key: p.id ?? p.name,
                    name: p.name,
                    value: by === 'bySales' ? p.sales : by === 'byQty' ? p.qty : p.profit,
                    right: by === 'byQty' ? String(p.qty) : rs(by === 'bySales' ? p.sales : p.profit),
                    sub: `${p.qty} ${t('sold')}${p.margin === null ? '' : `, ${p.margin}% ${t('margin')}`}`,
                  }))}
                />
              </Card>
            </Section>
          )}
          {(x.rising.length > 0 || x.falling.length > 0) && (
            <Section title="Demand: last 30 days against the 30 before">
              <Card className="py-0">
                {[...x.rising.slice(0, 10), ...x.falling.slice(0, 10)].map((p: any) => (
                  <Row
                    key={p.id}
                    face={<Arrow now={p.last30} then={p.before30} />}
                    left={p.name}
                    sub={t(p.trend === 'rising' ? 'Selling more' : 'Selling less')}
                    right={
                      <span className="tnum font-semibold">
                        {p.before30} → {p.last30}
                      </span>
                    }
                  />
                ))}
              </Card>
            </Section>
          )}
          {stuck('Not selling', x.dead, 'No sale for a long time.')}
          {stuck('Selling slowly', x.slow, 'This stock will take very long to sell.')}
          {x.noCost.count > 0 && (
            <Section title="Products without a cost price">
              <Card className="py-0">
                <p className="border-b border-slate-200 py-3 text-[15px] text-amber-900">
                  {t('{n} products have no cost price, so their profit looks higher than it is.', { n: x.noCost.count })}
                </p>
                {x.noCost.rows.slice(0, 20).map((p: any) => (
                  <Link
                    key={p.id}
                    to={`/stock/${p.id}`}
                    className="flex min-h-12 items-center justify-between gap-3 border-b border-slate-200 last:border-0"
                  >
                    <span className="min-w-0 truncate">{p.name}</span>
                    <span className="tnum text-sm text-slate-500">
                      {t('Sales')} {rs(p.sales)}
                    </span>
                  </Link>
                ))}
              </Card>
            </Section>
          )}
          <p className="mb-4 text-sm text-slate-500">
            {t('Not selling: no sale for {a} days. Slow: stock enough for more than {b} days.', {
              a: x.limits.deadDays,
              b: x.limits.slowDays,
            })}{' '}
            {can('manage_settings') && (
              <TextBtn onClick={() => setLimits({ deadDays: String(x.limits.deadDays), slowDays: String(x.limits.slowDays) })}>
                {t('Change')}
              </TextBtn>
            )}
          </p>
        </>
      )}
      {limits && (
        <Sheet open title="Change limits" onClose={() => setLimits(null)}>
          <Field
            label="Not selling after (days)"
            inputMode="numeric"
            value={limits.deadDays}
            onChange={e => setLimits({ ...limits, deadDays: e.target.value })}
            error={a.fields.deadDays}
          />
          <Field
            label="Slow when stock lasts more than (days)"
            inputMode="numeric"
            value={limits.slowDays}
            onChange={e => setLimits({ ...limits, slowDays: e.target.value })}
            error={a.fields.slowDays}
          />
          <Btn
            busy={a.busy}
            className="w-full"
            onClick={async () => {
              if (
                await a.run(
                  () => put('/analysis/settings', { deadDays: Number(limits.deadDays), slowDays: Number(limits.slowDays) }),
                  t('Saved'),
                )
              ) {
                setLimits(null)
                d.reload()
              }
            }}
          >
            {t('Save')}
          </Btn>
        </Sheet>
      )}
    </>
  )
}
