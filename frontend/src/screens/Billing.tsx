import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, del, get, post, put, useApi, ApiError } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { isNative, listen, scanCode } from '../lib/native'
import { fromPaise, rs, toPaise, today } from '../lib/money'
import { Btn, Card, Chip, Empty, errMsg, Field, Icon, Page, Pill, Sheet, Spinner, toast, useAction } from '../ui'

type Line = { itemId?: number; name: string; price: number; qty: number; stock?: number; discount: number }
type Cart = { lines: Line[]; customerName: string; customerMobile: string; coupon: string; discount: string; payMode: string; paid: string; dueDate: string; notes: string; interState: boolean }
const EMPTY: Cart = { lines: [], customerName: '', customerMobile: '', coupon: '', discount: '', payMode: 'cash', paid: '', dueDate: '', notes: '', interState: false }
const MODES = ['cash', 'upi', 'card', 'bank', 'other']
const DRAFT_KEY = 'inf.draft'

export default function Billing() {
  const { t, lang } = useI18n(); const nav = useNavigate(); const { can, readOnly, me } = useAuth()
  const [cart, setCart] = useState<Cart>(EMPTY)
  const [q, setQ] = useState(''), [cat, setCat] = useState('')
  const [open, setOpen] = useState(false), [drafts, setDrafts] = useState(false)
  const [preview, setPreview] = useState<any>(null), [pvErr, setPvErr] = useState('')
  const [codeSheet, setCodeSheet] = useState(false), [code, setCode] = useState('')
  const draftId = useRef(localStorage.getItem(DRAFT_KEY) || crypto.randomUUID())
  const key = useRef(crypto.randomUUID()) // one key per bill attempt: a double tap or retry returns the same bill
  const items = useApi(`/items?limit=60${q ? `&q=${encodeURIComponent(q)}` : ''}${cat ? `&category=${encodeURIComponent(cat)}` : ''}`)
  const dl = useApi('/drafts')
  const a = useAction()

  // ---- cart edits ----
  const patch = (c: Partial<Cart>) => setCart(x => ({ ...x, ...c }))
  const add = (it: any, qty = 1) => setCart(x => {
    const i = x.lines.findIndex(l => l.itemId === it.id)
    if (i >= 0) return { ...x, lines: x.lines.map((l, j) => (j === i ? { ...l, qty: l.qty + qty } : l)) }
    return { ...x, lines: [...x.lines, { itemId: it.id, name: it.name, price: it.price_paise, qty, stock: it.stock, discount: 0 }] }
  })
  const setQty = (i: number, qty: number) => setCart(x => ({ ...x, lines: qty <= 0 ? x.lines.filter((_, j) => j !== i) : x.lines.map((l, j) => (j === i ? { ...l, qty } : l)) }))
  const count = cart.lines.reduce((s, l) => s + l.qty, 0)
  const gross = cart.lines.reduce((s, l) => s + l.price * l.qty, 0)

  // ---- server-side price preview (the server is the only source of truth for totals, tax and coupons) ----
  const body = useMemo(() => ({
    lines: cart.lines.map(l => (l.itemId ? { itemId: l.itemId, qty: l.qty, pricePaise: l.price, discountPaise: l.discount } : { name: l.name, qty: l.qty, pricePaise: l.price, discountPaise: l.discount })),
    discountPaise: toPaise(cart.discount || '0') ?? 0, couponCode: cart.coupon || undefined, interState: cart.interState, customerMobile: /^\d{10}$/.test(cart.customerMobile) ? cart.customerMobile : undefined,
  }), [cart.lines, cart.discount, cart.coupon, cart.interState, cart.customerMobile])
  useEffect(() => {
    if (!cart.lines.length) { setPreview(null); setPvErr(''); return }
    const h = setTimeout(() => { post('/bills/preview', body).then(r => { setPreview(r); setPvErr('') }, e => { setPreview(null); setPvErr(errMsg(e)) }) }, 300)
    return () => clearTimeout(h)
  }, [body, cart.lines.length])

  // ---- drafts live on the server, so they survive app restarts and reinstalls ----
  const restored = useRef(false)
  useEffect(() => {
    if (restored.current || !dl.data) return
    restored.current = true
    const mine = dl.data.drafts.find((d: any) => d.id === draftId.current)
    if (mine?.data?.lines?.length) setCart({ ...EMPTY, ...mine.data })
  }, [dl.data])
  useEffect(() => {
    if (!restored.current && dl.loading) return
    const h = setTimeout(() => {
      localStorage.setItem(DRAFT_KEY, draftId.current)
      if (cart.lines.length) put(`/drafts/${draftId.current}`, { label: cart.customerName || `${count} items`, data: cart }).catch(() => {})
    }, 800)
    return () => clearTimeout(h)
  }, [cart]) // eslint-disable-line react-hooks/exhaustive-deps
  const newDraft = () => { draftId.current = crypto.randomUUID(); localStorage.setItem(DRAFT_KEY, draftId.current); key.current = crypto.randomUUID(); setCart(EMPTY); setOpen(false) }
  const openDraft = (d: any) => { draftId.current = d.id; localStorage.setItem(DRAFT_KEY, d.id); key.current = crypto.randomUUID(); setCart({ ...EMPTY, ...d.data }); setDrafts(false); setOpen(true) }

  // ---- scan & voice ----
  const lookup = useCallback(async (c: string) => {
    try { const r = await get(`/items/lookup/${encodeURIComponent(c.trim())}`); add(r.item); toast(`${r.item.name} ${t('added')}`) } catch (e) { toast(errMsg(e), true) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const scan = async () => { try { const c = await scanCode(); if (!isNative) setCodeSheet(true); else if (c) lookup(c) } catch (e: any) { toast(e.message, true) } }
  const voice = async () => { try { const s = await listen(lang); if (s) setQ(s) } catch (e: any) { toast(e.message, true) } }

  // ---- checkout ----
  const total = preview?.totals.total ?? gross
  const paidP = cart.paid === '' ? total : toPaise(cart.paid)
  const due = paidP === null ? 0 : Math.max(0, total - paidP)
  const checkout = async () => {
    if (paidP === null) return toast(t('Enter the amount received'), true)
    const r = await a.run(() => post('/bills', { ...body, idempotencyKey: key.current, payMode: cart.payMode, amountPaidPaise: paidP, dueDate: due && cart.dueDate ? cart.dueDate : undefined, customerName: cart.customerName || undefined, notes: cart.notes || undefined }))
    if (!r) return
    del(`/drafts/${draftId.current}`).catch(() => {}); draftId.current = crypto.randomUUID(); localStorage.setItem(DRAFT_KEY, draftId.current); key.current = crypto.randomUUID()
    setCart(EMPTY); setOpen(false); nav(`/bills/${r.bill.id}`, { replace: true })
  }
  const needCustomer = due > 0 && !/^\d{10}$/.test(cart.customerMobile) // udhaar must be tied to a person

  if (!can('create_bill')) return <Page title={t('New bill')}><Empty icon="lock" text="Your role cannot create bills. Ask the shop owner." /></Page>
  return (
    <Page title={t('New bill')} nav={false} pad={false} right={<button onClick={() => setDrafts(true)} className="relative flex h-10 items-center gap-1 rounded-full px-3 text-sm font-medium active:bg-white/10"><Icon n="folder_open" />{dl.data?.drafts.filter((d: any) => d.id !== draftId.current).length ? <span className="rounded-full bg-white/20 px-1.5 text-xs">{dl.data.drafts.filter((d: any) => d.id !== draftId.current).length}</span> : null}</button>}>
      <div className="sticky top-14 z-20 bg-[#f6f5fb] px-4 pb-2 pt-3">
        <div className="flex items-center gap-1 rounded-xl bg-white px-3 ring-1 ring-slate-200">
          <Icon n="search" className="text-slate-400" /><input value={q} onChange={e => setQ(e.target.value)} placeholder={t('Search item, SKU or barcode')} className="h-12 min-w-0 flex-1 border-0 bg-transparent p-0 focus:ring-0" aria-label={t('Search item, SKU or barcode')} />
          <button onClick={voice} aria-label={t('Voice search')} className="flex h-10 w-10 items-center justify-center rounded-full text-slate-500 active:bg-slate-100"><Icon n="mic" /></button>
          <button onClick={scan} aria-label={t('Scan QR or barcode')} className="flex h-10 w-10 items-center justify-center rounded-full text-brand active:bg-brand-soft"><Icon n="qr_code_scanner" /></button>
        </div>
        {items.data?.categories?.length > 0 && <div className="no-scrollbar mt-2 flex gap-2 overflow-x-auto"><Chip on={!cat} onClick={() => setCat('')}>{t('All')}</Chip>{items.data.categories.map((c: string) => <Chip key={c} on={cat === c} onClick={() => setCat(c)}>{c}</Chip>)}</div>}
      </div>
      <div className="px-4 pb-32">
        {items.loading && !items.data && <Spinner />}
        {items.data && items.data.items.length === 0 && <Empty icon="inventory_2" text={q ? 'No product matches your search.' : 'No products yet. Add products in Stock first.'} />}
        <div className="grid grid-cols-2 gap-3">
          {items.data?.items.map((it: any) => { const inCart = cart.lines.find(l => l.itemId === it.id)
            return <button key={it.id} onClick={() => add(it)} disabled={it.stock <= 0 && !me?.shop.allow_negative_stock} className={`flex flex-col justify-between rounded-2xl bg-white p-3 text-left shadow-sm ring-1 active:bg-brand-soft disabled:opacity-50 ${inCart ? 'ring-2 ring-brand' : 'ring-slate-100'}`}>
              <span className="line-clamp-2 font-medium">{it.name}</span>
              <span className="mt-2 flex items-end justify-between"><span><span className="tnum block text-lg font-bold">{rs(it.price_paise)}</span><span className={`text-xs ${it.stock <= it.low_stock_at ? 'text-red-600' : 'text-slate-500'}`}>{it.stock > 0 ? t('{n} left', { n: it.stock }) : t('Out of stock')}</span></span>
                {inCart ? <Pill tone="violet">×{inCart.qty}</Pill> : <Icon n="add_circle" className="text-[28px] text-brand" />}</span></button> })}
        </div>
      </div>
      {count > 0 && <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white p-3 pb-safe"><Btn className="w-full justify-between" onClick={() => setOpen(true)} disabled={readOnly}><span>{count} {t('items')} · {rs(total)}</span><span className="flex items-center gap-1">{t('Review bill')}<Icon n="chevron_right" /></span></Btn></div>}

      <Sheet open={open} title="Review bill" onClose={() => setOpen(false)}>
        {cart.lines.map((l, i) => <div key={i} className="flex items-center gap-3 border-b border-slate-100 py-2"><div className="min-w-0 flex-1"><p className="truncate font-medium">{l.name}</p><p className="tnum text-sm text-slate-500">{rs(l.price)} × {l.qty} = {rs(l.price * l.qty)}</p>
          {l.stock !== undefined && l.qty > l.stock && !me?.shop.allow_negative_stock && <p className="text-xs font-medium text-red-600">{t('Only {n} in stock', { n: l.stock })}</p>}</div>
          <div className="flex items-center rounded-xl bg-brand-soft"><button onClick={() => setQty(i, l.qty - 1)} aria-label={t('Less')} className="flex h-10 w-10 items-center justify-center"><Icon n="remove" /></button><span className="tnum w-8 text-center font-semibold">{l.qty}</span><button onClick={() => setQty(i, l.qty + 1)} aria-label={t('More')} className="flex h-10 w-10 items-center justify-center"><Icon n="add" /></button></div></div>)}
        <div className="mt-4 grid grid-cols-2 gap-x-3">
          <Field label="Customer name" value={cart.customerName} onChange={e => patch({ customerName: e.target.value })} />
          <Field label="Customer mobile" type="tel" inputMode="numeric" maxLength={10} value={cart.customerMobile} onChange={e => patch({ customerMobile: e.target.value.replace(/\D/g, '') })} error={needCustomer ? 'Needed to record udhaar' : undefined} />
          <Field label="Coupon code" value={cart.coupon} onChange={e => patch({ coupon: e.target.value.toUpperCase() })} />
          <Field label="Extra discount (₹)" inputMode="decimal" value={cart.discount} onChange={e => patch({ discount: e.target.value })} />
        </div>
        {pvErr && <p role="alert" className="mb-3 rounded-xl bg-red-50 p-3 text-sm font-medium text-red-700">{t(pvErr)}</p>}
        {preview && <Card className="mb-3 bg-slate-50 shadow-none"><Tot l="Subtotal" v={preview.totals.sub} /><Tot l="Discount" v={-preview.totals.disc} hide={!preview.totals.disc} /><Tot l="CGST" v={preview.totals.cgst} hide={!preview.totals.cgst} /><Tot l="SGST" v={preview.totals.sgst} hide={!preview.totals.sgst} /><Tot l="IGST" v={preview.totals.igst} hide={!preview.totals.igst} /><Tot l="Round off" v={preview.totals.roundOff} hide={!preview.totals.roundOff} />
          <div className="mt-1 flex justify-between border-t border-slate-200 pt-2 text-xl font-bold"><span>{t('Total')}</span><span className="tnum">{rs(preview.totals.total)}</span></div></Card>}
        <p className="mb-1 text-sm font-medium text-slate-700">{t('Payment method')}</p>
        <div className="no-scrollbar mb-3 flex gap-2 overflow-x-auto">{MODES.map(m => <Chip key={m} on={cart.payMode === m} onClick={() => patch({ payMode: m })}>{t(m[0].toUpperCase() + m.slice(1))}</Chip>)}</div>
        <Field label="Amount received (₹)" inputMode="decimal" placeholder={fromPaise(total)} value={cart.paid} onChange={e => patch({ paid: e.target.value })} hint={due > 0 ? `${t('Udhaar')}: ${rs(due)}` : undefined} />
        {due > 0 && <Field label="Due date" type="date" min={today()} value={cart.dueDate} onChange={e => patch({ dueDate: e.target.value })} />}
        <label className="mb-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={cart.interState} onChange={e => patch({ interState: e.target.checked })} className="h-5 w-5 rounded text-brand" />{t('Customer is in another state (IGST)')}</label>
        <div className="grid grid-cols-3 gap-3"><Btn variant="ghost" onClick={newDraft} className="col-span-1">{t('Clear')}</Btn>
          <Btn busy={a.busy} onClick={checkout} disabled={!preview || needCustomer || readOnly} className="col-span-2">{t('Create bill')} · {rs(total)}</Btn></div>
        {a.err?.code === 'INSUFFICIENT_STOCK' && <p className="mt-2 text-sm font-medium text-red-600">{t(a.err.message)}</p>}
      </Sheet>

      <Sheet open={drafts} title="Saved drafts" onClose={() => setDrafts(false)}>
        {dl.data?.drafts.filter((d: any) => d.id !== draftId.current).length === 0 && <Empty icon="draft" text="No other drafts. Your current bill saves itself as you type." />}
        {dl.data?.drafts.filter((d: any) => d.id !== draftId.current).map((d: any) => <div key={d.id} className="flex items-center gap-3 border-b border-slate-100 py-3"><button className="min-w-0 flex-1 text-left" onClick={() => openDraft(d)}><p className="truncate font-medium">{d.label || t('Draft')}</p><p className="text-xs text-slate-500">{new Date(d.updated_at).toLocaleString('en-IN')}</p></button>
          <button aria-label={t('Delete draft')} onClick={() => del(`/drafts/${d.id}`).then(dl.reload)} className="flex h-10 w-10 items-center justify-center text-red-600"><Icon n="delete" /></button></div>)}
        <Btn variant="soft" className="mt-3 w-full" onClick={() => { newDraft(); setDrafts(false) }}>{t('Start a new bill')}</Btn>
      </Sheet>

      <Sheet open={codeSheet} title="Type the code" onClose={() => setCodeSheet(false)}>
        <Field label="QR, barcode or SKU" value={code} onChange={e => setCode(e.target.value)} autoFocus />
        <Btn className="w-full" onClick={() => { lookup(code); setCode(''); setCodeSheet(false) }}>{t('Find product')}</Btn></Sheet>
    </Page>)
}
const Tot = ({ l, v, hide }: { l: string; v: number; hide?: boolean }) => { const t = useT2(); return hide ? null : <div className="flex justify-between py-0.5 text-sm text-slate-600"><span>{t(l)}</span><span className="tnum">{rs(v)}</span></div> }
const useT2 = () => useI18n().t
void api; void ApiError
