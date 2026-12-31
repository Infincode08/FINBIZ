// Answers about stock and purchases.
import { rs } from '../../bill'
import { localDate } from '../../util'
import { profile } from './profile'
import { dates, one, pick, purchaseRow, resolve, stockRow, type Tools, tri, when } from './shared'

export const goodsTools = {
  async stock(s, c) {
    if (s.filter === 'expensive' || s.filter === 'cheap') {
      const top = s.filter === 'expensive',
        { items: l } = await c.get(`/items?limit=10&sort=price&dir=${top ? 'desc' : 'asc'}`),
        t = l[0]
      return {
        say: t
          ? tri(
              c.lang,
              `Your ${top ? 'most expensive' : 'cheapest'} product is ${t.name}, ${rs(t.price_paise)}.`,
              `सबसे ${top ? 'महँगा' : 'सस्ता'} प्रोडक्ट ${t.name} है, ${rs(t.price_paise)}।`,
              `Sabse ${top ? 'mehnga' : 'sasta'} product ${t.name} hai, ${rs(t.price_paise)}.`,
            )
          : tri(c.lang, 'No products yet.', 'अभी कोई प्रोडक्ट नहीं है।', 'Abhi koi product nahi hai.'),
        card: {
          title: 'Stock',
          link: '/stock',
          stats: [],
          rows: l.map((i: any) => ({ title: i.name, paise: i.price_paise, link: `/stock/${i.id}` })),
        },
      }
    }
    const f = pick(s.filter, ['low', 'out', 'all'], 'all')
    if (s.who) {
      const l = resolve(c, s.who, ['category', 'item'])
      if (l.length === 1 && l[0].kind === 'item') return profile({ ...s, tool: 'profile', filter: 'item' }, c)
      const cat = l.find(e => e.kind === 'category')
      const items = cat
        ? (await c.get(`/items?limit=200&category=${encodeURIComponent(cat.name)}`)).items
        : await Promise.all(l.slice(0, 10).map(async e => (await c.get(`/items/${e.id}`)).item))
      const list = items.filter((i: any) => f === 'all' || (f === 'out' ? i.stock <= 0 : i.stock <= i.low_stock_at)),
        n = list.reduce((t: number, i: any) => t + Math.max(i.stock, 0), 0),
        name = cat?.name ?? c.labels[s.who]?.raw ?? ''
      const count = !cat && l.length > 10 ? l.length : list.length // only the first 10 are read, so their sum is not said
      return {
        say:
          count > list.length
            ? tri(
                c.lang,
                `${count} products match ${name}. Here are 10.`,
                `${name} के ${count} प्रोडक्ट हैं। यहाँ 10 हैं।`,
                `${name} ke ${count} product hain. Yahan 10 hain.`,
              )
            : tri(
                c.lang,
                `${name}: ${n} pieces in ${count} products.`,
                `${name}: ${count} प्रोडक्ट में ${n} पीस।`,
                `${name}: ${count} product mein ${n} piece.`,
              ),
        card: { title: 'Stock', name, link: '/stock', stats: [], total: count, rows: list.slice(0, 10).map(stockRow) },
      }
    }
    const x = await c.get(`/items?limit=10&sort=stock${f === 'all' ? '' : `&filter=${f}`}`),
      z = x.summary
    return {
      say:
        f === 'low'
          ? tri(
              c.lang,
              `${z.low} products are low and ${z.out} are out of stock.`,
              `${z.low} प्रोडक्ट कम हैं और ${z.out} ख़त्म हैं।`,
              `${z.low} product kam hain aur ${z.out} khatam hain.`,
            )
          : f === 'out'
            ? tri(c.lang, `${z.out} products are out of stock.`, `${z.out} प्रोडक्ट ख़त्म हैं।`, `${z.out} product khatam hain.`)
            : c.asked?.join(' ').includes('howmuch of') && z.stock_value !== undefined
              ? tri(
                  c.lang,
                  `Your stock is worth ${rs(z.stock_value)} at cost, ${z.count} products.`,
                  `दुकान में ${rs(z.stock_value)} का माल है, ${z.count} प्रोडक्ट, ख़रीद के भाव से।`,
                  `Dukaan mein ${rs(z.stock_value)} ka maal hai, ${z.count} product, khareed ke bhav se.`,
                )
              : tri(
                  c.lang,
                  `${z.count} products. ${z.low} low, ${z.out} out of stock.`,
                  `कुल ${z.count} प्रोडक्ट। ${z.low} कम, ${z.out} ख़त्म।`,
                  `Kul ${z.count} product. ${z.low} kam, ${z.out} khatam.`,
                ),
      card: {
        title: 'Stock',
        link: `/stock${f === 'all' ? '' : `?filter=${f}`}`,
        stats: [
          { label: 'Low', text: z.low, tone: z.low ? 'amber' : undefined },
          { label: 'Out of stock', text: z.out, tone: z.out ? 'red' : undefined },
          ...(z.stock_value === undefined ? [] : [{ label: 'Stock value at cost', paise: z.stock_value }]),
        ],
        total: x.total,
        rows: x.items.map(stockRow),
      },
    }
  },
  async purchases(s, c) {
    const e = s.who ? one(c, s.who, ['supplier']) : undefined,
      x = await c.get(`/purchases${e ? `?supplierId=${e.id}` : ''}`),
      r = s.period || s.from ? dates(s, localDate(c.tz)) : undefined
    const l =
      s.filter === 'open'
        ? x.open
        : r
          ? x.purchases.filter((p: any) => p.status !== 'cancelled' && p.bill_date >= r.from && p.bill_date <= r.to)
          : x.purchases
    if (r) {
      const sum = l.reduce((t: number, p: any) => t + p.total, 0),
        w = when(r, c)
      return {
        say: tri(
          c.lang,
          `You bought stock for ${rs(sum)} ${w}, in ${l.length} orders.`,
          `${w} ${rs(sum)} का माल ख़रीदा, ${l.length} ऑर्डर में।`,
          `${w} ${rs(sum)} ka maal kharida, ${l.length} order mein.`,
        ),
        card: {
          title: 'Purchases',
          link: '/purchases',
          stats: [],
          total: l.length,
          rows: l.slice(0, 10).map((p: any) => purchaseRow(p, c)),
        },
      }
    }
    return {
      focus: e && { kind: e.kind, id: e.id },
      say: tri(
        c.lang,
        `${l.length} purchase orders, ${x.open.length} still open.`,
        `${l.length} ख़रीद ऑर्डर, ${x.open.length} अभी खुले।`,
        `${l.length} purchase order, ${x.open.length} abhi open.`,
      ),
      card: {
        title: 'Purchases',
        name: e?.name,
        link: '/purchases',
        stats: [],
        total: l.length,
        rows: l.slice(0, 10).map((p: any) => purchaseRow(p, c)),
      },
    }
  },
  async qr(s, c) {
    if (!s.who)
      return {
        say: tri(
          c.lang,
          'Print QR labels for your products here.',
          'अपने प्रोडक्ट के QR लेबल यहाँ से प्रिंट करें।',
          'Apne products ke QR label yahan se print karein.',
        ),
        card: { title: 'QR labels', link: '/stock/labels', stats: [], rows: [] },
      }
    const e = one(c, s.who, ['item']),
      x = await c.get(`/qr/items/${e.id}`)
    return {
      focus: { kind: 'item', id: e.id },
      say: tri(
        c.lang,
        `${x.name} has a QR label. Print it from here.`,
        `${x.name} का QR लेबल तैयार है। यहाँ से प्रिंट करें।`,
        `${x.name} ka QR label taiyaar hai. Yahan se print karein.`,
      ),
      card: { title: 'QR labels', name: x.name, link: '/stock/labels', stats: [{ label: 'Selling price', paise: x.pricePaise }], rows: [] },
    }
  },
} satisfies Partial<Tools>
