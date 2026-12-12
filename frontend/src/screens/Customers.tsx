import { useNavigate } from 'react-router-dom'
// Stitch screen: T07 Customers & Udhaar (khata)
export default function Customers() {
  const nav = useNavigate()
  return (
    <div className="bg-light-background dark:bg-dark-background text-light-on-background dark:text-dark-on-background font-body antialiased">
      <div className="min-h-screen w-full max-w-[390px] sm:max-w-lg mx-auto bg-light-background dark:bg-dark-background flex flex-col relative pb-24">
        {/* Top Header */}
        <header className="sticky top-0 z-20 bg-light-background dark:bg-dark-background border-b border-light-outline-variant dark:border-dark-outline-variant px-page-margin pt-3 pb-3 flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between gap-gutter-sm">
            <h1 data-design-text-token="headline-md" className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">Customers &amp; Khata</h1>
            <button type="button" className="inline-flex items-center gap-1 h-9 px-3 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm">
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">person_add</span>
              <span>Add</span>
            </button>
          </div>
          {/* Search */}
          <div className="flex items-center gap-gutter-xs rounded-md bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant px-3 min-h-[48px]">
            <span className="material-symbols-outlined text-[20px] text-light-on-surface-variant shrink-0" aria-hidden="true">search</span>
            <input type="search" placeholder="Search customer name or mobile..." aria-label="Search customer name or mobile" className="flex-1 bg-transparent border-0 p-0 text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant focus:ring-0" />
          </div>
          {/* Segment Chips with Auto badge */}
          <div className="flex items-center gap-gutter-xs overflow-x-auto pb-0.5" role="tablist" aria-label="Customer segments">
            <button type="button" role="tab" aria-selected="true" className="shrink-0 h-9 px-3.5 rounded-full bg-light-primary text-light-on-primary font-label text-label-md">All</button>
            <button type="button" role="tab" aria-selected="false" className="shrink-0 h-9 px-3.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-md">Udhaar due</button>
            <button type="button" role="tab" aria-selected="false" className="shrink-0 h-9 px-3.5 rounded-full bg-light-surface border border-light-outline-variant text-light-on-surface font-label text-label-md inline-flex items-center gap-1">
              <span className="material-symbols-outlined text-[14px] text-light-primary" style={{fontVariationSettings: '"FILL" 1'}} aria-hidden="true">bolt</span>
              <span>VIP</span>
            </button>
            <button type="button" role="tab" aria-selected="false" className="shrink-0 h-9 px-3.5 rounded-full bg-light-surface border border-light-outline-variant text-light-on-surface font-label text-label-md">Regular</button>
            <button type="button" role="tab" aria-selected="false" className="shrink-0 h-9 px-3.5 rounded-full bg-light-surface border border-light-outline-variant text-light-on-surface font-label text-label-md">60d inactive</button>
          </div>
        </header>
        <main className="flex-1 px-page-margin pt-gutter-md flex flex-col gap-gutter-md">
          {/* Top Summary Cards */}
          <section aria-label="Customer and Udhaar totals" className="grid grid-cols-2 gap-gutter-sm items-stretch">
            <article className="rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md shadow-[0_2px_8px_rgba(15,23,42,0.04)] flex flex-col gap-0.5">
              <span data-design-text-token="label-sm" className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Total customers</span>
              <span data-design-text-token="headline-md" className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface tabular-nums">1,240</span>
            </article>
            <article className="rounded-lg bg-warning-container text-on-warning-container p-gutter-md shadow-[0_2px_8px_rgba(15,23,42,0.04)] flex flex-col gap-0.5">
              <span data-design-text-token="label-sm" className="font-label text-label-sm">Udhaar to collect</span>
              <span data-design-text-token="headline-md" className="font-headline text-headline-md tabular-nums">₹18,300</span>
            </article>
          </section>
          {/* Auto Reminder Card */}
          <article className="rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md shadow-[0_2px_8px_rgba(15,23,42,0.04)] flex items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-gutter-sm min-w-0">
              <div className="w-10 h-10 rounded-md bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[20px]" style={{fontVariationSettings: '"FILL" 1'}} aria-hidden="true">bolt</span>
              </div>
              <div className="flex flex-col min-w-0">
                <span data-design-text-token="label-lg" className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Auto WhatsApp reminders</span>
                <span data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Every Monday 10:00 AM</span>
              </div>
            </div>
            <span data-design-text-token="label-sm" className="font-label text-label-sm px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container shrink-0">ON</span>
          </article>
          {/* Customer Rows */}
          <section aria-label="Customer directory" className="flex flex-col gap-gutter-sm">
            <ul className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant shadow-[0_2px_8px_rgba(15,23,42,0.04)]">
              <li role="button" onClick={(e) => { e.preventDefault(); nav('/customers/1') }} className="p-gutter-md flex items-center justify-between gap-gutter-sm">
                <div className="flex items-center gap-gutter-sm min-w-0">
                  <div className="w-11 h-11 rounded-full bg-warning-container text-on-warning-container flex items-center justify-center font-title text-title-md shrink-0">RJ</div>
                  <div className="flex flex-col min-w-0">
                    <span data-design-text-token="title-md" className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface truncate">Rakesh Jain</span>
                    <span data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">98290 11234 • Spent ₹24,500 • Today</span>
                  </div>
                </div>
                <div className="flex flex-col items-end gap-0.5 shrink-0">
                  <span data-design-text-token="title-md" className="font-title text-title-md text-on-warning-container dark:text-warning-container tabular-nums">₹3,200</span>
                  <span data-design-text-token="label-sm" className="font-label text-label-sm text-light-on-surface-variant">Udhaar due</span>
                </div>
              </li>
              <li role="button" onClick={(e) => { e.preventDefault(); nav('/customers/1') }} className="p-gutter-md flex items-center justify-between gap-gutter-sm">
                <div className="flex items-center gap-gutter-sm min-w-0">
                  <div className="w-11 h-11 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container flex items-center justify-center font-title text-title-md shrink-0">AV</div>
                  <div className="flex flex-col min-w-0">
                    <span data-design-text-token="title-md" className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface truncate">Anjali Verma</span>
                    <span data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">98290 45120 • Spent ₹38,400 • Today</span>
                  </div>
                </div>
                <span data-design-text-token="label-sm" className="font-label text-label-sm px-2 py-0.5 rounded-full bg-success-container text-on-success-container shrink-0">VIP • Clear</span>
              </li>
              <li role="button" onClick={(e) => { e.preventDefault(); nav('/customers/1') }} className="p-gutter-md flex items-center justify-between gap-gutter-sm">
                <div className="flex items-center gap-gutter-sm min-w-0">
                  <div className="w-11 h-11 rounded-full bg-warning-container text-on-warning-container flex items-center justify-center font-title text-title-md shrink-0">MK</div>
                  <div className="flex flex-col min-w-0">
                    <span data-design-text-token="title-md" className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface truncate">Mahesh Khandelwal</span>
                    <span data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">94140 77812 • Spent ₹19,200 • 4 days ago</span>
                  </div>
                </div>
                <div className="flex flex-col items-end gap-0.5 shrink-0">
                  <span data-design-text-token="title-md" className="font-title text-title-md text-on-warning-container dark:text-warning-container tabular-nums">₹5,400</span>
                  <span data-design-text-token="label-sm" className="font-label text-label-sm text-light-on-surface-variant">Udhaar due</span>
                </div>
              </li>
            </ul>
          </section>
        </main>
        {/* Bottom Navigation (5 Tabs, Customers Active) */}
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
              <a onClick={(e) => { e.preventDefault(); nav('/customers') }} href="#" aria-current="page" className="flex flex-col items-center justify-center gap-0.5 min-h-[48px] text-light-primary dark:text-dark-primary">
                <span className="material-symbols-outlined text-[22px]" style={{fontVariationSettings: '"FILL" 1'}} aria-hidden="true">group</span>
                <span data-design-text-token="label-sm" className="font-label text-label-sm">Customers</span>
              </a>
            </li>
            <li>
              <a onClick={(e) => { e.preventDefault(); nav('/more') }} href="#" className="flex flex-col items-center justify-center gap-0.5 min-h-[48px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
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
