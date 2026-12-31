import express, { Router } from 'express'
import { z } from 'zod'
import { config } from '../config'
import { sys } from '../db'
import { must } from '../perm'
import { manualLink, sendTemplate, validSignature, waConfigured } from '../whatsapp'
import { rs } from '../bill'
import { ah, h, httpError, mobile, page, parse } from '../util'

export const whatsapp = Router()

whatsapp.get(
  '/whatsapp/status',
  h(async (req, res) => {
    res.json({ configured: waConfigured() })
  }),
)
whatsapp.get(
  '/whatsapp/logs',
  h(async (req, res) => {
    const { limit, offset } = page(req.query)
    res.json({ logs: await req.db('whatsapp_logs').where({ shop_id: req.auth.shopId }).orderBy('id', 'desc').limit(limit).offset(offset) })
  }),
)

// Sends an approved template through the official API when configured; otherwise returns a manual wa.me link and logs
// it as a manual share. A message is only ever shown as "sent" when the provider accepted it.
whatsapp.post(
  '/whatsapp/send',
  h(async (req, res) => {
    const b = parse(
      z.object({
        kind: z.enum(['invoice', 'offer', 'udhaar_reminder', 'update']),
        customerId: z.number().int().positive().optional(),
        to: mobile.optional(),
        lang: z.enum(['en', 'hi']).default('en'),
        billId: z.number().int().positive().optional(),
        offerId: z.number().int().positive().optional(),
        message: z.string().max(300).optional(),
      }),
      req.body,
    )
    await must(req, b.kind === 'offer' ? 'manage_offers' : 'manage_customers')
    const k = req.db,
      sid = req.auth.shopId!
    const c = b.customerId ? await k('customers').where({ shop_id: sid, id: b.customerId }).first() : null
    const to = b.to ?? c?.whatsapp ?? c?.mobile
    if (!to) throw httpError(400, 'No WhatsApp number for this customer', 'VALIDATION')
    if (c && !c.whatsapp_opt_in && b.kind !== 'invoice')
      throw httpError(409, 'This customer has not agreed to WhatsApp messages. Turn on consent on their profile first.', 'NO_CONSENT')
    const shop = await k('shops').where({ id: sid }).first('name')
    const name = c?.name ?? 'Customer'
    let text = '',
      params: Record<string, string> = { name, shop: shop.name }
    if (b.kind === 'invoice') {
      const bill = await k('bills').where({ shop_id: sid, id: b.billId }).first()
      if (!bill) throw httpError(404, 'Bill not found', 'NOT_FOUND')
      params = { ...params, billNo: bill.bill_no, amount: rs(bill.total) }
      text = `Hello ${name}, thank you for shopping at ${shop.name}. Bill ${bill.bill_no}, total ${rs(bill.total)}.`
    } else if (b.kind === 'offer') {
      const o = await k('offers').where({ shop_id: sid, id: b.offerId }).first()
      if (!o) throw httpError(404, 'Offer not found', 'NOT_FOUND')
      params = { ...params, offer: o.name, code: o.code ?? '-' }
      text = `Hello ${name}, ${shop.name} offer: ${o.name}${o.code ? ` (code ${o.code})` : ''}.`
    } else if (b.kind === 'udhaar_reminder') {
      const bal = c
        ? ((await k('khata_entries').where({ shop_id: sid, customer_id: c.id }).sum<{ s: number }[]>('amount as s').first())?.s ?? 0)
        : 0
      if (bal <= 0) throw httpError(409, 'This customer has nothing pending', 'NOTHING_DUE')
      params = { ...params, amount: rs(bal) }
      text = `Hello ${name}, a gentle reminder: ${rs(bal)} is pending at ${shop.name}. Thank you.`
    } else {
      params = { ...params, message: b.message ?? '' }
      text = b.message ?? ''
    }
    if (!waConfigured()) {
      await k('whatsapp_logs').insert({
        shop_id: sid,
        customer_id: c?.id,
        to_mobile: '91' + to,
        kind: b.kind,
        language: b.lang,
        status: 'manual_share',
        payload: JSON.stringify({ text }),
      })
      return void res.json({
        sent: false,
        configured: false,
        manualLink: manualLink(to, text),
        message: 'WhatsApp API is not configured. Open the link to send it yourself.',
      })
    }
    const r = await sendTemplate({ shopId: sid, customerId: c?.id, to, kind: b.kind, lang: b.lang, params })
    if (!r.ok) throw httpError(502, r.error, 'WHATSAPP_FAILED')
    res.json({ sent: true, configured: true, messageId: r.id })
  }),
)

// Meta webhook: verification handshake + delivery status updates (signature checked).
export const whatsappWebhook = Router()
whatsappWebhook.get('/webhooks/whatsapp', (req, res) => {
  if (req.query['hub.mode'] === 'subscribe' && config.whatsapp.verifyToken && req.query['hub.verify_token'] === config.whatsapp.verifyToken)
    return void res.send(String(req.query['hub.challenge']))
  res.sendStatus(403)
})
whatsappWebhook.post(
  '/webhooks/whatsapp',
  express.raw({ type: '*/*', limit: '1mb' }),
  ah(async (req, res) => {
    if (!validSignature(req.body, req.headers['x-hub-signature-256'] as string)) return void res.sendStatus(401)
    const d = JSON.parse(req.body.toString()) as {
      entry?: { changes?: { value?: { statuses?: { id: string; status: string; errors?: { title: string }[] }[] } }[] }[]
    }
    for (const e of d.entry ?? [])
      for (const c of e.changes ?? [])
        for (const s of c.value?.statuses ?? [])
          await sys(k =>
            k('whatsapp_logs')
              .where({ provider_message_id: s.id })
              .update({ status: s.status, error: s.errors?.[0]?.title, updated_at: k.fn.now() }),
          )
    res.sendStatus(200)
  }),
)
