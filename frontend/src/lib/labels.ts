import QRCode from 'qrcode'
import { rs } from './money'
import { ESC_CUT, ESC_INIT, ascii, receiptText, type BillDetail } from './receipt'

export type Label = { name: string; sku?: string | null; pricePaise: number; payload: string }

/** Printed codes carry only the product's code (INFQ1|code): fewer, bigger squares scan from cheap printers, and the name is beside it anyway. */
const short = (l: Label) => l.payload.split('|', 2).join('|')

/** ESC/POS labels: a QR block, the name and the price, once per label. The printer draws the QR itself, so it stays sharp. */
export function escposLabels(labels: Label[]): Uint8Array {
  const out: number[] = [...ESC_INIT, 0x1b, 0x61, 1] // centred
  for (const l of labels) {
    const data = new TextEncoder().encode(short(l)),
      n = data.length + 3
    out.push(
      0x1d,
      0x28,
      0x6b,
      4,
      0,
      0x31,
      0x41,
      0x32,
      0, // QR model 2
      0x1d,
      0x28,
      0x6b,
      3,
      0,
      0x31,
      0x43,
      6, // dot size
      0x1d,
      0x28,
      0x6b,
      3,
      0,
      0x31,
      0x45,
      0x31, // error correction M
      0x1d,
      0x28,
      0x6b,
      n & 255,
      n >> 8,
      0x31,
      0x50,
      0x30,
      ...data,
      0x1d,
      0x28,
      0x6b,
      3,
      0,
      0x31,
      0x51,
      0x30,
    ) // print it
    out.push(...ascii(l.name.slice(0, 32)), 0x0a, ...ascii([rs(l.pricePaise), l.sku].filter(Boolean).join('  ')), 0x0a, 0x0a, 0x0a)
  }
  return Uint8Array.from([...out, ...ESC_CUT])
}

