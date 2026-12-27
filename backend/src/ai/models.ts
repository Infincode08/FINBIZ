import { z } from 'zod'
import { config } from '../config'
import { db } from '../db'
import { localDate } from '../util'

// Asks a provider which read tools answer a masked question. It never sees shop records and never writes the answer.

export const TOOLS = ['today', 'report', 'profile', 'customers', 'bills', 'bill', 'stock', 'expenses', 'purchases', 'suppliers', 'offers', 'employees', 'whatsapp', 'tokens', 'qr', 'backups'] as const
export const PERIODS = ['today', 'yesterday', 'this_week', 'last_week', 'this_month', 'last_month', 'last_7_days', 'last_30_days', 'this_year', 'dates'] as const
const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(s => !Number.isNaN(+new Date(s)) && new Date(s).toISOString().startsWith(s))
export const stepBody = z.object({
  tool: z.enum(TOOLS), who: z.string().max(80).nullish(), filter: z.string().max(30).nullish(), period: z.enum(PERIODS).nullish().catch(null),
  from: ymd.nullish().catch(null), to: ymd.nullish().catch(null),
})
export type Step = z.infer<typeof stepBody>
export const planBody = z.object({ steps: z.array(stepBody).max(4) })

const nullable = (o: object = {}) => ({ type: ['string', 'null'], ...o })
const SCHEMA = {
  type: 'object', additionalProperties: false, required: ['steps'], properties: { steps: { type: 'array', items: {
    type: 'object', additionalProperties: false, required: ['tool', 'who', 'filter', 'period', 'from', 'to'],
    properties: { tool: { type: 'string', enum: TOOLS }, who: nullable(), filter: nullable(), period: nullable({ enum: [...PERIODS, null] }), from: nullable(), to: nullable() },
  } } },
}

export const system = (today: string, focus?: string) => `You route a shopkeeper's question to read-only tools of a shop app. Reply with JSON only: {"steps":[{"tool","who","filter","period","from","to"}]}. Use null for what does not apply. Use 1 step, or up to 4 if several things are asked.
The question was reduced to dictionary words, in Hindi or English word order. Labels such as CUSTOMER_1, ITEM_1, NAME_1, UNKNOWN_1, PHONE_1 stand for hidden names. An UNKNOWN label may also be an ordinary word that was misheard: use it as "who" only if the question is clearly about one particular person or product, otherwise ignore it. Copy a label into "who" exactly; never invent one. "udhaar" is money customers owe the shop; "collect" is to get it from them, "payable" is what the shop must pay.
Tools:
today: today's sales, cash, udhaar, low stock.
report: sales figures for a period. filter: summary, profit, top_items, categories, payments, gst, compare (with the period before).
profile: everything about one customer, item, supplier or employee. who required. filter: customer, item, supplier or employee if the question says which.
customers: list. filter: due (owe money), overdue, vip, regular, new, inactive, all.
bills: list for a period. who: a customer. filter: unpaid, partial, paid, cancelled, all.
bill: one bill by number. who: the number or label.
stock: item list. who: an item or CATEGORY label. filter: low, out, all.
expenses: spending for a period.
purchases: orders to suppliers. who: a supplier. filter: open, all.
suppliers: list with what the shop owes them.
offers: filter: active, all.
employees: staff list with salary.
whatsapp: messages sent. tokens: today's queue. qr: QR label of an item (who). backups: last backup.
period: today, yesterday, this_week, last_week, this_month, last_month, last_7_days, last_30_days, this_year, or dates with from and to (YYYY-MM-DD). "yesterday" can only be the past. A month name means the latest one that has started.
Today is ${today}.${focus ? ` LAST stands for the ${focus} of the previous answer; use it for he, she, it, this.` : ''}
If no tool fits, or the question asks to add, change or delete something, return {"steps":[]}.`

/** Counts one use against a daily limit. False when the limit is reached; the count then stays where it is. */
export async function take(key: string, day: string, max: number) {
  if (max < 1) return false
  const { rows } = await db.raw(`insert into rate_limits (key, window_start, count) values (?, ?::date, 1)
    on conflict (key, window_start) do update set count = rate_limits.count + 1 where rate_limits.count < ? returning count`, [key, day, max])
  return rows.length > 0
}
export const giveBack = (key: string, day: string) => db.raw('update rate_limits set count = greatest(count - 1, 0) where key = ? and window_start = ?::date', [key, day])
export const used = async (key: string, day: string) => Number((await db('rate_limits').where({ key }).whereRaw('window_start = ?::date', [day]).first('count'))?.count ?? 0)

