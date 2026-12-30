import { useState } from 'react'
import { post, useApi } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { useKept } from '../lib/kept'
import { dmy, rs, toPaise, today } from '../lib/money'
import { Btn, Card, Empty, ExportLink, Failed, Field, HeadBtn, Icon, IconBtn, Page, Pill, Row, Section, Select, Sheet, Spinner, TextBtn, toast, useAction } from '../ui'

const tone = (s: string) => ({ received: 'green', partial: 'amber', cancelled: 'red', draft: 'slate', ordered: 'violet' } as const)[s as 'received'] ?? 'slate'
export default function Purchases() {
  const { t } = useI18n(); const { can, readOnly } = useAuth()
  const d = useApi('/purchases'), sup = useApi('/suppliers')
  const [make, setMake] = useState(false), [recv, setRecv] = useState<any>(null), [sheet, setSheet] = useState(false)
  const a = useAction()
  const edit = can('manage_purchases') && !readOnly
  return (
    <Page title={t('Purchases')} back="/more" right={edit ? <HeadBtn icon="add" label="New order" onClick={() => setMake(true)} /> : null}>
      {d.loading && !d.data && <Spinner />}{d.error && <Failed e={d.error} retry={d.reload} />}
      {d.data?.purchases.length > 0 && <ExportLink m="purchases" />}
      {d.data && <Section title="Orders"><Card className="py-0">{d.data.purchases.length === 0 ? <Empty icon="local_shipping" text="No purchase orders yet." /> : d.data.purchases.map((p: any) => <Row key={p.id} onClick={() => setRecv(p)} left={p.supplier_name ?? t('No supplier')} sub={`${p.po_no ?? 'PO'}, ${dmy(p.bill_date)}, ${p.lines.length} ${t('products')}`} right={<><div className="tnum font-semibold">{rs(p.total)}</div><Pill tone={tone(p.status)}><span className="capitalize">{t(p.status)}</span></Pill></>} />)}</Card>
        {edit && <button disabled={a.busy} className="mt-2 flex h-12 items-center gap-2 text-left text-[15px] font-semibold text-brand disabled:opacity-50" onClick={async () => { const r = await a.run(() => post('/purchases/drafts')); if (r) { toast(t('{n} draft orders created for low-stock items', { n: r.drafts.length })); d.reload() } }}><Icon n="playlist_add" />{t('Draft orders for low stock')}</button>}</Section>}
      <Section title="Suppliers" right={edit ? <TextBtn onClick={() => setSheet(true)}>{t('Add supplier')}</TextBtn> : undefined}><Card className="py-0">{sup.data?.suppliers.length ? sup.data.suppliers.map((s: any) => <Row key={s.id} left={s.name} sub={s.mobile} right={s.owed > 0 ? <><div className="tnum font-semibold text-amber-800">{rs(s.owed)}</div><Pill>{t('You owe')}</Pill></> : undefined} />) : <Empty icon="handshake" text="No suppliers yet." />}</Card></Section>
      <NewOrder open={make} suppliers={sup.data?.suppliers ?? []} onClose={() => setMake(false)} done={() => { setMake(false); d.reload() }} />
      {recv && <Receive p={recv} edit={edit} onClose={() => setRecv(null)} done={() => { setRecv(null); d.reload() }} />}
      <SupplierSheet open={sheet} onClose={() => setSheet(false)} done={() => { setSheet(false); sup.reload() }} />
    </Page>)
}

function SupplierSheet({ open, onClose, done }: { open: boolean; onClose: () => void; done: () => void }) {
  const { t } = useI18n(); const a = useAction(); const [f, setF] = useKept('supplier', { name: '', mobile: '' })
  return <Sheet open={open} title="Add supplier" onClose={onClose}><Field label="Name" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} error={a.fields.name} /><Field label="Mobile" type="tel" inputMode="numeric" maxLength={10} value={f.mobile} onChange={e => setF({ ...f, mobile: e.target.value })} />
    <Btn busy={a.busy} className="w-full" onClick={async () => { const r = await a.run(() => post('/suppliers', f), t('Saved')); if (r) { setF({ name: '', mobile: '' }); done() } }}>{t('Save')}</Btn></Sheet>
}

