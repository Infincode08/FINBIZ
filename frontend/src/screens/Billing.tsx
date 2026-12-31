import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { del, get, post, put, useApi } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { isNative, listen, scanCode } from '../lib/native'
import { fromPaise, rs, toPaise, today, modeName } from '../lib/money'
import {
  Btn,
  Card,
  Chip,
  ChipRow,
  Empty,
  errMsg,
  Face,
  Field,
  HeadBtn,
  Icon,
  IconBtn,
  Page,
  Search,
  Sheet,
  Spinner,
  Sum,
  Switch,
  Tabs,
  toast,
  useAction,
} from '../ui'

type Line = { itemId?: number; name: string; price: number; qty: number; stock?: number; discount: number }
type Cart = {
  lines: Line[]
  customerName: string
  customerMobile: string
  coupon: string
  offerId?: number
  discount: string
  payMode: string
  paid: string
  dueDate: string
  notes: string
  interState: boolean
}
const EMPTY: Cart = {
  lines: [],
  customerName: '',
  customerMobile: '',
  coupon: '',
  discount: '',
  payMode: 'cash',
  paid: '',
  dueDate: '',
  notes: '',
  interState: false,
}
const MODES = ['cash', 'upi', 'card', 'bank', 'other']
const DRAFT_KEY = 'inf.draft'

