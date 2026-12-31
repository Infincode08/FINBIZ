import { distance, isHindi, key, known, nearly, unspell } from './words'

// Free AI plans may read and keep what they are sent, so a question is masked first: only dictionary words, dates and short
// numbers go out. Names of the shop's records, mobiles and every unknown word become labels that only this server can undo.

export const KINDS = ['customer', 'item', 'supplier', 'employee', 'category'] as const
export type Kind = (typeof KINDS)[number]
export type Entity = { kind: Kind; id: number; name: string; mobile?: string | null }
/** `near`: no record has this name, but one is spelled almost like it. `stray`: nobody knows this word and nothing in the sentence treats it as a name, so it must not stop the rest from being understood. */
export type Label = { raw: string; found: Entity[]; near?: boolean; stray?: boolean }
export type Lang = 'en' | 'hi' | 'hinglish'
export type Masked = { text: string; words: string[]; labels: Record<string, Label>; lang: Lang | null }

const TOKEN = /(?=[a-z/-]*\d)[a-z0-9]+(?:[-/][a-z0-9]+)*|[\p{L}\p{M}\p{N}]+/giu
const tokens = (s: string) => s.replace(/[०-९]/g, d => String(d.charCodeAt(0) - 0x966)).match(TOKEN) ?? []
const isDate = (s: string) => /^\d{1,4}[-/]\d{1,2}([-/]\d{1,4})?$/.test(s)
/** What stands next to a name or a product: "Pintoo ko", "to Pintoo", "2 pajama", "kurta aur pajama". */
const AFTER = new Set('ko ka ki ke ne se par pe ji bhai bhaiya saab sahab'.split(' ').map(key)),
  BEFORE = new Set(['to', 'for', 'of', 'from', 'by', 'and', 'aur', 'naam'].map(key))
/** "daam kya rakhun": what should I …, so advice is wanted. */
const SHALL_I = /(?:oo?n|un|ूँ|ूं|ऊँ|ऊं)$/i
const digits = (s: string) => s.replace(/\D/g, '')

