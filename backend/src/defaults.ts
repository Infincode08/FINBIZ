export const DEFAULT_RULES = [
  { key: 'low_stock', schedule: 'daily 09:00', enabled: true, config: {} },
  { key: 'reorder_draft', schedule: 'when stock is low', enabled: true, config: {} },
  { key: 'udhaar_reminder', schedule: 'weekly mon 10:00', enabled: true, config: {} },
  { key: 'daily_pnl', schedule: 'daily 21:00', enabled: true, config: {} },
  { key: 'monthly_ca', schedule: 'monthly 1 09:00', enabled: false, config: { email: '' } },
  { key: 'birthday', schedule: 'daily 08:00', enabled: false, config: { couponPct: 10 } },
  { key: 'win_back', schedule: 'after 60 days', enabled: false, config: { couponPct: 10 } },
  { key: 'backup', schedule: 'daily 23:30', enabled: true, config: {} },
]
export const PERMISSIONS = ['discount_above_10', 'cancel_bill', 'see_profit', 'edit_stock'] as const
export const DEFAULT_PERMISSIONS = [
  ...PERMISSIONS.map(permission => ({ role: 'manager' as const, permission, allowed: true })),
  ...PERMISSIONS.map(permission => ({ role: 'cashier' as const, permission, allowed: false })),
]
