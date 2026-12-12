import { useNavigate } from 'react-router-dom'
// Stitch screen: T04 Bills history
export default function BillsHistory() {
  const nav = useNavigate()
  return (
    <div className="bg-light-background dark:bg-dark-background text-light-on-background dark:text-dark-on-background font-body antialiased">
      <div className="min-h-screen w-full max-w-[390px] sm:max-w-lg mx-auto bg-light-background dark:bg-dark-background flex flex-col pb-8">
        {/* Top Header */}
        <header className="sticky top-0 z-20 bg-light-background dark:bg-dark-background border-b border-light-outline-variant dark:border-dark-outline-variant px-page-margin pt-3 pb-3 flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-gutter-sm">
              <a onClick={(e) => { e.preventDefault(); nav(-1) }} href="#" aria-label="Back to Home" className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">arrow_back</span>
              </a>
              <h1 data-design-text-token="title-lg" className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">Bills history</h1>
            </div>
            <button type="button" className="inline-flex items-center gap-1 h-9 px-3 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-sm">
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">calendar_today</span>
              <span>10 Dec 2026</span>
            </button>
          </div>
          {/* Search Bar */}
          <div className="flex items-center gap-gutter-xs rounded-md bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant px-3 min-h-[48px]">
            <span className="material-symbols-outlined text-[20px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0" aria-hidden="true">search</span>
            <input id="bill-search" type="search" placeholder="Search bill no, customer, mobile..." aria-label="Search bill number, customer name, or mobile" className="flex-1 bg-transparent border-0 p-0 text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant focus:ring-0" />
          </div>
          {/* Filter Chips */}
          <div className="flex items-center gap-gutter-xs overflow-x-auto pb-0.5" role="tablist" aria-label="Filter bills">
            <button type="button" data-filter="all" role="tab" aria-selected="true" className="filter-chip shrink-0 h-9 px-3.5 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md">Today</button>
            <button type="button" data-filter="week" role="tab" aria-selected="false" className="filter-chip shrink-0 h-9 px-3.5 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-md">This week</button>
            <button type="button" data-filter="udhaar" role="tab" aria-selected="false" className="filter-chip shrink-0 h-9 px-3.5 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-md">Udhaar</button>
            <button type="button" data-filter="cancelled" role="tab" aria-selected="false" className="filter-chip shrink-0 h-9 px-3.5 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-md">Cancelled</button>
            <button type="button" data-filter="returned" role="tab" aria-selected="false" className="filter-chip shrink-0 h-9 px-3.5 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-md">Returns</button>
          </div>
        </header>
        <main className="flex-1 px-page-margin pt-gutter-md flex flex-col gap-gutter-md">
          {/* Summary Strip */}
          <div className="rounded-lg bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container px-gutter-md py-3 flex items-center justify-between">
            <span data-design-text-token="label-lg" className="font-label text-label-lg tabular-nums">38 bills</span>
            <span data-design-text-token="title-md" className="font-title text-title-md tabular-nums">₹24,850</span>
          </div>
          {/* Date Group: Today */}
          <section aria-label="Bills for 10 Dec 2026" className="flex flex-col gap-gutter-sm">
            <h2 data-design-text-token="label-md" className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">10 Dec 2026</h2>
            <ul id="bills-list" className="flex flex-col gap-gutter-sm">
              {/* Paid UPI */}
              <li role="button" onClick={(e) => { e.preventDefault(); nav('/bills/1') }} data-status="paid" className="bill-row rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md shadow-[0_2px_8px_rgba(15,23,42,0.04)] flex flex-col gap-gutter-sm">
                <div className="flex items-start justify-between gap-gutter-sm">
                  <div className="flex flex-col gap-0.5">
                    <span data-design-text-token="title-md" className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">Anjali Verma</span>
                    <span data-design-text-token="mono-sm" className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">SG/26-27/0412 • 11:20 AM • 3 items</span>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <span data-design-text-token="title-md" className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface tabular-nums">₹4,730</span>
                    <div className="flex items-center gap-1">
                      <span data-design-text-token="label-sm" className="font-label text-label-sm px-2 py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface">UPI</span>
                      <span data-design-text-token="label-sm" className="font-label text-label-sm px-2 py-0.5 rounded-full bg-success-container text-on-success-container">Paid</span>
                    </div>
                  </div>
                </div>
                <div className="pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-gutter-xs">
                  <button type="button" className="inline-flex items-center gap-1 text-label-sm font-label text-light-primary dark:text-dark-primary">
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">send</span>
                    <span>Resend</span>
                  </button>
                  <button type="button" className="inline-flex items-center gap-1 text-label-sm font-label text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">swap_horiz</span>
                    <span>Return / Exchange</span>
                  </button>
                  <button type="button" className="inline-flex items-center gap-1 text-label-sm font-label text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">history</span>
                    <span>Edit history</span>
                  </button>
                </div>
              </li>
              {/* Udhaar */}
              <li role="button" onClick={(e) => { e.preventDefault(); nav('/bills/1') }} data-status="udhaar" className="bill-row rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md shadow-[0_2px_8px_rgba(15,23,42,0.04)] flex flex-col gap-gutter-sm">
                <div className="flex items-start justify-between gap-gutter-sm">
                  <div className="flex flex-col gap-0.5">
                    <span data-design-text-token="title-md" className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">Rakesh Jain</span>
                    <span data-design-text-token="mono-sm" className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">SG/26-27/0410 • 09:50 AM • 2 items</span>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <span data-design-text-token="title-md" className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface tabular-nums">₹3,200</span>
                    <span data-design-text-token="label-sm" className="font-label text-label-sm px-2 py-0.5 rounded-full bg-warning-container text-on-warning-container">Udhaar</span>
                  </div>
                </div>
                <div className="pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-gutter-xs">
                  <button type="button" className="inline-flex items-center gap-1 text-label-sm font-label text-light-primary dark:text-dark-primary">
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">send</span>
                    <span>Resend</span>
                  </button>
                  <button onClick={(e) => { e.preventDefault(); nav('/customers/1') }} type="button" className="inline-flex items-center gap-1 text-label-sm font-label text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">payments</span>
                    <span>Record payment</span>
                  </button>
                  <button type="button" className="inline-flex items-center gap-1 text-label-sm font-label text-on-danger-container dark:text-danger-container">
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">cancel</span>
                    <span>Cancel</span>
                  </button>
                </div>
              </li>
              {/* Returned */}
              <li role="button" onClick={(e) => { e.preventDefault(); nav('/bills/1') }} data-status="returned" className="bill-row rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md shadow-[0_2px_8px_rgba(15,23,42,0.04)] flex items-start justify-between gap-gutter-sm">
                <div className="flex flex-col gap-0.5">
                  <span data-design-text-token="title-md" className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">Suman Rathore</span>
                  <span data-design-text-token="mono-sm" className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">SG/26-27/0409 • 09:20 AM • 1 item</span>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <span data-design-text-token="title-md" className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface tabular-nums">₹1,150</span>
                  <span data-design-text-token="label-sm" className="font-label text-label-sm px-2 py-0.5 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container">Returned</span>
                </div>
              </li>
              {/* Cancelled with Strikethrough */}
              <li role="button" onClick={(e) => { e.preventDefault(); nav('/bills/1') }} data-status="cancelled" className="bill-row rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md opacity-80 flex items-start justify-between gap-gutter-sm">
                <div className="flex flex-col gap-0.5">
                  <span data-design-text-token="title-md" className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface line-through">Walk-in Customer</span>
                  <span data-design-text-token="mono-sm" className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">SG/26-27/0408 • 09:05 AM • 1 item</span>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <span data-design-text-token="title-md" className="font-title text-title-md text-light-on-surface-variant dark:text-dark-on-surface-variant line-through tabular-nums">₹850</span>
                  <span data-design-text-token="label-sm" className="font-label text-label-sm px-2 py-0.5 rounded-full bg-danger-container text-on-danger-container">Cancelled</span>
                </div>
              </li>
            </ul>
            {/* Empty State (hidden unless filter has 0 matches) */}
            <div id="empty-state" className="hidden rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg text-center flex-col items-center gap-gutter-sm">
              <span className="material-symbols-outlined text-[32px] text-light-on-surface-variant" aria-hidden="true">receipt_long</span>
              <p data-design-text-token="title-md" className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">No matching bills</p>
              <p data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Try clearing your search or switching the date filter.</p>
            </div>
          </section>
        </main>
      </div>
    </div>
    
  )
}
