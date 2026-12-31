// Attendance and salary arithmetic. Pure, so the offline demo in the app uses exactly the same rules.
export type Mark = { day: string; status: string; in_time?: string | null; out_time?: string | null }
export type Rules = { weeklyOff: number | null; paidLeaves: number; holidays: { day: string; name: string }[] }
export type Pay = { salary_paise: number; salary_type: string; joining_date?: string | null }

export const daysIn = (month: string) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate()
/** The holiday's name, 'Weekly off', or null on a working day. */
export const offDay = (day: string, r: Rules) =>
  r.holidays.find(h => h.day === day)?.name ??
  (r.weeklyOff !== null && new Date(day + 'T00:00:00Z').getUTCDay() === r.weeklyOff ? 'Weekly off' : null)
/** Minutes between in and out; a shift past midnight counts into the next day. */
export const minutes = (m: Mark) => {
  if (!m.in_time || !m.out_time) return 0
  const at = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)),
    d = at(m.out_time) - at(m.in_time)
  return d < 0 ? d + 1440 : d
}

export function monthSheet(e: Pay, month: string, marks: Mark[], r: Rules, today: string) {
  const n = daysIn(month),
    days = Array.from({ length: n }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)
  const by = new Map(marks.map(m => [m.day, m])),
    count = { present: 0, half_day: 0, absent: 0, leave: 0 } as Record<string, number>
  let mins = 0,
    unmarked = 0,
    noTimes = 0,
    unpaidHalves = 0,
    leaves = 0,
    notJoined = 0
  for (const day of days) {
    if (e.joining_date && day < e.joining_date) {
      notJoined++
      unpaidHalves += 2
      continue
    }
    const m = by.get(day),
      off = offDay(day, r)
    if (!m) {
      if (!off && day <= today) unmarked++
      continue
    }
    count[m.status]++
    mins += minutes(m)
    if ((m.status === 'present' || m.status === 'half_day') && !minutes(m)) noTimes++
    if (off) continue // a holiday or weekly off is never deducted, whatever was marked on it
    if (m.status === 'absent') unpaidHalves += 2
    if (m.status === 'half_day') unpaidHalves += 1
    if (m.status === 'leave') leaves++
  }
  unpaidHalves += 2 * Math.max(0, leaves - r.paidLeaves)
  const s = e.salary_paise
  const due =
    e.salary_type === 'daily'
      ? Math.round((s * (2 * count.present + count.half_day)) / 2)
      : e.salary_type === 'hourly'
        ? Math.round((s * mins) / 60)
        : s - Math.round((s * unpaidHalves) / (2 * n))
  return {
    present: count.present,
    half: count.half_day,
    absent: count.absent,
    leave: count.leave,
    minutes: mins,
    unmarked,
    noTimes,
    daysInMonth: n,
    notJoined,
    unpaidDays: unpaidHalves / 2,
    paidLeaves: Math.min(leaves, r.paidLeaves),
    due,
  }
}
