import { useState } from 'react'
import { put, useApi } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { dmy, rs, today } from '../lib/money'
import {
  Btn,
  Card,
  Empty,
  ExportLink,
  Face,
  Failed,
  Field,
  HeadBtn,
  Icon,
  IconBtn,
  Page,
  Pill,
  Row,
  Section,
  Select,
  Sheet,
  Spinner,
  Tabs,
  TextBtn,
  toast,
  useAction,
} from '../ui'

const STATUS = [
  ['present', 'Present', 'bg-green-700 text-white border-green-700'],
  ['half_day', 'Half day', 'bg-amber-300 text-amber-950 border-amber-300'],
  ['absent', 'Absent', 'bg-red-700 text-white border-red-700'],
  ['leave', 'Leave', 'bg-brand text-white border-brand'],
] as const
const WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const shift = (day: string, n: number) => {
  const d = new Date(day + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
const shiftMonth = (m: string, n: number) =>
  new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5)) - 1 + n, 1)).toISOString().slice(0, 7)
const monthName = (m: string, lang: string) =>
  new Date(m + '-01T00:00:00').toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', { month: 'long', year: 'numeric' })
const hoursText = (min: number) => `${Math.floor(min / 60)}h${min % 60 ? ` ${min % 60}m` : ''}`

/** ‹ label › with the arrow forward stopped at the present. */
function Step({ label, prev, next }: { label: React.ReactNode; prev: () => void; next?: () => void }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-2">
      <IconBtn icon="chevron_left" label="Earlier" onClick={prev} className="bg-white border border-slate-300" />
      <div className="min-w-0 text-center font-semibold">{label}</div>
      <IconBtn
        icon="chevron_right"
        label="Later"
        disabled={!next}
        onClick={next}
        className="border border-slate-300 bg-white disabled:opacity-40"
      />
    </div>
  )
}

export default function Attendance() {
  const { t } = useI18n()
  const { can, readOnly } = useAuth()
  const [tab, setTab] = useState('day'),
    [rules, setRules] = useState(false),
    [n, setN] = useState(0)
  if (!can('manage_employees'))
    return (
      <Page title={t('Attendance')} back="/more">
        <Empty icon="lock" text="Only the owner and people the owner allows can manage employees." />
      </Page>
    )
  return (
    <Page
      title={t('Attendance')}
      back="/employees"
      right={can('manage_settings') && !readOnly ? <HeadBtn icon="tune" label="Rules" onClick={() => setRules(true)} /> : null}
      tools={
        <Tabs
          value={tab}
          onChange={setTab}
          items={[
            ['day', 'Daily'],
            ['month', 'Month'],
          ]}
        />
      }
    >
      {tab === 'day' ? <Daily key={n} readOnly={readOnly} /> : <Monthly key={n} />}
      {rules && (
        <RulesSheet
          onClose={() => setRules(false)}
          done={() => {
            setRules(false)
            setN(n + 1)
          }}
        />
      )}
    </Page>
  )
}

