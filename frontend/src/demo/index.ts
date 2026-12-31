// Offline demo: a small working "server" that lives on the phone. It starts EMPTY; everything the user creates (products,
// customers, bills, expenses...) is stored in this browser's localStorage and survives closing the app until "Reset demo data".
// Response shapes follow the real API (templates in templates.json). No network is used. What needs a server (team invites,
// email, payments) answers "Not available in the demo" instead of pretending to work.
// Bills, GST and accounts use the server's own arithmetic from backend/src, so the demo cannot drift from it.
import { offDay } from '../../../backend/src/attendance'
import { headKind } from '../../../backend/src/heads'
import { ApiError } from '../lib/api'
import { createBill, customerPayment, importItems, itemFrom, makeOrder, markDay, OPEN, receive, stockIn, stockMove } from './actions'
import { ctx } from './context'
import { moreApi } from './more'
import { type Any, bad, db, nid, notFound, notInDemo, nowIso, save, sum, T, ymd } from './store'
import tpl from './templates.json'
import {
  custView,
  dashboard,
  expenses,
  inRange,
  itemSummary,
  itemView,
  label,
  ledgerRows,
  nextNo,
  poView,
  price,
  report,
  sheetOf,
  shopRow,
  supplierView,
} from './views'

export async function demoApi(method: string, path: string, body: Any = {}): Promise<any> {
  await new Promise(r => setTimeout(r, 80))
  const [p, qs = ''] = path.split('?'),
    q = new URLSearchParams(qs),
    seg = p.split('/').filter(Boolean),
    id = Number(seg[1]),
    find = (l: Any[]) => l.find(x => x.id === id)
  const out = async () => {
    const more = moreApi(ctx(q), method, seg, body)
    if (more !== undefined) return more
    if (method === 'GET') {
      switch (true) {
        case p === '/app-config':
          return { testMode: false }
        case p === '/health':
          return { ok: true }
        case p === '/me': {
          const m = T('/me')
          m.shop = shopRow()
          const exp = new Date(Date.now() + 30 * 864e5).toISOString()
          m.shop.sub_expires_at = exp
          m.access = { level: 'full', reason: 'ok', expiresAt: exp, daysLeft: 30 }
          return m
        }
        case p === '/shop':
          return { shop: shopRow(), nextBillNo: nextNo() }
        case p === '/subscription': {
          const s = T('/subscription')
          const exp = new Date(Date.now() + 30 * 864e5).toISOString()
          s.shop.sub_expires_at = exp
          s.access = { level: 'full', reason: 'ok', expiresAt: exp, daysLeft: 30 }
          return s
        }
        case p === '/dashboard':
          return dashboard()
        case p === '/reports':
          return report(q.get('from') ?? ymd(new Date()), q.get('to') ?? ymd(new Date()))
        case p === '/items': {
          let l = db.items.filter(i => i.active)
          const s = q.get('q')?.toLowerCase(),
            f = q.get('filter')
          if (s) l = l.filter(i => [i.name, i.sku, i.barcode, i.product_code, i.qr_code].some(v => v?.toLowerCase().includes(s)))
          if (f === 'low') l = l.filter(i => i.stock > 0 && i.stock <= i.low_stock_at)
          if (f === 'out') l = l.filter(i => i.stock <= 0)
          if (f === 'in') l = l.filter(i => i.stock > 0)
          const cat = q.get('category')
          if (cat) l = l.filter(i => i.category === cat)
          return {
            items: l.map(itemView),
            total: l.length,
            summary: itemSummary(),
            categories: [...new Set(db.items.filter(i => i.category).map(i => i.category))],
          }
        }
        case seg[0] === 'items' && seg[1] === 'lookup': {
          const c = decodeURIComponent(seg[2])
            .trim()
            .replace(/^INFQ1\|([^|]+).*$/i, '$1')
            .toLowerCase()
          const it = db.items.find(i => [i.qr_code, i.barcode, i.sku, i.product_code].some(v => v?.toLowerCase() === c))
          if (!it) throw notFound('No product with this code')
          return { item: itemView(it) }
        }
        case seg[0] === 'items' && !!id: {
          const it = find(db.items)
          if (!it) throw notFound()
          return { item: itemView(it), movements: db.moves.filter(m => m.item_id === id).reverse() }
        }
        case seg[0] === 'qr' && !!Number(seg[2]): {
          const it = db.items.find(i => i.id === Number(seg[2]))
          if (!it) throw notFound()
          const l = label(it),
            QR = (await import('qrcode')).default
          return { ...l, svg: await QR.toString(l.payload, { type: 'svg', margin: 1 }) }
        }
        case p === '/customers': {
          const s = q.get('q')?.toLowerCase(),
            seg2 = q.get('segment')
          let l = db.customers.map(custView)
          if (s) l = l.filter(c => c.name.toLowerCase().includes(s) || c.mobile.includes(s))
          if (seg2 === 'due' || seg2 === 'overdue') l = l.filter(c => c.balance > 0)
          if (seg2 === 'new') l = l.filter(c => c.visits <= 1)
          return {
            customers: l,
            totals: { customers: db.customers.length, udhaar: sum(db.customers.map(custView), c => Math.max(0, c.balance)) },
            total: l.length,
          }
        }
        case seg[0] === 'customers' && !!id: {
          const c = find(db.customers)
          if (!c) throw notFound()
          return {
            customer: custView(c),
            ledger: ledgerRows(id),
            bills: db.bills
              .filter(b => b.bill.customer_id === id)
              .map(b => ({ ...b.bill, item_count: b.lines.length }))
              .reverse(),
          }
        }
        case p === '/bills': {
          const from = q.get('from'),
            to = q.get('to'),
            s = q.get('q')?.toLowerCase(),
            ps = q.get('payStatus')
          const l = db.bills
            .filter(
              b =>
                inRange(b.bill.created_at, from, to) &&
                (!ps || b.bill.payment_status === ps) &&
                (!s || [b.bill.bill_no, b.bill.customer_name, b.bill.customer_mobile].some(v => v?.toLowerCase().includes(s))),
            )
            .map(b => ({ ...b.bill, item_count: b.lines.length }))
            .reverse()
          const a = l.filter(b => b.status === 'active')
          return {
            bills: l,
            summary: {
              count: a.length,
              total: sum(a, b => b.total),
              profit: sum(a, b => b.profit),
              outstanding: sum(a, b => b.total - b.amount_paid),
            },
          }
        }
        case seg[0] === 'bills' && !!id: {
          const b = find(db.bills.map(x => x.bill))
          if (!b) throw notFound()
          const x = db.bills.find(y => y.bill.id === id)!
          return { bill: x.bill, lines: x.lines, payments: x.payments, returns: db.returns.filter(r => r.bill_id === id), shop: shopRow() }
        }
        case p === '/expenses':
          return expenses(q)
        case p === '/expense-categories':
          return { categories: db.categories }
        case p === '/employees':
          return { employees: db.employees, active: db.employees.filter(e => e.status === 'active').length }
        case seg[0] === 'employees' && !!id: {
          const e = find(db.employees)
          if (!e) throw notFound()
          const month = q.get('month') ?? ymd(new Date()).slice(0, 7)
          return {
            employee: e,
            payments: db.salaries.filter(x => x.employee_id === id).reverse(),
            attendance: db.attendance.filter(x => x.employee_id === id && x.day.startsWith(month)),
            month,
            rules: db.attRules,
            sheet: sheetOf(e, month),
            changes: db.attLog
              .filter(x => x.employee_id === id)
              .slice(-20)
              .reverse(),
          }
        }
        case p === '/attendance': {
          const day = q.get('day') ?? ymd(new Date())
          return {
            day,
            today: ymd(new Date()),
            off: offDay(day, db.attRules),
            employees: db.employees
              .map(e => {
                const a = db.attendance.find(x => x.employee_id === e.id && x.day === day)
                return {
                  id: e.id,
                  name: e.name,
                  role: e.role,
                  left: e.status !== 'active',
                  joining: e.joining_date,
                  status: a?.status ?? null,
                  in_time: a?.in_time ?? null,
                  out_time: a?.out_time ?? null,
                }
              })
              .filter(e => e.status || (!e.left && (!e.joining || e.joining <= day))),
          }
        }
        case p === '/attendance/month': {
          const month = q.get('month') ?? ymd(new Date()).slice(0, 7)
          return {
            month,
            employees: db.employees
              .filter(e => e.status === 'active' || db.attendance.some(x => x.employee_id === e.id && x.day.startsWith(month)))
              .map(e => ({ id: e.id, name: e.name, role: e.role, ...sheetOf(e, month) })),
          }
        }
        case p === '/attendance/rules':
          return structuredClone(db.attRules)
        case p === '/offers':
          return { offers: db.offers, suggestion: null }
        case p === '/suppliers':
          return { suppliers: db.suppliers.map(supplierView) }
        case p === '/drafts':
          return { drafts: [] }
        case p === '/notifications':
          return { notifications: [], unread: 0 }
        case p === '/purchases': {
          const l = db.purchases.map(poView).reverse()
          return { purchases: l, open: l.filter(x => OPEN.includes(x.status)) }
        }
        case p === '/backups':
          return { backups: db.backup ? [{ ...db.backup, data: undefined }] : [] }
        case p === '/notifications/prefs':
          return { prefs: { ...T(p).prefs, ...db.prefs } }
        case p === '/automation': {
          const a = T(p)
          a.rules.forEach((x: Any) => {
            x.enabled = db.rules[x.key] ?? x.enabled
          })
          return a
        }
        case p === '/permissions': {
          const x = T(p)
          x.permissions.forEach((y: Any) => {
            y.allowed = db.perms[`${y.role}:${y.permission}`] ?? y.allowed
          })
          return x
        }
        default: {
          const v = (tpl as Any)[p]
          if (v) return structuredClone(v)
          throw notInDemo()
        }
      }
    }
    if (p === '/bills/preview') {
      const x = price(body)
      return { totals: x.totals, couponDiscount: x.coupon, offerId: x.offerId }
    }
    if (p === '/bills') return createBill(body)
    if (seg[0] === 'bills' && seg[2] === 'payments') {
      const b = db.bills.find(x => x.bill.id === id)
      if (!b) throw notFound()
      const a = Math.min(body.amountPaise, b.bill.total - b.bill.returned - b.bill.amount_paid)
      if (a <= 0) throw bad('Nothing is due on this bill')
      b.bill.amount_paid += a
      b.bill.payment_status = b.bill.amount_paid >= b.bill.total ? 'paid' : 'partial'
      b.payments.push({
        id: nid(),
        shop_id: 1,
        customer_id: b.bill.customer_id,
        bill_id: id,
        amount: a,
        mode: body.mode,
        kind: 'udhaar',
        reference: body.reference ?? null,
        note: null,
        created_by: 1,
        received_at: nowIso(),
      })
      if (b.bill.customer_id)
        db.ledger.push({
          id: nid(),
          shop_id: 1,
          customer_id: b.bill.customer_id,
          amount: -a,
          bill_id: id,
          mode: body.mode,
          note: 'Payment received',
          created_at: nowIso(),
          due_date: null,
          payment_id: null,
        })
      return { ok: true }
    }
    if (seg[0] === 'bills' && seg[2] === 'cancel') {
      const b = db.bills.find(x => x.bill.id === id)
      if (!b) throw notFound()
      if (b.bill.status === 'cancelled') return { ok: true }
      if (b.bill.returned)
        throw new ApiError(
          409,
          'Some items of this bill were already returned. Return the other items instead of cancelling.',
          'HAS_RETURNS',
        )
      b.bill.status = 'cancelled'
      b.bill.cancel_reason = body.reason
      b.bill.cancelled_at = nowIso()
      b.lines.forEach((l: Any) => {
        const it = db.items.find(i => i.id === l.item_id)
        if (it) stockIn(it, l.qty, l.cost_paise, 'cancel', id, 'bill')
      })
      const owed = b.bill.total - b.bill.amount_paid
      if (owed > 0 && b.bill.customer_id)
        db.ledger.push({
          id: nid(),
          shop_id: 1,
          customer_id: b.bill.customer_id,
          amount: -owed,
          bill_id: id,
          mode: 'bill',
          note: `Bill ${b.bill.bill_no} cancelled`,
          created_at: nowIso(),
          due_date: null,
          payment_id: null,
        })
      if (b.bill.amount_paid > 0)
        b.payments.push({
          id: nid(),
          shop_id: 1,
          customer_id: b.bill.customer_id,
          bill_id: id,
          amount: -b.bill.amount_paid,
          mode: 'other',
          kind: 'refund',
          reference: null,
          note: null,
          created_by: 1,
          received_at: nowIso(),
        })
      return { ok: true }
    }
    if (p === '/items' && method === 'POST') {
      const it = itemFrom(body)
      it.stock = 0
      db.items.push(it)
      if (body.initialStock > 0) stockMove(it, body.initialStock, 'initial')
      return { item: itemView(it) }
    }
    if (p === '/items/import') return importItems(body)
    if (p === '/qr/labels') return { labels: db.items.filter(i => i.active && body.itemIds.includes(i.id)).map(label) }
    if (seg[0] === 'items' && id && method === 'PUT') {
      const it = find(db.items)
      if (!it) throw notFound()
      const was = it.cost_paise
      Object.assign(it, itemFrom(body, it))
      if (it.stock && it.cost_paise !== was)
        stockMove(it, 0, 'revalue', undefined, 'Cost price changed', undefined, it.stock * (it.cost_paise - was))
      return { item: itemView(it) }
    }
    if (seg[0] === 'items' && id && seg[2] === 'adjust') {
      const it = find(db.items)
      if (!it) throw notFound()
      if (it.stock + body.change < 0) throw bad('Stock cannot go below zero', 'change')
      stockMove(it, body.change, body.kind ?? 'adjust', undefined, body.note)
      return { item: itemView(it) }
    }
    if (seg[0] === 'items' && id && method === 'DELETE') {
      const it = find(db.items)
      if (it) it.active = false
      return undefined
    }
    if (p === '/customers' && method === 'POST') {
      if (!body.name?.trim()) throw bad('Enter the name', 'name')
      const c = {
        id: nid(),
        shop_id: 1,
        name: body.name.trim(),
        mobile: body.mobile ?? '',
        whatsapp: body.whatsapp || null,
        email: body.email || null,
        address: body.address || null,
        birthday: body.birthday ?? null,
        anniversary: body.anniversary ?? null,
        loyalty_points: 0,
        udhaar_reminders: true,
        whatsapp_opt_in: false,
        created_at: nowIso(),
        updated_at: nowIso(),
      }
      db.customers.push(c)
      return { customer: custView(c) }
    }
    if (seg[0] === 'customers' && id && method === 'PUT') {
      const c = find(db.customers)
      if (!c) throw notFound()
      Object.assign(c, { name: body.name ?? c.name, mobile: body.mobile ?? c.mobile, address: body.address ?? c.address })
      return { customer: custView(c) }
    }
    if (seg[0] === 'customers' && id && seg[2] === 'payments') {
      if (!find(db.customers)) throw notFound()
      customerPayment(id, body.amountPaise, body.mode)
      return { ok: true }
    }
    if (seg[0] === 'customers' && id && method === 'DELETE') {
      db.customers = db.customers.filter(c => c.id !== id)
      return undefined
    }
    if (p === '/expenses' && method === 'POST') {
      let cat = db.categories.find(c => c.id === body.categoryId || c.name.toLowerCase() === body.categoryName?.toLowerCase())
      if (!cat && body.categoryName) {
        cat = { id: nid(), shop_id: 1, name: body.categoryName, created_at: nowIso() }
        db.categories.push(cat)
      }
      const e = {
        id: nid(),
        shop_id: 1,
        category: 'custom',
        title: body.title,
        amount: body.amountPaise,
        mode: body.mode ?? 'cash',
        spent_on: body.spentOn,
        receipt_url: null,
        recurring_id: null,
        created_at: nowIso(),
        category_id: cat?.id ?? null,
        notes: body.notes ?? null,
        attachment_file_id: null,
        salary_payment_id: null,
        created_by: 1,
        category_name: cat?.name ?? 'General',
      }
      db.expenses.push(e)
      return { expense: e }
    }
    if (seg[0] === 'expenses' && id && method === 'DELETE') {
      db.expenses = db.expenses.filter(e => e.id !== id)
      return undefined
    }
    if (p === '/expense-categories' && method === 'POST') {
      let c = db.categories.find(x => x.name.toLowerCase() === body.name.toLowerCase())
      if (!c) {
        c = { id: nid(), shop_id: 1, name: body.name, kind: body.kind ?? headKind(body.name), created_at: nowIso() }
        db.categories.push(c)
      }
      return { category: c }
    }
    if (p === '/suppliers' && method === 'POST') {
      const s = { id: nid(), shop_id: 1, name: body.name, mobile: body.mobile ?? null, address: body.address ?? null, created_at: nowIso() }
      db.suppliers.push(s)
      return { supplier: s }
    }
    if (p === '/purchases') return { purchase: makeOrder(body) }
    if (p === '/purchases/drafts') {
      const busy = new Set(db.purchases.filter(x => OPEN.includes(x.status)).flatMap(x => x.lines.map((l: Any) => l.itemId))),
        low = db.items.filter(i => i.active && i.stock <= i.low_stock_at && !busy.has(i.id))
      return {
        drafts: [...new Set(low.map(i => i.supplier_id))].map(sup =>
          makeOrder({
            supplierId: sup,
            status: 'draft',
            billDate: ymd(new Date()),
            lines: low
              .filter(i => i.supplier_id === sup)
              .map(i => ({ itemId: i.id, qty: Math.max(i.low_stock_at * 3 - i.stock, 1), costPaise: i.cost_paise })),
          }),
        ),
      }
    }
    if (seg[0] === 'purchases' && id) {
      const x = find(db.purchases)
      if (!x) throw notFound()
      if (seg[2] === 'receive') return receive(x, body)
      if (seg[2] === 'cancel') {
        if (!['draft', 'ordered'].includes(x.status))
          throw new ApiError(409, 'Only orders with nothing received can be cancelled', 'BAD_STATUS')
        x.status = 'cancelled'
        return { ok: true }
      }
    }
    if (seg[0] === 'employees' && id && seg[2] === 'attendance') return markDay(body.day, [{ ...body, employeeId: id }])
    if (p === '/attendance') return markDay(body.day, body.marks)
    if (p === '/attendance/rules') {
      db.attRules = { weeklyOff: body.weeklyOff, paidLeaves: body.paidLeaves, reminderHour: body.reminderHour, holidays: body.holidays }
      return { ok: true }
    }
    if (seg[0] === 'employees' && id && method === 'PUT') {
      const e = find(db.employees)
      if (!e) throw notFound()
      if (!body.name?.trim()) throw bad('Enter the name', 'name')
      Object.assign(e, {
        name: body.name.trim(),
        mobile: body.mobile ?? null,
        role: body.role,
        joining_date: body.joiningDate ?? null,
        salary_paise: body.salaryPaise ?? 0,
        salary_type: body.salaryType ?? 'monthly',
        updated_at: nowIso(),
      })
      return { employee: e }
    }
    if (p === '/employees' && method === 'POST') {
      const e = {
        id: nid(),
        shop_id: 1,
        name: body.name,
        mobile: body.mobile ?? null,
        address: body.address ?? null,
        role: body.role ?? 'staff',
        joining_date: body.joiningDate ?? null,
        salary_paise: body.salaryPaise ?? 0,
        salary_type: body.salaryType ?? 'monthly',
        status: 'active',
        user_id: null,
        notes: null,
        created_at: nowIso(),
        updated_at: nowIso(),
        total_paid: 0,
      }
      db.employees.push(e)
      return { employee: e }
    }
    if (seg[0] === 'employees' && id && seg[2] === 'salary') {
      const e = find(db.employees)
      if (!e) throw notFound()
      e.total_paid += body.amountPaise
      const pay = {
        id: nid(),
        shop_id: 1,
        employee_id: id,
        amount: body.amountPaise,
        period: body.period,
        paid_on: body.paidOn,
        mode: body.mode ?? 'cash',
        note: null,
        created_at: nowIso(),
      }
      db.salaries.push(pay)
      let cat = db.categories.find(c => c.name === 'Salary')
      if (!cat) {
        cat = { id: nid(), shop_id: 1, name: 'Salary', created_at: nowIso() }
        db.categories.push(cat)
      }
      db.expenses.push({
        id: nid(),
        shop_id: 1,
        category: 'salary',
        title: `Salary: ${e.name}`,
        amount: body.amountPaise,
        mode: body.mode ?? 'cash',
        spent_on: body.paidOn,
        receipt_url: null,
        recurring_id: null,
        created_at: nowIso(),
        category_id: cat.id,
        notes: null,
        attachment_file_id: null,
        salary_payment_id: pay.id,
        created_by: 1,
        category_name: 'Salary',
      })
      return { ok: true }
    }
    if (seg[0] === 'employees' && id && seg[2] === 'deactivate') {
      const e = find(db.employees)
      if (e) e.status = 'inactive'
      return { ok: true }
    }
    if (p === '/offers' && method === 'POST') {
      const o = {
        id: nid(),
        shop_id: 1,
        name: body.name,
        code: body.code?.toUpperCase() ?? null,
        type: body.type,
        value: body.value,
        buy_qty: null,
        get_qty: null,
        min_bill_paise: body.minBillPaise ?? 0,
        max_discount_paise: body.maxDiscountPaise ?? null,
        applies_to: 'all',
        category: null,
        item_ids: null,
        segment: 'all',
        limit_per_customer: null,
        starts_at: null,
        ends_at: null,
        active: true,
        created_at: nowIso(),
        usage_limit: null,
        description: null,
        used: 0,
        earned: 0,
        state: 'active',
      }
      db.offers.push(o)
      return { offer: o }
    }
    if (seg[0] === 'offers' && id && seg[2] === 'toggle') {
      const o = find(db.offers)
      if (o) {
        o.active = !o.active
        o.state = o.active ? 'active' : 'off'
      }
      return { offer: o }
    }
    if (p === '/shop' && method === 'PUT') {
      const gstin = (body.gstin ?? shopRow().gstin ?? '').trim()
      if ((body.gstMode ?? shopRow().gst_mode) !== 'none' && !/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gstin))
        throw bad(
          gstin ? 'GSTIN format looks wrong (15 characters, e.g. 08AABCS1429B1Z5)' : 'GSTIN is needed for a GST-registered shop',
          'gstin',
        )
      for (const [k, v] of Object.entries(body)) db.shop[k.replace(/[A-Z]/g, c => '_' + c.toLowerCase())] = v === '' ? null : v
      return { shop: shopRow() }
    }
    if (p === '/backups') {
      db.backup = null
      const data = JSON.stringify(db)
      db.backup = { id: nid(), kind: 'manual', status: 'done', size_bytes: data.length, created_at: nowIso(), data }
      return { backup: { id: db.backup.id } }
    } // shortcut: keeps only the newest copy, because phone storage for the demo is about 5 MB
    if (p === '/notifications/prefs') {
      Object.assign(db.prefs, body)
      return { ok: true }
    }
    if (seg[0] === 'automation') {
      db.rules[seg[1]] = body.enabled
      return { ok: true }
    }
    if (p === '/permissions') {
      for (const x of body.permissions) db.perms[`${x.role}:${x.permission}`] = x.allowed
      return { ok: true }
    }
    if (seg[0] === 'drafts')
      return method === 'PUT' ? { draft: { id: seg[1], label: body.label ?? null, data: body.data, updated_at: nowIso() } } : undefined
    if (['/me', '/notifications/read', '/auth/logout', '/devices'].includes(p)) return { ok: true } // nothing to keep: the phone holds the language, and there is no account
    throw notInDemo()
  }
  const r = await out()
  save()
  return r
}
export { isDemo, setDemo, resetDemo } from './store'
export { demoFile } from './files'
