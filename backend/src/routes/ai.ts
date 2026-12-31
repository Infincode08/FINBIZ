import { randomUUID } from 'node:crypto'
import { Router, raw } from 'express'
import { z } from 'zod'
import { roles } from '../auth'
import { moduleOn } from '../access'
import { config } from '../config'
import { inShop } from '../db'
import { rateLimit } from '../guard'
import { addsTo, carryOut, command, decision, draft, draftBody, maths, propose, type Command, type Draft, type Proposal } from '../ai/act'
import { KINDS, mask, type Entity, type Lang, type Masked } from '../ai/mask'
import { aiReady, giveBack, hear, plan, planBody, take, used, type Plan } from '../ai/models'
import { aside, chat, quick, strays, type Chat } from '../ai/quick'
import { Choose, explain, firstNames, runStep, tri, type Choice, type Ctx, type Focus } from '../ai/tools'
import { gist } from '../ai/words'
import { ah, httpError, localDate, parse } from '../util'
import type { Request } from 'express'

export const ai = Router()

type Mode = 'text' | 'voice' | 'hear'
const daily = (m: Mode) => ({ text: config.ai.textDaily, voice: config.ai.voiceDaily, hear: config.ai.hearShopDaily })[m]
const capKey = (req: Request, m: Mode) => `ai:shop:${req.auth.shopId}:${m}`
const left = async (req: Request, m: Mode) => Math.max(0, daily(m) - (await used(capKey(req, m), localDate(req.auth.timezone))))

ai.get(
  '/ai/status',
  roles(),
  ah(async (req, res) => {
    res.json({
      on: aiReady(),
      left: await left(req, 'text'),
      daily: config.ai.textDaily,
      voiceLeft: await left(req, 'voice'),
      hear: !!config.ai.groqKey,
    })
  }),
)

/** Names the question may mention, for matching on this server only. Records of switched-off modules are left out. */
const entities = (req: Request) =>
  inShop(req.auth.shopId!, async k => {
    const own = (t: string) => k(t).where({ shop_id: req.auth.shopId }),
      on = (m: Parameters<typeof moduleOn>[1]) => moduleOn(req.auth.modules, m)
    const list: Entity[] = []
    if (on('customers'))
      list.push(...(await own('customers').select('id', 'name', 'mobile')).map(r => ({ kind: 'customer' as const, ...r })))
    if (on('inventory')) {
      list.push(...(await own('items').where({ active: true }).select('id', 'name')).map(r => ({ kind: 'item' as const, ...r })))
      list.push(
        ...(await own('items').where({ active: true }).whereNotNull('category').distinct('category')).map((r, i) => ({
          kind: 'category' as const,
          id: i,
          name: r.category as string,
        })),
      )
    }
    if (on('purchases'))
      list.push(...(await own('suppliers').select('id', 'name', 'mobile')).map(r => ({ kind: 'supplier' as const, ...r })))
    if (on('employees'))
      list.push(...(await own('employees').select('id', 'name', 'mobile')).map(r => ({ kind: 'employee' as const, ...r })))
    return list
  })