function Daily({ readOnly }: { readOnly: boolean }) {
  const { t, lang } = useI18n()
  const [day, setDay] = useState(today()),
    [times, setTimes] = useState<any>(null)
  const d = useApi(`/attendance?day=${day}`),
    a = useAction()
  const mark = (marks: object[]) =>
    a
      .run(() => put('/attendance', { day, marks }))
      .then(r => {
        if (r) d.reload()
      })
  const list: any[] = d.data?.day === day ? d.data.employees : [],
    left = list.filter(e => !e.status)
  return (
    <>
      <Step
        prev={() => setDay(shift(day, -1))}
        next={day < today() ? () => setDay(shift(day, 1)) : undefined}
        label={
          <label className="relative block cursor-pointer">
            <span>
              {day === today()
                ? t('Today')
                : new Date(day + 'T00:00:00').toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', { weekday: 'long' })}
              , {dmy(day)}
            </span>
            <input
              type="date"
              aria-label={t('Date')}
              value={day}
              max={today()}
              onChange={e => e.target.value && setDay(e.target.value)}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            />
          </label>
        }
      />
      {d.error && <Failed e={d.error} retry={d.reload} />}
      {!d.error && d.data?.day !== day && <Spinner />}
      {d.data?.day === day && (
        <>
          {d.data.off && (
            <Card className="mb-4 bg-brand-soft py-3 text-[15px]">
              {t('Day off')}: {t(d.data.off)}. {t('Mark only the people who came.')}
            </Card>
          )}
          {list.length === 0 ? (
            <Card>
              <Empty icon="badge" text="Add your employees first, then mark their attendance here." />
            </Card>
          ) : (
            <>
              <div className="mb-3 flex items-center justify-between gap-3">
                <p className="text-[15px] text-slate-600">
                  {left.length ? t('{n} not marked', { n: left.length }) : t('Everyone is marked')}
                </p>
                {!readOnly && left.length > 0 && (
                  <Btn variant="soft" busy={a.busy} onClick={() => mark(left.map(e => ({ employeeId: e.id, status: 'present' })))}>
                    <Icon n="done_all" />
                    {t(left.length === list.length ? 'Mark all present' : 'Mark the rest present')}
                  </Btn>
                )}
              </div>
              <Card className="py-0">
                {list.map(e => (
                  <div key={e.id} className="border-b border-slate-200 py-3 last:border-0">
                    <div className="mb-2 flex items-center gap-3">
                      <Face name={e.name} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{e.name}</p>
                        <p className="truncate text-sm capitalize text-slate-500">{t(e.role)}</p>
                      </div>
                      {(e.status === 'present' || e.status === 'half_day') &&
                        (readOnly ? (
                          e.in_time && (
                            <span className="tnum text-sm">
                              {e.in_time} – {e.out_time ?? '…'}
                            </span>
                          )
                        ) : (
                          <TextBtn onClick={() => setTimes(e)}>
                            {e.in_time || e.out_time ? (
                              <span className="tnum">
                                {e.in_time ?? '…'} – {e.out_time ?? '…'}
                              </span>
                            ) : (
                              t('Add time')
                            )}
                          </TextBtn>
                        ))}
                    </div>
                    <div
                      role="group"
                      aria-label={e.name}
                      className="grid grid-cols-4 gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1"
                    >
                      {STATUS.map(([s, l, c]) => (
                        <button
                          key={s}
                          type="button"
                          disabled={readOnly || a.busy}
                          aria-pressed={e.status === s}
                          onClick={() => e.status !== s && mark([{ employeeId: e.id, status: s }])}
                          className={`h-11 rounded-lg border px-1 text-[14px] font-medium ${e.status === s ? c : 'border-transparent text-slate-700'}`}
                        >
                          {t(l)}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </Card>
            </>
          )}
        </>
      )}
      {times && (
        <Times
          e={times}
          busy={a.busy}
          onClose={() => setTimes(null)}
          save={(inTime, outTime) => mark([{ employeeId: times.id, status: times.status, inTime, outTime }]).then(() => setTimes(null))}
        />
      )}
    </>
  )
}

function Times({
  e,
  busy,
  onClose,
  save,
}: {
  e: any
  busy: boolean
  onClose: () => void
  save: (i: string | null, o: string | null) => void
}) {
  const { t } = useI18n()
  const [i, setI] = useState(e.in_time ?? ''),
    [o, setO] = useState(e.out_time ?? '')
  return (
    <Sheet open title={e.name} onClose={onClose}>
      <div className="grid grid-cols-2 gap-x-3">
        <Field label="Came at" type="time" value={i} onChange={x => setI(x.target.value)} />
        <Field label="Left at" type="time" value={o} onChange={x => setO(x.target.value)} />
      </div>
      <Btn className="w-full" busy={busy} onClick={() => save(i || null, o || null)}>
        {t('Save')}
      </Btn>
    </Sheet>
  )
}

function Monthly() {
  const { t, lang } = useI18n()
  const [month, setMonth] = useState(today().slice(0, 7)),
    [open, setOpen] = useState<any>(null)
  const d = useApi(`/attendance/month?month=${month}`)
  return (
    <>
      <Step
        label={monthName(month, lang)}
        prev={() => setMonth(shiftMonth(month, -1))}
        next={month < today().slice(0, 7) ? () => setMonth(shiftMonth(month, 1)) : undefined}
      />
      {d.loading && !d.data && <Spinner />}
      {d.error && <Failed e={d.error} retry={d.reload} />}
      <ExportLink m="attendance" from={`${month}-01`} to={shift(shiftMonth(month, 1) + '-01', -1)} />
      {d.data && (
        <Card className="py-0">
          {d.data.employees.length === 0 ? (
            <Empty icon="badge" text="No employees yet." />
          ) : (
            d.data.employees.map((e: any) => (
              <Row
                key={e.id}
                face={<Face name={e.name} />}
                onClick={() => setOpen(e)}
                left={e.name}
                sub={[
                  `${e.present} ${t('present')}`,
                  e.half > 0 && `${e.half} ${t('half')}`,
                  e.absent > 0 && `${e.absent} ${t('absent')}`,
                  e.leave > 0 && `${e.leave} ${t('leave')}`,
                  e.minutes > 0 && hoursText(e.minutes),
                ]
                  .filter(Boolean)
                  .join(', ')}
                right={
                  e.due !== undefined ? (
                    <>
                      <div className="tnum font-semibold">{rs(e.due)}</div>
                      <span className="text-[13px] text-slate-500">{t('Salary due')}</span>
                    </>
                  ) : e.unmarked > 0 ? (
                    <Pill tone="amber">{t('{n} not marked', { n: e.unmarked })}</Pill>
                  ) : undefined
                }
              />
            ))
          )}
        </Card>
      )}
      {open && (
        <Sheet open title={open.name} onClose={() => setOpen(null)}>
          <MonthCard id={open.id} start={month} />
        </Sheet>
      )}
    </>
  )
}

const DOT: Record<string, string> = {
  present: 'bg-green-100 text-green-900',
  half_day: 'bg-amber-200 text-amber-950',
  absent: 'bg-red-600 text-white',
  leave: 'bg-brand text-white',
}
/** One employee's month: the calendar, the totals, how the salary was worked out, and what was changed later. */
export function MonthCard({ id, start, onDue }: { id: number; start?: string; onDue?: (month: string, left: number) => void }) {
  const { t, lang } = useI18n()
  const [month, setMonth] = useState(start ?? today().slice(0, 7))
  const d = useApi(`/employees/${id}?month=${month}`)
  const step = (
    <Step
      label={monthName(month, lang)}
      prev={() => setMonth(shiftMonth(month, -1))}
      next={month < today().slice(0, 7) ? () => setMonth(shiftMonth(month, 1)) : undefined}
    />
  )
  if (d.error)
    return (
      <>
        {step}
        <Failed e={d.error} retry={d.reload} />
      </>
    )
  if (d.data?.month !== month)
    return (
      <>
        {step}
        <Spinner />
      </>
    )
  const { employee: e, sheet: s, rules, changes } = d.data,
    marks = new Map<string, any>(d.data.attendance.map((x: any) => [String(x.day).slice(0, 10), x]))
  const days = Array.from({ length: s.daysInMonth }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`),
    lead = new Date(month + '-01T00:00:00Z').getUTCDay()
  const off = (x: string) => rules.holidays.some((h: any) => h.day === x) || new Date(x + 'T00:00:00Z').getUTCDay() === rules.weeklyOff
  const label = (st: string) => t(STATUS.find(x => x[0] === st)?.[1] ?? st),
    line = (l: string, v: React.ReactNode) => (
      <div className="flex justify-between gap-4 py-1 text-[15px]">
        <span className="text-slate-600">{t(l)}</span>
        <span className="tnum">{v}</span>
      </div>
    )
  return (
    <>
      {step}
      <div className="mb-2 grid grid-cols-7 gap-1 text-center text-[13px] text-slate-500" aria-hidden="true">
        {WEEK.map(w => (
          <span key={w}>{t(w).slice(0, lang === 'hi' ? 3 : 2)}</span>
        ))}
      </div>
      <div className="mb-4 grid grid-cols-7 gap-1">
        {Array.from({ length: lead }, (_, i) => (
          <span key={i} />
        ))}
        {days.map(x => {
          const m = marks.get(x)
          return (
            <span
              key={x}
              title={m ? label(m.status) : undefined}
              aria-label={`${Number(x.slice(8))}: ${m ? label(m.status) : off(x) ? t('Day off') : t('Not marked')}`}
              className={`tnum flex h-10 items-center justify-center rounded-lg text-[15px] font-medium ${m ? DOT[m.status] : off(x) ? 'bg-slate-200 text-slate-600' : 'border border-slate-200 text-slate-500'}`}
            >
              {Number(x.slice(8))}
            </span>
          )
        })}
      </div>
      <div className="mb-4 flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
        {STATUS.map(([k, l]) => (
          <span key={k} className="flex items-center gap-1.5">
            <span className={`h-3 w-3 rounded ${DOT[k]}`} />
            {t(l)} {{ present: s.present, half_day: s.half, absent: s.absent, leave: s.leave }[k]}
          </span>
        ))}
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded bg-slate-200" />
          {t('Day off')}
        </span>
      </div>
      {s.minutes > 0 && line('Hours worked', hoursText(s.minutes))}
      {s.unmarked > 0 && (
        <p className="mb-2 text-[15px] text-amber-900">
          {t(
            e.salary_type === 'monthly' || !e.salary_type
              ? '{n} days are not marked. They count as worked.'
              : '{n} days are not marked. They are not paid.',
            { n: s.unmarked },
          )}
        </p>
      )}
      {e.salary_type === 'hourly' && s.noTimes > 0 && (
        <p className="mb-2 text-[15px] text-amber-900">{t('{n} days have no in and out time, so they are not paid.', { n: s.noTimes })}</p>
      )}
      {s.due !== undefined && (
        <Section title="Salary for this month">
          <Card>
            {e.salary_type === 'monthly' ? (
              <>
                {line('Monthly salary', rs(e.salary_paise))}
                {line(
                  'Unpaid days',
                  <>
                    {s.unpaidDays} {s.notJoined > 0 && <>({t('{n} before joining', { n: s.notJoined })})</>}
                  </>,
                )}
                {line('Deduction', `${rs(e.salary_paise)} ÷ ${s.daysInMonth} × ${s.unpaidDays} = ${rs(e.salary_paise - s.due)}`)}
                {s.leave > 0 && line('Paid leaves used', s.paidLeaves)}
              </>
            ) : e.salary_type === 'daily' ? (
              line('Days worked', `${s.present + s.half / 2} × ${rs(e.salary_paise)}`)
            ) : (
              line('Hours worked', `${hoursText(s.minutes)} × ${rs(e.salary_paise)}`)
            )}
            <div className="mt-1 border-t border-slate-300 pt-1 font-semibold">{line('Salary due', rs(s.due))}</div>
            {line('Already paid', rs(s.paid))}
            {line('Left to pay', rs(Math.max(0, s.due - s.paid)))}
            {onDue && s.due > s.paid && (
              <Btn variant="soft" className="mt-2 w-full" onClick={() => onDue(month, s.due - s.paid)}>
                {t('Use this amount below')}
              </Btn>
            )}
          </Card>
        </Section>
      )}
      {changes.length > 0 && (
        <Section title="Changes">
          <div className="text-[14px]">
            {changes.map((c: any, i: number) => (
              <p key={i} className="border-b border-slate-200 py-2 last:border-0">
                {dmy(c.day)}: {label(c.from.status)}
                {c.from.in ? ` ${c.from.in}–${c.from.out ?? ''}` : ''} → {label(c.to.status)}
                {c.to.in ? ` ${c.to.in}–${c.to.out ?? ''}` : ''}
                <span className="block text-slate-500">
                  {c.by}, {dmy(c.at)}
                </span>
              </p>
            ))}
          </div>
        </Section>
      )}
    </>
  )
}

function RulesSheet({ onClose, done }: { onClose: () => void; done: () => void }) {
  const { t } = useI18n()
  const d = useApi('/attendance/rules'),
    a = useAction()
  const [edit, setF] = useState<any>(null),
    f = edit ?? d.data,
    [day, setDay] = useState(''),
    [name, setName] = useState('')
  const add = () => {
    if (!day || !name.trim()) return toast(t('Enter the date and the name'), true)
    setF({
      ...f,
      holidays: [...f.holidays.filter((h: any) => h.day !== day), { day, name: name.trim() }].sort((x, y) => x.day.localeCompare(y.day)),
    })
    setDay('')
    setName('')
  }
  return (
    <Sheet
      open
      title="Attendance rules"
      onClose={onClose}
      foot={
        f && (
          <Btn
            className="w-full"
            busy={a.busy}
            onClick={async () => {
              if (await a.run(() => put('/attendance/rules', f), t('Saved'))) done()
            }}
          >
            {t('Save')}
          </Btn>
        )
      }
    >
      {d.error && <Failed e={d.error} retry={d.reload} />}
      {!f && !d.error && <Spinner />}
      {f && (
        <>
          <Select
            label="Weekly off"
            value={f.weeklyOff ?? ''}
            onChange={e => setF({ ...f, weeklyOff: e.target.value === '' ? null : Number(e.target.value) })}
          >
            <option value="">{t('None')}</option>
            {WEEK.map((w, i) => (
              <option key={w} value={i}>
                {t(w)}
              </option>
            ))}
          </Select>
          <Field
            label="Paid leaves per month"
            type="number"
            min={0}
            max={31}
            value={f.paidLeaves}
            onChange={e => setF({ ...f, paidLeaves: Math.max(0, Math.min(31, Math.floor(Number(e.target.value)) || 0)) })}
            hint="For each monthly employee. More leaves than this are deducted."
          />
          <Select
            label="Remind me if not marked by"
            value={f.reminderHour ?? ''}
            onChange={e => setF({ ...f, reminderHour: e.target.value === '' ? null : Number(e.target.value) })}
          >
            <option value="">{t('No reminder')}</option>
            {Array.from({ length: 24 }, (_, x) => (
              <option key={x} value={x}>{`${x % 12 || 12}:00 ${x < 12 ? 'am' : 'pm'}`}</option>
            ))}
          </Select>
          <Section title="Holidays">
            {f.holidays.map((h: any) => (
              <div key={h.day} className="flex items-center justify-between border-b border-slate-200 py-1 text-[15px]">
                <span>
                  {h.name}, {dmy(h.day)}
                </span>
                <IconBtn
                  icon="close"
                  label="Remove"
                  className="text-slate-500"
                  onClick={() => setF({ ...f, holidays: f.holidays.filter((x: any) => x !== h) })}
                />
              </div>
            ))}
            <div className="mt-3 grid grid-cols-2 gap-x-3">
              <Field label="Date" type="date" value={day} onChange={e => setDay(e.target.value)} />
              <Field label="Holiday name" value={name} onChange={e => setName(e.target.value)} />
            </div>
            <Btn variant="ghost" className="w-full" onClick={add}>
              <Icon n="add" />
              {t('Add holiday')}
            </Btn>
          </Section>
        </>
      )}
    </Sheet>
  )
}
