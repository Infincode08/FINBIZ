import type { Table } from './exports'

// A small Excel writer: one sheet per table, headings in bold, amounts as numbers. Pure, so the offline demo writes the same file.
const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let i = 0; i < 8; i++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
const crc = (b: Uint8Array) => {
  let c = 0xffffffff
  for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
/** Characters XML cannot hold are dropped; Excel refuses the whole file otherwise. */
// eslint-disable-next-line no-control-regex
const esc = (s: string) =>
  s
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
    .replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
    .slice(0, 32000)

function zip(files: [string, string][], deflate?: (b: Uint8Array) => Uint8Array) {
  const enc = new TextEncoder(),
    parts: Uint8Array[] = [],
    central: Uint8Array[] = []
  let at = 0
  const head = (sig: number, extra: number, size: number) => {
    const v = new DataView(new ArrayBuffer(size))
    v.setUint32(0, sig, true)
    return { v, extra }
  }
  for (const [name, text] of files) {
    const raw = enc.encode(text),
      body = deflate ? deflate(raw) : raw,
      n = enc.encode(name),
      sum = crc(raw)
    const fill = (v: DataView, o: number) => {
      v.setUint16(o, 20, true)
      v.setUint16(o + 2, 0x0800, true)
      v.setUint16(o + 4, deflate ? 8 : 0, true)
      v.setUint32(o + 6, 0x00210000, true)
      v.setUint32(o + 10, sum, true)
      v.setUint32(o + 14, body.length, true)
      v.setUint32(o + 18, raw.length, true)
      v.setUint16(o + 22, n.length, true)
    }
    const l = head(0x04034b50, 0, 30).v
    fill(l, 4)
    const c = head(0x02014b50, 0, 46).v
    c.setUint16(4, 20, true)
    fill(c, 6)
    c.setUint32(42, at, true)
    parts.push(new Uint8Array(l.buffer), n, body)
    central.push(new Uint8Array(c.buffer), n)
    at += 30 + n.length + body.length
  }
  const size = central.reduce((s, x) => s + x.length, 0),
    e = head(0x06054b50, 0, 22).v
  e.setUint16(8, files.length, true)
  e.setUint16(10, files.length, true)
  e.setUint32(12, size, true)
  e.setUint32(16, at, true)
  const all = [...parts, ...central, new Uint8Array(e.buffer)],
    out = new Uint8Array(all.reduce((s, x) => s + x.length, 0))
  let p = 0
  for (const x of all) {
    out.set(x, p)
    p += x.length
  }
  return out
}

const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n',
  NS = 'http://schemas.openxmlformats.org',
  MAIN = `${NS}/spreadsheetml/2006/main`
export function xlsx(tables: Table[], deflate?: (b: Uint8Array) => Uint8Array) {
  const used = new Set<string>()
  const names = tables.map(t => {
    const base =
      t.title
        .replace(/[\\/?*[\]:]/g, ' ')
        .slice(0, 28)
        .trim() || 'Sheet'
    let n = base
    for (let i = 2; used.has(n.toLowerCase()); i++) n = `${base} ${i}`
    used.add(n.toLowerCase())
    return n
  })
  const cell = (c: string | number | null | undefined, bold: boolean) =>
    c == null || c === ''
      ? '<c/>'
      : typeof c === 'number' && Number.isFinite(c)
        ? `<c><v>${c}</v></c>`
        : /^-?\d{1,13}\.\d{2}$/.test(String(c))
          ? `<c s="2"><v>${Number(c)}</v></c>`
          : `<c t="inlineStr"${bold ? ' s="1"' : ''}><is><t xml:space="preserve">${esc(String(c))}</t></is></c>`
  const sheets = tables.map(t => {
    const wide = t.head.map((h, i) => Math.min(50, Math.max(h.length, ...t.rows.slice(0, 200).map(r => String(r[i] ?? '').length)) + 2))
    return `${X}<worksheet xmlns="${MAIN}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${wide.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${[t.head, ...t.rows].map((r, i) => `<row>${r.map(c => cell(c, i === 0)).join('')}</row>`).join('')}</sheetData></worksheet>`
  })
  return zip(
    [
      [
        '[Content_Types].xml',
        `${X}<Types xmlns="${NS}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`,
      ],
      [
        '_rels/.rels',
        `${X}<Relationships xmlns="${NS}/package/2006/relationships"><Relationship Id="rId1" Type="${NS}/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
      ],
      [
        'xl/workbook.xml',
        `${X}<workbook xmlns="${MAIN}" xmlns:r="${NS}/officeDocument/2006/relationships"><sheets>${names.map((n, i) => `<sheet name="${esc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`,
      ],
      [
        'xl/_rels/workbook.xml.rels',
        `${X}<Relationships xmlns="${NS}/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${NS}/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${NS}/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
      ],
      [
        'xl/styles.xml',
        `${X}<styleSheet xmlns="${MAIN}"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs></styleSheet>`,
      ],
      ...sheets.map((s, i): [string, string] => [`xl/worksheets/sheet${i + 1}.xml`, s]),
    ],
    deflate,
  )
}
