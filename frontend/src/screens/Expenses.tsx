import { useState } from 'react'
import { del, post, put, useApi } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { useKept } from '../lib/kept'
import { dmy, fromPaise, rs, toPaise, today, modeName } from '../lib/money'
import {
  Bars,
  Btn,
  Card,
  Confirm,
  Empty,
  errMsg,
  ExportLink,
  Failed,
  Field,
  HeadBtn,
  Page,
  Pill,
  Row,
  Section,
  Select,
  Sheet,
  Spinner,
  Tabs,
  toast,
  useAction,
} from '../ui'

const monthStart = () => today().slice(0, 8) + '01'

export default function Expenses() {
  const { t } = useI18n()
  const { can, readOnly } = useAuth()
  const [r, setR] = useState<'month' | 'today' | 'all'>('month'),
    [cat, setCat] = useState('')
  const from = r === 'today' ? today() : r === 'month' ? monthStart() : '2000-01-01'
  const d = useApi(`/expenses?from=${from}&to=${today()}${cat ? `&categoryId=${cat}` : ''}`)
  const cats = useApi('/expense-categories')
  const [add, setAdd] = useState(false),
    [rm, setRm] = useState<any>(null),
    [fix, setFix] = useState<any>(null)
  const edit = can('manage_expenses') && !readOnly
  return (
    <Page
      title={t('Expenses')}
      back="/more"
      right={edit ? <HeadBtn icon="add" label="Add expense" onClick={() => setAdd(true)} /> : null}
      tools={
        <Tabs
          value={r}
          onChange={k => setR(k as typeof r)}
          items={[
            ['today', 'Today'],
            ['month', 'This month'],
            ['all', 'All time'],
          ]}
        />
      }
    >
      {d.loading && !d.data && <Spinner />}
      {d.error && <Failed e={d.error} retry={d.reload} />}
      {d.data && (
        <>
          <div className="mb-6 flex items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm text-slate-600">{t('Total spent')}</p>
              <p className="tnum text-3xl font-semibold leading-tight">{rs(d.data.total)}</p>
            </div>
            <select
              value={cat}
              onChange={e => setCat(e.target.value)}
              aria-label={t('Category')}
              className="h-11 max-w-[50%] rounded-lg border-slate-300 bg-white pr-9"
            >
              <option value="">{t('All categories')}</option>
              {cats.data?.categories?.map((c: any) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          {!cat && d.data.byCategory.length > 1 && (
            <Section title="By category">
              <Card>
                {d.data.byCategory.map((c: any) => (
                  <div key={c.category} className="mb-3 last:mb-0">
                    <div className="flex justify-between text-[15px]">
                      <span>{c.category}</span>
                      <span className="tnum font-medium">{rs(c.total)}</span>
                    </div>
                    <div className="mt-1 h-1.5 rounded-r bg-slate-100">
                      <div
                        className="h-1.5 rounded-r bg-brand"
                        style={{ width: `${(Number(c.total) / Math.max(1, Number(d.data.total))) * 100}%` }}
                      />
                    </div>
                  </div>
                ))}
              </Card>
            </Section>
          )}
          <Section title="Entries" right={d.data.entries.length > 0 ? <ExportLink m="expenses" from={from} to={today()} /> : undefined}>
            <Card className="py-0">
              {d.data.entries.length === 0 ? (
                <Empty icon="payments" text="No expenses in this period." />
              ) : (
                d.data.entries.map((e: any) => (
                  <Row
                    key={e.id}
                    onClick={edit && !e.salary_payment_id ? () => setFix(e) : undefined}
                    left={e.title}
                    sub={`${e.category_name}, ${dmy(e.spent_on)}`}
                    right={
                      <>
                        <div className="tnum font-semibold">{rs(e.amount)}</div>
                        <Pill>{t(modeName(e.mode))}</Pill>
                      </>
                    }
                  />
                ))
              )}
            </Card>
          </Section>
          {d.data.byMonth.length > 1 && (
            <Section title="Last 6 months">
              <Card>
                <Bars
                  data={d.data.byMonth.map((m: any) => ({
                    label: new Date(m.month + '-01').toLocaleDateString('en-IN', { month: 'short' }),
                    value: Number(m.total),
                  }))}
                />
              </Card>
            </Section>
          )}
        </>
      )}
      <AddExpense
        open={add}
        cats={cats.data?.categories ?? []}
        onClose={() => setAdd(false)}
        done={() => {
          setAdd(false)
          d.reload()
          cats.reload()
        }}
      />
      {fix && (
        <AddExpense
          open
          old={fix}
          cats={cats.data?.categories ?? []}
          onClose={() => setFix(null)}
          onDelete={() => {
            setRm(fix)
            setFix(null)
          }}
          done={() => {
            setFix(null)
            d.reload()
            cats.reload()
          }}
        />
      )}
      <Confirm
        open={!!rm}
        title="Delete this expense?"
        text={rm ? `${rm.title}, ${rs(rm.amount)}` : ''}
        ok="Delete"
        danger
        onClose={() => setRm(null)}
        onOk={async () => {
          try {
            await del(`/expenses/${rm.id}`)
            setRm(null)
            d.reload()
            toast(t('Deleted'))
          } catch (e) {
            toast(errMsg(e), true)
          }
        }}
      />
    </Page>
  )
}

function AddExpense({
  open,
  cats,
  onClose,
  done,
  old,
  onDelete,
}: {
  open: boolean
  cats: any[]
  onClose: () => void
  done: () => void
  old?: any
  onDelete?: () => void
}) {
  const { t } = useI18n()
  const a = useAction()
  const [kind, setKind] = useState('operating')
  const [f, setF] = useKept(old ? null : 'expense', {
    title: old?.title ?? '',
    amount: old ? fromPaise(old.amount) : '',
    categoryId: old?.category_id ? String(old.category_id) : '',
    newCat: '',
    mode: old?.mode ?? 'cash',
    spentOn: old?.spent_on ?? today(),
    notes: old?.notes ?? '',
  })
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value })
  const save = async () => {
    const amt = toPaise(f.amount)
    if (!amt) return toast(t('Enter a valid amount'), true)
    const body: any = { title: f.title, amountPaise: amt, mode: f.mode, spentOn: f.spentOn, notes: f.notes || undefined }
    if (old?.attachment_file_id) body.attachmentFileId = old.attachment_file_id
    if (!f.newCat.trim() && !f.categoryId) return toast(t('Pick or create a category'), true)
    const r = await a.run(async () => {
      // the new category is made first, so that it starts under the right head of the accounts
      if (f.newCat.trim()) body.categoryId = (await post('/expense-categories', { name: f.newCat.trim(), kind })).category.id
      else body.categoryId = Number(f.categoryId)
      return old ? put(`/expenses/${old.id}`, body) : post('/expenses', body)
    }, t('Expense saved'))
    if (r) {
      setF({ ...f, title: '', amount: '', notes: '', newCat: '' })
      done()
    }
  }
  return (
    <Sheet open={open} title={old ? 'Change expense' : 'Add expense'} onClose={onClose}>
      <Field label="What was it for?" value={f.title} onChange={set('title')} error={a.fields.title} />
      <Field label="Amount (₹)" inputMode="decimal" value={f.amount} onChange={set('amount')} />
      <Select label="Category" value={f.categoryId} onChange={set('categoryId')}>
        <option value="">{t('Choose…')}</option>
        {cats.map(c => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </Select>
      <Field label="…or create a new category" value={f.newCat} onChange={set('newCat')} />
      {f.newCat.trim() && (
        <Select label="Where it goes in profit & loss" value={kind} onChange={e => setKind(e.target.value)}>
          {(
            [
              ['operating', 'Running expense (rent, salary, electricity)'],
              ['direct', 'Cost of getting goods (freight, packing)'],
              ['interest', 'Interest or bank charge'],
              ['tax', 'Income tax'],
            ] as const
          ).map(([k, l]) => (
            <option key={k} value={k}>
              {t(l)}
            </option>
          ))}
        </Select>
      )}
      <div className="grid grid-cols-2 gap-x-3">
        <Select label="Paid by" value={f.mode} onChange={set('mode')}>
          {['cash', 'upi', 'card', 'bank', 'other'].map(m => (
            <option key={m} value={m}>
              {t(modeName(m))}
            </option>
          ))}
        </Select>
        <Field label="Date" type="date" max={today()} value={f.spentOn} onChange={set('spentOn')} />
      </div>
      <Field label="Notes (optional)" value={f.notes} onChange={set('notes')} />
      <Btn busy={a.busy} className="w-full" onClick={save}>
        {t('Save expense')}
      </Btn>
      {old && (
        <Btn variant="ghost" className="mt-2 w-full !text-red-700" onClick={onDelete}>
          {t('Delete')}
        </Btn>
      )}
    </Sheet>
  )
}
