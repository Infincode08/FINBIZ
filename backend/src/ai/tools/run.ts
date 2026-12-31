// Runs one step of a plan with the tool it names.
import { type Step } from '../models'
import { goodsTools } from './goods'
import { peopleTools } from './people'
import { profile } from './profile'
import { salesTools } from './sales'
import { type Answer, type Ctx, NotFound, type Tools, tri } from './shared'
import { shopTools } from './shop'

export const run: Tools = { profile, ...salesTools, ...peopleTools, ...goodsTools, ...shopTools }

/** Runs one step. Choose passes through (the person must pick); what is missing or not allowed becomes a sentence. */
export const runStep = (s: Step, c: Ctx): Promise<Answer> => run[s.tool](s, c).catch(e => ({ say: explain(e, c) }))
/** Why something could not be done, as a sentence. Rethrows what the person cannot act on. */
export function explain(e: unknown, c: Ctx) {
  if (e instanceof NotFound)
    return e.raw
      ? tri(
          c.lang,
          `I could not find "${e.raw}" in your records.`,
          `"${e.raw}" आपके रिकॉर्ड में नहीं मिला।`,
          `"${e.raw}" aapke record mein nahi mila.`,
        )
      : tri(c.lang, 'Please say the name too.', 'कृपया नाम भी बताइए।', 'Naam bhi bataiye.')
  const status = (e as { status?: number }).status
  if (status === 403)
    return tri(
      c.lang,
      'This part is switched off for your shop.',
      'यह हिस्सा आपकी दुकान के लिए बंद है।',
      'Yeh hissa aapki dukaan ke liye band hai.',
    )
  if (status === 404) return tri(c.lang, 'That record no longer exists.', 'वह रिकॉर्ड अब नहीं है।', 'Woh record ab nahi hai.')
  throw e
}
