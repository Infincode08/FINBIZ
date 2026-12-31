// Bills: every route under /bills and /drafts.
import { Router } from 'express'
import { create } from './create'
import { drafts } from './drafts'
import { list } from './list'
import { undo } from './undo'

export const bills = Router()
bills.use(create, list, undo, drafts)
