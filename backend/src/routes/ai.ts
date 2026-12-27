import { Router, raw } from 'express'
import { z } from 'zod'
import { roles } from '../auth'
import { moduleOn } from '../access'
import { config } from '../config'
import { inShop } from '../db'
import { rateLimit } from '../guard'
import { KINDS, mask, type Entity } from '../ai/mask'
import { aiReady, giveBack, hear, plan, planBody, take, used, type Step } from '../ai/models'
import { quick } from '../ai/quick'
import { Choose, runStep, tri, type Choice, type Ctx, type Focus } from '../ai/tools'
import { ah, httpError, localDate, parse } from '../util'
import type { Request } from 'express'

export const ai = Router()

type Mode = 'text' | 'voice' | 'hear'
const daily = (m: Mode) => ({ text: config.ai.textDaily, voice: config.ai.voiceDaily, hear: config.ai.hearShopDaily })[m]
const capKey = (req: Request, m: Mode) => `ai:shop:${req.auth.shopId}:${m}`
const left = async (req: Request, m: Mode) => Math.max(0, daily(m) - await used(capKey(req, m), localDate(req.auth.timezone)))

ai.get('/ai/status', roles(), ah(async (req, res) => { res.json({ on: aiReady(), left: await left(req, 'text'), daily: config.ai.textDaily, voiceLeft: await left(req, 'voice'), hear: !!config.ai.groqKey }) }))

/** Names the question may mention, for matching on this server only. Records of switched-off modules are left out. */
const entities = (req: Request) => inShop(req.auth.shopId!, async k => {
  const own = (t: string) => k(t).where({ shop_id: req.auth.shopId }), on = (m: Parameters<typeof moduleOn>[1]) => moduleOn(req.auth.modules, m)
  const list: Entity[] = []
  if (on('customers')) list.push(...(await own('customers').select('id', 'name', 'mobile')).map(r => ({ kind: 'customer' as const, ...r })))
  if (on('inventory')) {
    list.push(...(await own('items').where({ active: true }).select('id', 'name')).map(r => ({ kind: 'item' as const, ...r })))
    list.push(...(await own('items').where({ active: true }).whereNotNull('category').distinct('category')).map((r, i) => ({ kind: 'category' as const, id: i, name: r.category as string })))
  }
  if (on('purchases')) list.push(...(await own('suppliers').select('id', 'name', 'mobile')).map(r => ({ kind: 'supplier' as const, ...r })))
  if (on('employees')) list.push(...(await own('employees').select('id', 'name', 'mobile')).map(r => ({ kind: 'employee' as const, ...r })))
  return list
})

/** Reads through this same API with the caller's own login, so every permission, module and shop check applies as on the screens. */
const reader = (req: Request) => async (path: string) => {
  const r = await fetch(`http://127.0.0.1:${req.socket.localPort}/api${path}`, { headers: { Authorization: req.headers.authorization! }, signal: AbortSignal.timeout(15000) })
  const body = await r.json().catch(() => ({})) as { error?: string; code?: string }
  if (!r.ok) throw httpError(r.status, body.error ?? 'Could not read this', body.code)
  return body
}

// The same masked question always gets the same plan, so it is kept for the day instead of asked again. Holds no names.
const plans = new Map<string, Step[]>()
const remember = (k: string, s: Step[]) => { if (plans.size >= 500) plans.delete(plans.keys().next().value!); plans.set(k, s) }

const askBody = z.object({
  mode: z.enum(['text', 'voice']).default('text'),
  question: z.string().trim().min(1, 'Ask a question').max(500),
  focus: z.object({ kind: z.enum(KINDS), id: z.number().int() }).nullish(),
  /** Sent back after the person picked one of several matches: the same plan, now with their pick. Tools only read, and check access themselves. */
  plan: planBody.shape.steps.nullish(), picks: z.record(z.string().max(80), z.string().regex(/^[a-z]+:\d+$/)).default({}),
})

const notBlocked = (req: Request) => { if (req.auth.access.level === 'blocked') throw httpError(403, 'This shop has been deactivated. Contact INFINCODE support.', 'SHOP_BLOCKED') }

