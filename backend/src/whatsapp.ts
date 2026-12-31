import crypto from 'node:crypto'
import { config } from './config'
import { sys } from './db'

// WhatsApp Business Cloud API (Meta). Without WA_TOKEN + WA_PHONE_NUMBER_ID nothing is sent and nothing is logged as sent:
// the app falls back to a wa.me share link that the shopkeeper sends manually (logged as 'manual_share').
export const waConfigured = () => !!(config.whatsapp.token && config.whatsapp.phoneNumberId)

const TEMPLATES = {
  invoice: { name: 'infincode_invoice', params: ['name', 'billNo', 'amount', 'shop'] },
  offer: { name: 'infincode_offer', params: ['name', 'offer', 'code', 'shop'] },
  udhaar_reminder: { name: 'infincode_udhaar_reminder', params: ['name', 'amount', 'shop'] },
  update: { name: 'infincode_update', params: ['name', 'message', 'shop'] },
} as const
export type WaKind = keyof typeof TEMPLATES

export async function sendTemplate(o: {
  shopId: number
  customerId?: number
  to: string
  kind: WaKind
  lang: 'en' | 'hi'
  params: Record<string, string>
}) {
  const t = TEMPLATES[o.kind]
  const to = '91' + o.to.slice(-10)
  const payload = { template: t.name, lang: o.lang, params: o.params }
  const log = (status: string, extra: { id?: string; error?: string } = {}) =>
    sys(k =>
      k('whatsapp_logs').insert({
        shop_id: o.shopId,
        customer_id: o.customerId,
        to_mobile: to,
        kind: o.kind,
        template: t.name,
        language: o.lang,
        status,
        provider_message_id: extra.id,
        error: extra.error,
        payload: JSON.stringify(payload),
      }),
    )
  if (!waConfigured()) {
    await log('failed', { error: 'WhatsApp is not configured' })
    return { ok: false as const, error: 'WhatsApp is not configured for this platform yet' }
  }
  const r = await fetch(`https://graph.facebook.com/${config.whatsapp.apiVersion}/${config.whatsapp.phoneNumberId}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${config.whatsapp.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to,
      type: 'template',
      template: {
        name: t.name,
        language: { code: o.lang === 'hi' ? 'hi' : 'en' },
        components: [{ type: 'body', parameters: t.params.map(p => ({ type: 'text', text: o.params[p] ?? '' })) }],
      },
    }),
  }).catch(e => ({ ok: false, json: async () => ({ error: { message: String(e) } }) }) as unknown as Response)
  const d = (await r.json()) as { messages?: { id: string }[]; error?: { message?: string } }
  if (r.ok && d.messages?.[0]) {
    await log('sent', { id: d.messages[0].id })
    return { ok: true as const, id: d.messages[0].id }
  }
  await log('failed', { error: d.error?.message ?? 'Send failed' })
  return { ok: false as const, error: d.error?.message ?? 'Send failed' }
}

/** Verifies Meta's X-Hub-Signature-256 on webhook calls. */
export function validSignature(rawBody: Buffer, header?: string) {
  if (!config.whatsapp.appSecret || !header) return false
  const mac = 'sha256=' + crypto.createHmac('sha256', config.whatsapp.appSecret).update(rawBody).digest('hex')
  return header.length === mac.length && crypto.timingSafeEqual(Buffer.from(header), Buffer.from(mac))
}
export const manualLink = (to: string, text: string) => `https://wa.me/91${to.slice(-10)}?text=${encodeURIComponent(text)}`