/** Goes through this same API with the caller's own login, so every permission, module and shop check applies as on the screens. */
const caller =
  (req: Request) =>
  async (path: string, send?: object, method = 'POST') => {
    const r = await fetch(`http://127.0.0.1:${req.socket.localPort}/api${path}`, {
      ...(send && { method, body: JSON.stringify(send) }),
      headers: { Authorization: req.headers.authorization!, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(15000),
    })
    const body = (await r.json().catch(() => ({}))) as { error?: string; code?: string }
    if (!r.ok) throw httpError(r.status, body.error ?? 'Could not read this', body.code)
    return body
  }

// The same masked question always gets the same plan, so it is kept for the day instead of asked again. Holds no names.
const plans = new Map<string, Plan>()
const remember = (k: string, p: Plan) => {
  if (plans.size >= 500) plans.delete(plans.keys().next().value!)
  plans.set(k, p)
}

const askBody = z.object({
  mode: z.enum(['text', 'voice']).default('text'),
  question: z.string().trim().min(1, 'Ask a question').max(500),
  /** What else the phone may have heard, best first. The one that makes most sense for this shop is answered. */
  alternatives: z.array(z.string().trim().min(1).max(500)).max(5).default([]),
  focus: z.object({ kind: z.enum(KINDS), id: z.number().int() }).nullish(),
  /** Sent back after the person picked one of several matches: the same plan, now with their pick. Tools only read, and check access themselves. */
  plan: z.preprocess(p => (Array.isArray(p) ? { steps: p } : p), planBody.extend({ draft: draftBody.nullish() }).nullish()), // phones not updated yet send the steps alone
  /** What was said just before, oldest first, so "and last month?" makes sense. */
  before: z.array(z.string().max(500)).max(3).default([]),
  /** The open draft. A yes, a no, a missing detail or a correction is about it; anything else leaves it. */
  draft: draftBody.nullish(),
  /** The buttons under a draft. */ decide: z.enum(['yes', 'no']).nullish(),
  picks: z.record(z.string().max(80), z.string().regex(/^[a-z]+:\d+$/)).default({}),
})

/** Fewest words nobody knows, then a question that needs no AI, then the phone's own order. */
function bestHeard(heard: string[], list: Entity[], focus?: Focus, whole = false) {
  const names = list.map(e => e.name)
  let best: { q: string; whole: string; m: Masked; score: number } | undefined
  for (const h of new Set(heard)) {
    const q = whole ? h : gist(h, names)
    const m = mask(q, list),
      score =
        m.words.reduce((n, w) => n + (w.startsWith('UNKNOWN') ? (m.labels[w].near ? 1 : 2) : 0), 0) +
        (chat(m) || command(m, q, focus) || quick(m, focus) ? 0 : 1)
    if (!best || score < best.score) best = { q, whole: h, m, score }
  }
  return best!
}
const CHAT: Record<Chat, (l: Lang) => string> = {
  go: l => tri(l, 'Yes, tell me.', 'जी, बोलिए।', 'Ji, boliye.'),
  hello: l =>
    tri(
      l,
      'Hello! What would you like to know about your shop?',
      'नमस्ते! अपनी दुकान के बारे में क्या जानना है?',
      'Namaste! Apni dukaan ke baare mein kya jaanna hai?',
    ),
  how: l =>
    tri(
      l,
      'I am well, thank you! How is the shop today? Ask me anything about it.',
      'मैं बढ़िया हूँ! आप बताइए, दुकान के बारे में क्या जानना है?',
      'Main badhiya hoon! Aap bataiye, dukaan ke baare mein kya jaanna hai?',
    ),
  name: l => tri(l, 'I am your FinBiz assistant.', 'मैं आपका FinBiz असिस्टेंट हूँ।', 'Main aapka FinBiz assistant hoon.'),
  date: () => '', // written with the shop's own clock
  thanks: l => tri(l, 'Happy to help. Anything else?', 'ख़ुशी हुई। और कुछ बताऊँ?', 'Khushi hui. Aur kuch bataoon?'),
  help: l =>
    tri(
      l,
      'I can tell you your sales, profit, stock, expenses, bills, and who owes you money. I can also tell you what to buy next, make a bill, send a WhatsApp message, call someone, and note a payment, udhaar, an expense, salary, attendance, stock or a new price.',
      'मैं आपकी बिक्री, मुनाफ़ा, स्टॉक, खर्च, बिल और किसका उधार बाकी है, सब बता सकता हूँ। कौन सा माल मँगवाना है यह भी, और बिल बनाना, WhatsApp मैसेज, फ़ोन लगाना, आया हुआ पैसा, उधार, खर्च, सैलरी, हाज़िरी, स्टॉक या नया भाव लिखना भी कर सकता हूँ।',
      'Main aapki bikri, munafa, stock, kharch, bill aur kiska udhaar baki hai, sab bata sakta hoon. Kaunsa maal mangwana hai yeh bhi, aur bill banana, WhatsApp message, phone lagana, aaya hua paisa, udhaar, kharch, salary, haziri, stock ya naya bhav likhna bhi kar sakta hoon.',
    ),
  repeat: l =>
    tri(
      l,
      'There is nothing to repeat yet. Ask me something.',
      'अभी दोहराने को कुछ नहीं है। कुछ पूछिए।',
      'Abhi dohrane ko kuch nahi hai. Kuch poochiye.',
    ),
  stop: l => tri(l, 'Okay. Tap the mic when you need me.', 'ठीक है। ज़रूरत हो तो माइक दबाइए।', 'Theek hai. Zaroorat ho to mic dabaiye.'),
}

const notBlocked = (req: Request) => {
  if (req.auth.access.level === 'blocked')
    throw httpError(403, 'This shop has been deactivated. Contact INFINCODE support.', 'SHOP_BLOCKED')
}

/** "Listen again": the phone misheard, so a short recording is turned into text here. The recording is not kept. */
ai.post(
  '/ai/hear',
  roles(),
  raw({ type: ['audio/webm', 'audio/mp4', 'audio/ogg'], limit: '1mb' }),
  ah(async (req, res) => {
    notBlocked(req)
    if (!config.ai.groqKey) throw httpError(503, 'The assistant is not switched on yet', 'AI_OFF')
    if (!Buffer.isBuffer(req.body) || !req.body.length) throw httpError(400, 'Could not hear anything. Try again.', 'NO_AUDIO')
    const today = localDate(req.auth.timezone)
    if (!(await take(capKey(req, 'hear'), today, daily('hear'))))
      throw httpError(429, 'Better listening is used up for today. Speak again or type.', 'AI_LIMIT')
    const text = await hear(
      req.body,
      req.headers['content-type']!,
      req.query.lang === 'en' || req.query.lang === 'auto' ? req.query.lang : 'hi',
    )
    if (text === null) {
      await giveBack(capKey(req, 'hear'), today)
      throw httpError(503, 'Better listening is busy. Speak again or type.', 'AI_BUSY')
    }
    if (!text) throw httpError(422, 'Could not hear anything. Try again.', 'NO_SPEECH')
    res.json({ text: text.slice(0, 500) })
  }),
)

ai.post(
  '/ai/ask',
  roles(),
  ah(async (req, res) => {
    notBlocked(req)
    if (!aiReady()) throw httpError(503, 'The assistant is not switched on yet', 'AI_OFF')
    await rateLimit(`ai:ask:${req.auth.userId}`, 60, 300)
    const b = parse(askBody, req.body),
      list = await entities(req),
      today = localDate(req.auth.timezone)
    const focus: Focus | undefined = b.focus && list.some(e => e.kind === b.focus!.kind && e.id === b.focus!.id) ? b.focus : undefined
    const {
      q: heard,
      whole,
      m,
    } = bestHeard([b.question, ...b.alternatives], list, focus, b.draft?.do === 'whatsapp' && !b.draft.text && !b.draft.reminder) // the words of a message are kept as they were said
    const spoken = b.mode === 'voice',
      said = m.lang ?? (req.auth.language === 'hi' ? 'hi' : 'en')
    const answer = b.draft && !b.plan ? (b.decide ?? decision(m, heard)) : null,
      open = b.draft && !b.plan && (answer || addsTo(b.draft, m, heard)) ? b.draft : (b.plan?.draft ?? null) // still about the open draft
    const now = open?.lang ?? said,
      lang = spoken && now === 'hinglish' ? 'hi' : now // a Hindi voice cannot read Hindi in English letters

    const get = caller(req),
      ctx = {
        get,
        post: get,
        tz: req.auth.timezone,
        lang,
        labels: m.labels,
        entities: list,
        focus,
        picks: b.picks,
        asked: m.words,
      } satisfies Ctx & { post: unknown },
      about = (d?: Draft | null) =>
        d?.who ? { kind: d.kind ?? (d.do === 'stock' ? ('item' as const) : ('customer' as const)), id: d.who } : focus
    const reply = async (o: {
      text: string
      cards?: unknown[]
      chat?: Chat | 'aside'
      focus?: Focus | null
      choice?: Choice
      plan?: Plan & { draft?: Draft }
      draft?: Draft | null
      ready?: boolean
      open?: string
    }) => res.json({ lang, left: await left(req, b.mode), heard: whole, cards: [], ...o })
    /** Shows a draft, or says why it cannot be written. */
    const show = async (make: () => Draft, p: Plan) => {
      let x: Proposal
      try {
        x = await propose(make(), ctx)
      } catch (e) {
        // an open draft is kept, so one wrong name does not lose the rest
        if (e instanceof Choose) return reply({ ...which(e.choice), plan: { ...p, ...(open && { draft: open }) } })
        const { status, message } = e as { status?: number; message: string }
        return reply({ text: status && status < 500 && status !== 403 && status !== 404 ? message : explain(e, ctx), draft: open })
      }
      return reply({ ...x, focus: about(x.draft) })
    }
    const which = (choice: Choice) => ({
      text: tri(lang, 'Which one do you mean?', 'आपका मतलब किससे है?', 'Aapka matlab kisse hai?'),
      choice,
    })

    if (open) {
      if (answer === 'no')
        return reply({
          text: tri(lang, 'Okay, I did not do it. Anything else?', 'ठीक है, नहीं किया। और कुछ?', 'Theek hai, nahi kiya. Aur kuch?'),
          focus,
        })
      if (!answer || open.offer) return show(() => (answer ? { ...open, offer: null } : draft(null, m, heard, ctx, open)), { steps: [] })
      const x = await propose(open, ctx).catch(e => ({ text: explain(e, ctx), cards: [], draft: null, ready: false }) as Proposal)
      if (!x.ready) return reply({ ...x, focus }) // still something missing, or WhatsApp opens on the phone
      const key = `ai:do:${req.auth.shopId}:${open.id}`
      if (!(await take(key, today, 1)))
        return reply({ text: tri(lang, 'That is already done.', 'यह पहले ही हो चुका है।', 'Yeh pehle hi ho chuka hai.'), focus })
      try {
        return reply({ ...(await carryOut(x.draft!, ctx)), focus })
      } catch (e) {
        const { status, message } = e as { status?: number; message: string }
        if (!status) throw e // no answer: it may have been saved, so the same draft must not run again
        await giveBack(key, today)
        return reply({
          text:
            status === 403 || status === 404
              ? explain(e, ctx)
              : `${tri(lang, 'I could not do that.', 'यह नहीं हो पाया।', 'Yeh nahi ho paya.')} ${message}`,
          cards: x.cards,
          draft: x.draft,
          ready: true,
          focus,
        })
      }
    }

    const talk = b.plan ? null : chat(m)
    if (talk)
      return reply({
        chat: talk,
        text:
          talk === 'date'
            ? new Intl.DateTimeFormat(lang === 'hi' ? 'hi-IN' : 'en-IN', {
                dateStyle: 'full',
                timeStyle: 'short',
                timeZone: req.auth.timezone,
              }).format(new Date())
            : CHAT[talk](lang),
      })

    const sum = b.plan ? null : maths(heard, lang)
    if (sum) return reply({ text: sum })

    const order: Command | null = b.plan ? null : command(m, heard, focus)
    if (spoken && !b.plan && !order && aside(m, focus)) return reply({ chat: 'aside', text: '' })

    const known = order ? { steps: [], act: order } : quick(m, focus)
    let p: Plan | undefined = b.plan ?? (Array.isArray(known) ? { steps: known } : (known ?? undefined))
    if (!p) {
      // The last few things said go along, masked with the same labels, so "and his bills?" can be understood.
      let earlier = {}
      const before = b.before.map(q => {
        const x = mask(gist(q), list, earlier)
        earlier = x.labels
        return `Before: ${x.text}`
      })
      const last = mask(heard, list, earlier),
        text = [...before, last.text].join('\n'),
        key = `${today}|${lang}|${focus?.kind ?? ''}|${text}`
      ctx.labels = last.labels
      p = plans.get(key)
      if (!p) {
        // Counted before the call, so many questions at once cannot pass the limit; given back if no provider answered.
        if (!(await take(capKey(req, b.mode), today, daily(b.mode))))
          throw httpError(429, "Today's AI questions are used up. Quick questions like today's sales still work.", 'AI_LIMIT')
        const x = await plan(text, today, focus?.kind, lang, spoken ? config.ai.voiceProvider : config.ai.textProvider)
        if (!x) {
          await giveBack(capKey(req, b.mode), today)
          throw httpError(503, 'The assistant is busy. Try again in a minute, or ask a quick question.', 'AI_BUSY')
        }
        p = x
        remember(key, p)
      }
    }
    if (p.act) return show(() => draft(p.act!, { ...m, labels: ctx.labels }, heard, ctx), p)

    const answers: Awaited<ReturnType<typeof runStep>>[] = []
    for (const s of p.steps)
      try {
        const a = await runStep(s, ctx)
        answers.push(spoken ? { ...a, say: firstNames(s, a, lang) } : a)
      } catch (e) {
        if (e instanceof Choose) return reply({ ...which(e.choice), plan: p })
        throw e
      }
    // A list where one product or person may have been meant: say what was left out.
    const missed =
      known && !order && p.steps.every(s => !s.who && !['today', 'report', 'advice'].includes(s.tool))
        ? strays(m)
            .map(l => m.labels[l].raw)
            .join(', ')
        : ''
    if (missed)
      answers.push({
        say: tri(
          lang,
          `I did not catch "${missed}", so this is the full list.`,
          `"${missed}" समझ नहीं आया, इसलिए पूरी लिस्ट बताई।`,
          `"${missed}" samajh nahi aaya, isliye poori list batayi.`,
        ),
      })
    const own = p.say?.trim().replace(/\b[A-Z]+_\d+\b/g, l => ctx.labels[l]?.raw ?? '')
    if (!answers.length && !own)
      return reply({
        text: tri(
          lang,
          'Sorry, I did not get that. I can tell you about sales, stock, udhaar, bills, expenses or a customer, and note a payment or send a WhatsApp message. Please say it again.',
          'माफ़ कीजिए, मैं समझ नहीं पाया। मैं बिक्री, स्टॉक, उधार, बिल, खर्च या किसी ग्राहक के बारे में बता सकता हूँ, पैसा लिख सकता हूँ और WhatsApp मैसेज भेज सकता हूँ। फिर से बोलिए।',
          'Maaf kijiye, main samajh nahi paya. Main bikri, stock, udhaar, bill, kharch ya kisi customer ke baare mein bata sakta hoon, paisa likh sakta hoon aur WhatsApp message bhej sakta hoon. Phir se poochiye.',
        ),
      })
    const seen = answers.findLast(a => a.focus)?.focus ?? null,
      one = answers.length === 1 ? answers[0] : undefined
    // One customer's udhaar was asked: the next thing a shopkeeper does is remind them.
    const offer =
      one?.owes && seen && m.words.some(w => w === 'udhaar' || w === 'collect')
        ? {
            draft: { id: randomUUID(), do: 'whatsapp', who: seen.id, kind: 'customer', reminder: true, offer: true, lang } as Draft,
            ask: tri(lang, 'Shall I remind them on WhatsApp?', 'WhatsApp पर याद दिला दूँ?', 'WhatsApp par yaad dila doon?'),
          }
        : undefined
    await reply({
      text: [...answers.map(a => a.say), own, offer?.ask].filter(Boolean).join('\n'),
      cards: answers.flatMap(a => a.card ?? []),
      focus: seen,
      draft: offer?.draft,
    })
  }),
)
