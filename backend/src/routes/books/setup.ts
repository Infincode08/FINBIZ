// Opening the accounts.
import { Router } from 'express'
import { z } from 'zod'
import { audit } from '../../guard'
import { headsOf, known, sync } from '../../journal'
import { can } from '../../perm'
import { h, httpError, localDate, paise, parse, ymd } from '../../util'
import { keep, see } from './shared'

export const setup = Router()

setup.get(
  '/books',
  h(async (req, res) => {
    await see(req)
    const k = req.db,
      sid = req.auth.shopId!,
      b = await k('books').where({ shop_id: sid }).first('starts_on', 'opening', 'locked_to')
    const more = b ? await sync(k, sid, req.auth.timezone, req.auth.userId) : false
    res.json({
      open: !!b,
      startsOn: b?.starts_on,
      opening: b?.opening,
      lockedTo: b?.locked_to,
      catchingUp: more,
      heads: await headsOf(k, sid),
      canEdit: await can(req, 'manage_settings'),
    })
  }),
)
const firstOfMonth = ymd.refine(d => d.endsWith('-01'), 'Accounts start on the first day of a month')
setup.get(
  '/books/known',
  h(async (req, res) => {
    await see(req)
    res.json(await known(req.db, req.auth.shopId!, parse(firstOfMonth, req.query.startsOn), req.auth.timezone))
  }),
)
setup.post(
  '/books/open',
  h(async (req, res) => {
    await keep(req)
    const money = paise.default(0)
    const { startsOn, ...opening } = parse(
      z.object({
        startsOn: firstOfMonth,
        cash: money,
        bank: money,
        other: money,
        fixedAssets: money,
        loans: money,
        gstCredit: money,
        gstDue: money,
      }),
      req.body,
    )
    const k = req.db,
      sid = req.auth.shopId!
    if (startsOn > localDate(req.auth.timezone)) throw httpError(400, 'The start date cannot be in the future')
    const was = await k('books').where({ shop_id: sid }).first('starts_on', 'locked_to')
    if (was && was.starts_on !== startsOn) throw httpError(409, 'The start date of the accounts cannot be changed', 'BOOKS_OPEN')
    if (was?.locked_to) throw httpError(409, 'A year is closed, so the opening balances cannot change', 'YEAR_CLOSED')
    await k('books')
      .insert({ shop_id: sid, starts_on: startsOn, opening: JSON.stringify(opening), created_by: req.auth.userId })
      .onConflict('shop_id')
      .merge(['opening'])
    await audit(k, { type: 'user', id: req.auth.userId }, 'books.open', { shopId: sid, meta: { startsOn, ...opening } })
    res.status(201).json({ startsOn, catchingUp: await sync(k, sid, req.auth.timezone, req.auth.userId) })
  }),
)
