import { useNavigate } from 'react-router-dom'
import { flow } from '../flow'
// Stitch screen: T11
export default function More() {
  const nav = useNavigate()
  return (
    <div className="bg-light-background dark:bg-dark-background text-light-on-background dark:text-dark-on-background font-body antialiased">
      <div className="min-h-screen w-full max-w-[390px] sm:max-w-lg mx-auto bg-light-background dark:bg-dark-background flex flex-col relative pb-24">
        {/* Header */}
        <header className="sticky top-0 z-20 bg-light-background dark:bg-dark-background border-b border-light-outline-variant dark:border-dark-outline-variant px-page-margin py-3 flex items-center justify-between">
          <h1 data-design-text-token="headline-md" className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">More &amp; Settings</h1>
          <span data-design-text-token="label-sm" className="font-label text-label-sm px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container">Synced 2m ago</span>
        </header>
        <main className="flex-1 px-page-margin pt-gutter-md flex flex-col gap-gutter-md">
          {/* Shop Profile Card */}
          <article className="rounded-lg bg-light-primary dark:bg-dark-primary-container text-light-on-primary dark:text-dark-on-primary-container p-gutter-md shadow-[0_4px_16px_rgba(67,56,202,0.18)] flex items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-gutter-sm min-w-0">
              <div className="w-12 h-12 rounded-md bg-light-surface/20 flex items-center justify-center font-headline text-title-lg shrink-0">SG</div>
              <div className="flex flex-col min-w-0">
                <div className="flex items-center gap-gutter-xs">
                  <h2 data-design-text-token="title-md" className="font-title text-title-md truncate">Sharma Garments</h2>
                  <span data-design-text-token="label-sm" className="font-label text-label-sm px-2 py-0.5 rounded-full bg-light-surface text-light-primary shrink-0">Pro</span>
                </div>
                <span data-design-text-token="mono-sm" className="font-mono text-mono-sm opacity-90 truncate">GSTIN: 08AABCS1429B1Z5</span>
              </div>
            </div>
            <button onClick={(e) => { e.preventDefault(); nav('/plans') }} type="button" className="shrink-0 h-9 px-3 rounded-md bg-light-surface text-light-primary font-label text-label-sm">Manage</button>
          </article>
          {/* Shop operations: every screen not on the bottom bar */}
          <section aria-label="Shop operations" className="flex flex-col gap-gutter-xs">
            <h2 data-design-text-token="label-md" className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant px-1">Shop operations</h2>
            <ul className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant">
              <li>
                <a onClick={(e) => { e.preventDefault(); nav('/bills') }} href="#" className="px-gutter-md py-3 min-h-[48px] flex items-center justify-between">
                  <span className="inline-flex items-center gap-gutter-sm"><span className="material-symbols-outlined text-[20px] text-light-primary" aria-hidden="true">history</span><span>Bills history</span></span>
                  <span className="material-symbols-outlined text-[18px] text-light-on-surface-variant" aria-hidden="true">chevron_right</span>
                </a>
              </li>
              <li>
                <a onClick={(e) => { e.preventDefault(); nav('/reports') }} href="#" className="px-gutter-md py-3 min-h-[48px] flex items-center justify-between">
                  <span className="inline-flex items-center gap-gutter-sm"><span className="material-symbols-outlined text-[20px] text-light-primary" aria-hidden="true">bar_chart</span><span>Reports &amp; P&amp;L</span></span>
                  <span className="material-symbols-outlined text-[18px] text-light-on-surface-variant" aria-hidden="true">chevron_right</span>
                </a>
              </li>
              <li>
                <a onClick={(e) => { e.preventDefault(); nav('/expenses') }} href="#" className="px-gutter-md py-3 min-h-[48px] flex items-center justify-between">
                  <span className="inline-flex items-center gap-gutter-sm"><span className="material-symbols-outlined text-[20px] text-light-primary" aria-hidden="true">payments</span><span>Expenses</span></span>
                  <span className="material-symbols-outlined text-[18px] text-light-on-surface-variant" aria-hidden="true">chevron_right</span>
                </a>
              </li>
              <li>
                <a onClick={(e) => { e.preventDefault(); nav('/purchases') }} href="#" className="px-gutter-md py-3 min-h-[48px] flex items-center justify-between">
                  <span className="inline-flex items-center gap-gutter-sm"><span className="material-symbols-outlined text-[20px] text-light-primary" aria-hidden="true">local_shipping</span><span>Purchases &amp; suppliers</span></span>
                  <span className="material-symbols-outlined text-[18px] text-light-on-surface-variant" aria-hidden="true">chevron_right</span>
                </a>
              </li>
              <li>
                <a onClick={(e) => { e.preventDefault(); nav('/offers') }} href="#" className="px-gutter-md py-3 min-h-[48px] flex items-center justify-between">
                  <span className="inline-flex items-center gap-gutter-sm"><span className="material-symbols-outlined text-[20px] text-light-primary" aria-hidden="true">local_offer</span><span>Offers &amp; coupons</span></span>
                  <span className="material-symbols-outlined text-[18px] text-light-on-surface-variant" aria-hidden="true">chevron_right</span>
                </a>
              </li>
              <li>
                <a onClick={(e) => { e.preventDefault(); nav('/tokens') }} href="#" className="px-gutter-md py-3 min-h-[48px] flex items-center justify-between">
                  <span className="inline-flex items-center gap-gutter-sm"><span className="material-symbols-outlined text-[20px] text-light-primary" aria-hidden="true">confirmation_number</span><span>Tokens / queue</span></span>
                  <span className="material-symbols-outlined text-[18px] text-light-on-surface-variant" aria-hidden="true">chevron_right</span>
                </a>
              </li>
            </ul>
          </section>
          {/* Business & Billing Group */}
          <section aria-label="Business settings" className="flex flex-col gap-gutter-xs">
            <h2 data-design-text-token="label-md" className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant px-1">Business &amp; Billing</h2>
            <ul className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant">
              <li>
                <a onClick={(e) => { e.preventDefault(); nav('/setup') }} href="#" className="px-gutter-md py-3 min-h-[48px] flex items-center justify-between">
                  <span className="inline-flex items-center gap-gutter-sm"><span className="material-symbols-outlined text-[20px] text-light-primary" aria-hidden="true">storefront</span><span>Shop &amp; branches</span></span>
                  <span className="material-symbols-outlined text-[18px] text-light-on-surface-variant" aria-hidden="true">chevron_right</span>
                </a>
              </li>
              <li>
                <a onClick={(e) => { e.preventDefault(); nav('/setup') }} href="#" className="px-gutter-md py-3 min-h-[48px] flex items-center justify-between">
                  <span className="inline-flex items-center gap-gutter-sm"><span className="material-symbols-outlined text-[20px] text-light-primary" aria-hidden="true">receipt</span><span>Bill prefix, footer &amp; logo</span></span>
                  <span className="material-symbols-outlined text-[18px] text-light-on-surface-variant" aria-hidden="true">chevron_right</span>
                </a>
              </li>
              <li>
                <a onClick={(e) => { e.preventDefault(); nav('/setup') }} href="#" className="px-gutter-md py-3 min-h-[48px] flex items-center justify-between">
                  <span className="inline-flex items-center gap-gutter-sm"><span className="material-symbols-outlined text-[20px] text-light-primary" aria-hidden="true">percent</span><span>GST &amp; taxes</span></span>
                  <span className="material-symbols-outlined text-[18px] text-light-on-surface-variant" aria-hidden="true">chevron_right</span>
                </a>
              </li>
              <li>
                <a href="#" onClick={e => e.preventDefault()} className="px-gutter-md py-3 min-h-[48px] flex items-center justify-between">
                  <span className="inline-flex items-center gap-gutter-sm"><span className="material-symbols-outlined text-[20px] text-light-primary" aria-hidden="true">print</span><span>Bluetooth thermal printer</span></span>
                  <span className="material-symbols-outlined text-[18px] text-light-on-surface-variant" aria-hidden="true">chevron_right</span>
                </a>
              </li>
            </ul>
          </section>
          {/* App, Team & Automation */}
          <section aria-label="App and team settings" className="flex flex-col gap-gutter-xs">
            <h2 data-design-text-token="label-md" className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant px-1">App, Team &amp; Automation</h2>
            <ul className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant">
              <li>
                <a href="#" onClick={e => e.preventDefault()} className="px-gutter-md py-3 min-h-[48px] flex items-center justify-between">
                  <span className="inline-flex items-center gap-gutter-sm"><span className="material-symbols-outlined text-[20px] text-light-primary" aria-hidden="true">translate</span><span>Language</span></span>
                  <span className="text-label-sm font-label text-light-on-surface-variant">English / हिंदी</span>
                </a>
              </li>
              <li>
                <a onClick={(e) => { e.preventDefault(); nav('/staff') }} href="#" className="px-gutter-md py-3 min-h-[48px] flex items-center justify-between">
                  <span className="inline-flex items-center gap-gutter-sm"><span className="material-symbols-outlined text-[20px] text-light-primary" aria-hidden="true">badge</span><span>Staff &amp; roles</span></span>
                  <span className="material-symbols-outlined text-[18px] text-light-on-surface-variant" aria-hidden="true">chevron_right</span>
                </a>
              </li>
              <li>
                <a onClick={(e) => { e.preventDefault(); nav('/automation') }} href="#" className="px-gutter-md py-3 min-h-[48px] flex items-center justify-between">
                  <span className="inline-flex items-center gap-gutter-sm"><span className="material-symbols-outlined text-[20px] text-light-primary" style={{fontVariationSettings: '"FILL" 1'}} aria-hidden="true">bolt</span><span>Automation centre</span></span>
                  <span className="material-symbols-outlined text-[18px] text-light-on-surface-variant" aria-hidden="true">chevron_right</span>
                </a>
              </li>
              <li>
                <a href="#" onClick={e => e.preventDefault()} className="px-gutter-md py-3 min-h-[48px] flex items-center justify-between">
                  <span className="inline-flex items-center gap-gutter-sm"><span className="material-symbols-outlined text-[20px] text-light-primary" aria-hidden="true">cloud_upload</span><span>Backup, sync &amp; data export</span></span>
                  <span className="material-symbols-outlined text-[18px] text-light-on-surface-variant" aria-hidden="true">chevron_right</span>
                </a>
              </li>
            </ul>
          </section>
          {/* Support & Isolated Logout */}
          <ul className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant">
            <li>
              <a href="#" onClick={e => e.preventDefault()} className="px-gutter-md py-3 min-h-[48px] flex items-center justify-between">
                <span className="inline-flex items-center gap-gutter-sm"><span className="material-symbols-outlined text-[20px] text-light-on-surface-variant" aria-hidden="true">support_agent</span><span>Help &amp; WhatsApp support</span></span>
                <span className="material-symbols-outlined text-[18px] text-light-on-surface-variant" aria-hidden="true">chevron_right</span>
              </a>
            </li>
            <li>
              <button onClick={(e) => { e.preventDefault(); flow.logout(); nav('/login') }} type="button" className="w-full px-gutter-md py-3 min-h-[48px] flex items-center gap-gutter-sm text-on-danger-container dark:text-danger-container">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">logout</span>
                <span className="font-label text-label-lg">Logout</span>
              </button>
            </li>
          </ul>
          <p data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant text-center">Business Manager v2.4.0</p>
        </main>
        {/* Bottom Navigation (5 Tabs, More Active) */}
        <nav aria-label="Primary navigation" className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[390px] sm:max-w-lg z-20 bg-light-surface dark:bg-dark-surface border-t border-light-outline-variant dark:border-dark-outline-variant px-2 py-1.5">
          <ul data-component-id="list-interactive" data-component-type="list" data-component-variant="interactive" className="grid grid-cols-5 items-center">
            <li>
              <a onClick={(e) => { e.preventDefault(); nav('/') }} href="#" className="flex flex-col items-center justify-center gap-0.5 min-h-[48px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <span className="material-symbols-outlined text-[22px]" aria-hidden="true">home</span>
                <span data-design-text-token="label-sm" className="font-label text-label-sm">Home</span>
              </a>
            </li>
            <li>
              <a onClick={(e) => { e.preventDefault(); nav('/billing') }} href="#" className="flex flex-col items-center justify-center gap-0.5 min-h-[48px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <span className="material-symbols-outlined text-[22px]" aria-hidden="true">receipt_long</span>
                <span data-design-text-token="label-sm" className="font-label text-label-sm">Billing</span>
              </a>
            </li>
            <li>
              <a onClick={(e) => { e.preventDefault(); nav('/stock') }} href="#" className="flex flex-col items-center justify-center gap-0.5 min-h-[48px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <span className="material-symbols-outlined text-[22px]" aria-hidden="true">inventory_2</span>
                <span data-design-text-token="label-sm" className="font-label text-label-sm">Stock</span>
              </a>
            </li>
            <li>
              <a onClick={(e) => { e.preventDefault(); nav('/customers') }} href="#" className="flex flex-col items-center justify-center gap-0.5 min-h-[48px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <span className="material-symbols-outlined text-[22px]" aria-hidden="true">group</span>
                <span data-design-text-token="label-sm" className="font-label text-label-sm">Customers</span>
              </a>
            </li>
            <li>
              <a onClick={(e) => { e.preventDefault(); nav('/more') }} href="#" aria-current="page" className="flex flex-col items-center justify-center gap-0.5 min-h-[48px] text-light-primary dark:text-dark-primary">
                <span className="material-symbols-outlined text-[22px]" style={{fontVariationSettings: '"FILL" 1'}} aria-hidden="true">menu</span>
                <span data-design-text-token="label-sm" className="font-label text-label-sm">More</span>
              </a>
            </li>
          </ul>
        </nav>
      </div>
    </div>
    
  )
}
