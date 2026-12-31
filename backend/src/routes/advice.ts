import { Router, type Request } from 'express'
import { z } from 'zod'
import { advise, answer, QUESTIONS, totalsOnly, type AdviceFacts, type Lang } from '../advise'
import { aiReady, answerAny, explain } from '../ai/models'
import { viewBranch } from '../branch'
import { config } from '../config'
import { sumOf } from '../analysis'
import { addDays, sameDay } from '../days'
import { health, type HealthFacts } from '../health'
import { can, must } from '../perm'
import { costsIn, linesIn } from '../sales'
import { h, httpError, localDate, parse } from '../util'
import { dayRows, overallOf, productsOf } from './analysis'

export const advice = Router()
const LANG = z.enum(['en', 'hi', 'hinglish']).default('en')
const TOPIC = z.enum(QUESTIONS.map(q => q[0]) as [string, ...string[]])

async function factsOf(req: Request, lang = 'en'): Promise<{ facts: AdviceFacts; health: ReturnType<typeof health> }> {
  await must(req, 'view_reports')
  await must(req, 'see_profit')
  const k = req.db,
    sid = req.auth.shopId!,
    tz = req.auth.timezone,
    today = localDate(tz),
    view = await viewBranch(req)
  const m0 = today.slice(0, 8) + '01',
    thenTo = sameDay(today, -1),
    then0 = thenTo.slice(0, 8) + '01',
    d90 = addDays(today, -89),
    d30 = addDays(today, -29)
  const [o, p] = [await overallOf(req, view), await productsOf(req, { from: d30, to: today, tz }, view)]
  const cats = (from: string, to: string) =>
    linesIn(k, sid, { from, to, tz }, view)
      .leftJoin('items as i', 'i.id', 'x.item_id')
      .groupByRaw('1')
      .select(k.raw("coalesce(i.category,'Other') as name"), k.raw('sum(x.sales)::bigint as n'))
  const heads = (from: string, to: string) =>
    costsIn(k, sid, { from, to, tz }, view)
      .whereIn('kind', ['expense', 'bad_debt'])
      .groupBy('head')
      .select('head as name', k.raw('sum(amount)::bigint as n'))
  const [cNow, cThen, hNow, hThen, days, money, overdue, open, staff, before, back] = await Promise.all([
    cats(m0, today),
    cats(then0, thenTo),
    heads(m0, today),
    heads(then0, thenTo),
    dayRows(k, sid, d90, today, tz, view),
    k.raw(
      `select (select coalesce(sum(amount),0) from payments where shop_id = :sid and kind <> 'writeoff' and received_at >= (:d::date)::timestamp at time zone :tz)::bigint as inn,
      ((select coalesce(sum(amount),0) from expenses where shop_id = :sid and spent_on >= :d) + (select coalesce(sum(amount),0) from supplier_payments where shop_id = :sid and paid_on >= :d))::bigint as out`,
      { sid, d: d90, tz },
    ),
    k('bills')
      .where({ shop_id: sid, status: 'active' })
      .whereRaw('total - returned > amount_paid')
      .whereRaw('coalesce(due_date, (created_at at time zone ?)::date + 30) < ?::date', [tz, today])
      .first(k.raw('count(distinct customer_id)::int as n'), k.raw('coalesce(sum(total - returned - amount_paid),0)::bigint as amt')),
    k('khata_entries').where({ shop_id: sid }).first(k.raw('coalesce(sum(amount),0)::bigint as n')),
    k('attendance')
      .where({ shop_id: sid })
      .where('day', '>=', d30)
      .first(
        k.raw('count(*)::int as days'),
        k.raw("coalesce(sum(case when status = 'present' then 1 when status = 'half_day' then 0.5 else 0 end),0)::float as present"),
      ),
    k('bills')
      .where({ shop_id: sid, status: 'active' })
      .whereNotNull('customer_id')
      .whereRaw('(created_at at time zone ?)::date between ?::date and ?::date', [tz, addDays(today, -119), d30])
      .distinct('customer_id'),
    k('bills')
      .where({ shop_id: sid, status: 'active' })
      .whereNotNull('customer_id')
      .whereRaw('(created_at at time zone ?)::date >= ?::date', [tz, d30])
      .distinct('customer_id'),
  ])
  const month = o.pairs[1],
    three = sumOf(days, [], d90, today)
  const merge = (now: { name: string; n: number }[], then: { name: string; n: number }[]) =>
    [...new Set([...now, ...then].map(x => x.name))].map(name => ({
      name,
      now: now.find(x => x.name === name)?.n ?? 0,
      then: then.find(x => x.name === name)?.n ?? 0,
    }))
  const loss = p.bySales.best
    .concat(p.byProfit.worst)
    .filter((x, i, a) => x.profit < 0 && x.costOf > 0 && a.findIndex(y => y.id === x.id && y.name === x.name) === i)
  const running = p.byProfit.best.filter(x => x.id && x.profit > 0 && x.cover !== null && x.cover < 15)
  const facts: AdviceFacts = {
    now: month.now,
    then: month.then,
    categories: merge(cNow as never, cThen as never),
    heads: merge(hNow as never, hThen as never),
    belowCost: { count: loss.length, loss: -loss.reduce((s, x) => s + x.profit, 0) },
    dead: { count: p.dead.count, stuck: p.dead.stuck },
    slow: { count: p.slow.count, stuck: p.slow.stuck },
    overdue: { customers: overdue.n, amount: overdue.amt },
    noCost: { count: p.noCost.count, sales: p.noCost.sales },
    running: { count: running.length, name: running[0]?.name ?? '', monthly: running.reduce((s, x) => s + x.profit, 0) },
  }
  const came = new Set(back.map((x: { customer_id: number }) => x.customer_id))
  const hf: HealthFacts = {
    sales: { now: month.now.sales, then: month.then.sales },
    revenue: three.revenue,
    profit: three.profit,
    expenses: three.expenses,
    customers: { before: before.length, back: before.filter((x: { customer_id: number }) => came.has(x.customer_id)).length },
    money: { in: money.rows[0].inn, out: money.rows[0].out },
    udhaar: { open: Math.max(0, open.n), overdue: overdue.amt },
    stock: { value: o.stock.now, idle: p.dead.stuck + p.slow.stuck },
    staff: { days: staff.days, present: staff.present },
  }
  return { facts, health: health(hf, lang) }
}

