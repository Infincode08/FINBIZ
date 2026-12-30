# Data model (ER diagram)

Every tenant table has `shop_id` and a Row Level Security policy `tenant_isolation`. The API connects as role
`infincode_app` (not superuser, no BYPASSRLS) and sets `app.shop_id` per request transaction.
Platform tables (`platform_admins`, `admin_sessions`, `platform_settings`, `plans`) are never reachable from a shop session.

```mermaid
erDiagram
  shops ||--o{ users : "members via shop_members"
  shops ||--o{ shop_members : has
  users ||--o{ shop_members : "belongs to"
  users ||--o{ sessions : has
  users ||--o{ email_codes : "OTP"
  shops ||--o{ role_permissions : configures
  shops ||--o{ items : sells
  suppliers ||--o{ items : supplies
  items ||--o{ stock_movements : "ledger"
  shops ||--o{ customers : has
  shops ||--o{ bills : issues
  customers ||--o{ bills : "billed to"
  offers ||--o{ bills : "applied"
  bills ||--|{ bill_lines : contains
  items ||--o{ bill_lines : "sold as"
  bills ||--o{ payments : "paid by"
  customers ||--o{ khata_entries : "udhaar ledger"
  bills ||--o{ khata_entries : ""
  shops ||--o{ bill_drafts : "persistent drafts"
  shops ||--o{ purchases : orders
  suppliers ||--o{ purchases : ""
  purchases ||--|{ purchase_lines : contains
  purchases ||--o{ purchase_receipts : "partial receiving"
  shops ||--o{ expenses : records
  expense_categories ||--o{ expenses : ""
  shops ||--o{ recurring_expenses : ""
  shops ||--o{ employees : employs
  employees ||--o{ salary_payments : ""
  employees ||--o{ attendance : ""
  shops ||--o{ notifications : ""
  shops ||--o{ device_tokens : "push"
  shops ||--o{ backups : ""
  shops ||--o{ files : stores
  shops ||--o{ audit_logs : ""
  shops ||--o{ job_runs : "dedupe"
  shops ||--o{ whatsapp_logs : ""
  shops ||--o{ payment_sessions : "short-lived pay link"
  payment_sessions ||--o{ payment_requests : "UTR submitted"
  plans ||--o{ payment_requests : ""
  shops ||--o{ payment_requests : ""
  shops ||--o{ subscription_events : "history"
  platform_admins ||--o{ admin_sessions : ""
  platform_admins ||--o{ payment_requests : "reviews"
  platform_admins ||--o{ subscription_events : "acts"
  shops ||--o{ branches : "extra locations"
  branches ||--o{ branch_stock : ""
  items ||--o{ branch_stock : ""
  bills ||--o{ bill_returns : "goods taken back"
  bill_returns ||--|{ bill_return_lines : contains
  purchases ||--o{ purchase_returns : "sent back"
  suppliers ||--o{ supplier_payments : ""
  shops ||--o| books : "accounts opening"
  shops ||--o{ journal_entries : "double entry"
  journal_entries ||--|{ journal_lines : "debit = credit"
  shops ||--o{ adjustments : "accountant entries"
  shops ||--o{ bank_lines : "statement matching"
  shops ||--o{ year_closings : ""
  shops ||--o{ monthly_history : "figures from before the app"
```
Money is stored as integer paise. Dates are `timestamptz`; the shop's timezone decides "today" and subscription expiry.
