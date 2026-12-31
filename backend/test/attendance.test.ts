import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { monthSheet, type Rules } from '../src/attendance'
import { sys } from '../src/db'
import { dailyJobs } from '../src/jobs'
import { localDate } from '../src/util'
import { api, auth, clearLimits, closeDb, codeFrom, newShop, PW, resetDb, waitMail, type Shop } from './helpers'
beforeAll(resetDb)
afterAll(closeDb)

const rules: Rules = {
  weeklyOff: 0,
  paidLeaves: 1,
  holidays: [
    { day: '2026-11-08', name: 'Diwali' },
    { day: '2026-11-10', name: 'Local' },
  ],
}
const on = (status: string, ...days: number[]) => days.map(d => ({ day: `2026-11-${String(d).padStart(2, '0')}`, status }))

describe('salary from attendance', () => {
  test("the plan's example: ₹15,000 in a 30-day month with 2 absents and 1 half day is ₹13,750", () => {
    const s = monthSheet(
      { salary_paise: 1500000, salary_type: 'monthly' },
      '2026-11',
      [...on('absent', 2, 3), ...on('half_day', 4)],
      rules,
      '2026-11-30',
    )
    expect(s).toMatchObject({ due: 1375000, unpaidDays: 2.5, absent: 2, half: 1 })
  })
  test('weekly offs, holidays and paid leaves are not deducted; a second leave and days before joining are', () => {
    const pay = { salary_paise: 3000000, salary_type: 'monthly' }
    expect(monthSheet(pay, '2026-11', [...on('absent', 1, 10), ...on('leave', 3)], rules, '2026-11-30').due).toBe(3000000) // 1 Nov is a Sunday, 10 Nov a holiday
    expect(monthSheet(pay, '2026-11', on('leave', 3, 4), rules, '2026-11-30').due).toBe(2900000)
    expect(monthSheet({ ...pay, joining_date: '2026-11-16' }, '2026-11', [], rules, '2026-11-30')).toMatchObject({
      due: 1500000,
      notJoined: 15,
    })
  })
  test('daily staff are paid per day worked, hourly staff for their hours, also past midnight', () => {
    expect(
      monthSheet(
        { salary_paise: 50000, salary_type: 'daily' },
        '2026-11',
        [...on('present', 1, 2, 3), ...on('half_day', 4), ...on('absent', 5)],
        rules,
        '2026-11-30',
      ).due,
    ).toBe(175000)
    const hourly = monthSheet(
      { salary_paise: 6000, salary_type: 'hourly' },
      '2026-11',
      [
        { day: '2026-11-02', status: 'present', in_time: '09:30', out_time: '18:00' },
        { day: '2026-11-03', status: 'present', in_time: '20:00', out_time: '02:00' },
        ...on('present', 4),
      ],
      rules,
      '2026-11-30',
    )
    expect(hourly).toMatchObject({ minutes: 870, due: 87000, noTimes: 1 })
  })
  test('working days nobody marked are counted, but not days off or days to come', () => {
    expect(monthSheet({ salary_paise: 1, salary_type: 'monthly' }, '2026-11', on('present', 2, 3), rules, '2026-11-10').unmarked).toBe(5) // 4 5 6 7 9
  })
})

async function join(o: Shop, role: string) {
  await clearLimits()
  const email = `${role}-${o.email}`
  await api().post('/api/team').set(auth(o.token)).send({ name: role, email, role }).expect(201)
  const v = await api()
    .post('/api/auth/forgot/verify')
    .send({ email, code: codeFrom(await waitMail(email)) })
    .expect(200)
  await api().post('/api/auth/reset').send({ resetToken: v.body.resetToken, password: PW, confirmPassword: PW }).expect(200)
  return auth((await api().post('/api/auth/login').send({ email, password: PW }).expect(200)).body.token)
}
const today = localDate('Asia/Kolkata'),
  day = (n: number) => localDate('Asia/Kolkata', new Date(Date.now() - n * 864e5))

