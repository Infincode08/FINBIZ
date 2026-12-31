// Panels that slide up from the bottom.
import { type ReactNode, useEffect, useState } from 'react'
import { useT } from '../lib/i18n'
import { Btn, IconBtn } from './form'

/** `foot` keeps the sheet's main action visible however long the form is. */
export function Sheet({
  open,
  title,
  onClose,
  children,
  foot,
}: {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  foot?: ReactNode
}) {
  const t = useT()
  useEffect(() => {
    if (!open) return
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-brand-dark/60" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t(title)}
        onClick={e => e.stopPropagation()}
        className="sheet-in flex max-h-[92%] w-full max-w-2xl flex-col rounded-t-2xl bg-white pb-safe"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 py-2 pl-4 pr-2">
          <h2 className="min-w-0 truncate text-lg font-semibold">{t(title)}</h2>
          <IconBtn icon="close" label="Close" onClick={onClose} />
        </div>
        <div className="overflow-y-auto px-4 py-4">{children}</div>
        {foot && <div className="shrink-0 border-t border-slate-200 px-4 py-3">{foot}</div>}
      </div>
    </div>
  )
}

/** Asks before doing something that cannot be undone. */
export function Confirm({
  open,
  title,
  text,
  ok,
  danger,
  onOk,
  onClose,
  children,
}: {
  open: boolean
  title: string
  text: string
  ok: string
  danger?: boolean
  onOk: () => void | Promise<void>
  onClose: () => void
  children?: ReactNode
}) {
  const t = useT()
  const [busy, setBusy] = useState(false)
  return (
    <Sheet open={open} title={title} onClose={onClose}>
      <p className="mb-4 text-[15px] text-slate-600">{t(text)}</p>
      {children}
      <div className="grid grid-cols-2 gap-3">
        <Btn variant="ghost" onClick={onClose}>
          {t('Cancel')}
        </Btn>
        <Btn
          variant={danger ? 'danger' : 'primary'}
          busy={busy}
          onClick={async () => {
            setBusy(true)
            try {
              await onOk()
            } finally {
              setBusy(false)
            }
          }}
        >
          {t(ok)}
        </Btn>
      </div>
    </Sheet>
  )
}
