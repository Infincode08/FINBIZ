import { useNavigate } from 'react-router-dom'
// Stitch screen: T1
export default function Dashboard() {
  const nav = useNavigate()
  return (
    <div className="bg-light-background dark:bg-dark-background text-light-on-background dark:text-dark-on-background font-body antialiased">
      <div className="min-h-screen w-full max-w-[390px] mx-auto bg-light-background dark:bg-dark-background flex flex-col relative pb-36">
        {/* Top App Header */}
        <header className="sticky top-0 z-20 bg-light-background dark:bg-dark-background border-b border-light-outline-variant dark:border-dark-outline-variant px-page-margin py-3 flex items-center justify-between gap-gutter-sm">
          <div className="flex flex-col min-w-0">
            <button type="button" className="inline-flex items-center gap-1 text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary rounded-sm">
              <span className="material-symbols-outlined text-[18px] text-light-primary dark:text-dark-primary shrink-0" aria-hidden="true">storefront</span>
              <span data-design-text-token="title-md" className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface truncate">Sharma Garments</span>
              <span className="material-symbols-outlined text-[18px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0" aria-hidden="true">expand_more</span>
            </button>
            <p data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant" id="greeting-line">
              Good morning, Ramesh • 10 Dec 2026
            </p>
          </div>
          <div className="flex items-center gap-gutter-sm shrink-0">
            {/* EN / हि Language Toggle */}
            <button id="lang-toggle" type="button" aria-label="Switch language between English and Hindi" className="inline-flex items-center h-9 px-2.5 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface dark:text-dark-on-surface gap-1 transition-colors duration-state-change ease-state-change hover:bg-light-surface-container">
              <span id="lang-en" className="font-semibold text-light-primary dark:text-dark-primary">EN</span>
              <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">/</span>
              <span id="lang-hi" className="text-light-on-surface-variant dark:text-dark-on-surface-variant">हि</span>
            </button>
            {/* Notification Bell with Numeric Badge */}
            <div className="relative">
              {/* COMPONENT: button-icon */}
              <button onClick={(e) => { e.preventDefault(); nav('/automation') }} data-component-id="button-icon" data-component-type="button" data-component-variant="icon" type="button" aria-label="3 unread notifications" className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface transition-colors duration-state-change ease-state-change hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">notifications</span>
              </button>
              {/* COMPONENT: badge-numeric */}
              <span data-component-id="badge-numeric" data-component-type="badge" data-component-variant="numeric" aria-hidden="true" className="absolute -top-1 -right-1 inline-flex items-center justify-center min-w-5 h-5 px-1 rounded-full bg-danger text-on-danger font-label text-label-sm tabular-nums">
                <span data-design-text-token="label-sm">3</span>
              </span>
            </div>
          </div>
        </header>
        {/* Main Content */}
        <main className="flex-1 px-page-margin pt-gutter-md flex flex-col gap-gutter-lg">
          {/* Today Hero Card */}
          <section aria-label="Today's summary">
            <article data-component-id="card-hero" data-component-type="card" data-component-variant="elevated" className="rounded-lg bg-light-primary dark:bg-dark-primary-container text-light-on-primary dark:text-dark-on-primary-container p-gutter-md shadow-[0_8px_24px_rgba(67,56,202,0.18)] flex flex-col gap-gutter-md">
              <div className="flex items-start justify-between gap-gutter-sm">
                <div className="flex flex-col gap-0.5">
                  <span id="label-today" data-design-text-token="label-md" className="font-label text-label-md opacity-90">Today's Sales</span>
                  <h1 data-design-text-token="display-lg-mobile" className="font-display text-display-lg-mobile tabular-nums">₹24,850</h1>
                </div>
                {/* Compact Sparkline */}
                <div className="flex flex-col items-end gap-1 pt-1">
                  <svg width={88} height={32} viewBox="0 0 88 32" fill="none" aria-hidden="true">
                    <path d="M2 26L16 21L30 23L44 13L58 16L72 7L86 4" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" opacity="0.9" />
                    <circle cx={86} cy={4} r={3} fill="currentColor" />
                  </svg>
                  <span data-design-text-token="label-sm" className="font-label text-label-sm opacity-85">9 AM – Now</span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-gutter-sm pt-gutter-sm border-t border-light-on-primary/20 dark:border-dark-on-primary-container/20">
                <div className="flex items-center justify-between rounded-md bg-light-surface/15 px-gutter-sm py-2">
                  <span id="label-profit" data-design-text-token="label-md" className="font-label text-label-md opacity-90">Profit</span>
                  <span data-design-text-token="label-lg" className="font-label text-label-lg px-2 py-0.5 rounded-full bg-success-container text-on-success-container tabular-nums">₹6,120</span>
                </div>
                <div className="flex items-center justify-between rounded-md bg-light-surface/15 px-gutter-sm py-2">
                  <span id="label-bills" data-design-text-token="label-md" className="font-label text-label-md opacity-90">Bills</span>
                  <span data-design-text-token="title-md" className="font-title text-title-md tabular-nums">38</span>
                </div>
              </div>
            </article>
          </section>
          {/* Row of 3 Stat Cards */}
          <section aria-label="Cash, Udhaar, and Expenses" className="grid grid-cols-3 gap-gutter-sm items-stretch">
            {/* Cash in hand */}
            <article data-component-id="card-elevated" data-component-type="card" data-component-variant="elevated" className="h-full rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-3 shadow-[0_2px_8px_rgba(15,23,42,0.04)] flex flex-col justify-between gap-gutter-xs">
              <div className="flex items-center justify-between gap-1">
                <span data-design-text-token="label-sm" className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Cash in hand</span>
              </div>
              <p data-design-text-token="title-md" className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface tabular-nums">₹12,400</p>
            </article>
            {/* Udhaar due */}
            <article data-component-id="card-elevated" data-component-type="card" data-component-variant="elevated" className="h-full rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-3 shadow-[0_2px_8px_rgba(15,23,42,0.04)] flex flex-col justify-between gap-gutter-xs">
              <div className="flex items-center justify-between gap-1">
                <span data-design-text-token="label-sm" className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Udhaar due</span>
                <span className="w-2 h-2 rounded-full bg-warning shrink-0" aria-hidden="true" />
              </div>
              <p data-design-text-token="title-md" className="font-title text-title-md text-on-warning-container dark:text-warning-container tabular-nums">₹18,300</p>
            </article>
            {/* Expenses */}
            <article data-component-id="card-elevated" data-component-type="card" data-component-variant="elevated" className="h-full rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-3 shadow-[0_2px_8px_rgba(15,23,42,0.04)] flex flex-col justify-between gap-gutter-xs">
              <div className="flex items-center justify-between gap-1">
                <span data-design-text-token="label-sm" className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Expenses</span>
              </div>
              <p data-design-text-token="title-md" className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface tabular-nums">₹1,200</p>
            </article>
          </section>
          {/* Auto Insights */}
          <section aria-label="Auto insights" className="flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-gutter-sm">
                <h2 id="heading-insights" data-design-text-token="title-md" className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">Auto insights</h2>
                {/* COMPONENT: badge-auto */}
                <span data-component-id="badge-auto" data-component-type="badge" data-component-variant="status" role="status" className="inline-flex items-center gap-1 px-gutter-sm py-0.5 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label text-label-sm">
                  <span className="material-symbols-outlined text-[14px]" style={{fontVariationSettings: '"FILL" 1'}} aria-hidden="true">bolt</span>
                  <span data-design-text-token="label-sm">Auto</span>
                </span>
              </div>
            </div>
            <div className="flex flex-col gap-gutter-sm">
              {/* Alert 1: Amber */}
              <button onClick={(e) => { e.preventDefault(); nav('/stock') }} type="button" data-component-id="card-interactive-2" data-component-type="card" data-component-variant="interactive" className="w-full rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-3 shadow-[0_2px_8px_rgba(15,23,42,0.04)] flex items-center justify-between gap-gutter-sm text-left min-h-[56px] transition-colors duration-state-change ease-state-change hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high">
                <div className="flex items-center gap-gutter-sm min-w-0">
                  <div className="w-9 h-9 rounded-md bg-warning-container text-on-warning-container flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">inventory_2</span>
                  </div>
                  <span data-design-text-token="body-md" className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">5 items low on stock, reorder?</span>
                </div>
                <span className="material-symbols-outlined text-[18px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0" aria-hidden="true">chevron_right</span>
              </button>
              {/* Alert 2: Red */}
              <button onClick={(e) => { e.preventDefault(); nav('/reports') }} type="button" data-component-id="card-interactive-2" data-component-type="card" data-component-variant="interactive" className="w-full rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-3 shadow-[0_2px_8px_rgba(15,23,42,0.04)] flex items-center justify-between gap-gutter-sm text-left min-h-[56px] transition-colors duration-state-change ease-state-change hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high">
                <div className="flex items-center gap-gutter-sm min-w-0">
                  <div className="w-9 h-9 rounded-md bg-danger-container text-on-danger-container flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">trending_down</span>
                  </div>
                  <span data-design-text-token="body-md" className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">Sales down 12% vs last week</span>
                </div>
                <span className="material-symbols-outlined text-[18px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0" aria-hidden="true">chevron_right</span>
              </button>
              {/* Alert 3: Green */}
              <button onClick={(e) => { e.preventDefault(); nav('/offers') }} type="button" data-component-id="card-interactive-2" data-component-type="card" data-component-variant="interactive" className="w-full rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-3 shadow-[0_2px_8px_rgba(15,23,42,0.04)] flex items-center justify-between gap-gutter-sm text-left min-h-[56px] transition-colors duration-state-change ease-state-change hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high">
                <div className="flex items-center gap-gutter-sm min-w-0">
                  <div className="w-9 h-9 rounded-md bg-success-container text-on-success-container flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">celebration</span>
                  </div>
                  <span data-design-text-token="body-md" className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">Diwali offer earned ₹8,400 extra</span>
                </div>
                <span className="material-symbols-outlined text-[18px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0" aria-hidden="true">chevron_right</span>
              </button>
            </div>
          </section>
          {/* Quick Actions Grid */}
          <section aria-label="Quick actions" className="flex flex-col gap-gutter-sm">
            <h2 id="heading-actions" data-design-text-token="title-md" className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">Quick actions</h2>
            <div className="grid grid-cols-3 gap-gutter-sm items-stretch">
              <a onClick={(e) => { e.preventDefault(); nav('/billing') }} href="#" data-component-id="card-interactive" data-component-type="card" data-component-variant="interactive" className="h-full rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-3 shadow-[0_2px_8px_rgba(15,23,42,0.04)] flex flex-col items-center justify-center gap-gutter-xs min-h-[84px] transition-colors duration-state-change ease-state-change hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high">
                <div className="w-10 h-10 rounded-md bg-light-primary-container dark:bg-dark-primary-container text-light-primary dark:text-dark-primary flex items-center justify-center">
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">receipt_long</span>
                </div>
                <span data-design-text-token="label-md" className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface text-center">New Bill</span>
              </a>
              <a onClick={(e) => { e.preventDefault(); nav('/stock/new') }} href="#" data-component-id="card-interactive" data-component-type="card" data-component-variant="interactive" className="h-full rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-3 shadow-[0_2px_8px_rgba(15,23,42,0.04)] flex flex-col items-center justify-center gap-gutter-xs min-h-[84px] transition-colors duration-state-change ease-state-change hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high">
                <div className="w-10 h-10 rounded-md bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface flex items-center justify-center">
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">add_box</span>
                </div>
                <span data-design-text-token="label-md" className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface text-center">Add Stock</span>
              </a>
              <a onClick={(e) => { e.preventDefault(); nav('/expenses') }} href="#" data-component-id="card-interactive" data-component-type="card" data-component-variant="interactive" className="h-full rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-3 shadow-[0_2px_8px_rgba(15,23,42,0.04)] flex flex-col items-center justify-center gap-gutter-xs min-h-[84px] transition-colors duration-state-change ease-state-change hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high">
                <div className="w-10 h-10 rounded-md bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface flex items-center justify-center">
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">payments</span>
                </div>
                <span data-design-text-token="label-md" className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface text-center">Add Expense</span>
              </a>
              <a onClick={(e) => { e.preventDefault(); nav('/tokens') }} href="#" data-component-id="card-interactive" data-component-type="card" data-component-variant="interactive" className="h-full rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-3 shadow-[0_2px_8px_rgba(15,23,42,0.04)] flex flex-col items-center justify-center gap-gutter-xs min-h-[84px] transition-colors duration-state-change ease-state-change hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high">
                <div className="w-10 h-10 rounded-md bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface flex items-center justify-center">
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">confirmation_number</span>
                </div>
                <span data-design-text-token="label-md" className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface text-center">Issue Token</span>
              </a>
              <a onClick={(e) => { e.preventDefault(); nav('/offers') }} href="#" data-component-id="card-interactive" data-component-type="card" data-component-variant="interactive" className="h-full rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-3 shadow-[0_2px_8px_rgba(15,23,42,0.04)] flex flex-col items-center justify-center gap-gutter-xs min-h-[84px] transition-colors duration-state-change ease-state-change hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high">
                <div className="w-10 h-10 rounded-md bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface flex items-center justify-center">
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">local_offer</span>
                </div>
                <span data-design-text-token="label-md" className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface text-center">Send Offer</span>
              </a>
              <a onClick={(e) => { e.preventDefault(); nav('/reports') }} href="#" data-component-id="card-interactive" data-component-type="card" data-component-variant="interactive" className="h-full rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-3 shadow-[0_2px_8px_rgba(15,23,42,0.04)] flex flex-col items-center justify-center gap-gutter-xs min-h-[84px] transition-colors duration-state-change ease-state-change hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high">
                <div className="w-10 h-10 rounded-md bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface flex items-center justify-center">
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">bar_chart</span>
                </div>
                <span data-design-text-token="label-md" className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface text-center">Reports</span>
              </a>
            </div>
          </section>
          {/* Recent Bills */}
          <section aria-label="Recent bills" className="flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between">
              <h2 id="heading-recent" data-design-text-token="title-md" className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">Recent bills</h2>
              <a onClick={(e) => { e.preventDefault(); nav('/bills') }} href="#" data-design-text-token="label-md" className="font-label text-label-md text-light-primary dark:text-dark-primary hover:underline">View all</a>
            </div>
            {/* COMPONENT: list-two-line */}
            <ul data-component-id="list-two-line" data-component-type="list" data-component-variant="two-line" className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant shadow-[0_2px_8px_rgba(15,23,42,0.04)]">
              <li role="button" onClick={(e) => { e.preventDefault(); nav('/bills/1') }} className="px-gutter-md py-3 min-h-[60px] flex items-center justify-between gap-gutter-sm">
                <div className="flex flex-col">
                  <span data-design-text-token="title-md" className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">Anjali Verma</span>
                  <span data-design-text-token="mono-sm" className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">SG/26-27/0412 • 11:20 AM</span>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <span data-design-text-token="title-md" className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface tabular-nums">₹2,450</span>
                  <span data-design-text-token="label-sm" className="font-label text-label-sm px-gutter-sm py-0.5 rounded-full bg-success-container text-on-success-container">UPI</span>
                </div>
              </li>
              <li role="button" onClick={(e) => { e.preventDefault(); nav('/bills/1') }} className="px-gutter-md py-3 min-h-[60px] flex items-center justify-between gap-gutter-sm">
                <div className="flex flex-col">
                  <span data-design-text-token="title-md" className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">Mohit Sharma</span>
                  <span data-design-text-token="mono-sm" className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">SG/26-27/0411 • 10:45 AM</span>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <span data-design-text-token="title-md" className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface tabular-nums">₹1,890</span>
                  <span data-design-text-token="label-sm" className="font-label text-label-sm px-gutter-sm py-0.5 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container">Cash</span>
                </div>
              </li>
              <li role="button" onClick={(e) => { e.preventDefault(); nav('/bills/1') }} className="px-gutter-md py-3 min-h-[60px] flex items-center justify-between gap-gutter-sm">
                <div className="flex flex-col">
                  <span data-design-text-token="title-md" className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">Rakesh Jain</span>
                  <span data-design-text-token="mono-sm" className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">SG/26-27/0410 • 09:50 AM</span>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <span data-design-text-token="title-md" className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface tabular-nums">₹3,200</span>
                  <span data-design-text-token="label-sm" className="font-label text-label-sm px-gutter-sm py-0.5 rounded-full bg-warning-container text-on-warning-container">Udhaar</span>
                </div>
              </li>
            </ul>
          </section>
        </main>
        {/* Floating + New Bill CTA */}
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 w-full max-w-[390px] px-page-margin flex justify-end pointer-events-none z-30">
          {/* COMPONENT: button-with-icon */}
          <button onClick={(e) => { e.preventDefault(); nav('/billing') }} data-component-id="button-with-icon" data-component-type="button" data-component-variant="with-icon" type="button" className="pointer-events-auto inline-flex items-center justify-center gap-gutter-sm min-h-[48px] px-gutter-lg rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg shadow-[0_8px_20px_rgba(67,56,202,0.32)] transition-transform duration-state-change ease-state-change hover:opacity-95 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2">
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">add</span>
            <span id="fab-label" data-design-text-token="label-lg">New Bill</span>
          </button>
        </div>
        {/* Bottom Navigation (5 Tabs) */}
        <nav aria-label="Primary navigation" className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[390px] z-20 bg-light-surface dark:bg-dark-surface border-t border-light-outline-variant dark:border-dark-outline-variant px-2 py-1.5">
          <ul data-component-id="list-interactive" data-component-type="list" data-component-variant="interactive" className="grid grid-cols-5 items-center">
            <li>
              <a onClick={(e) => { e.preventDefault(); nav('/') }} href="#" aria-current="page" className="flex flex-col items-center justify-center gap-0.5 min-h-[48px] text-light-primary dark:text-dark-primary">
                <span className="material-symbols-outlined text-[22px]" style={{fontVariationSettings: '"FILL" 1'}} aria-hidden="true">home</span>
                <span data-design-text-token="label-sm" className="font-label text-label-sm">Home</span>
              </a>
            </li>
            <li>
              <a onClick={(e) => { e.preventDefault(); nav('/billing') }} href="#" className="flex flex-col items-center justify-center gap-0.5 min-h-[48px] text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface">
                <span className="material-symbols-outlined text-[22px]" aria-hidden="true">receipt_long</span>
                <span data-design-text-token="label-sm" className="font-label text-label-sm">Billing</span>
              </a>
            </li>
            <li>
              <a onClick={(e) => { e.preventDefault(); nav('/stock') }} href="#" className="flex flex-col items-center justify-center gap-0.5 min-h-[48px] text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface">
                <span className="material-symbols-outlined text-[22px]" aria-hidden="true">inventory_2</span>
                <span data-design-text-token="label-sm" className="font-label text-label-sm">Stock</span>
              </a>
            </li>
            <li>
              <a onClick={(e) => { e.preventDefault(); nav('/customers') }} href="#" className="flex flex-col items-center justify-center gap-0.5 min-h-[48px] text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface">
                <span className="material-symbols-outlined text-[22px]" aria-hidden="true">group</span>
                <span data-design-text-token="label-sm" className="font-label text-label-sm">Customers</span>
              </a>
            </li>
            <li>
              <a onClick={(e) => { e.preventDefault(); nav('/more') }} href="#" className="flex flex-col items-center justify-center gap-0.5 min-h-[48px] text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface">
                <span className="material-symbols-outlined text-[22px]" aria-hidden="true">menu</span>
                <span data-design-text-token="label-sm" className="font-label text-label-sm">More</span>
              </a>
            </li>
          </ul>
        </nav>
      </div>
    </div>
    
  )
}
