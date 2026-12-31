import { beforeAll, expect, test, vi } from 'vitest'

// The demo is a small server of its own, so it gets the checks the real one gets. Node has no localStorage: this is a stand-in.
const box = new Map<string, string>()
vi.stubGlobal('localStorage', {
  getItem: (k: string) => box.get(k) ?? null,
  setItem: (k: string, v: string) => box.set(k, v),
  removeItem: (k: string) => box.delete(k),
})
let api: typeof import('./index').demoApi, file: typeof import('./index').demoFile, labels: typeof import('../lib/labels')
beforeAll(async () => {
  ;({ demoApi: api, demoFile: file } = await import('./index'))
  labels = await import('../lib/labels')
})
const today = new Date().toLocaleDateString('en-CA')

test('GST: off by default, charged and reported once turned on, and a GSTIN is required', async () => {
  const { item } = await api('POST', '/items', { name: 'Oil', pricePaise: 10500, costPaise: 5000, gstRate: 5, initialStock: 10 })
  const sell = () => api('POST', '/bills', { idempotencyKey: crypto.randomUUID(), lines: [{ itemId: item.id, qty: 1 }], payMode: 'cash' })
  expect((await sell()).bill).toMatchObject({ cgst: 0, total: 10500, profit: 5500 })
  await expect(api('PUT', '/shop', { gstMode: 'regular', gstin: 'nope' })).rejects.toThrow('GSTIN')
  await api('PUT', '/shop', { gstMode: 'regular', gstin: '08AABCS1429B1Z5', city: 'Jaipur' })
  expect((await sell()).bill).toMatchObject({ cgst: 250, sgst: 250, taxable: 10000, total: 10500, profit: 5000 })
  expect((await api('GET', '/reports')).gst).toMatchObject({ cgst: 250, sgst: 250 })
  expect((await api('GET', '/me')).shop).toMatchObject({ gst_mode: 'regular', city: 'Jaipur' })
})

test('purchases: receive in parts, a repeated tap adds nothing, too many is refused, supplier dues follow', async () => {
  const { supplier } = await api('POST', '/suppliers', { name: 'Gupta' })
  const { item } = await api('POST', '/items', { name: 'Soap', pricePaise: 4000, costPaise: 2000, lowStockAt: 5, supplierId: supplier.id })
  const { purchase: p } = await api('POST', '/purchases', {
    supplierId: supplier.id,
    billDate: today,
    lines: [{ itemId: item.id, qty: 10, costPaise: 2500 }],
  })
  const got = (qty: number, key: string = crypto.randomUUID()) =>
    api('POST', `/purchases/${p.id}/receive`, { idempotencyKey: key, lines: [{ lineId: p.lines[0].id, qty }], paidPaise: 5000 })
  await got(4, 'k')
  await got(4, 'k')
  expect((await api('GET', `/items/${item.id}`)).item).toMatchObject({ stock: 4, cost_paise: 2500 })
  await expect(got(7)).rejects.toThrow('only 6 left')
  await got(6)
  expect((await api('GET', '/purchases')).purchases[0]).toMatchObject({
    status: 'received',
    supplier_name: 'Gupta',
    total: 25000,
    paid: 10000,
  })
  expect((await api('GET', '/suppliers')).suppliers[0].owed).toBe(15000)
  await api('POST', `/items/${item.id}/adjust`, { change: -8, note: 'broken' })
  expect((await api('POST', '/purchases/drafts')).drafts).toHaveLength(1)
  expect((await api('POST', '/purchases/drafts')).drafts).toHaveLength(0) // already on an open order
})

test('CSV import: the preview saves nothing, errors are listed, an update keeps columns the file does not have', async () => {
  const rows = [
    { name: 'Tea', pricePaise: 5000, costPaise: 3000, sku: 'T1', gstRate: 5, initialStock: 7 },
    { name: 'Bad', pricePaise: 'x' },
  ]
  const count = async () => (await api('GET', '/items')).total,
    before = await count()
  expect((await api('POST', '/items/import', { rows, commit: false })).summary).toMatchObject({ new: 1, error: 1 })
  expect(await count()).toBe(before)
  expect((await api('POST', '/items/import', { rows, commit: true })).summary).toMatchObject({ created: 1, error: 1 })
  await api('POST', '/items/import', { rows: [{ name: 'Tea', sku: 't1', pricePaise: 6000 }], commit: true, onDuplicate: 'update' })
  expect((await api('GET', '/items?q=tea')).items[0]).toMatchObject({ price_paise: 6000, cost_paise: 3000, gst_rate: 5, stock: 7 })
})