const call = async (url: string, headers: Record<string, string>, body: object) => {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(12000) })
  if (!r.ok) throw new Error(`HTTP ${r.status}`) // the reply body may repeat the question, so it is not logged
  return r.json() as Promise<any>
}
const PROVIDERS = {
  groq: {
    key: () => config.ai.groqKey, models: () => config.ai.groqModels, daily: () => config.ai.groqDaily,
    ask: async (model: string, sys: string, q: string) => (await call('https://api.groq.com/openai/v1/chat/completions', { Authorization: `Bearer ${config.ai.groqKey}` }, {
      model, temperature: 0, max_completion_tokens: 800, messages: [{ role: 'system', content: sys }, { role: 'user', content: q }],
      response_format: { type: 'json_schema', json_schema: { name: 'plan', strict: true, schema: SCHEMA } }, ...(model.includes('gpt-oss') ? { reasoning_effort: 'low' } : {}),
    })).choices?.[0]?.message?.content as string,
  },
  gemini: {
    key: () => config.ai.geminiKey, models: () => config.ai.geminiModels, daily: () => config.ai.geminiDaily,
    ask: async (model: string, sys: string, q: string) => ((await call(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { 'x-goog-api-key': config.ai.geminiKey! }, {
      systemInstruction: { parts: [{ text: sys }] }, contents: [{ role: 'user', parts: [{ text: q }] }],
      generationConfig: { responseMimeType: 'application/json', responseJsonSchema: SCHEMA, maxOutputTokens: 800 },
    })).candidates?.[0]?.content?.parts ?? []).filter((p: any) => !p.thought).map((p: any) => p.text ?? '').join('') as string,
  },
}
/** Speech to text for "listen again". The recording holds names, so it goes to Groq only, never to the free Gemini. Null when it could not be done. */
export async function hear(audio: Buffer, type: string, lang: 'hi' | 'en') {
  if (!(await take(`ai:model:${config.ai.hearModel}`, localDate('America/Los_Angeles'), config.ai.hearDaily))) return null
  const form = new FormData(), mime = type.split(';')[0]
  form.set('file', new Blob([new Uint8Array(audio)], { type: mime }), `question.${mime.split('/')[1]}`)
  form.set('model', config.ai.hearModel); form.set('language', lang); form.set('temperature', '0')
  try {
    const r = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', { method: 'POST', headers: { Authorization: `Bearer ${config.ai.groqKey}` }, body: form, signal: AbortSignal.timeout(20000) })
    if (!r.ok) throw new Error(`HTTP ${r.status}`)
    return String((await r.json() as { text?: string }).text ?? '').trim()
  } catch (e) { console.warn(`AI ${config.ai.hearModel} failed:`, (e as Error).message); return null }
}
export const aiReady = () => Object.values(PROVIDERS).some(p => p.key())

/** Tries each model of the chosen provider, then the other provider's. Null when nobody could answer. */
export async function plan(masked: string, today: string, focus?: string, first: 'groq' | 'gemini' = config.ai.textProvider) {
  const order = [first, first === 'groq' ? 'gemini' : 'groq'] as const
  const day = localDate('America/Los_Angeles') // Google's free day starts at midnight Pacific; using it for both keeps one rule
  const sys = system(today, focus), until = Date.now() + 25000
  for (const name of order) {
    const p = PROVIDERS[name]
    if (!p.key()) continue
    let tries = 0 // one odd question must not use up every model's free calls
    for (const model of p.models()) {
      if (Date.now() > until) return null
      if (tries === 2) break
      if (!(await take(`ai:model:${model}`, day, p.daily()))) continue
      tries++
      try { return planBody.parse(JSON.parse(await p.ask(model, sys, masked))) }
      catch (e) { console.warn(`AI ${model} failed:`, e instanceof z.ZodError || e instanceof SyntaxError ? 'bad plan' : (e as Error).message) }
    }
  }
  return null
}
