import { config } from './config'
import { sys } from './db'
import { sendPush, pushConfigured } from './push'
import { sendMail } from './mail'
import { createBackup } from './backup'
import { sync } from './journal'
import { rs } from './bill'
import { localDate } from './util'
import { offDay } from './attendance'
import { notifyShop } from './notify'
import { latestRelease, type Release } from './release'
import type { Knex } from 'knex'
import { ensureCategory } from './categories'

// Background jobs, driven by a once-a-minute tick. Every job writes a job_runs row with a unique (job, shop, period) key
// BEFORE it does the work, so overlapping ticks, restarts, or two API instances can never run the same period twice.
async function claim(k: Knex, job: string, shopId: number | null, period: string) {
  const r = await k.raw(
    `insert into job_runs (job, shop_id, period_key, status) values (?, ?, ?, 'running') on conflict do nothing returning id`,
    [job, shopId, period],
  )
  return r.rows[0]?.id as number | undefined
}
const finish = (k: Knex, id: number, status: 'done' | 'failed', result: object) =>
  k('job_runs')
    .where({ id })
    .update({ status, result: JSON.stringify(result), finished_at: k.fn.now() })
const localHour = (tz: string, d = new Date()) =>
  Number(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', hour12: false }).format(d)) % 24

/** Push to every registered device of a shop's users who allow it; records the outcome on the notification. */
async function deliver(
  k: Knex,
  shopId: number,
  notificationId: number,
  n: { title: string; body: string; kind: string; user_id?: number | null },
) {
  const prefKey = (
    { sales_summary: 'sales_summary', low_stock: 'low_stock', udhaar: 'udhaar', subscription: 'subscription' } as Record<string, string>
  )[n.kind]
  const devs = await k('device_tokens as d')
    .join('shop_members as m', f => f.on('m.user_id', 'd.user_id').andOn('m.shop_id', 'd.shop_id'))
    .where({ 'd.shop_id': shopId, 'm.active': true, ...(n.user_id && { 'd.user_id': n.user_id }) })
    .select('d.token', 'm.notification_prefs as p')
  const tokens = devs.filter(d => d.p?.push !== false && (!prefKey || d.p?.[prefKey] !== false)).map(d => d.token)
  let status = 'none'
  if (tokens.length) {
    if (!pushConfigured()) status = 'not_configured'
    else {
      const results = await sendPush(tokens, { title: n.title, body: n.body, data: { kind: n.kind } })
      const bad = tokens.filter((_, i) => results[i] === 'invalid')
      if (bad.length) await k('device_tokens').whereIn('token', bad).del()
      status = results.some(r => r === 'sent') ? 'sent' : 'failed'
    }
  }
  await k('notifications').where({ id: notificationId }).update({ push_status: status })
  return status
}
/** Pushes what the app itself wrote down (notifyShop) since the last tick. Old ones are left: a day-old pop-up only confuses. */
export const pushPending = () =>
  sys(async k => {
    for (const n of await k('notifications')
      .where({ push_status: 'pending' })
      .where('created_at', '>', k.raw("now() - interval '1 day'"))
      .orderBy('id')
      .limit(200))
      await deliver(k, n.shop_id, n.id, n).catch(e => console.error('push failed', e))
  })
/** `silent`: in the list only, as already read, so no phone makes a sound for it. */
async function notify(k: Knex, shopId: number, kind: string, title: string, body: string, silent = false) {
  const [row] = await k('notifications')
    .insert({ shop_id: shopId, kind, title, body, ...(silent && { read_at: k.fn.now() }) })
    .returning('id')
  return silent ? 'none' : deliver(k, shopId, row.id, { title, body, kind })
}

const liveShops = (k: Knex) =>
  k('shops')
    .where({ status: 'active' })
    .where('sub_expires_at', '>', k.fn.now())
    .select('id', 'name', 'timezone', 'email', 'sub_expires_at')
const ruleOn = async (k: Knex, shopId: number, key: string) =>
  (await k('automation_rules').where({ shop_id: shopId, key }).first('enabled'))?.enabled !== false

/** Sales summary for the 3-hour window that just ended, in each shop's own time zone (windows start at local 00:00, 03:00, ...). */
export async function salesSummary(now = new Date()) {
  return sys(async k => {
    let sent = 0
    for (const s of await liveShops(k)) {
      if (!(await ruleOn(k, s.id, 'sales_summary'))) continue
      const { rows } = await k.raw(
        `select (date_trunc('day', ?::timestamptz at time zone ?) + floor(extract(hour from ?::timestamptz at time zone ?) / 3) * interval '3 hours') at time zone ? as win_end`,
        [now, s.timezone, now, s.timezone, s.timezone],
      )
      const end: Date = rows[0].win_end,
        start = new Date(+end - 3 * 3600000)
      const id = await claim(k, 'sales_summary', s.id, end.toISOString())
      if (!id) continue // already done for this window
      try {
        const t = await k('bills')
          .where({ shop_id: s.id, status: 'active' })
          .where('created_at', '>=', start)
          .where('created_at', '<', end)
          .first(k.raw('count(*)::int as n'), k.raw('coalesce(sum(total),0)::bigint as sales'))
        const fmt = (d: Date) =>
          new Intl.DateTimeFormat('en-IN', { timeZone: s.timezone, hour: 'numeric', minute: '2-digit', hour12: true }).format(d)
        const body = t.n
          ? `${fmt(start)}-${fmt(end)}: ${rs(t.sales)} from ${t.n} bill${t.n > 1 ? 's' : ''}.`
          : `${fmt(start)}-${fmt(end)}: no bills.`
        const push = await notify(
          k,
          s.id,
          'sales_summary',
          `${s.name}: sales update`,
          body,
          !t.n && (localHour(s.timezone, end) >= 22 || localHour(s.timezone, end) < 7),
        ) // nobody is woken at 3 am for "no bills"
        await finish(k, id, 'done', { bills: t.n, sales: t.sales, push })
        sent++
      } catch (e) {
        await finish(k, id, 'failed', { error: String((e as Error).message) })
      }
    }
    return sent
  })
}

/** Subscription reminders: once a day for each of the last 5 days (days left counted in the shop's local calendar days). */
export async function expiryReminders(now = new Date()) {
  return sys(async k => {
    let sent = 0
    for (const s of await liveShops(k)) {
      const left = Math.round(
        (+new Date(localDate(s.timezone, new Date(s.sub_expires_at)) + 'T00:00:00Z') -
          +new Date(localDate(s.timezone, now) + 'T00:00:00Z')) /
          86400000,
      )
      // sub_expires_at is the local midnight AFTER the last valid day, so a shop whose last day is today has left = 1.
      if (left < 1 || left > 5) continue
      const id = await claim(k, 'expiry_reminder', s.id, `${localDate(s.timezone, now)}`)
      if (!id) continue
      const body =
        left === 1
          ? 'Your subscription ends today. Renew now to keep billing.'
          : `Your subscription ends in ${left} days. Renew to avoid interruption.`
      const push = await notify(k, s.id, 'subscription', 'Subscription expiring', body)
      const owner = await k('shop_members as m')
        .join('users as u', 'u.id', 'm.user_id')
        .where({ 'm.shop_id': s.id, 'm.role': 'owner' })
        .first('u.email')
      let mailed = false
      if (owner?.email)
        mailed = await sendMail(
          owner.email,
          'Your INFINCODE subscription is ending',
          `${body}\n\nOpen the app and go to Subscription to renew.`,
        ).then(
          () => true,
          () => false,
        )
      await finish(k, id, 'done', { daysLeft: left, push, mailed })
      sent++
    }
    return sent
  })
}

/** Brings the accounting books of every shop up to date once a day, each shop on its own: one that fails does not hold back the rest. */
async function nightlyBooks(now = new Date()) {
  const shops = await sys(k =>
    k('books as b').join('shops as s', 's.id', 'b.shop_id').where('s.status', 'active').select('s.id', 's.timezone'),
  )
  for (const s of shops) {
    const id = await sys(k => claim(k, 'books', s.id, localDate(s.timezone, now)))
    if (!id) continue
    try {
      while (await sys(k => sync(k, s.id, s.timezone)));
      await sys(k => finish(k, id, 'done', {}))
    } catch (e) {
      console.error('books of shop', s.id, e)
      await sys(k => finish(k, id, 'failed', { error: String((e as Error).message).slice(0, 300) }))
    }
  }
}

export async function dailyJobs(now = new Date()) {
  return sys(async k => {
    for (const s of await k('shops').where({ status: 'active' }).select('id', 'name', 'timezone', 'sub_expires_at')) {
      const day = localDate(s.timezone, now),
        live = s.sub_expires_at && +new Date(s.sub_expires_at) > +now,
        h = localHour(s.timezone, now)
      // recurring expenses are created on their day of month (writes stop with the subscription)
      if (live && h >= 6 && (await ruleOn(k, s.id, 'recurring_expenses'))) {
        const id = await claim(k, 'recurring_expenses', s.id, day)
        if (id) {
          const due = await k('recurring_expenses')
            .where({ shop_id: s.id, active: true })
            .where('day_of_month', '<=', Number(day.slice(8)))
            .where(b => b.whereNull('last_run_on').orWhereRaw("to_char(last_run_on,'YYYY-MM') <> ?", [day.slice(0, 7)]))
          for (const r of due) {
            const catId = await ensureCategory(k, s.id, r.category)
            await k('expenses').insert({
              shop_id: s.id,
              category: 'recurring',
              category_id: catId,
              title: r.title,
              amount: r.amount,
              mode: 'cash',
              spent_on: day,
              recurring_id: r.id,
            })
            await k('recurring_expenses').where({ id: r.id }).update({ last_run_on: day })
          }
          await finish(k, id, 'done', { created: due.length })
        }
      }
      if (live && h >= 9 && (await ruleOn(k, s.id, 'low_stock'))) {
        const id = await claim(k, 'low_stock', s.id, day)
        if (id) {
          const low = await k('items')
            .where({ shop_id: s.id, active: true })
            .whereRaw('stock <= low_stock_at')
            .count<{ n: number }[]>('* as n')
            .first()
          const n = Number(low?.n ?? 0)
          await finish(k, id, 'done', {
            low: n,
            push: n ? await notify(k, s.id, 'low_stock', 'Low stock', `${n} product${n > 1 ? 's are' : ' is'} low on stock.`) : 'none',
          })
        }
      }
      if (live && h >= 10 && (await ruleOn(k, s.id, 'udhaar_reminder'))) {
        const id = await claim(k, 'udhaar_reminder', s.id, day)
        if (id) {
          const od = await k('bills')
            .where({ shop_id: s.id, status: 'active' })
            .whereRaw('total - returned > amount_paid')
            .whereRaw('coalesce(due_date, (created_at at time zone ?)::date + 30) < ?::date', [s.timezone, day])
            .first(k.raw('count(distinct customer_id)::int as n'), k.raw('coalesce(sum(total - returned - amount_paid),0)::bigint as amt'))
          await finish(k, id, 'done', {
            customers: od.n,
            push: od.n
              ? await notify(
                  k,
                  s.id,
                  'udhaar',
                  'Udhaar overdue',
                  `${od.n} customer${od.n > 1 ? 's owe' : ' owes'} ${rs(od.amt)} past the due date.`,
                )
              : 'none',
          })
        }
      }
      const att = live && (await k('automation_rules').where({ shop_id: s.id, key: 'attendance', enabled: true }).first('config'))
      if (att && h >= (att.config.hour ?? 11)) {
        const id = await claim(k, 'attendance', s.id, day)
        if (id) {
          const rules = await k('shops').where({ id: s.id }).first('weekly_off'),
            holidays = await k('holidays').where({ shop_id: s.id, day }).select('day', 'name')
          // Only shops that use attendance (marked in the last 30 days) are reminded, and never on their day off.
          const used = await k('attendance')
            .where({ shop_id: s.id })
            .where('day', '>', k.raw('?::date - 30', [day]))
            .first('id')
          const left =
            used && !offDay(day, { weeklyOff: rules.weekly_off, paidLeaves: 0, holidays })
              ? await k('employees as e')
                  .where({ 'e.shop_id': s.id, 'e.status': 'active' })
                  .where(b => b.whereNull('e.joining_date').orWhere('e.joining_date', '<=', day))
                  .whereNotExists(k('attendance as a').whereRaw('a.shop_id = e.shop_id and a.employee_id = e.id').where('a.day', day))
                  .first(k.raw('count(*)::int as n'))
              : { n: 0 }
          await finish(k, id, 'done', {
            unmarked: left.n,
            push: left.n
              ? await notify(
                  k,
                  s.id,
                  'attendance',
                  'Attendance not marked',
                  `Today's attendance is not marked for ${left.n} employee${left.n > 1 ? 's' : ''}.`,
                )
              : 'none',
          })
        }
      }
      if (h >= 23 && (await ruleOn(k, s.id, 'backup'))) {
        const id = await claim(k, 'backup', s.id, day)
        if (id) {
          const b = await createBackup(s.id, 'scheduled')
          if (b.status === 'failed')
            await notify(
              k,
              s.id,
              'backup',
              'Backup failed',
              "Tonight's automatic backup failed. INFINCODE has been alerted; you can also make one manually in Settings.",
            )
          await finish(k, id, b.status === 'done' ? 'done' : 'failed', { backupId: b.id, error: b.error })
        }
      }
    }
    // housekeeping
    await k('sessions').where('expires_at', '<', k.raw("now() - interval '7 days'")).del()
    await k('admin_sessions').where('expires_at', '<', k.raw("now() - interval '7 days'")).del()
    await k('email_codes').where('expires_at', '<', k.raw("now() - interval '2 days'")).del()
    await k('rate_limits').where('window_start', '<', k.raw("now() - interval '2 days'")).del()
    await k('payment_sessions').where('expires_at', '<', k.raw("now() - interval '2 days'")).whereNull('used_at').del()
  })
}

/** Tells every shop once about each new app release. At night it waits for the morning, and then only the newest one is told. */
export async function appUpdates(now = new Date(), release?: Release | null) {
  const v = (release === undefined ? await latestRelease() : release)?.version // before the transaction, so a slow GitHub never holds a database connection
  if (!v) return 0
  return sys(async k => {
    const first = !(await k('job_runs').where({ job: 'app_release' }).first('id'))
    const seen = await claim(k, 'app_release', null, v)
    if (seen) await finish(k, seen, 'done', { baseline: first }) // the release already out when this job first runs is not news
    const rel = await k('job_runs').where({ job: 'app_release', period_key: v }).first('started_at', 'result')
    if (rel.result.baseline) return 0
    // Shops that joined after the release already have it.
    const shops = await k('shops as s')
      .where('s.status', 'active')
      .where('s.created_at', '<', rel.started_at)
      .whereNotExists(q => q.from('job_runs as j').whereRaw('j.shop_id = s.id').where({ 'j.job': 'app_update', 'j.period_key': v }))
      .select('s.id', 's.timezone')
    let told = 0
    for (const s of shops) {
      const hour = localHour(s.timezone, now)
      if (hour < 8 || hour >= 22) continue
      const id = await claim(k, 'app_update', s.id, v)
      if (!id) continue
      await notifyShop(k, s.id, {
        kind: 'app_update',
        title: 'FinBiz update available',
        body: 'A new version of the app is ready. Tap here to update.',
      })
      await finish(k, id, 'done', {})
      told++
    }
    return told
  })
}

export async function tick(now = new Date()) {
  await appUpdates(now).catch(e => console.error('app update alert failed', e))
  await pushPending()
  await salesSummary(now)
  await expiryReminders(now)
  await dailyJobs(now)
  await nightlyBooks(now)
}
let timer: NodeJS.Timeout | undefined
export function startScheduler() {
  if (!config.jobsEnabled || timer) return
  timer = setInterval(() => tick().catch(e => console.error('job tick failed', e)), 60_000)
  timer.unref()
  // Render's free plan stops a server nobody calls for 15 minutes, and alerts stop with it. One visit from outside every 10 minutes keeps it up; .github/workflows/keep-awake.yml wakes it if it did stop.
  const self = process.env.RENDER_EXTERNAL_URL
  if (self) setInterval(() => fetch(`${self}/api/health`).catch(() => {}), 600_000).unref()
}
