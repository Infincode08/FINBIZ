// Answers about expenses, backups, and what to do next.
import { rs } from '../../bill'
import { localDate } from '../../util'
import { goodsTools } from './goods'
import { dates, day, like, plus, stockRow, type Tools, tri, when } from './shared'

export const shopTools = {
  // What to buy next, from what really sold: 30 days of sales against what is left on the shelf.
  async advice(s, c) {
    // Questions about the whole business are answered by the business assistant's own figures.
    const topic = (
      { why_sales: 'why_sales', why_costs: 'why_costs', improve: 'improve', grow: 'profit', focus: 'focus' } as Record<string, string>
    )[s.filter ?? '']
    if (topic) {
      const a = (await c.get(`/advice?topic=${topic}&lang=${c.lang}`)).answer
      return {
        say: a.say,
        card: {
          title: 'What to do',
          link: '/assistant/business',
          stats: [],
          rows: a.actions.map((x: any) => ({ title: x.title, sub: x.text, link: x.action.to })),
        },
      }
    }
    const today = localDate(c.tz),
      x = await c.get(`/reports?from=${plus(today, -29)}&to=${today}&top=500`),
      items: any[] = []
    for (let page = 0; page < 5; page++) {
      const r = await c.get(`/items?limit=200&offset=${page * 200}`)
      items.push(...r.items)
      if (items.length >= r.total) break
    } // shortcut: advice covers the first 1,000 products
    const stock = new Map(items.map(i => [i.name, i])),
      sold = (x.topItems as any[]).filter(i => i.qty > 0)
    const link = '/reports',
      best = sold.toSorted((a, b) => b.qty - a.qty)[0],
      earns = sold[0]?.profit > 0 ? sold[0] : undefined
    if (s.filter === 'loss') {
      const l = sold.filter(i => i.profit < 0).reverse()
      return {
        say: l.length
          ? tri(
              c.lang,
              `${l.length} products lost money in the last 30 days: ${l
                .slice(0, 3)
                .map(i => `${i.name} ${rs(-i.profit)}`)
                .join(', ')}. Check their price.`,
              `पिछले 30 दिनों में ${l.length} प्रोडक्ट घाटे में बिके: ${l
                .slice(0, 3)
                .map(i => `${i.name} ${rs(-i.profit)}`)
                .join(', ')}। इनका भाव देख लीजिए।`,
              `Pichle 30 din mein ${l.length} product ghaate mein bike: ${l
                .slice(0, 3)
                .map(i => `${i.name} ${rs(-i.profit)}`)
                .join(', ')}. Inka bhav dekh lijiye.`,
            )
          : tri(
              c.lang,
              'No product sold at a loss in the last 30 days.',
              'पिछले 30 दिनों में कोई प्रोडक्ट घाटे में नहीं बिका।',
              'Pichle 30 din mein koi product ghaate mein nahi bika.',
            ),
        card: {
          title: 'Sold at a loss',
          link: '/reports',
          stats: [],
          rows: l.slice(0, 10).map(i => ({ title: i.name, sub: `× ${i.qty}`, paise: i.profit, tone: 'red' })),
        },
      }
    }
    if (s.filter === 'slow') {
      const names = new Set(sold.map(i => i.name)),
        l = items
          .filter(i => i.stock > 0 && !names.has(i.name))
          .sort((a, b) => b.stock * (b.cost_paise ?? 0) - a.stock * (a.cost_paise ?? 0)),
        first = l
          .slice(0, 3)
          .map(i => i.name)
          .join(', ')
      return {
        say: l.length
          ? tri(
              c.lang,
              `${l.length} products did not sell in the last 30 days: ${first}. Do not buy more of these. An offer can help clear them.`,
              `${l.length} प्रोडक्ट पिछले 30 दिनों में नहीं बिके: ${first}। इन्हें अभी और मत मँगवाइए। ऑफ़र लगाकर निकाल सकते हैं।`,
              `${l.length} product pichle 30 din mein nahi bike: ${first}. Inhe abhi aur mat mangwaiye. Offer lagakar nikaal sakte hain.`,
            )
          : tri(
              c.lang,
              'Everything in stock sold at least once in the last 30 days.',
              'स्टॉक का हर प्रोडक्ट पिछले 30 दिनों में बिका है।',
              'Stock ka har product pichle 30 din mein bika hai.',
            ),
        card: { title: 'Not selling', link: '/stock', stats: [], total: l.length, rows: l.slice(0, 10).map(stockRow) },
      }
    }
    if (!best) {
      const low = await goodsTools.stock({ tool: 'stock', filter: 'low' }, c)
      return {
        ...low,
        say: `${tri(c.lang, 'Nothing was sold in the last 30 days, so I can only go by the stock.', 'पिछले 30 दिनों में कोई बिक्री नहीं हुई, इसलिए मैं सिर्फ़ स्टॉक देखकर बता सकता हूँ।', 'Pichle 30 din mein koi bikri nahi hui, isliye main sirf stock dekhkar bata sakta hoon.')} ${low.say}`,
      }
    }
    const top =
      best === earns
        ? tri(
            c.lang,
            `In the last 30 days ${best.name} sold the most, ${best.qty} pieces, and also earned the most, ${rs(best.profit)}.`,
            `पिछले 30 दिनों में ${best.name} सबसे ज़्यादा बिका, ${best.qty} पीस, और सबसे ज़्यादा मुनाफ़ा भी इसी से हुआ, ${rs(best.profit)}।`,
            `Pichle 30 din mein ${best.name} sabse zyada bika, ${best.qty} piece, aur sabse zyada munafa bhi isi se hua, ${rs(best.profit)}.`,
          )
        : tri(
            c.lang,
            `In the last 30 days ${best.name} sold the most, ${best.qty} pieces.${earns ? ` ${earns.name} earned the most, ${rs(earns.profit)}.` : ''}`,
            `पिछले 30 दिनों में सबसे ज़्यादा ${best.name} बिका, ${best.qty} पीस।${earns ? ` सबसे ज़्यादा मुनाफ़ा ${earns.name} से हुआ, ${rs(earns.profit)}।` : ''}`,
            `Pichle 30 din mein sabse zyada ${best.name} bika, ${best.qty} piece.${earns ? ` Sabse zyada munafa ${earns.name} se hua, ${rs(earns.profit)}.` : ''}`,
          )
    if (s.filter === 'profit')
      return {
        say: top,
        card: {
          title: 'Top products by profit',
          link,
          stats: [],
          rows: sold.slice(0, 10).map(i => ({ title: i.name, sub: `× ${i.qty}`, paise: i.profit })),
        },
      }
    // Enough for the next 30 days at the same speed. Loss makers are never suggested; what runs out within 15 days is, the best earner first.
    const buy = sold
      .filter(i => i.profit > 0 && stock.has(i.name))
      .map(i => {
        const left = Math.max(stock.get(i.name).stock, 0)
        return { ...i, left, days: Math.floor((left * 30) / i.qty), more: Math.ceil(i.qty - left) }
      })
      .filter(i => i.days < 15 && i.more > 0)
    const n = buy[0],
      next = !n
        ? tri(
            c.lang,
            'You have enough stock of what sells for now, so there is no hurry to buy.',
            'जो बिक रहा है उसका स्टॉक अभी काफ़ी है, इसलिए मँगवाने की जल्दी नहीं है।',
            'Jo bik raha hai uska stock abhi kaafi hai, isliye mangwane ki jaldi nahi hai.',
          )
        : `${n.left ? tri(c.lang, `Buy ${n.name} first: only ${n.left} left, about ${n.days} days.`, `पहले ${n.name} मँगवाइए: सिर्फ़ ${n.left} बचे हैं, करीब ${n.days} दिन चलेंगे।`, `Pehle ${n.name} mangwaiye: sirf ${n.left} bache hain, kareeb ${n.days} din chalenge.`) : tri(c.lang, `Buy ${n.name} first: it is out of stock.`, `पहले ${n.name} मँगवाइए, वह ख़त्म हो गया है।`, `Pehle ${n.name} mangwaiye, woh khatam ho gaya hai.`)} ${tri(c.lang, `About ${n.more} pieces will last a month.`, `करीब ${n.more} पीस एक महीने के लिए काफ़ी रहेंगे।`, `Kareeb ${n.more} piece ek mahine ke liye kaafi rahenge.`)}${
            buy[1]
              ? tri(
                  c.lang,
                  ` After that, ${buy
                    .slice(1, 3)
                    .map(i => i.name)
                    .join(' and ')}.`,
                  ` उसके बाद ${buy
                    .slice(1, 3)
                    .map(i => i.name)
                    .join(' और ')}।`,
                  ` Uske baad ${buy
                    .slice(1, 3)
                    .map(i => i.name)
                    .join(' aur ')}.`,
                )
              : ''
          }`
    return {
      say: `${top} ${next}`,
      card: buy.length
        ? {
            title: 'Buy next',
            link: '/purchases',
            stats: [],
            total: buy.length,
            rows: buy.slice(0, 10).map(i => ({
              title: i.name,
              sub: tri(
                c.lang,
                `${i.qty} sold in 30 days, ${i.left} left`,
                `30 दिन में ${i.qty} बिके, ${i.left} बचे`,
                `30 din mein ${i.qty} bike, ${i.left} bache`,
              ),
              text: `+${i.more}`,
            })),
          }
        : {
            title: 'Top products by profit',
            link,
            stats: [],
            rows: sold.slice(0, 10).map(i => ({ title: i.name, sub: `× ${i.qty}`, paise: i.profit })),
          },
    }
  },
  async expenses(s, c) {
    const r = dates(s, localDate(c.tz), 'this_month'),
      w = when(r, c),
      x = await c.get(`/expenses?from=${r.from}&to=${r.to}`)
    const raw = s.who ? c.labels[s.who]?.raw : undefined
    if (raw) {
      // "bijli ka kharcha": by title or category
      const l = x.entries.filter((e: any) => like(raw, `${e.title ?? ''} ${e.category_name ?? ''}`)),
        sum = l.reduce((t: number, e: any) => t + e.amount, 0)
      return {
        say: tri(c.lang, `${raw} ${w}: ${rs(sum)}.`, `${w} ${raw} पर ${rs(sum)} खर्च।`, `${w} ${raw} par ${rs(sum)} kharch.`),
        card: {
          title: 'Expenses',
          name: raw,
          link: '/expenses',
          stats: [],
          total: l.length,
          rows: l.slice(0, 10).map((e: any) => ({ title: e.title || e.category_name, sub: day(e.spent_on, c), paise: e.amount })),
        },
      }
    }
    const most = s.filter === 'top' ? [...x.byCategory].sort((a: any, b: any) => b.total - a.total)[0] : undefined
    if (most)
      return {
        say: tri(
          c.lang,
          `You spent the most on ${most.category} ${w}: ${rs(most.total)}.`,
          `${w} सबसे ज़्यादा खर्च ${most.category} पर हुआ: ${rs(most.total)}।`,
          `${w} sabse zyada kharch ${most.category} par hua: ${rs(most.total)}.`,
        ),
        card: {
          title: 'Expenses',
          link: '/expenses',
          stats: [],
          rows: x.byCategory.map((i: any) => ({ title: i.category, paise: i.total })),
        },
      }
    return {
      say: tri(
        c.lang,
        `Expenses ${w}: ${rs(x.total)} in ${x.count} entries.`,
        `${w} का खर्च ${rs(x.total)}, ${x.count} एंट्री।`,
        `${w[0].toUpperCase() + w.slice(1)} ka kharcha ${rs(x.total)}, ${x.count} entry.`,
      ),
      card: {
        title: 'Expenses',
        link: '/expenses',
        stats: x.byCategory.slice(0, 6).map((i: any) => ({ label: i.category, paise: i.total })),
        total: x.count,
        rows: x.entries.slice(0, 10).map((e: any) => ({ title: e.title || e.category_name, sub: day(e.spent_on, c), paise: e.amount })),
      },
    }
  },
  async backups(_s, c) {
    const b = (await c.get('/backups')).backups.find((x: any) => x.status === 'done')
    return {
      say: b
        ? tri(
            c.lang,
            `Last backup: ${day(b.created_at, c)}.`,
            `आख़िरी बैकअप: ${day(b.created_at, c)}।`,
            `Last backup: ${day(b.created_at, c)}.`,
          )
        : tri(c.lang, 'No backup yet.', 'अभी कोई बैकअप नहीं है।', 'Abhi koi backup nahi hai.'),
      card: { title: 'Backups', link: '/backups', stats: b ? [{ label: 'Last backup', text: day(b.created_at, c) }] : [], rows: [] },
    }
  },
} satisfies Partial<Tools>