advice.get(
  '/advice',
  h(async (req, res) => {
    const lang = parse(LANG, req.query.lang) as Lang,
      { facts, health } = await factsOf(req, lang)
    const topic = req.query.topic ? (parse(TOPIC, req.query.topic) as Parameters<typeof answer>[1]) : null
    const shop = await req.db('shops').where({ id: req.auth.shopId }).first('ai_share')
    res.json({
      health,
      top: advise(facts, lang).slice(0, 3),
      all: advise(facts, lang),
      ...(topic && { answer: answer(facts, topic, lang) }),
      questions: QUESTIONS,
      share: shop.ai_share,
      canExplain: shop.ai_share && aiReady(),
      canHear: shop.ai_share && aiReady() && !!config.ai.groqKey,
    })
  }),
)
/** The owner allows (or stops) questions and totals going to an outside AI. */
advice.put(
  '/advice/share',
  h(async (req, res) => {
    if (req.auth.role !== 'owner') throw httpError(403, 'Only the shop owner can change this', 'FORBIDDEN')
    const { share } = parse(z.object({ share: z.boolean() }), req.body)
    await req.db('shops').where({ id: req.auth.shopId }).update({ ai_share: share })
    res.json({ share })
  }),
)
/** The shop's totals, if the owner lets them go to an outside AI and one is switched on. */
async function outside(req: Request) {
  if (!(await req.db('shops').where({ id: req.auth.shopId }).first('ai_share')).ai_share)
    throw httpError(403, 'Switch on AI explanations first', 'AI_SHARE_OFF')
  if (!aiReady()) throw httpError(503, 'The assistant is not switched on yet', 'AI_OFF')
  return JSON.stringify(totalsOnly((await factsOf(req)).facts))
}
advice.post(
  '/advice/explain',
  h(async (req, res) => {
    const b = parse(z.object({ topic: TOPIC, lang: LANG }), req.body)
    const text = await explain(`${b.topic}: ${await outside(req)}`, b.lang as Lang, `shop:${req.auth.shopId}`)
    if (!text) throw httpError(503, 'The AI is busy. The answer above still holds.', 'AI_BUSY')
    res.json({ text })
  }),
)
/** A typed or spoken question in any language. Long digit runs (mobile, account or card numbers) stay here. */
advice.post(
  '/advice/ask',
  h(async (req, res) => {
    const { question } = parse(z.object({ question: z.string().trim().min(1, 'Ask a question').max(500) }), req.body)
    const totals = await outside(req)
    const text = await answerAny(question.replace(/\p{Nd}(?:[\s-]?\p{Nd}){7,}/gu, '[number]'), totals, `shop:${req.auth.shopId}`)
    if (!text) throw httpError(503, 'The AI is busy. Try again in a little while.', 'AI_BUSY')
    res.json({ text })
  }),
)
