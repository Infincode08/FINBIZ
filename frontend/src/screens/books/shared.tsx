import { ACCOUNTS } from '../../../../backend/src/books'
import { rs } from '../../lib/money'
import { Failed, Spinner } from '../../ui'

export const MODES = ['cash', 'upi', 'card', 'bank', 'other']
export type Books = { startsOn: string; lockedTo: string | null; canEdit: boolean; heads: { id: number; name: string; kind: string }[] }
export const Loading = ({ d }: { d: { loading: boolean; data?: unknown; error?: any; reload: () => void } }) => (
  <>
    {d.loading && !d.data && <Spinner />}
    {d.error && <Failed e={d.error} retry={d.reload} />}
  </>
)
export const side = (n: number) => `${rs(Math.abs(n))} ${n < 0 ? 'Cr' : 'Dr'}`

export const accountsOf = (books: Books) => [
  ...Object.entries(ACCOUNTS).map(([k, v]) => [k, v[0] as string]),
  ...books.heads.map(h => [`exp:${h.id}`, h.name]),
]