test('downloads work, and things that need a server say so', async () => {
  expect((await file('/reports/sales.csv').text()).split('\r\n')).toHaveLength(4) // heading, two bills, end
  await api('POST', '/backups')
  expect(JSON.parse(await file(`/backups/${(await api('GET', '/backups')).backups[0].id}/download`).text()).items.length).toBeGreaterThan(2)
  await expect(api('POST', '/team', { email: 'a@b.c' })).rejects.toThrow('Not available in the demo')
})

test('cancelling an udhaar bill after a part payment leaves the customer owing nothing', async () => {
  const { item } = await api('POST', '/items', { name: 'Bag', pricePaise: 10000, initialStock: 1 })
  const { bill } = await api('POST', '/bills', {
    lines: [{ itemId: item.id, qty: 1 }],
    amountPaidPaise: 0,
    customerName: 'Asha',
    customerMobile: '9876500001',
  })
  await api('POST', `/bills/${bill.id}/payments`, { amountPaise: 4000, mode: 'cash' })
  await api('POST', `/bills/${bill.id}/cancel`, { reason: 'returned' })
  expect((await api('GET', `/customers/${bill.customer_id}`)).customer.balance).toBe(0)
})

test('labels: the payload matches the server format, the printer gets the right QR length, the PDF index points at its objects', async () => {
  const { items } = await api('GET', '/items?q=tea')
  const {
    labels: [l],
  } = await api('POST', '/qr/labels', { itemIds: [items[0].id] })
  expect(l.payload).toBe(`INFQ1|${items[0].qr_code}|Tea|t1|60`)
  const b = labels.escposLabels([l]),
    at = b.findIndex((_, i) => b[i] === 0x31 && b[i + 1] === 0x50)
  expect(b[at - 2] + b[at - 1] * 256).toBe(`INFQ1|${items[0].qr_code}`.length + 3)
  const pdf = new TextDecoder('latin1').decode(
    await labels.imagePdf([{ jpeg: new Uint8Array([255, 216, 200, 217]), w: 1, h: 1 }]).arrayBuffer(),
  )
  const offs = [...pdf.matchAll(/^(\d{10}) 00000 n/gm)].map(m => Number(m[1]))
  expect(offs.map(o => pdf.slice(o, o + 7))).toEqual([1, 2, 3, 4, 5].map(n => `${n} 0 obj`))
  expect(pdf.slice(Number(pdf.match(/startxref\n(\d+)/)![1])).startsWith('xref')).toBe(true)
  expect(labels.wrap('Basmati rice 5 kg', 12, s => s.length)).toEqual(['Basmati rice', '5 kg'])
})

test('attendance: marks, history, salary working and the export files follow the server', async () => {
  const { employee: e } = await api('POST', '/employees', { name: 'Ravi', salaryPaise: 1500000 })
  await api('PUT', '/attendance', { day: '2026-11-02', marks: [{ employeeId: e.id, status: 'present' }] })
  await api('PUT', '/attendance', { day: '2026-11-02', marks: [{ employeeId: e.id, status: 'absent' }] })
  const d = await api('GET', `/employees/${e.id}?month=2026-11`)
  expect(d.sheet).toMatchObject({ absent: 1, due: 1450000 })
  expect(d.changes).toMatchObject([{ from: { status: 'present' }, to: { status: 'absent' } }])
  expect(await file('/export/attendance.csv?from=2026-11-01&to=2026-11-30').text()).toContain('2026-11-02,Ravi,absent')
  expect(await file('/export/all.csv').text()).toContain('ITEMS SOLD')
})

