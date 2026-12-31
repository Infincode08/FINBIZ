import { daysBetween } from './days'
// Matching the bank's statement with the books. Pure: it only suggests, the person confirms.
export type BankLine = { id: number; day: string; description: string; reference: string | null; amount: number }
export type BookLine = { id: number; day: string; narration: string; amount: number }

export function suggest(lines: BankLine[], book: BookLine[]): Record<number, number[]> {
  const out: Record<number, number[]> = {},
    used = new Set<number>(),
    near = (a: string, b: string, n: number) => Math.abs(daysBetween(a, b)) <= n
  const score = (l: BankLine, b: BookLine) => {
    const text = `${l.description} ${l.reference ?? ''}`.toLowerCase()
    return (
      b.narration
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter(w => w.length > 3 && text.includes(w)).length *
        3 -
      Math.abs(daysBetween(l.day, b.day))
    )
  }
  const claim = (l: BankLine, ids: number[]) => {
    out[l.id] = ids
    for (const i of ids) used.add(i)
  }
  for (const l of lines) {
    const same = book
      .filter(b => !used.has(b.id) && b.amount === l.amount && near(l.day, b.day, 5))
      .sort((a, b) => score(l, b) - score(l, a))
    if (same.length) claim(l, [same[0].id])
  }
  // Card and UPI companies often pay a whole day in one amount.
  for (const l of lines)
    if (!out[l.id] && l.amount > 0)
      for (let back = 0; back <= 3 && !out[l.id]; back++) {
        const day = book.filter(b => !used.has(b.id) && b.amount > 0 && daysBetween(b.day, l.day) === back)
        if (day.length > 1 && day.reduce((s, b) => s + b.amount, 0) === l.amount)
          claim(
            l,
            day.map(b => b.id),
          )
      }
  return out
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
/** 31/03/2026, 31-03-26, 31 Mar 2026 or 2026-03-31. Indian banks put the day first. */
export function bankDate(s: string): string | null {
  const t = s.trim().toLowerCase()
  let y: number, m: number, d: number, x: RegExpMatchArray | null
  if ((x = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) [y, m, d] = [+x[1], +x[2], +x[3]]
  else if ((x = t.match(/^(\d{1,2})[-/. ](\d{1,2}|[a-z]{3,9})[-/. ,]+(\d{2}|\d{4})(\s.*)?$/)))
    [d, m, y] = [+x[1], /^\d+$/.test(x[2]) ? +x[2] : MONTHS.indexOf(x[2].slice(0, 3)) + 1, +x[3] < 100 ? 2000 + +x[3] : +x[3]]
  else return null
  const out = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
  return m >= 1 && m <= 12 && d >= 1 && new Date(out + 'T00:00:00Z').toISOString().slice(0, 10) === out ? out : null
}
function cells(text: string): string[][] {
  const sep =
    (text.split('\n', 20).join('').match(/;/g)?.length ?? 0) > (text.split('\n', 20).join('').match(/,/g)?.length ?? 0) ? ';' : ','
  const rows: string[][] = [[]]
  let cur = '',
    quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          cur += '"'
          i++
        } else quoted = false
      } else cur += c
    } else if (c === '"') quoted = true
    else if (c === sep || c === '\t') {
      rows.at(-1)!.push(cur)
      cur = ''
    } else if (c === '\n') {
      rows.at(-1)!.push(cur)
      cur = ''
      rows.push([])
    } else if (c !== '\r' && c !== '\ufeff') cur += c
  }
  rows.at(-1)!.push(cur)
  return rows
}
const paiseOf = (s: string | undefined) => {
  const t = (s ?? '').replace(/[₹,\s]|inr|rs\.?/gi, '')
  if (!t) return 0
  const n = Number(t.replace(/(cr|dr)$/i, '').replace(/^\((.*)\)$/, '-$1'))
  return Number.isFinite(n) ? Math.round(n * 100) * (/dr$/i.test(t) ? -1 : 1) : 0
}
/** The statement as the bank gives it: finds the heading row and the date, details, money out and money in columns. */
export function parseBankCsv(text: string): { day: string; description: string; reference: string | null; amount: number }[] | null {
  const rows = cells(text),
    find = (h: string[], re: RegExp) => h.findIndex(c => re.test(c))
  for (let i = 0; i < Math.min(rows.length, 40); i++) {
    const h = rows[i].map(c => c.trim().toLowerCase())
    const date = find(h, /date/),
      dr = find(h, /debit|withdraw|paid out|^dr\b/),
      cr = find(h, /credit|deposit|paid in|^cr\b/),
      amount = find(h, /^amount|transaction amount/),
      type = find(h, /^(dr ?\/ ?cr|cr ?\/ ?dr|type)$/)
    const what = find(h, /narration|description|particular|remark|details/),
      ref = find(h, /ref|cheque|chq|utr/)
    if (date < 0 || (dr < 0 && cr < 0 && amount < 0)) continue
    return rows.slice(i + 1).flatMap(r => {
      const day = bankDate(r[date] ?? '')
      let v = cr >= 0 || dr >= 0 ? Math.abs(paiseOf(r[cr])) - Math.abs(paiseOf(r[dr])) : paiseOf(r[amount])
      if (type >= 0 && /^d/i.test((r[type] ?? '').trim())) v = -Math.abs(v)
      return day && v
        ? [{ day, description: (r[what] ?? '').trim().slice(0, 300), reference: (r[ref] ?? '').trim().slice(0, 80) || null, amount: v }]
        : []
    })
  }
  return null
}