/** `labels`: those of an earlier sentence in the same talk, so one person keeps one label. */
export function mask(question: string, entities: Entity[], earlier: Record<string, Label> = {}): Masked {
  const written = new Set(entities.flatMap(e => tokens(e.name.toLowerCase())))
  const q = unspell(question, s => written.has(s))
    .replace(/['’]s\b/g, '')
    .replace(/[०-९]/g, d => String(d.charCodeAt(0) - 0x966))
    .replace(/\+?\d(?:[\s-]?\d){9,}/g, m => (isDate(m.trim()) ? m : ` ${digits(m)} `)) // "98765 43210" is one number
  const t = tokens(q),
    k = t.map(key),
    names = entities.map(e => ({ e, k: tokens(e.name).map(key) })).filter(n => n.k.length)
  const dict = t.map((w, i) => known(w) ?? (names.some(n => n.k.some(x => distance(x, k[i]) < 2)) ? undefined : nearly(w)))
  // Longest run of words that is part of a name wins; the whole name beats part of one.
  const at = (i: number) => {
    for (let len = Math.min(8, t.length - i); len > 0; len--) {
      const run = k.slice(i, i + len),
        plain = dict.slice(i, i + len).every(Boolean) || run.every(x => /^\d+$/.test(x))
      const whole = names.filter(n => n.k.length === len && n.k.every((x, j) => x === run[j]))
      if (whole.length && !(plain && len === 1)) return { len, found: whole.map(n => n.e) }
      if (plain || run.join('').length < 2) continue
      const part = names.filter(n => n.k.length > len && n.k.some((_, s) => run.every((x, j) => n.k[s + j] === x)))
      if (part.length) return { len, found: part.map(n => n.e), part: true }
    }
  }
  const labels: Record<string, Label> = { ...earlier },
    words: string[] = []
  const add = (prefix: string, l: Label) => {
    const again =
      l.found.length &&
      Object.keys(labels).find(
        x => x.startsWith(prefix + '_') && labels[x].found.length === l.found.length && labels[x].found.every((e, i) => e === l.found[i]),
      )
    if (again) return words.push(again)
    let n = 1
    while (labels[`${prefix}_${n}`]) n++
    labels[`${prefix}_${n}`] = l
    words.push(`${prefix}_${n}`)
  }
  let hindiWords = 0,
    dictWords = 0
  const span: Record<string, [number, number]> = {}
  for (let i = 0; i < t.length;) {
    let hit = at(i)
    const d = dict[i],
      last = words.at(-1),
      afterUnknown = !!last?.startsWith('UNKNOWN') && !dict[i - 1]
    // "Ramesh Patel" when only Ramesh Sharma exists: one unknown name, not Ramesh plus something.
    if (hit?.part && (afterUnknown || (i + hit.len < t.length && !dict[i + hit.len] && !/^\d+$/.test(t[i + hit.len]) && !at(i + hit.len))))
      hit = undefined
    if (hit) {
      const kinds = new Set(hit.found.map(e => e.kind))
      add(kinds.size === 1 ? hit.found[0].kind.toUpperCase() : 'NAME', { raw: t.slice(i, i + hit.len).join(' '), found: hit.found })
      i += hit.len
      continue
    }
    if (d) {
      words.push(d.word)
      dictWords++
      if (d.hindi) hindiWords++
    } else if (isDate(t[i]) || /^\d{1,6}$/.test(t[i])) words.push(t[i])
    else if (/^\d+$/.test(t[i]))
      add('PHONE', { raw: t[i], found: entities.filter(e => e.mobile && e.mobile.slice(-10) === t[i].slice(-10)) })
    else {
      if (afterUnknown) {
        labels[last!].raw += ' ' + t[i]
        span[last!][1] = i
      } else {
        add('UNKNOWN', { raw: t[i], found: [] })
        span[words.at(-1)!] = [i, i]
      }
    }
    i++
  }
  for (const [l, x] of Object.entries(labels))
    if (l.startsWith('UNKNOWN')) {
      let near = similar(x.raw, entities)
      const parts = x.raw.split(' ')
      // "फटाफट मेहता ट्रेडर्स": a name with a stray word stuck to it.
      for (let len = parts.length - 1; !near.length && len > 0; len--)
        for (let i = 0; i + len <= parts.length && !near.length; i++) {
          const raw = parts.slice(i, i + len).join(' ')
          if (raw.length > 4 && (near = similar(raw, entities)).length) x.raw = raw
        }
      x.near = near.length > 0
      const [from, to] = span[l] ?? [0, 0],
        number = (w?: string) => /^\d+$/.test(w ?? '')
      if (span[l])
        x.stray =
          !x.near &&
          !SHALL_I.test(x.raw) &&
          !(
            AFTER.has(k[to + 1]) ||
            BEFORE.has(k[from - 1]) ||
            number(t[from - 1]) ||
            number(t[to + 1]) ||
            ['customer', 'item', 'supplier', 'employee', 'name'].some(w => dict[from - 1]?.word === w || dict[to + 1]?.word === w)
          )
      // Only the script changed (मेहता ट्रेडर्स for Mehta Traders): that record.
      if (near.length === 1 && isHindi(x.raw) && x.raw.length > 8) {
        delete labels[l]
        const at = words.indexOf(l)
        if (at >= 0) {
          add(near[0].kind.toUpperCase(), { raw: x.raw, found: near })
          words[at] = words.pop()!
        }
      }
    }
  // An English sentence written in Hindi letters (टुडे सेल्स शो मी) is still English.
  return {
    text: words.join(' '),
    words,
    labels,
    lang: isHindi(question) && (hindiWords || dictWords < 3) ? 'hi' : hindiWords ? 'hinglish' : dictWords ? 'en' : null,
  }
}

/** Records with every word of `raw` in their name: "kurta" is a category, and also part of "Red Silk Kurta". */
export const having = (raw: string, entities: Entity[]) => {
  const want = tokens(raw).map(key)
  return entities.filter(e => {
    const k = tokens(e.name).map(key)
    return want.every(w => k.includes(w))
  })
}

/** Records whose name is spelled almost like `raw`: offered as "did you mean", never used silently. */
export function similar(raw: string, entities: Entity[]) {
  const want = tokens(raw).map(key).join('')
  if (want.length < 3) return []
  const allow = want.length > 5 ? 2 : 1
  return entities
    .map(e => {
      const k = tokens(e.name).map(key)
      return { e, d: Math.min(...[...k, k.join('')].map(x => distance(want, x))) }
    })
    .filter(x => x.d <= allow)
    .sort((a, b) => a.d - b.d)
    .slice(0, 5)
    .map(x => x.e)
}