test('books, returns, supplier account and analysis work in the demo, and the books balance', async () => {
  const start = `${today.slice(0, 7)}-01`
  const { supplier } = await api('POST', '/suppliers', { name: 'Mehta' })
  const { item } = await api('POST', '/items', { name: 'Rice', pricePaise: 10000, costPaise: 6000, supplierId: supplier.id })
  await api('POST', '/books/open', { startsOn: start, cash: 100000, bank: 0 })
  const { purchase: p } = await api('POST', '/purchases', {
    supplierId: supplier.id,
    billDate: today,
    lines: [{ itemId: item.id, qty: 10, costPaise: 6000 }],
  })
  await api('POST', `/purchases/${p.id}/receive`, { idempotencyKey: 'books', lines: [{ lineId: p.lines[0].id, qty: 10 }], paidPaise: 0 })
  await api('POST', `/purchases/${p.id}/pay`, { amountPaise: 20000, mode: 'cash', paidOn: today })
  await api('POST', `/purchases/${p.id}/return`, { lines: [{ lineId: p.lines[0].id, qty: 1 }], refundPaise: 0, mode: 'cash', day: today })
  expect((await api('GET', `/suppliers/${supplier.id}/account`)).owed).toBe(34000)
  const { bill, lines } = await api('POST', '/bills', { idempotencyKey: 'r1', lines: [{ itemId: item.id, qty: 3 }], payMode: 'cash' })
  await api('POST', `/bills/${bill.id}/return`, {
    lines: [{ lineId: lines[0].id, qty: 1 }],
    reason: 'did not fit',
    mode: 'cash',
    restock: true,
  })
  expect((await api('GET', `/bills/${bill.id}`)).returns).toHaveLength(1)
  await api('POST', '/expenses', { title: 'Rent', amountPaise: 5000, mode: 'cash', spentOn: today, categoryName: 'Rent' })
  const trial = await api('GET', '/books/trial-balance')
  expect(trial.equal).toBe(true)
  expect((await api('GET', '/books/balance-sheet')).equal).toBe(true)
  const pnl = await api('GET', `/books/pnl?from=${start}&to=${today}&by=month`)
  expect(pnl.columns).toHaveLength(1)
  expect((await api('GET', '/books/ledger/1000')).closing).toBeGreaterThan(0)
  expect((await api('GET', '/analysis/overall')).pairs).toHaveLength(3)
  expect((await api('GET', `/analysis/products?from=${start}&to=${today}`)).total.products).toBeGreaterThan(0)
  expect((await api('GET', '/advice?lang=hi&topic=focus')).health.parts).toHaveLength(8)
  await api('PUT', '/books/budgets', { budgets: [{ name: 'plan:revenue', limit: 500 }] })
  expect((await api('GET', '/books/budgets')).plan).toEqual({ revenue: 500 })
  await api('GET', '/books/unusual')
  await api('GET', '/books/gst')
  await api('GET', '/books/budgets')
  await api('GET', '/books/journal')
})

test('the demo counts profit the way the server does: Reports, Analysis and Profit & loss agree, and opening stock is not profit', async () => {
  const start = `${today.slice(0, 7)}-01`,
    { item } = await api('POST', '/items', { name: 'Diya', pricePaise: 10040, costPaise: 6000, initialStock: 20 })
  const before = async () => [
      (await api('GET', `/books/pnl?from=${start}&to=${today}`)).pat,
      (await api('GET', `/reports?from=${start}&to=${today}`)).netProfit,
      await net(),
    ],
    net = async () => {
      const m = (await api('GET', '/analysis/overall')).pairs[1].now
      return m.profit - m.expenses + m.round
    }
  const a = await before()
  const sell = async (qty: number) =>
    (await api('POST', '/bills', { idempotencyKey: crypto.randomUUID(), lines: [{ itemId: item.id, qty }], payMode: 'cash' })).bill
  await sell(4)
  const x = await sell(1)
  await api('POST', `/bills/${x.id}/cancel`, { reason: 'mistake' })
  await api('POST', '/expenses', { title: 'Boxes', amountPaise: 1000, mode: 'cash', spentOn: today, categoryName: 'Packaging' })
  await api('POST', `/items/${item.id}/adjust`, { change: -1, note: 'broken', kind: 'damage' })
  const z = await before(),
    change = z.map((n, i) => n - a[i])
  expect(change[0]).toBe(change[1])
  expect(change[1]).toBe(change[2])
  expect((await api('GET', `/books/pnl?from=2020-04-01&to=${today}`)).pat).toBe(z[0])
  const g = await api('GET', `/books/gst?from=${start}&to=${today}`)
  expect(g.output.cgst).toBe(g.output.sgst)
  expect(g.result.payTotal).toBeGreaterThanOrEqual(0)
})
