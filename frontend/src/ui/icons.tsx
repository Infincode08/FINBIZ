// Icons, logo and faces.

export const Icon = ({ n, className = '' }: { n: string; className?: string }) => (
  <span className={`material-symbols-outlined ${className}`} aria-hidden="true">
    {n}
  </span>
)

export const Mark = ({ className = '' }: { className?: string }) => (
  <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
    <rect width="32" height="32" rx="7" fill="#0B55C4" />
    <path fill="#fff" d="M9 6h14v20l-2.33-2-2.34 2L16 24l-2.33 2-2.34-2L9 26z" />
    <path fill="#0A2550" d="M13 10h6v2h-2v6h2v2h-6v-2h2v-6h-2z" />
  </svg>
)
export const Spinner = () => (
  <div className="flex justify-center py-10">
    <Icon n="progress_activity" className="animate-spin text-[32px] text-brand" />
  </div>
)
const TINTS = ['bg-blue-100 text-blue-800', 'bg-teal-100 text-teal-800', 'bg-violet-100 text-violet-800', 'bg-orange-100 text-orange-800']
/** Initials of a person (round) or a product (`square`), always in the same colour, so a name is found faster in a long list. */
export const Face = ({ name, square }: { name?: string | null; square?: boolean }) => {
  const words = (name ?? '').split(/\s+/).filter(w => /^\p{L}/u.test(w)),
    key = [...(name ?? '')].reduce((n, c) => n + c.codePointAt(0)!, 0)
  return (
    <span
      aria-hidden="true"
      className={`flex h-10 w-10 shrink-0 items-center justify-center text-[15px] font-semibold uppercase ${square ? 'rounded-lg' : 'rounded-full'} ${words.length ? TINTS[key % TINTS.length] : 'bg-slate-100 text-slate-500'}`}
    >
      {words.length ? (
        words
          .slice(0, 2)
          .map(w => [...w][0])
          .join('')
      ) : (
        <Icon n={square ? 'inventory_2' : 'person'} className="text-[22px]" />
      )}
    </span>
  )
}
/** A menu or shortcut icon on its pale blue tile. */
export const Tile = ({ n }: { n: string }) => (
  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
    <Icon n={n} className="text-[22px]" />
  </span>
)
