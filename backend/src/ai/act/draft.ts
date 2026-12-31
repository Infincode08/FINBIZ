// What the assistant is about to do, kept on the phone until the person says yes.
import { z } from 'zod'
import { KINDS } from '../mask'
import { ACTS } from '../models'

// Work the assistant does for the owner. Nothing here is saved or sent on its own: `propose` only writes a draft and shows it,
// and `carryOut` runs after the owner's own "yes", through the app's own routes, so every permission and check applies.

export const draftBody = z.object({
  /** Makes a second "yes" to the same draft harmless. */
  id: z.uuid(),
  do: z.enum(ACTS),
  /** The record it is about. */
  who: z.number().int().positive().nullish(),
  kind: z.enum(KINDS).nullish(),
  name: z.string().max(80).nullish(),
  mobile: z
    .string()
    .regex(/^\d{10}$/)
    .nullish(),
  paise: z.number().int().positive().max(1e11).nullish(),
  mode: z.enum(['cash', 'upi', 'card', 'bank']).nullish(),
  title: z.string().max(120).nullish(),
  on: z.iso.date().nullish(),
  qty: z
    .number()
    .int()
    .refine(n => n !== 0 && Math.abs(n) <= 1e6)
    .nullish(),
  /** A bill: products by id, or a plain amount. `udhaar`: nothing is paid now. */
  lines: z
    .array(
      z.object({
        id: z.number().int().positive().nullish(),
        paise: z.number().int().positive().max(1e11).nullish(),
        qty: z.number().int().positive().max(100000).nullish(),
      }),
    )
    .max(20)
    .nullish(),
  udhaar: z.boolean().nullish(),
  status: z.enum(['present', 'absent', 'half_day', 'leave']).nullish(),
  /** The order a supplier payment goes to. */ order: z.number().int().positive().nullish(),
  /** The whole udhaar was paid. */ full: z.boolean().nullish(),
  /** What a WhatsApp message says; a reminder writes its own. */
  text: z.string().max(300).nullish(),
  reminder: z.boolean().nullish(),
  /** The assistant's own idea ("shall I remind them?"), not yet asked for by the owner. */
  offer: z.boolean().nullish(),
  /** The language of the talk: "600" or a bare name has none of its own. */
  lang: z.enum(['en', 'hi', 'hinglish']).nullish(),
})
export type Draft = z.infer<typeof draftBody>
export type Command = { do: Draft['do']; who?: string | null }
