import { Router } from 'express'
import { roles } from '../auth'
import { addSample, removeSample, sampleState } from '../sample'
import { ah, h } from '../util'
import type { Request } from 'express'

/** Sample data in the shop itself, so every feature can be tried. Owner only. */
export const sample = Router()
const who = (req: Request) => ({ shopId: req.auth.shopId!, userId: req.auth.userId, tz: req.auth.timezone })

sample.get(
  '/sample',
  roles(),
  h(async (req, res) => res.json(await sampleState(req.db, req.auth.shopId!))),
)
sample.post(
  '/sample',
  roles(),
  ah(async (req, res) => res.status(201).json({ added: await addSample(who(req)) })),
)
sample.delete(
  '/sample',
  roles(),
  ah(async (req, res) => {
    await removeSample(who(req), req.query.own === 'yes')
    res.status(204).end()
  }),
)
