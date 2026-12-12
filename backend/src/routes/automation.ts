import { Router } from 'express'
import { z } from 'zod'
import { db } from '../db'
import { requireShop } from '../auth'
import { h, parse } from '../util'

export const automation = Router()

automation.get('/automation', h(async (req, res) => {
  const [rules, log] = await Promise.all([
    db('automation_rules').where({ shop_id: req.auth.shopId }).orderBy('id'),
    db('automation_log').where({ shop_id: req.auth.shopId }).where('created_at', '>=', db.raw("date_trunc('day', now())")).orderBy('created_at', 'desc'),
  ])
  res.json({ rules, log })
}))

automation.put('/automation/:key', requireShop('owner'), h(async (req, res) => {
  const b = parse(z.object({ enabled: z.boolean(), schedule: z.string().min(1), config: z.record(z.string(), z.unknown()) }).partial(), req.body)
  const [r] = await db('automation_rules').where({ shop_id: req.auth.shopId, key: req.params.key })
    .update({ enabled: b.enabled, schedule: b.schedule, config: b.config && JSON.stringify(b.config) }).returning('*')
  if (!r) return res.status(404).json({ error: 'Rule not found' })
  res.json({ rule: r })
}))

// Plans screen. Payments happen on the website, not in the app (App Store rules).
automation.get('/plans', (_req, res) => {
  res.json({ plans: [
    { id: 'free', name: 'Free', monthly: 0, yearly: 0, features: ['1 device', '50 bills/month', 'Basic reports'] },
    { id: 'basic', name: 'Basic', monthly: 19900, yearly: 190800, features: ['Unlimited bills', 'Inventory management', 'Udhaar reminders'] },
    { id: 'pro', name: 'Pro', monthly: 49900, yearly: 478800, popular: true, features: ['P&L & advanced reports', 'Offers & discounts', 'Staff & role permissions', 'Automation centre', 'Multiple devices'] },
  ] })
})