function NewOrder({ open, suppliers, onClose, done }: { open: boolean; suppliers: any[]; onClose: () => void; done: () => void }) {
  const { t } = useI18n(); const a = useAction()
  const [q, setQ] = useState(''), [sup, setSup] = useState(''), [lines, setLines] = useState<{ itemId: number; name: string; qty: string; cost: string }[]>([])
  const items = useApi(open && q.length > 0 ? `/items?limit=8&q=${encodeURIComponent(q)}` : null)
  return <Sheet open={open} title="New purchase order" onClose={onClose}>
    <Select label="Supplier" value={sup} onChange={e => setSup(e.target.value)}><option value="">{t('None')}</option>{suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>
    <Field label="Add product" placeholder={t('Search product')} value={q} onChange={e => setQ(e.target.value)} />
    {items.data?.items.map((i: any) => <button key={i.id} type="button" className="block h-11 w-full border-b border-slate-200 text-left text-[15px] font-medium active:bg-slate-50" onClick={() => { if (!lines.some(l => l.itemId === i.id)) setLines([...lines, { itemId: i.id, name: i.name, qty: '1', cost: i.cost_paise ? String(i.cost_paise / 100) : '' }]); setQ('') }}>{i.name}</button>)}
    {lines.map((l, i) => <div key={l.itemId} className="mb-2 flex items-center gap-2"><span className="min-w-0 flex-1 truncate text-sm">{l.name}</span>
      <input aria-label={t('Quantity')} inputMode="numeric" value={l.qty} onChange={e => setLines(lines.map((x, j) => j === i ? { ...x, qty: e.target.value } : x))} className="h-11 w-16 rounded-lg border-slate-300" />
      <input aria-label={t('Cost (₹)')} inputMode="decimal" placeholder="₹" value={l.cost} onChange={e => setLines(lines.map((x, j) => j === i ? { ...x, cost: e.target.value } : x))} className="h-11 w-20 rounded-lg border-slate-300" />
      <IconBtn icon="close" label="Remove" className="-mx-1 text-slate-500" onClick={() => setLines(lines.filter((_, j) => j !== i))} /></div>)}
    <Btn busy={a.busy} disabled={!lines.length} className="mt-2 w-full" onClick={async () => {
      const ls = lines.map(l => ({ itemId: l.itemId, qty: Number(l.qty), costPaise: toPaise(l.cost || '0') })); if (ls.some(l => !Number.isInteger(l.qty) || l.qty < 1 || l.costPaise === null)) return toast(t('Check quantity and cost on every line'), true)
      const r = await a.run(() => post('/purchases', { supplierId: sup ? Number(sup) : undefined, billDate: today(), lines: ls }), t('Order created')); if (r) { setLines([]); done() } }}>{t('Create order')}</Btn></Sheet>
}

function Receive({ p, edit, onClose, done }: { p: any; edit: boolean; onClose: () => void; done: () => void }) {
  const { t } = useI18n(); const a = useAction()
  const open = ['draft', 'ordered', 'partial'].includes(p.status)
  const [qty, setQty] = useState<Record<number, string>>({}), [paid, setPaid] = useState('')
  const [key] = useState(() => crypto.randomUUID()) // a retry of the same receipt can never add stock twice
  return <Sheet open title={p.po_no ?? 'Order'} onClose={onClose}>
    <p className="mb-2 text-sm text-slate-500">{p.supplier_name ?? t('No supplier')}, {rs(p.total)}, {t('Paid')} {rs(p.paid)}</p>
    {p.lines.map((l: any) => <div key={l.id} className="mb-2 flex items-center gap-2 border-b border-slate-200 pb-2"><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{l.name}</p><p className="text-[13px] text-slate-500">{t('Ordered')} {l.qty}, {t('Received')} {l.received}</p></div>
      {open && edit && l.received < l.qty && <input aria-label={t('Receive now')} inputMode="numeric" placeholder={String(l.qty - l.received)} value={qty[l.id] ?? ''} onChange={e => setQty({ ...qty, [l.id]: e.target.value })} className="h-11 w-20 rounded-lg border-slate-300" />}</div>)}
    {open && edit && <><Field label="Paid to supplier now (₹)" inputMode="decimal" value={paid} onChange={e => setPaid(e.target.value)} />
      <Btn busy={a.busy} className="w-full" onClick={async () => {
        const ls = p.lines.map((l: any) => ({ lineId: l.id, qty: qty[l.id] === undefined || qty[l.id] === '' ? l.qty - l.received : Number(qty[l.id]) })).filter((l: any) => l.qty > 0); if (!ls.length || ls.some((l: any) => !Number.isInteger(l.qty))) return toast(t('Enter whole numbers'), true)
        const r = await a.run(() => post(`/purchases/${p.id}/receive`, { idempotencyKey: key, lines: ls, paidPaise: toPaise(paid || '0') ?? 0 }), t('Stock updated')); if (r) done() }}>{t('Receive goods')}</Btn>
      <Btn variant="ghost" busy={a.busy} className="mt-2 w-full !text-red-700" onClick={async () => { const r = await a.run(() => post(`/purchases/${p.id}/cancel`), t('Order cancelled')); if (r) done() }}>{t('Cancel order')}</Btn></>}</Sheet>
}