/** A PDF whose pages are JPEG pictures. Drawing the page as a picture is what lets Hindi names and ₹ print without embedding a font. */
export function imagePdf(pages: { jpeg: Uint8Array; w: number; h: number }[]): Blob {
  const parts: (string | Uint8Array<ArrayBuffer>)[] = [],
    at: number[] = []
  let size = 0
  const add = (x: string | Uint8Array) => {
    const b = typeof x === 'string' ? new TextEncoder().encode(x) : new Uint8Array(x)
    parts.push(b)
    size += b.length
  }
  const obj = (n: number, ...body: (string | Uint8Array)[]) => {
    at[n] = size
    add(`${n} 0 obj\n`)
    body.forEach(add)
    add('\nendobj\n')
  }
  const A4 = '595.28 841.89',
    count = 2 + pages.length * 3
  add('%PDF-1.4\n')
  obj(1, '<</Type/Catalog/Pages 2 0 R>>')
  obj(2, `<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}]>>`)
  pages.forEach((p, i) => {
    const n = 3 + i * 3,
      draw = `q ${A4.replace(' ', ' 0 0 ')} 0 0 cm /I Do Q`
    obj(n, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${A4}]/Resources<</XObject<</I ${n + 2} 0 R>>>>/Contents ${n + 1} 0 R>>`)
    obj(n + 1, `<</Length ${draw.length}>>stream\n${draw}\nendstream`)
    obj(
      n + 2,
      `<</Type/XObject/Subtype/Image/Width ${p.w}/Height ${p.h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${p.jpeg.length}>>stream\n`,
      p.jpeg,
      '\nendstream',
    )
  })
  const xref = size
  add(
    `xref\n0 ${count + 1}\n0000000000 65535 f \n${at
      .slice(1)
      .map(o => `${String(o).padStart(10, '0')} 00000 n \n`)
      .join('')}trailer<</Size ${count + 1}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`,
  )
  return new Blob(parts as BlobPart[], { type: 'application/pdf' })
}

/** A4 sheet of 24 labels (3 × 8, each 70 × 37 mm, a common sticker size), as many pages as needed. */
export async function labelsPdf(labels: Label[]): Promise<Blob> {
  const mm = 8,
    W = 210 * mm,
    H = 297 * mm,
    lw = 70 * mm,
    lh = 37 * mm,
    qr = 29 * mm,
    pages = []
  const cv = document.createElement('canvas')
  cv.width = W
  cv.height = H
  const c = cv.getContext('2d')!,
    font = getComputedStyle(document.body).fontFamily
  await document.fonts.ready
  for (let p = 0; p * 24 < labels.length; p++) {
    c.fillStyle = '#fff'
    c.fillRect(0, 0, W, H)
    c.fillStyle = '#000'
    c.textBaseline = 'alphabetic'
    for (const [i, l] of labels.slice(p * 24, p * 24 + 24).entries()) {
      const x = (i % 3) * lw,
        y = Math.floor(i / 3) * lh,
        q = document.createElement('canvas'),
        tx = x + qr + 5 * mm,
        room = lw - qr - 8 * mm
      const size = QRCode.create(short(l), { errorCorrectionLevel: 'M' }).modules.size + 4
      await QRCode.toCanvas(q, short(l), { margin: 2, scale: Math.floor(qr / size), errorCorrectionLevel: 'M' }) // whole pixels per square keeps edges sharp
      c.drawImage(q, x + 3 * mm, y + (lh - q.height) / 2)
      c.font = `600 ${3.6 * mm}px ${font}`
      const lines = wrap(l.name, room, s => c.measureText(s).width).slice(0, 3)
      lines.forEach((s, j) => c.fillText(s, tx, y + 9 * mm + j * 4.4 * mm, room))
      c.font = `700 ${5 * mm}px ${font}`
      c.fillText(rs(l.pricePaise), tx, y + 28 * mm, room)
      if (l.sku) {
        c.font = `400 ${2.8 * mm}px ${font}`
        c.fillText(l.sku, tx, y + 32.5 * mm, room)
      }
    }
    const blob = await new Promise<Blob | null>(ok => cv.toBlob(ok, 'image/jpeg', 0.92))
    pages.push({ jpeg: new Uint8Array(await blob!.arrayBuffer()), w: W, h: H })
  }
  return imagePdf(pages)
}
/** Break a name at spaces so each line fits; one very long word is squeezed by the drawing call instead. */
export function wrap(s: string, room: number, width: (s: string) => number): string[] {
  const out: string[] = []
  for (const w of s.split(/\s+/)) {
    const last = out.at(-1)
    if (last !== undefined && width(`${last} ${w}`) <= room) out[out.length - 1] = `${last} ${w}`
    else out.push(w)
  }
  return out
}

/** The bill as an A4 PDF: the receipt text drawn as a picture, so ₹ and Hindi names show without an embedded font. */
export async function billPdf(d: BillDetail): Promise<Blob> {
  const W = 1240,
    H = 1754,
    rows = receiptText(d, 42),
    per = 52,
    pages = [] // A4 at 150 dpi
  const cv = document.createElement('canvas')
  cv.width = W
  cv.height = H
  const c = cv.getContext('2d')!
  c.textBaseline = 'top'
  for (let p = 0; p * per < rows.length; p++) {
    c.fillStyle = '#fff'
    c.fillRect(0, 0, W, H)
    c.fillStyle = '#000'
    rows.slice(p * per, p * per + per).forEach((r, i) => {
      c.font = `${i === 0 && p === 0 ? 'bold ' : ''}26px "Courier New", monospace`
      c.fillText(r, 140, 90 + i * 30)
    })
    const blob = await new Promise<Blob | null>(ok => cv.toBlob(ok, 'image/jpeg', 0.9))
    pages.push({ jpeg: new Uint8Array(await blob!.arrayBuffer()), w: W, h: H })
  }
  return imagePdf(pages)
}
