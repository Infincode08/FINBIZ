import { useState } from 'react'
import { post, put, useApi } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { BRANCH_KEY } from '../lib/token'
import {
  Btn,
  Card,
  Chip,
  ChipRow,
  Failed,
  Field,
  HeadBtn,
  IconBtn,
  Page,
  Pill,
  Row,
  Section,
  Select,
  Sheet,
  Spinner,
  toast,
  useAction,
} from '../ui'

export default function Branches() {
  const { t } = useI18n()
  const { me, can, readOnly } = useAuth()
  const d = useApi('/branches'),
    [edit, setEdit] = useState<any>(null),
    [move, setMove] = useState(false)
  const x = d.data,
    owner = me?.role === 'owner' && !readOnly
  // The branch this phone works in: every bill, expense and stock change made here belongs to it.
  const work = (id: number | null) => {
    if (id) localStorage.setItem(BRANCH_KEY, String(id))
    else localStorage.removeItem(BRANCH_KEY)
    d.reload()
    toast(t('Saved'))
  }
  const all = x ? [...(x.pinned ? [] : [{ id: null, name: x.main, active: true }]), ...x.branches] : []
  return (
    <Page
      title={t('Branches')}
      back="/more"
      right={owner ? <HeadBtn icon="add" label="Add branch" onClick={() => setEdit({ name: '', address: '' })} /> : null}
    >
      {d.loading && !x && <Spinner />}
      {d.error && <Failed e={d.error} retry={d.reload} />}
      {x && (
        <>
          <Section title="This phone works in">
            <ChipRow>
              {all
                .filter((b: any) => b.active)
                .map((b: any) => (
                  <Chip key={b.id ?? 0} on={x.here === b.id} onClick={() => !x.pinned && work(b.id)}>
                    {b.name}
                  </Chip>
                ))}
            </ChipRow>
            <p className="mt-2 text-[13px] text-slate-500">
              {t(
                x.pinned
                  ? 'The owner has tied you to this branch.'
                  : 'Bills, expenses and stock entered on this phone belong to this branch.',
              )}
            </p>
          </Section>
          <Section title="Branches">
            <Card className="py-0">
              {all.map((b: any) => (
                <Row
                  key={b.id ?? 0}
                  left={b.name}
                  sub={b.address}
                  onClick={owner ? () => setEdit(b) : undefined}
                  right={b.active ? undefined : <Pill>{t('Closed')}</Pill>}
                />
              ))}
            </Card>
          </Section>
          {can('edit_stock') && !readOnly && all.length > 1 && (
            <Btn className="w-full" onClick={() => setMove(true)}>
              {t('Move stock between branches')}
            </Btn>
          )}
          {edit && (
            <BranchSheet
              b={edit}
              onClose={() => setEdit(null)}
              done={() => {
                setEdit(null)
                d.reload()
              }}
            />
          )}
          {move && (
            <Transfer
              branches={all.filter((b: any) => b.active)}
              here={x.here}
              onClose={() => setMove(false)}
              done={() => setMove(false)}
            />
          )}
        </>
      )}
    </Page>
  )
}
function BranchSheet({ b, onClose, done }: { b: any; onClose: () => void; done: () => void }) {
  const { t } = useI18n()
  const a = useAction(),
    main = b.id === null
  const [name, setName] = useState(b.name),
    [address, setAddress] = useState(b.address ?? '')
  const save = async (extra: object = {}) => {
    const body = main ? { name } : { name, address: address || undefined, ...extra }
    if (
      await a.run(() => (main ? put('/branches/main', body) : b.id ? put(`/branches/${b.id}`, body) : post('/branches', body)), t('Saved'))
    )
      done()
  }
  return (
    <Sheet open title={b.id === undefined ? 'Add branch' : 'Branch'} onClose={onClose}>
      <Field label="Name" value={name} onChange={e => setName(e.target.value)} error={a.fields.name} />
      {!main && <Field label="Address" value={address} onChange={e => setAddress(e.target.value)} />}
      <Btn busy={a.busy} className="w-full" onClick={() => save()}>
        {t('Save')}
      </Btn>
      {!!b.id && (
        <Btn variant="ghost" busy={a.busy} className="mt-2 w-full" onClick={() => save({ active: !b.active })}>
          {t(b.active ? 'Close this branch' : 'Open this branch again')}
        </Btn>
      )}
    </Sheet>
  )
}
function Transfer({ branches, here, onClose, done }: { branches: any[]; here: number | null; onClose: () => void; done: () => void }) {
  const { t } = useI18n()
  const a = useAction(),
    val = (id: number | null) => (id === null ? '' : String(id))
  const [from, setFrom] = useState(val(here)),
    [to, setTo] = useState(val(branches.find(b => b.id !== here)?.id ?? null)),
    [q, setQ] = useState(''),
    [lines, setLines] = useState<{ itemId: number; name: string; qty: string }[]>([])
  const items = useApi(q ? `/items?limit=8&q=${encodeURIComponent(q)}` : null)
  const save = async () => {
    if (from === to) return toast(t('Pick two different branches'), true)
    const ls = lines.map(l => ({ itemId: l.itemId, qty: Number(l.qty) }))
    if (ls.some(l => !Number.isInteger(l.qty) || l.qty < 1)) return toast(t('Enter whole numbers'), true)
    if (
      await a.run(
        () => post('/branches/transfer', { from: from ? Number(from) : null, to: to ? Number(to) : null, lines: ls }),
        t('Stock moved'),
      )
    )
      done()
  }
  const options = branches.map(b => (
    <option key={b.id ?? 0} value={val(b.id)}>
      {b.name}
    </option>
  ))
  return (
    <Sheet
      open
      title="Move stock between branches"
      onClose={onClose}
      foot={
        <Btn busy={a.busy} disabled={!lines.length} className="w-full" onClick={save}>
          {t('Move stock')}
        </Btn>
      }
    >
      <div className="grid grid-cols-2 gap-x-3">
        <Select label="From" value={from} onChange={e => setFrom(e.target.value)}>
          {options}
        </Select>
        <Select label="To" value={to} onChange={e => setTo(e.target.value)}>
          {options}
        </Select>
      </div>
      <Field label="Add product" placeholder={t('Search product')} value={q} onChange={e => setQ(e.target.value)} />
      {items.data?.items.map((i: any) => (
        <button
          key={i.id}
          type="button"
          className="block h-11 w-full border-b border-slate-200 text-left text-[15px] font-medium"
          onClick={() => {
            if (!lines.some(l => l.itemId === i.id)) setLines([...lines, { itemId: i.id, name: i.name, qty: '1' }])
            setQ('')
          }}
        >
          {i.name}
        </button>
      ))}
      {lines.map((l, i) => (
        <div key={l.itemId} className="mb-2 flex items-center gap-2">
          <span className="min-w-0 flex-1 truncate text-sm">{l.name}</span>
          <input
            aria-label={t('Quantity')}
            inputMode="numeric"
            value={l.qty}
            onChange={e => setLines(lines.map((x, j) => (j === i ? { ...x, qty: e.target.value } : x)))}
            className="h-11 w-20 rounded-lg border-slate-300"
          />
          <IconBtn icon="close" label="Remove" onClick={() => setLines(lines.filter((_, j) => j !== i))} />
        </div>
      ))}
    </Sheet>
  )
}

/** "Which branch does this person belong to", shown only once the shop has branches. */
export function BranchSelect({ label, value, onChange }: { label: string; value: number | null; onChange: (v: number | null) => void }) {
  const { t } = useI18n()
  const d = useApi('/branches'),
    list = d.data?.branches.filter((b: any) => b.active) ?? []
  if (!list.length) return null
  return (
    <Select label={label} value={value ?? ''} onChange={e => onChange(e.target.value ? Number(e.target.value) : null)}>
      <option value="">{d.data.main || t('Main shop')}</option>
      {list.map((b: any) => (
        <option key={b.id} value={b.id}>
          {b.name}
        </option>
      ))}
    </Select>
  )
}
