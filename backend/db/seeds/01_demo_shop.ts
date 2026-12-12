import type { Knex } from 'knex'
import { billNo, calcTotals } from '../../src/bill'
import { DEFAULT_PERMISSIONS, DEFAULT_RULES } from '../../src/defaults'

// Demo shop matching the Stitch designs: "Sharma Garments, Jaipur". Log in with 9999900001 (OTP shown in dev).
// Safe to re-run: it deletes the demo shop first (everything else cascades).
export async function seed(knex: Knex) {
  await knex('shops').where({ name: 'Sharma Garments' }).del()
  await knex('users').whereIn('mobile', ['9999900001', '9999900002', '9999900003', '9999900004']).del()

  const [shop] = await knex('shops').insert({
    name: 'Sharma Garments', business_type: 'clothing', city: 'Jaipur', address: 'Johari Bazaar, Jaipur 302003', mobile: '9829045120',
    gstin: '08AABCS1429B1Z5', gst_mode: 'regular', prices_include_gst: true, bill_prefix: 'SG/', next_bill_seq: 1, opening_cash: 500000, plan: 'pro',
  }).returning('*')
  const users = await knex('users').insert([
    { mobile: '9999900001', name: 'Ramesh Sharma' }, { mobile: '9999900002', name: 'Priya Verma' },
    { mobile: '9999900003', name: 'Amit Patel' }, { mobile: '9999900004', name: 'Neha Gupta' },
  ]).returning('*')
  await knex('shop_members').insert([
    { shop_id: shop.id, user_id: users[0].id, role: 'owner' }, { shop_id: shop.id, user_id: users[1].id, role: 'manager', commission_pct: 2 },
    { shop_id: shop.id, user_id: users[2].id, role: 'cashier', commission_pct: 1 }, { shop_id: shop.id, user_id: users[3].id, role: 'cashier', commission_pct: 1 },
  ])
  await knex('role_permissions').insert(DEFAULT_PERMISSIONS.map(p => ({ ...p, shop_id: shop.id })))
  const today = new Date().toISOString().slice(0, 10)
  await knex('attendance').insert(users.map((u, i) => ({ shop_id: shop.id, user_id: u.id, day: today, status: i === 3 ? 'absent' : 'present' })))

  const sups = await knex('suppliers').insert([
    { shop_id: shop.id, name: 'Oswal Textiles', mobile: '9414011111', address: 'Johari Bazar' },
    { shop_id: shop.id, name: 'Mahaveer Apparels', mobile: '9414022222', address: 'MI Road' },
    { shop_id: shop.id, name: 'Jaipur Ethnic Hub', mobile: '9414033333', address: 'Bapu Bazar' },
  ]).returning('*')

  const item = (name: string, category: string, cost: number, price: number, stock: number, hsn: string, sup: number, extra = {}) =>
    ({ shop_id: shop.id, name, category, cost_paise: cost * 100, mrp_paise: Math.round(price * 1.15) * 100, price_paise: price * 100, stock, low_stock_at: 5, hsn, gst_rate: 5, supplier_id: sups[sup].id, ...extra })
  const items = await knex('items').insert([
    item('Linen Kurta', 'Kurtas', 980, 1450, 24, '6205', 2, { size: 'L', color: 'Ivory', barcode: '8901425004128' }),
    item('Denim Jeans', 'Jeans', 1300, 1840, 9, '6203', 1, { size: '32', color: 'Dark Blue' }),
    item('Cotton Shirt', 'Shirts', 680, 950, 3, '6205', 0, { size: 'M', color: 'Sky' }),
    item('Silk Saree', 'Sarees', 2300, 3250, 6, '5007', 2, { color: 'Crimson' }),
    item('Kids Festive Set', 'Kids', 720, 1100, 0, '6209', 2),
    item('Formal Trousers', 'Trousers', 750, 1150, 15, '6203', 1),
    item('Polo T-Shirt', 'T-Shirts', 380, 599, 30, '6109', 0),
    item('Banarasi Silk Saree', 'Sarees', 4200, 6200, 4, '5007', 2),
    item('Slim Fit Chinos', 'Trousers', 820, 1299, 2, '6203', 1),
    item('Bandhani Dupatta', 'Dupattas', 300, 549, 40, '6214', 2),
  ]).returning('*')

  const customers = await knex('customers').insert([
    { shop_id: shop.id, name: 'Anjali Verma', mobile: '9829045120' }, { shop_id: shop.id, name: 'Rakesh Jain', mobile: '9829011234' },
    { shop_id: shop.id, name: 'Mahesh Khandelwal', mobile: '9414077812' }, { shop_id: shop.id, name: 'Sunita Devi', mobile: '9828012345' },
    { shop_id: shop.id, name: 'Mohit Sharma', mobile: '9799012345' },
  ]).returning('*')

  const offers = await knex('offers').insert([
    { shop_id: shop.id, name: 'Diwali 20% off', code: 'DIWALI20', type: 'pct', value: 20, min_bill_paise: 200000, segment: 'all' },
    { shop_id: shop.id, name: 'Buy 2 Shirts get 1 free', type: 'bxgy', buy_qty: 2, get_qty: 1, applies_to: 'category', category: 'Shirts' },
    { shop_id: shop.id, name: 'Loyalty: 1 point per ₹100', type: 'loyalty', value: 1 },
  ]).returning('*')

  // 14 days of bills so the dashboard, reports and khata have real numbers.
  const modes = ['cash', 'upi', 'upi', 'card', 'cash', 'udhaar'] as const
  let seq = 1
  for (let d = 13; d >= 0; d--) {
    for (let k = 0; k < 4 + ((d * 7) % 5); k++) {
      const n = seq * 7
      const picks = [items[n % items.length], items[(n + 3) % items.length]].filter((x, i, a) => a.indexOf(x) === i)
      const lines = picks.map((it, i) => ({ itemId: it.id, name: it.name, hsn: it.hsn, gst: Number(it.gst_rate), qty: 1 + ((n + i) % 2), price: it.price_paise, cost: it.cost_paise }))
      const mode = modes[n % modes.length], cust = n % 3 === 0 && mode !== 'udhaar' ? null : customers[n % customers.length]
      const created = new Date(Date.now() - d * 86400000); created.setHours(10 + (k * 2) % 10, (n * 13) % 60)
      const discount = n % 4 === 0 ? 10000 : 0
      const t = calcTotals(lines, discount, 'regular', true)
      const [b] = await knex('bills').insert({
        shop_id: shop.id, bill_no: billNo('SG/', seq, created), customer_id: cust?.id, customer_name: cust?.name, customer_mobile: cust?.mobile,
        pay_mode: mode, created_by: users[seq % 3].id, created_at: created, updated_at: created, offer_id: discount ? offers[0].id : null,
        subtotal: t.sub, discount: t.disc, taxable: t.taxable, cgst: t.cgst, sgst: t.sgst, igst: t.igst, round_off: t.roundOff, total: t.total, cost: t.cost, profit: t.profit,
      }).returning('*')
      await knex('bill_lines').insert(lines.map(l => ({ bill_id: b.id, item_id: l.itemId, name: l.name, hsn: l.hsn, gst_rate: l.gst, qty: l.qty, price_paise: l.price, cost_paise: l.cost })))
      if (mode === 'udhaar') await knex('khata_entries').insert({ shop_id: shop.id, customer_id: cust!.id, amount: t.total, bill_id: b.id, mode: 'bill', note: `Bill ${b.bill_no}`, created_at: created })
      seq++
    }
  }
  await knex('shops').where({ id: shop.id }).update({ next_bill_seq: seq })
  await knex('khata_entries').insert({ shop_id: shop.id, customer_id: customers[1].id, amount: -200000, mode: 'upi', note: 'Payment received (UPI)' })

  const [p1] = await knex('purchases').insert({ shop_id: shop.id, supplier_id: sups[0].id, supplier_bill_no: 'OSW-882', bill_date: today, total: 2460000, paid: 2460000, status: 'received' }).returning('*')
  await knex('purchase_lines').insert({ purchase_id: p1.id, item_id: items[2].id, name: items[2].name, qty: 28, cost_paise: 68000 })
  const [p2] = await knex('purchases').insert({ shop_id: shop.id, supplier_id: sups[1].id, supplier_bill_no: 'MA-419', bill_date: today, total: 1850000, paid: 0, status: 'received' }).returning('*')
  await knex('purchase_lines').insert({ purchase_id: p2.id, item_id: items[1].id, name: items[1].name, qty: 14, cost_paise: 130000 })

  const month = today.slice(0, 8)
  await knex('expenses').insert([
    { shop_id: shop.id, category: 'rent', title: 'Shop rent', amount: 1500000, mode: 'upi', spent_on: `${month}01` },
    { shop_id: shop.id, category: 'salary', title: 'Staff salary', amount: 2200000, mode: 'upi', spent_on: `${month}05` },
    { shop_id: shop.id, category: 'electricity', title: 'JVVNL Electricity Bill', amount: 220000, mode: 'upi', spent_on: today },
    { shop_id: shop.id, category: 'transport', title: 'Sanganer Tempo Freight', amount: 180000, mode: 'cash', spent_on: today },
    { shop_id: shop.id, category: 'tea_snacks', title: 'Staff Chai & Samosa', amount: 34000, mode: 'cash', spent_on: today },
  ])
  await knex('recurring_expenses').insert([
    { shop_id: shop.id, category: 'rent', title: 'Rent', amount: 1500000, day_of_month: 1 },
    { shop_id: shop.id, category: 'salary', title: 'Salary', amount: 2200000, day_of_month: 5 },
  ])
  await knex('expense_budgets').insert([
    { shop_id: shop.id, category: 'rent', monthly_limit: 1500000 }, { shop_id: shop.id, category: 'salary', monthly_limit: 2500000 },
    { shop_id: shop.id, category: 'electricity', monthly_limit: 200000 }, { shop_id: shop.id, category: 'transport', monthly_limit: 300000 },
  ])

  await knex('tokens').insert([
    { shop_id: shop.id, day: today, number: 23, status: 'done', customer_name: 'Walk-in', served_at: new Date(), created_at: new Date(Date.now() - 600000) },
    { shop_id: shop.id, day: today, number: 24, status: 'serving', customer_name: 'Ramesh Gupta' },
    ...['Sunita Devi', 'Vikram Singh', 'Anjali Agarwal', 'Mahesh Khandelwal', 'Pooja Rathore', 'Deepak Joshi'].map((n, i) => ({ shop_id: shop.id, day: today, number: 25 + i, customer_name: n, status: 'waiting' })),
  ])

  await knex('automation_rules').insert(DEFAULT_RULES.map(r => ({ ...r, config: JSON.stringify(r.config), shop_id: shop.id })))
  await knex('automation_log').insert([
    { shop_id: shop.id, rule_key: 'low_stock', summary: '3 items flagged • Draft PO created' },
    { shop_id: shop.id, rule_key: 'birthday', summary: 'Sent 10% off to 3 customers' },
  ])
}
