// What more.ts needs from the rest of the demo.
import { ApiError } from '../lib/api'
import { today } from '../lib/money'
import { stockIn, stockMove } from './actions'
import type { Ctx } from './more'
import { bad, db, nid, notFound, notInDemo, nowIso, ymd } from './store'
import { shopRow } from './views'

export const ctx = (q = new URLSearchParams()): Ctx => ({
  db,
  q,
  today: today(),
  ymd,
  nid,
  nowIso,
  shop: shopRow,
  move: stockMove,
  moveIn: stockIn,
  bad,
  missing: notFound,
  notInDemo,
  refuse: (s, m, code) => new ApiError(s, m, code),
})
