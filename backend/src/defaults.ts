// Automation rules every new shop starts with; the owner switches them in the app.
export const DEFAULT_RULES = [
  { key: 'sales_summary', schedule: 'every 3 hours', enabled: true, config: {} },
  { key: 'low_stock', schedule: 'daily 09:00', enabled: true, config: {} },
  { key: 'udhaar_reminder', schedule: 'daily 10:00', enabled: true, config: { overdueOnly: true } },
  { key: 'recurring_expenses', schedule: 'daily 06:00', enabled: true, config: {} },
  { key: 'attendance', schedule: 'daily 11:00', enabled: true, config: { hour: 11 } },
  { key: 'backup', schedule: 'daily 23:30', enabled: true, config: {} },
]
