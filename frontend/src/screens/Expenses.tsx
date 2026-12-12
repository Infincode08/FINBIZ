import { useState } from 'react'
import { del, download, post, useApi } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { dmy, rs, toPaise, today } from '../lib/money'
import { Bars, Btn, Card, Chip, Confirm, Empty, errMsg, Failed, Field, Icon, Page, Row, Section, Select, Sheet, Spinner, toast, useAction } from '../ui'

const COLORS = ['#5140D9', '#8C80F0', '#21143D', '#F59E0B', '#10B981', '#EF4444', '#06B6D4', '#EC4899']
const monthStart = () => today().slice(0, 8) + '01'

export default function Expenses() {
  const { t } = useI18n(); const { can, readOnly } = useAuth()
  const [r, setR] = useState<'month' | 'today' | 'all'>('month'), [cat, setCat] = useState('')
  const from = r === 'today' ? today() : r === 'month' ? monthStart() : '2000-01-01'
  const d = useApi(`/expenses?from=${from}&to=${today()}${cat ? `&categoryId=${cat}` : ''}`)
  const cats = useApi('/expense-categories')
  const [add, setAdd] = useState(false), [rm, setRm] = useState<any>(null)
  const edit = can('manage_expenses') && !readOnly
  return (
    <Page title={t('Expenses')} right={edit ? <button aria-label={t('Add expense')} onClick={() => setAdd(true)} className="flex h-10 w-10 items-center justify-center rounded-full active:bg-white/10"><Icon n="add" /></button> : null}>
      <div className="no-scrollbar mb-3 flex gap-2 overflow-x-auto">{([['today', 'Today'], ['month', 'This month'], ['all', 'All time']] as const).map(([k, l]) => <Chip key={k} on={r === k} onClick={() => setR(k)}>{t(l)}</Chip>)}
        <span className="w-2" />{cats.data?.categories?.map((c: any) => <Chip key={c.id} on={cat === String(c.id)} onClick={() => setCat(cat === String(c.id) ? '' : String(c.id))}>{c.name}</Chip>)}</div>
      {d.loading && !d.data && <Spinner />}{d.error && <Failed e={d.error} retry={d.reload} />}
      {d.data && <>
        <Card className="mb-4"><p className="text-sm text-slate-500">{t('Total spent')}</p><p className="tnum text-3xl font-bold">{rs(d.data.total)}</p><p className="text-sm text-slate-500">{d.data.count} {t('entries')}</p></Card>
        {d.data.byMonth.length > 0 && <Section title="Last 6 months"><Card><Bars data={d.data.byMonth.map((m: any) => ({ label: m.month.slice(5), value: Number(m.total) / 100 }))} /></Card></Section>}
        {d.data.byCategory.length > 0 && <Section title="By category"><Card>{d.data.byCategory.map((c: any, i: number) => <div key={c.category} className="mb-2 last:mb-0"><div className="flex justify-between text-sm"><span className="flex items-center gap-2"><span className="h-3 w-3 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />{c.category}</span><span className="tnum font-medium">{rs(c.total)}</span></div>
          <div className="mt-1 h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full" style={{ width: `${(Number(c.total) / Math.max(1, Number(d.data.total))) * 100}%`, background: COLORS[i % COLORS.length] }} /></div></div>)}</Card></Section>}
        <Section title="Entries" right={can('export_data') ? <button onClick={() => download(`/expenses/export.csv?from=${from}&to=${today()}`, 'expenses.csv').catch(e => toast(errMsg(e), true))} className="text-sm font-medium text-brand">{t('Export CSV')}</button> : undefined}>
          <Card className="py-1">{d.data.entries.length === 0 ? <Empty icon="payments" text="No expenses in this period." /> : d.data.entries.map((e: any) => <Row key={e.id} onClick={edit && !e.salary_payment_id ? () => setRm(e) : undefined} left={e.title} sub={`${e.category_name} · ${dmy(e.spent_on)} · ${e.mode}`} right={<span className="tnum font-semibold">{rs(e.amount)}</span>} />)}</Card></Section></>}
      <AddExpense open={add} cats={cats.data?.categories ?? []} onClose={() => setAdd(false)} done={() => { setAdd(false); d.reload(); cats.reload() }} />
      <Confirm open={!!rm} title="Delete this expense?" text={rm ? `${rm.title} · ${rs(rm.amount)}` : ''} ok="Delete" danger onClose={() => setRm(null)} onOk={async () => { try { await del(`/expenses/${rm.id}`); setRm(null); d.reload(); toast(t('Deleted')) } catch (e) { toast(errMsg(e), true) } }} />
    </Page>)
}

function AddExpense({ open, cats, onClose, done }: { open: boolean; cats: any[]; onClose: () => void; done: () => void }) {
  const { t } = useI18n(); const a = useAction()
  const [f, setF] = useState({ title: '', amount: '', categoryId: '', newCat: '', mode: 'cash', spentOn: today(), notes: '' })
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value })
  const save = async () => {
    const amt = toPaise(f.amount); if (!amt) return toast(t('Enter a valid amount'), true)
    const body: any = { title: f.title, amountPaise: amt, mode: f.mode, spentOn: f.spentOn, notes: f.notes || undefined }
    if (f.newCat.trim()) body.categoryName = f.newCat.trim(); else if (f.categoryId) body.categoryId = Number(f.categoryId); else return toast(t('Pick or create a category'), true)
    const r = await a.run(() => post('/expenses', body), t('Expense saved')); if (r) { setF({ ...f, title: '', amount: '', notes: '', newCat: '' }); done() }
  }
  return <Sheet open={open} title="Add expense" onClose={onClose}>
    <Field label="What was it for?" value={f.title} onChange={set('title')} error={a.fields.title} /><Field label="Amount (₹)" inputMode="decimal" value={f.amount} onChange={set('amount')} />
    <Select label="Category" value={f.categoryId} onChange={set('categoryId')}><option value="">{t('Choose…')}</option>{cats.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
    <Field label="…or create a new category" value={f.newCat} onChange={set('newCat')} />
    <div className="grid grid-cols-2 gap-x-3"><Select label="Paid by" value={f.mode} onChange={set('mode')}>{['cash', 'upi', 'card', 'bank', 'other'].map(m => <option key={m} value={m}>{t(m[0].toUpperCase() + m.slice(1))}</option>)}</Select><Field label="Date" type="date" max={today()} value={f.spentOn} onChange={set('spentOn')} /></div>
    <Field label="Notes (optional)" value={f.notes} onChange={set('notes')} />
    <Btn busy={a.busy} className="w-full" onClick={save}>{t('Save expense')}</Btn></Sheet>
}
