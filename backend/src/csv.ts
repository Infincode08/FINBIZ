/** RFC 4180 CSV writer. Cells starting with = + - @ get a leading quote so spreadsheets do not run them as formulas. */
export const csv = (rows: (string | number | null | undefined)[][]) =>
  '﻿' +
  rows
    .map(r =>
      r
        .map(c => {
          let s = c == null ? '' : String(c)
          if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s
          return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
        })
        .join(','),
    )
    .join('\r\n') +
  '\r\n'
export const rupees = (p: number) => (p / 100).toFixed(2)