export default function Billing() {
  const { t, lang } = useI18n()
  const nav = useNavigate()
  const { can, readOnly, me } = useAuth()
  const [cart, setCart] = useState<Cart>(EMPTY)
  const [q, setQ] = useState(''),
    [cat, setCat] = useState('')
  const [open, setOpen] = useState(false),
    [drafts, setDrafts] = useState(false)
  const [preview, setPreview] = useState<any>(null),
    [priced, setPriced] = useState<unknown>(null),
    [pvErr, setPvErr] = useState('')
  const [codeSheet, setCodeSheet] = useState(false),
    [code, setCode] = useState('')
  const draftId = useRef(localStorage.getItem(DRAFT_KEY) || crypto.randomUUID())
  const key = useRef(crypto.randomUUID()) // one key per bill attempt: a double tap or retry returns the same bill
  const items = useApi(`/items?limit=60${q ? `&q=${encodeURIComponent(q)}` : ''}${cat ? `&category=${encodeURIComponent(cat)}` : ''}`)
  const dl = useApi('/drafts')
  const offers = useApi('/offers') // an offer without a code is applied by tapping it here
  const liveOffers = (offers.data?.offers ?? []).filter((o: any) => o.state === 'active')
  const a = useAction()

  // ---- cart edits ----
  const patch = (c: Partial<Cart>) => setCart(x => ({ ...x, ...c }))
  const add = (it: any, qty = 1) =>
    setCart(x => {
      const i = x.lines.findIndex(l => l.itemId === it.id)
      if (i >= 0) return { ...x, lines: x.lines.map((l, j) => (j === i ? { ...l, qty: l.qty + qty } : l)) }
      return { ...x, lines: [...x.lines, { itemId: it.id, name: it.name, price: it.price_paise, qty, stock: it.stock, discount: 0 }] }
    })
  const setQty = (i: number, qty: number) =>
    setCart(x => ({ ...x, lines: qty <= 0 ? x.lines.filter((_, j) => j !== i) : x.lines.map((l, j) => (j === i ? { ...l, qty } : l)) }))
  const count = cart.lines.reduce((s, l) => s + l.qty, 0)
  const inCart = (id: number) => cart.lines.findIndex(l => l.itemId === id)
  const gross = cart.lines.reduce((s, l) => s + l.price * l.qty, 0)

  // ---- server-side price preview (the server is the only source of truth for totals, tax and coupons) ----
  const body = useMemo(
    () => ({
      lines: cart.lines.map(l =>
        l.itemId
          ? { itemId: l.itemId, qty: l.qty, pricePaise: l.price, discountPaise: l.discount }
          : { name: l.name, qty: l.qty, pricePaise: l.price, discountPaise: l.discount },
      ),
      discountPaise: toPaise(cart.discount || '0') ?? 0,
      offerId: cart.offerId,
      couponCode: cart.offerId ? undefined : cart.coupon || undefined,
      interState: cart.interState,
      customerMobile: /^\d{10}$/.test(cart.customerMobile) ? cart.customerMobile : undefined,
    }),
    [cart.lines, cart.discount, cart.coupon, cart.offerId, cart.interState, cart.customerMobile],
  )
  useEffect(() => {
    if (!cart.lines.length) {
      setPreview(null)
      setPvErr('')
      return
    }
    let live = true
    const h = setTimeout(() => {
      post('/bills/preview', body).then(
        r => {
          if (live) {
            setPreview(r)
            setPriced(body)
            setPvErr('')
          }
        },
        e => {
          if (live) {
            setPreview(null)
            setPvErr(errMsg(e))
          }
        },
      )
    }, 300)
    return () => {
      live = false
      clearTimeout(h)
    }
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
  const newDraft = () => {
    draftId.current = crypto.randomUUID()
    localStorage.setItem(DRAFT_KEY, draftId.current)
    key.current = crypto.randomUUID()
    setCart(EMPTY)
    setOpen(false)
  }
  const openDraft = (d: any) => {
    draftId.current = d.id
    localStorage.setItem(DRAFT_KEY, d.id)
    key.current = crypto.randomUUID()
    setCart({ ...EMPTY, ...d.data })
    setDrafts(false)
    setOpen(true)
  }

  // ---- scan & voice ----
  const lookup = useCallback(async (c: string) => {
    try {
      const r = await get(`/items/lookup/${encodeURIComponent(c.trim())}`)
      add(r.item)
      toast(`${r.item.name} ${t('added')}`)
    } catch (e) {
      toast(errMsg(e), true)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const scan = async () => {
    try {
      const c = await scanCode()
      if (!isNative) setCodeSheet(true)
      else if (c) lookup(c)
    } catch (e: any) {
      toast(e.message, true)
    }
  }
  const voice = async () => {
    try {
      const s = await listen(lang)
      if (s) setQ(s)
    } catch (e: any) {
      toast(e.message, true)
    }
  }

  // ---- checkout ----
  const fresh = preview && priced === body // the total on screen belongs to this exact cart; an old total would be sent as the amount received
  const total = preview?.totals.total ?? gross
  const paidP = cart.paid === '' ? total : toPaise(cart.paid)
  const due = paidP === null ? 0 : Math.max(0, total - paidP)
  const checkout = async () => {
    if (paidP === null) return toast(t('Enter the amount received'), true)
    const r = await a.run(() =>
      post('/bills', {
        ...body,
        idempotencyKey: key.current,
        payMode: cart.payMode,
        amountPaidPaise: paidP,
        dueDate: due && cart.dueDate ? cart.dueDate : undefined,
        customerName: cart.customerName || undefined,
        notes: cart.notes || undefined,
      }),
    )
    if (!r) return
    del(`/drafts/${draftId.current}`).catch(() => {})
    draftId.current = crypto.randomUUID()
    localStorage.setItem(DRAFT_KEY, draftId.current)
    key.current = crypto.randomUUID()
    setCart(EMPTY)
    setOpen(false)
    nav(`/bills/${r.bill.id}`, { replace: true })
  }
  const needCustomer = due > 0 && !/^\d{10}$/.test(cart.customerMobile) // udhaar must be tied to a person

  const others = dl.data?.drafts.filter((d: any) => d.id !== draftId.current) ?? []

  if (!can('create_bill'))
    return (
      <Page title={t('New bill')}>
        <Empty icon="lock" text="Your role cannot create bills. Ask the shop owner." />
      </Page>
    )
  return (
    <Page
      title={t('New bill')}
      back="/"
      nav={false}
      right={
        <HeadBtn
          icon="folder_open"
          label={others.length ? `${t('Drafts')} (${others.length})` : 'Drafts'}
          onClick={() => setDrafts(true)}
        />
      }
      tools={
        <div className={items.data?.categories?.length ? 'pt-3' : 'py-3'}>
          <Search value={q} onChange={setQ} placeholder="Search item, SKU or barcode">
            <IconBtn icon="mic" label="Voice search" onClick={voice} className="text-slate-600" />
            <IconBtn icon="qr_code_scanner" label="Scan QR or barcode" onClick={scan} className="text-brand" />
          </Search>
          {items.data?.categories?.length > 0 && (
            <Tabs value={cat} onChange={setCat} items={[['', 'All'], ...items.data.categories.map((c: string) => [c, c] as const)]} />
          )}
        </div>
      }
      foot={
        count > 0 && (
          <Btn className="w-full justify-between" onClick={() => setOpen(true)} disabled={readOnly}>
            <span className="tnum">
              {count} {t('items')}, {rs(total)}
            </span>
            <span className="flex items-center gap-1">
              {t('Review bill')}
              <Icon n="chevron_right" />
            </span>
          </Btn>
        )
      }
    >
      {items.loading && !items.data && <Spinner />}
      {items.data && items.data.items.length === 0 && (
        <Empty
          icon="inventory_2"
          text={q ? 'No product matches your search.' : 'No products yet. Add products in Stock first.'}
          action={!q && can('edit_stock') ? <Btn onClick={() => nav('/stock/new')}>{t('Add product')}</Btn> : undefined}
        />
      )}
      {items.data?.items.length > 0 && (
        <Card className="py-0">
          {items.data.items.map((it: any) => {
            const i = inCart(it.id),
              none = it.stock <= 0 && !me?.shop.allow_negative_stock
            return (
              <div key={it.id} className="flex items-center gap-3 border-b border-slate-200 last:border-0">
                <button
                  onClick={() => add(it)}
                  disabled={none}
                  className="flex min-w-0 flex-1 items-center gap-3 py-3 text-left disabled:opacity-50"
                >
                  <Face square name={it.name} />
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{it.name}</span>
                    <span className="tnum text-[15px]">{rs(it.price_paise)}</span>
                    <span className={`ml-3 text-sm ${it.stock <= it.low_stock_at ? 'font-medium text-red-700' : 'text-slate-500'}`}>
                      {it.stock > 0 ? t('{n} left', { n: it.stock }) : t('Out of stock')}
                    </span>
                  </span>
                </button>
                {i >= 0 ? (
                  <Stepper qty={cart.lines[i].qty} set={n => setQty(i, n)} />
                ) : (
                  !none && (
                    <button
                      onClick={() => add(it)}
                      aria-label={`${t('Add')} ${it.name}`}
                      className="h-10 w-[120px] shrink-0 rounded-lg border border-brand text-[15px] font-semibold text-brand active:bg-brand-soft"
                    >
                      {t('Add')}
                    </button>
                  )
                )}
              </div>
            )
          })}
        </Card>
      )}

      <Sheet
        open={open}
        title="Review bill"
        onClose={() => setOpen(false)}
        foot={
          <>
            {pvErr && (
              <p role="alert" className="mb-3 text-[15px] font-medium text-red-700">
                {t(pvErr)}
              </p>
            )}
            {a.err?.code === 'INSUFFICIENT_STOCK' && (
              <p role="alert" className="mb-3 text-[15px] font-medium text-red-700">
                {t(a.err.message)}
              </p>
            )}
            <div className="flex gap-3">
              <Btn variant="ghost" onClick={newDraft}>
                {t('Clear')}
              </Btn>
              <Btn busy={a.busy} onClick={checkout} disabled={!fresh || needCustomer || readOnly} className="flex-1">
                <span className="tnum">
                  {t('Create bill')}, {rs(total)}
                </span>
              </Btn>
            </div>
          </>
        }
      >
        <div className="mb-5">
          {cart.lines.map((l, i) => (
            <div key={i} className="flex items-center gap-3 border-b border-slate-200 py-2">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{l.name}</p>
                <p className="tnum text-sm text-slate-500">
                  {l.qty} × {rs(l.price)} = {rs(l.price * l.qty)}
                </p>
                {l.stock !== undefined && l.qty > l.stock && !me?.shop.allow_negative_stock && (
                  <p className="text-[13px] font-medium text-red-700">{t('Only {n} in stock', { n: l.stock })}</p>
                )}
              </div>
              <Stepper qty={l.qty} set={n => setQty(i, n)} />
            </div>
          ))}
        </div>

        <h3 className="mb-2 font-semibold">{t('Customer')}</h3>
        <div className="grid grid-cols-2 gap-x-3">
          <Field
            label="Customer mobile"
            type="tel"
            inputMode="numeric"
            maxLength={10}
            value={cart.customerMobile}
            onChange={e => patch({ customerMobile: e.target.value.replace(/\D/g, '') })}
            error={needCustomer ? 'Needed to record udhaar' : undefined}
          />
          <Field label="Customer name" value={cart.customerName} onChange={e => patch({ customerName: e.target.value })} />
        </div>
        {liveOffers.length > 0 && (
          <>
            <h3 className="mb-2 font-semibold">{t('Offers')}</h3>
            <ChipRow className="mb-4">
              {liveOffers.map((o: any) => (
                <Chip
                  key={o.id}
                  on={cart.offerId === o.id}
                  onClick={() => patch({ offerId: cart.offerId === o.id ? undefined : o.id, coupon: '' })}
                >
                  {o.name}
                </Chip>
              ))}
            </ChipRow>
            {preview?.couponDiscount > 0 && (
              <p className="-mt-2 mb-4 text-[15px] font-medium text-green-800">{t('Offer saves {v}', { v: rs(preview.couponDiscount) })}</p>
            )}
          </>
        )}
        <details className="mb-5 border-y border-slate-200" open={!!(cart.coupon || cart.discount || cart.interState) || undefined}>
          <summary className="flex h-12 cursor-pointer list-none items-center justify-between text-[15px] font-medium">
            {t('Discount, coupon or other state')}
            <Icon n="expand_more" className="text-slate-500" />
          </summary>
          <div className="grid grid-cols-2 gap-x-3 pt-1">
            <Field
              label="Extra discount (₹)"
              inputMode="decimal"
              value={cart.discount}
              onChange={e => patch({ discount: e.target.value })}
            />
            <Field
              label="Coupon code"
              value={cart.coupon}
              onChange={e => patch({ coupon: e.target.value.toUpperCase(), offerId: undefined })}
            />
          </div>
          <Switch
            label="Customer is in another state (IGST)"
            checked={cart.interState}
            onChange={e => patch({ interState: e.target.checked })}
          />
        </details>

        <h3 className="mb-2 font-semibold">{t('Payment')}</h3>
        <ChipRow className="mb-4">
          {MODES.map(m => (
            <Chip key={m} on={cart.payMode === m} onClick={() => patch({ payMode: m })}>
              {t(modeName(m))}
            </Chip>
          ))}
        </ChipRow>
        <Field
          label="Amount received (₹)"
          inputMode="decimal"
          placeholder={fromPaise(total)}
          value={cart.paid}
          onChange={e => patch({ paid: e.target.value })}
          hint={due > 0 ? undefined : 'Leave empty if paid in full'}
        />
        {due > 0 && (
          <>
            <p className="-mt-2 mb-4 flex justify-between rounded-lg bg-amber-100 px-3 py-2 text-[15px] font-medium text-amber-950">
              <span>{t('Goes to udhaar')}</span>
              <span className="tnum">{rs(due)}</span>
            </p>
            <Field label="Due date" type="date" min={today()} value={cart.dueDate} onChange={e => patch({ dueDate: e.target.value })} />
          </>
        )}

        {preview && (
          <div className="border-t border-slate-200 pt-3">
            <Sum l="Subtotal" v={preview.totals.sub} />
            {(
              [
                ['Discount', -preview.totals.disc],
                ['CGST', preview.totals.cgst],
                ['SGST', preview.totals.sgst],
                ['IGST', preview.totals.igst],
                ['Round off', preview.totals.roundOff],
              ] as const
            )
              .filter(r => r[1])
              .map(([l, v]) => (
                <Sum key={l} l={l} v={v} />
              ))}
            <Sum l="Total" v={preview.totals.total} bold rule tone="!text-xl" />
          </div>
        )}
      </Sheet>

      <Sheet
        open={drafts}
        title="Saved drafts"
        onClose={() => setDrafts(false)}
        foot={
          <Btn
            variant="soft"
            className="w-full"
            onClick={() => {
              newDraft()
              setDrafts(false)
            }}
          >
            {t('Start a new bill')}
          </Btn>
        }
      >
        {others.length === 0 && <Empty icon="draft" text="No other drafts. Your current bill saves itself as you type." />}
        {others.map((d: any) => (
          <div key={d.id} className="flex items-center gap-3 border-b border-slate-200 last:border-0">
            <button className="min-w-0 flex-1 py-3 text-left" onClick={() => openDraft(d)}>
              <p className="truncate font-medium">{d.label || t('Draft')}</p>
              <p className="text-sm text-slate-500">{new Date(d.updated_at).toLocaleString('en-IN')}</p>
            </button>
            <IconBtn icon="delete" label="Delete draft" className="text-slate-500" onClick={() => del(`/drafts/${d.id}`).then(dl.reload)} />
          </div>
        ))}
      </Sheet>

      <Sheet open={codeSheet} title="Type the code" onClose={() => setCodeSheet(false)}>
        <form
          onSubmit={e => {
            e.preventDefault()
            lookup(code)
            setCode('')
            setCodeSheet(false)
          }}
        >
          <Field label="QR, barcode or SKU" value={code} onChange={e => setCode(e.target.value)} autoFocus />
          <Btn type="submit" disabled={!code.trim()} className="w-full">
            {t('Find product')}
          </Btn>
        </form>
      </Sheet>
    </Page>
  )
}
function Stepper({ qty, set }: { qty: number; set: (n: number) => void }) {
  const { t } = useI18n()
  const b = 'flex h-10 w-10 items-center justify-center text-brand active:bg-brand-tint'
  return (
    <div className="flex w-[120px] shrink-0 overflow-hidden rounded-lg bg-brand-soft">
      <button onClick={() => set(qty - 1)} aria-label={t('Less')} className={b}>
        <Icon n="remove" />
      </button>
      <span className="tnum flex flex-1 items-center justify-center font-semibold">{qty}</span>
      <button onClick={() => set(qty + 1)} aria-label={t('Add one')} className={b}>
        <Icon n="add" />
      </button>
    </div>
  )
}
