import { imagePdf, wrap } from './labels'

export type PdfTable = { title: string; head: (string | number | null)[]; rows: (string | number | null)[][] }

/** Statements as an A4 PDF, drawn as pictures so ₹ and Hindi names print. A long cell wraps; a long table goes on to the next page. */
export async function tablesPdf(heading: string, tables: PdfTable[]): Promise<Blob> {
  const W = 1240,
    H = 1754,
    M = 60,
    pages: { jpeg: Uint8Array; w: number; h: number }[] = []
  const cv = document.createElement('canvas')
  cv.width = W
  cv.height = H
  const c = cv.getContext('2d')!,
    font = getComputedStyle(document.body).fontFamily
  await document.fonts.ready
  let y = 0
  const fresh = () => {
    c.fillStyle = '#fff'
    c.fillRect(0, 0, W, H)
    c.fillStyle = '#000'
    c.textBaseline = 'top'
    y = M
  }
  const flush = async () => {
    const blob = await new Promise<Blob | null>(ok => cv.toBlob(ok, 'image/jpeg', 0.9))
    pages.push({ jpeg: new Uint8Array(await blob!.arrayBuffer()), w: W, h: H })
  }
  const text = (s: string, x: number, size: number, bold: boolean, right?: number) => {
    c.font = `${bold ? 700 : 400} ${size}px ${font}`
    c.textAlign = right === undefined ? 'left' : 'right'
    c.fillText(s, right ?? x, y, W - 2 * M)
  }
  fresh()
  text(heading, M, 34, true)
  y += 60
  for (const tb of tables) {
    const n = Math.max(tb.head.length, 1),
      first = n > 1 ? (W - 2 * M) * Math.max(1 / n, n > 6 ? 0.16 : 0.34) : W - 2 * M,
      rest = (W - 2 * M - first) / Math.max(1, n - 1)
    const size = n > 7 ? 16 : n > 5 ? 19 : 22,
      line = size + 8
    const row = async (cells: (string | number | null)[], bold: boolean) => {
      c.font = `${bold ? 700 : 400} ${size}px ${font}`
      const parts = cells.map((v, i) => wrap(String(v ?? ''), (i ? rest : first) - 10, s => c.measureText(s).width))
      const h = Math.max(1, ...parts.map(p => p.length)) * line
      if (y + h > H - M) {
        await flush()
        fresh()
        if (!bold) await row(tb.head, true)
      }
      const top = y
      parts.forEach((p, i) => {
        y = top
        for (const s of p) {
          const x = i ? M + first + (i - 1) * rest : M,
            num = i > 0 && /^-?[\d,.₹%]+$/.test(s)
          c.font = `${bold ? 700 : 400} ${size}px ${font}`
          c.textAlign = num ? 'right' : 'left'
          c.fillText(s, num ? x + rest - 8 : x, y, (i ? rest : first) - 8)
          y += line
        }
      })
      y = top + h
      c.strokeStyle = bold ? '#000' : '#ccc'
      c.beginPath()
      c.moveTo(M, y - 4)
      c.lineTo(W - M, y - 4)
      c.stroke()
    }
    if (y + 4 * line + 40 > H - M) {
      await flush()
      fresh()
    }
    text(tb.title, M, 27, true)
    y += 42
    await row(tb.head, true)
    for (const r of tb.rows) await row(r, false)
    y += 34
  }
  await flush()
  return imagePdf(pages)
}
