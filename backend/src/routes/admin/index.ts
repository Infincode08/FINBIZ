// Platform-owner API. Separate login, separate session table, separate allowed origins. A shopkeeper token is not
// accepted here (different table), and every handler below uses sys() only after requireAdmin has passed.
import { Router } from 'express'
import { account } from './account'
import { requireAdmin } from './guard'
import { login } from './login'
import { logs } from './logs'
import { payments } from './payments'
import { settings } from './settings'
import { shops } from './shops'

export const admin = Router()
admin.use(login)
admin.use('/admin', requireAdmin) // everything below needs an admin session
admin.use(account, shops, payments, settings, logs)
