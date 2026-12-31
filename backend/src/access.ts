// What a shop may do right now, decided only on the server from the shop row.
//
// Expiry semantics: shops.sub_expires_at is an exclusive instant. When the owner sets "expires on 2027-01-31",
// it is stored as 2027-02-01 00:00 in the shop's time zone, so the shop works through the whole of Jan 31 local time.
// There is no grace period unless the owner sets grace_days on that shop.

export const MODULES = [
  'billing',
  'inventory',
  'customers',
  'expenses',
  'purchases',
  'offers',
  'employees',
  'reports',
  'whatsapp',
  'tokens',
  'qr',
  'backups',
] as const
export type Module = (typeof MODULES)[number]

export type Access = {
  level: 'full' | 'read_only' | 'blocked'
  reason: 'ok' | 'pending_approval' | 'expired' | 'no_subscription' | 'suspended' | 'deactivated' | 'rejected'
  expiresAt: string | null
  daysLeft: number | null
}

export function shopAccess(s: { shop_status: string; sub_expires_at: Date | string | null; grace_days: number }, now = new Date()): Access {
  const exp = s.sub_expires_at ? new Date(s.sub_expires_at) : null
  const daysLeft = exp ? Math.ceil((+exp - +now) / 86400000) : null
  const base = { expiresAt: exp?.toISOString() ?? null, daysLeft }
  switch (s.shop_status) {
    case 'deactivated':
    case 'rejected':
      return { level: 'blocked', reason: s.shop_status, ...base }
    case 'suspended':
      return { level: 'read_only', reason: 'suspended', ...base }
    case 'pending':
      return { level: 'read_only', reason: 'pending_approval', ...base }
  }
  if (!exp) return { level: 'read_only', reason: 'no_subscription', ...base }
  const end = +exp + (s.grace_days || 0) * 86400000
  return +now < end ? { level: 'full', reason: 'ok', ...base } : { level: 'read_only', reason: 'expired', ...base }
}

/** Which module an API path belongs to (paths under /api, without the prefix). */
const MODULE_OF: [RegExp, Module][] = [
  [/^\/(bills|drafts)\b/, 'billing'],
  [/^\/(items|stock|categories)\b/, 'inventory'],
  [/^\/(customers|khata|payments)\b/, 'customers'],
  [/^\/expenses\b/, 'expenses'],
  [/^\/(purchases|suppliers)\b/, 'purchases'],
  [/^\/offers\b/, 'offers'],
  [/^\/(employees|attendance)\b/, 'employees'],
  [/^\/(reports|analysis|books|advice)\b/, 'reports'],
  [/^\/whatsapp\b/, 'whatsapp'],
  [/^\/tokens\b/, 'tokens'],
  [/^\/qr\b/, 'qr'],
  [/^\/backups\b/, 'backups'],
]
export const moduleOf = (path: string) => MODULE_OF.find(([re]) => re.test(path))?.[1]
export const moduleOn = (modules: Record<string, boolean> | null, m: Module) => modules?.[m] !== false

/** Writes that stay open when the shop is read-only: account, subscription renewal, notification housekeeping, questions to the assistant (it only reads). */
export const WRITE_ALWAYS = /^\/(me|subscription|notifications|devices|backups|ai)\b/

// ---- shop roles ----
export const PERMISSIONS = [
  'create_bill',
  'edit_price',
  'discount_above_10',
  'cancel_bill',
  'see_profit',
  'edit_stock',
  'manage_customers',
  'record_payment',
  'manage_expenses',
  'manage_purchases',
  'manage_offers',
  'manage_employees',
  'view_salary',
  'view_reports',
  'export_data',
  'manage_settings',
] as const
export type Permission = (typeof PERMISSIONS)[number]
const MANAGER: Permission[] = [
  'create_bill',
  'edit_price',
  'discount_above_10',
  'cancel_bill',
  'see_profit',
  'edit_stock',
  'manage_customers',
  'record_payment',
  'manage_expenses',
  'manage_purchases',
  'manage_offers',
  'manage_employees',
  'view_reports',
  'export_data',
]
const CASHIER: Permission[] = ['create_bill', 'manage_customers', 'record_payment']
export const DEFAULT_PERMISSIONS = (['manager', 'cashier', 'staff'] as const).flatMap(role =>
  PERMISSIONS.map(permission => ({
    role,
    permission,
    allowed: role === 'manager' ? MANAGER.includes(permission) : role === 'cashier' ? CASHIER.includes(permission) : false,
  })),
)