/** "Listen again": the phone misheard, so a short recording is turned into text here. The recording is not kept. */
ai.post('/ai/hear', roles(), raw({ type: ['audio/webm', 'audio/mp4', 'audio/ogg'], limit: '1mb' }), ah(async (req, res) => {
  notBlocked(req)
  if (!config.ai.groqKey) throw httpError(503, 'The assistant is not switched on yet', 'AI_OFF')
  if (!Buffer.isBuffer(req.body) || !req.body.length) throw httpError(400, 'Could not hear anything. Try again.', 'NO_AUDIO')
  const today = localDate(req.auth.timezone)
  if (!(await take(capKey(req, 'hear'), today, daily('hear')))) throw httpError(429, 'Better listening is used up for today. Speak again or type.', 'AI_LIMIT')
  const text = await hear(req.body, req.headers['content-type']!, req.query.lang === 'en' ? 'en' : 'hi')
  if (text === null) { await giveBack(capKey(req, 'hear'), today); throw httpError(503, 'Better listening is busy. Speak again or type.', 'AI_BUSY') }
  if (!text) throw httpError(422, 'Could not hear anything. Try again.', 'NO_SPEECH')
  res.json({ text: text.slice(0, 500) })
}))

ai.post('/ai/ask', roles(), ah(async (req, res) => {
  notBlocked(req)
  if (!aiReady()) throw httpError(503, 'The assistant is not switched on yet', 'AI_OFF')
  await rateLimit(`ai:ask:${req.auth.userId}`, 60, 300)
  const b = parse(askBody, req.body), list = await entities(req), m = mask(b.question, list), today = localDate(req.auth.timezone)
  const focus: Focus | undefined = b.focus && list.some(e => e.kind === b.focus!.kind && e.id === b.focus!.id) ? b.focus : undefined
  const spoken = b.mode === 'voice', said = m.lang ?? (req.auth.language === 'hi' ? 'hi' : 'en')
  const lang = spoken && said === 'hinglish' ? 'hi' : said // a Hindi voice cannot read Hindi in English letters

  let steps = b.plan ?? quick(m, focus)
  if (!steps) {
    const key = `${today}|${focus?.kind ?? ''}|${m.text}`
    steps = plans.get(key) ?? null
    if (!steps) {
      // Counted before the call, so many questions at once cannot pass the limit; given back if no provider answered.
      if (!(await take(capKey(req, b.mode), today, daily(b.mode)))) throw httpError(429, "Today's AI questions are used up. Quick questions like today's sales still work.", 'AI_LIMIT')
      const p = await plan(m.text, today, focus?.kind, spoken ? config.ai.voiceProvider : config.ai.textProvider)
      if (!p) { await giveBack(capKey(req, b.mode), today); throw httpError(503, 'The assistant is busy. Try again in a minute, or ask a quick question.', 'AI_BUSY') }
      steps = p.steps; remember(key, steps)
    }
  }

  const ctx: Ctx = { get: reader(req), tz: req.auth.timezone, lang, labels: m.labels, entities: list, focus, picks: b.picks }
  const answers = []
  let choice: Choice | undefined
  for (const s of steps) try { answers.push(await runStep(s, ctx)) } catch (e) { if (!(e instanceof Choose)) throw e; choice = e.choice; break }
  const base = { lang, left: await left(req, b.mode) }
  if (choice) return res.json({ ...base, text: tri(lang, 'Which one do you mean?', 'आपका मतलब किससे है?', 'Aapka matlab kisse hai?'), cards: [], choice, plan: steps })
  if (!answers.length) return res.json({ ...base, cards: [], text: tri(lang, 'I can only show your shop\'s records for now. Try asking about sales, a customer, stock, udhaar, bills or expenses.',
    'अभी यहाँ सिर्फ़ आपकी दुकान के रिकॉर्ड दिखते हैं। बिक्री, किसी ग्राहक, स्टॉक, उधार, बिल या खर्च के बारे में पूछिए।', 'Abhi yahan sirf aapki dukaan ke record dikhte hain. Bikri, kisi customer, stock, udhaar, bill ya kharche ke baare mein poochiye.') })
  res.json({ ...base, text: answers.map(a => a.say).join('\n'), cards: answers.flatMap(a => a.card ?? []), focus: answers.findLast(a => a.focus)?.focus ?? null })
}))