describe('attendance and exports over the API', () => {
  let A: Shop, H: { Authorization: string }, ravi: number, asha: number, itemId: number
  beforeAll(async () => {
    A = await newShop({ name: 'Sharma Store' })
    H = auth(A.token)
    const emp = async (b: object) => (await api().post('/api/employees').set(H).send(b).expect(201)).body.employee.id
    ravi = await emp({ name: 'Ravi', salaryPaise: 1500000 })
    asha = await emp({ name: 'Asha', salaryPaise: 987654 })
    itemId = (
      await api().post('/api/items').set(H).send({ name: 'Rice', pricePaise: 10000, costPaise: 7123, initialStock: 50 }).expect(201)
    ).body.item.id
    await api()
      .post('/api/bills')
      .set(H)
      .send({
        idempotencyKey: randomUUID(),
        lines: [{ itemId, qty: 2 }],
        customerName: 'Meena',
        customerMobile: '9876500009',
        amountPaidPaise: 5000,
      })
      .expect(201)
    await api()
      .post(`/api/employees/${ravi}/salary`)
      .set(H)
      .send({ amountPaise: 1500000, period: today.slice(0, 7), paidOn: today })
      .expect(201)
    await api()
      .post('/api/expenses')
      .set(H)
      .send({ categoryName: 'Rent', title: 'Shop rent', amountPaise: 250000, spentOn: today })
      .expect(201)
  })
  test('mark everyone, change one, and the change keeps what it was before', async () => {
    await api()
      .put('/api/attendance')
      .set(H)
      .send({
        day: today,
        marks: [
          { employeeId: ravi, status: 'present', inTime: '09:15' },
          { employeeId: asha, status: 'present' },
        ],
      })
      .expect(200)
    await api().put(`/api/employees/${ravi}/attendance`).set(H).send({ day: today, status: 'half_day' }).expect(200) // the older call still works and keeps the time
    const d = (await api().get(`/api/attendance?day=${today}`).set(H).expect(200)).body
    expect(d.employees.map((e: any) => [e.name, e.status, e.in_time])).toEqual([
      ['Asha', 'present', null],
      ['Ravi', 'half_day', '09:15'],
    ])
    const r = (await api().get(`/api/employees/${ravi}`).set(H).expect(200)).body
    expect(r.changes).toHaveLength(1)
    expect(r.changes[0]).toMatchObject({ day: today, from: { status: 'present' }, to: { status: 'half_day' } })
    expect(r.changes[0].by).toBeTruthy()
    expect(r.sheet).toMatchObject({ half: 1, paid: 1500000 })
    await api()
      .put('/api/attendance')
      .set(H)
      .send({ day: '2099-01-01', marks: [{ employeeId: ravi, status: 'present' }] })
      .expect(400)
    await api()
      .put('/api/attendance')
      .set(H)
      .send({ day: today, marks: [{ employeeId: ravi, status: 'present', inTime: '25:00' }] })
      .expect(400)
    const m = (await api().get('/api/attendance/month').set(H).expect(200)).body.employees.find((e: any) => e.id === ravi)
    expect(m).toMatchObject({ half: 1, paid: 1500000 })
    expect(m.due).toBeGreaterThan(0)
  })
  test('rules: weekly off and holidays are saved, only by someone who may change settings', async () => {
    const body = { weeklyOff: 2, paidLeaves: 2, reminderHour: 0, holidays: [{ day: '2026-10-02', name: 'Gandhi Jayanti' }] }
    await api().put('/api/attendance/rules').set(H).send(body).expect(200)
    expect((await api().get('/api/attendance/rules').set(H)).body).toEqual(body)
    expect((await api().get('/api/attendance?day=2026-10-02').set(H)).body.off).toBe('Gandhi Jayanti')
    await api()
      .put('/api/attendance/rules')
      .set(H)
      .send({ ...body, holidays: [...body.holidays, ...body.holidays] })
      .expect(400)
    await api()
      .put('/api/attendance/rules')
      .set(H)
      .send({ ...body, weeklyOff: null, holidays: [] })
      .expect(200)
  })
  test('the reminder comes once, only when someone is not marked, and never to a shop that does not use attendance', async () => {
    const B = await newShop(),
      tomorrow = new Date(Date.now() + 864e5)
    await api().post('/api/employees').set(auth(B.token)).send({ name: 'Unused' }).expect(201)
    await dailyJobs(tomorrow)
    await dailyJobs(tomorrow)
    const notes = await sys(k => k('notifications').where({ kind: 'attendance' }))
    expect(notes).toHaveLength(1)
    expect(notes[0]).toMatchObject({ shop_id: A.shopId, body: "Today's attendance is not marked for 2 employees." })
  })
  test('each module exports on its own, and the all-in-one file holds every module; every export is logged', async () => {
    for (const k of [
      'bills',
      'bill_items',
      'payments',
      'stock',
      'stock_history',
      'customers',
      'udhaar',
      'purchases',
      'purchase_items',
      'suppliers',
      'expenses',
      'employees',
      'salaries',
      'attendance',
      'offers',
    ])
      expect((await api().get(`/api/export/${k}.csv`).set(H).expect(200)).text.charCodeAt(0)).toBe(0xfeff)
    expect((await api().get('/api/export/bill_items.csv').set(H)).text).toMatch(/Rice,,2,100\.00,0\.00,200\.00,0,71\.23,57\.54/)
    expect((await api().get('/api/export/attendance.csv').set(H)).text).toContain(`${today},Ravi,half day,09:15,,`)
    const all = (
      await api()
        .get(`/api/export/all.csv?from=${day(3)}&to=${today}`)
        .set(H)
        .expect(200)
    ).text
    for (const x of [
      'Sharma Store',
      'BILLS',
      'ITEMS SOLD',
      'UDHAAR LEDGER',
      'Meena',
      'Shop rent',
      'SALARY PAYMENTS',
      '15000.00',
      'ATTENDANCE',
      'OFFERS AND COUPONS',
    ])
      expect(all).toContain(x)
    expect((await api().get('/api/export/bills.csv?from=2020-01-01&to=2020-01-02').set(H)).text.trim().split('\r\n')).toHaveLength(1)
    await api().get('/api/export/nope.csv').set(H).expect(404)
    expect(await sys(k => k('audit_logs').where({ shop_id: A.shopId, action: 'data.export' }).select('meta'))).toContainEqual({
      meta: { file: 'all', from: day(3), to: today },
    })
  })
  test('a file never holds what its screen hides', async () => {
    const M = await join(A, 'manager')
    await api().get('/api/export/salaries.csv').set(M).expect(403)
    const all = (await api().get('/api/export/all.csv').set(M).expect(200)).text
    expect(all).not.toMatch(/15000\.00|9876\.54|SALARY PAYMENTS|Salary type/)
    expect(all).toContain('Asha')
    await api()
      .put('/api/permissions')
      .set(H)
      .send({
        permissions: [
          { role: 'manager', permission: 'see_profit', allowed: false },
          { role: 'manager', permission: 'manage_expenses', allowed: false },
        ],
      })
      .expect(200)
    const less = (await api().get('/api/export/all.csv').set(M).expect(200)).text
    expect(less).not.toMatch(/71\.23|Profit|Shop rent/)
    expect(less).toContain('ITEMS SOLD')
    const K = await join(A, 'cashier')
    await api().get('/api/export/all.csv').set(K).expect(403)
    await api().get('/api/attendance').set(K).expect(403)
    await api().put('/api/attendance/rules').set(M).send({ weeklyOff: null, paidLeaves: 9, reminderHour: null, holidays: [] }).expect(403)
  })
  test('another shop sees none of it', async () => {
    const X = auth((await newShop()).token)
    await api()
      .put('/api/attendance')
      .set(X)
      .send({ day: today, marks: [{ employeeId: ravi, status: 'absent' }] })
      .expect(404)
    expect((await api().get('/api/attendance').set(X).expect(200)).body.employees).toEqual([])
    expect((await api().get('/api/export/all.csv').set(X).expect(200)).text).not.toMatch(/Ravi|Meena|Rice|Shop rent/)
  })
})
