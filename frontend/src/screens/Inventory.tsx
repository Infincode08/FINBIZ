import { useNavigate } from 'react-router-dom'
// Stitch screen: T05 Inventory (stock list)
export default function Inventory() {
  const nav = useNavigate()
  return (
    <div className="bg-light-background dark:bg-dark-background text-light-on-background dark:text-dark-on-background font-body antialiased">
      <div className="min-h-screen w-full max-w-[390px] sm:max-w-lg mx-auto bg-light-background dark:bg-dark-background flex flex-col relative pb-36">
        {/* Top Header */}
        <header className="sticky top-0 z-20 bg-light-background dark:bg-dark-background border-b border-light-outline-variant dark:border-dark-outline-variant px-page-margin pt-3 pb-3 flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between gap-gutter-sm">
            <h1 data-design-text-token="headline-md" className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">Inventory</h1>
            <div className="flex items-center gap-gutter-xs">
              <button onClick={(e) => { e.preventDefault(); nav('/stock/import') }} type="button" className="h-9 px-3 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-sm">Import CSV</button>
              <button type="button" className="h-9 px-3 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-sm">Stock count</button>
            </div>
          </div>
          {/* Search + Barcode + Sort */}
          <div className="flex items-center gap-gutter-xs">
            <div className="flex-1 flex items-center gap-gutter-xs rounded-md bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant px-3 min-h-[48px]">
              <span className="material-symbols-outlined text-[20px] text-light-on-surface-variant shrink-0" aria-hidden="true">search</span>
              <input type="search" placeholder="Search item or barcode..." aria-label="Search inventory item or barcode" className="flex-1 bg-transparent border-0 p-0 text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant focus:ring-0" />
              <button type="button" aria-label="Scan barcode" className="inline-flex items-center justify-center w-9 h-9 rounded-full text-light-primary dark:text-dark-primary">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">qr_code_scanner</span>
              </button>
            </div>
            <button type="button" aria-label="Sort items" className="inline-flex items-center justify-center w-12 h-12 rounded-md bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">swap_vert</span>
            </button>
          </div>
          {/* Filter Chips */}
          <div className="flex items-center gap-gutter-xs overflow-x-auto pb-0.5" role="tablist" aria-label="Stock filters">
            <button type="button" role="tab" aria-selected="true" className="shrink-0 h-9 px-3.5 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md">All (312)</button>
            <button type="button" role="tab" aria-selected="false" className="shrink-0 h-9 px-3.5 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-md">Low stock (9)</button>
            <button type="button" role="tab" aria-selected="false" className="shrink-0 h-9 px-3.5 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-md">Out of stock</button>
            <button type="button" role="tab" aria-selected="false" className="shrink-0 h-9 px-3.5 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-md">Dead stock (14)</button>
          </div>
        </header>
        <main className="flex-1 px-page-margin pt-gutter-md flex flex-col gap-gutter-md">
          {/* Header Stats Grid */}
          <section aria-label="Stock summary" className="grid grid-cols-2 gap-gutter-sm items-stretch">
            <article className="rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-3 shadow-[0_2px_8px_rgba(15,23,42,0.04)] flex flex-col gap-0.5">
              <span data-design-text-token="label-sm" className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Stock value</span>
              <span data-design-text-token="title-lg" className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface tabular-nums">₹4,82,000</span>
              <span data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">312 active items</span>
            </article>
            <article className="rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-3 shadow-[0_2px_8px_rgba(15,23,42,0.04)] flex flex-col justify-between gap-1">
              <div className="flex items-center justify-between">
                <span data-design-text-token="label-sm" className="font-label text-label-sm text-on-warning-container dark:text-warning-container">Low stock</span>
                <span data-design-text-token="label-lg" className="font-label text-label-lg px-2 py-0.5 rounded-full bg-warning-container text-on-warning-container tabular-nums">9</span>
              </div>
              <div className="flex items-center justify-between">
                <span data-design-text-token="label-sm" className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Dead stock</span>
                <span data-design-text-token="label-lg" className="font-label text-label-lg px-2 py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">14</span>
              </div>
            </article>
          </section>
          {/* Auto Reorder Suggestions Banner */}
          <article className="rounded-lg bg-warning-container text-on-warning-container p-gutter-md flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-xs">
                <span className="material-symbols-outlined text-[18px]" style={{fontVariationSettings: '"FILL" 1'}} aria-hidden="true">bolt</span>
                <span data-design-text-token="label-md" className="font-label text-label-md">Auto reorder suggestions</span>
              </div>
              <span data-design-text-token="label-sm" className="font-label text-label-sm px-2 py-0.5 rounded-full bg-light-surface/70 text-on-warning-container">Auto</span>
            </div>
            <p data-design-text-token="body-md" className="font-body text-body-md">9 items will run out in 5 days. Create purchase order now?</p>
            <div className="flex justify-end">
              <button onClick={(e) => { e.preventDefault(); nav('/purchases') }} type="button" className="inline-flex items-center justify-center min-h-[40px] px-gutter-md rounded-md bg-light-surface text-light-on-surface font-label text-label-md shadow-sm">Create purchase order</button>
            </div>
          </article>
          {/* Stock Item Rows */}
          <section aria-label="Stock items" className="flex flex-col gap-gutter-sm">
            {/* Row 1: Healthy stock */}
            <article role="button" onClick={(e) => { e.preventDefault(); nav('/stock/1') }} className="rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-3 shadow-[0_2px_8px_rgba(15,23,42,0.04)] flex items-center gap-gutter-sm">
              <div className="w-12 h-12 rounded-md bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container flex items-center justify-center font-title text-title-md shrink-0">LK</div>
              <div className="flex-1 min-w-0 flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                  <h2 data-design-text-token="title-md" className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface truncate">Linen Kurta</h2>
                  <span data-design-text-token="label-sm" className="font-label text-label-sm px-2 py-0.5 rounded-full bg-success-container text-on-success-container shrink-0 tabular-nums">32% margin</span>
                </div>
                <div className="flex items-center justify-between text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <span>5 variants • Cost ₹980 • Sell ₹1,450</span>
                </div>
                <div className="flex items-center gap-2 pt-0.5">
                  <div className="flex-1 h-1.5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high overflow-hidden">
                    <div className="h-full w-3/4 rounded-full bg-success" />
                  </div>
                  <span data-design-text-token="label-sm" className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">24 in stock</span>
                </div>
              </div>
            </article>
            {/* Row 2: Low stock (Amber) */}
            <article role="button" onClick={(e) => { e.preventDefault(); nav('/stock/1') }} className="rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-3 shadow-[0_2px_8px_rgba(15,23,42,0.04)] flex items-center gap-gutter-sm">
              <div className="w-12 h-12 rounded-md bg-warning-container text-on-warning-container flex items-center justify-center font-title text-title-md shrink-0">CS</div>
              <div className="flex-1 min-w-0 flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                  <h2 data-design-text-token="title-md" className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface truncate">Cotton Shirt</h2>
                  <span data-design-text-token="label-sm" className="font-label text-label-sm px-2 py-0.5 rounded-full bg-success-container text-on-success-container shrink-0 tabular-nums">28% margin</span>
                </div>
                <div className="flex items-center justify-between text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <span>4 variants • Cost ₹680 • Sell ₹950</span>
                </div>
                <div className="flex items-center gap-2 pt-0.5">
                  <div className="flex-1 h-1.5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high overflow-hidden">
                    <div className="h-full w-1/5 rounded-full bg-warning" />
                  </div>
                  <span data-design-text-token="label-sm" className="font-label text-label-sm text-on-warning-container dark:text-warning-container tabular-nums">3 left (Low)</span>
                </div>
              </div>
            </article>
            {/* Row 3: Out of stock (Red) */}
            <article role="button" onClick={(e) => { e.preventDefault(); nav('/stock/1') }} className="rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-3 shadow-[0_2px_8px_rgba(15,23,42,0.04)] flex items-center gap-gutter-sm">
              <div className="w-12 h-12 rounded-md bg-danger-container text-on-danger-container flex items-center justify-center font-title text-title-md shrink-0">KJ</div>
              <div className="flex-1 min-w-0 flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                  <h2 data-design-text-token="title-md" className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface truncate">Kids Festive Set</h2>
                  <span data-design-text-token="label-sm" className="font-label text-label-sm px-2 py-0.5 rounded-full bg-danger-container text-on-danger-container shrink-0">Out of stock</span>
                </div>
                <div className="flex items-center justify-between text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <span>3 variants • Cost ₹720 • Sell ₹1,100</span>
                </div>
                <div className="flex items-center gap-2 pt-0.5">
                  <div className="flex-1 h-1.5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high overflow-hidden" />
                  <span data-design-text-token="label-sm" className="font-label text-label-sm text-on-danger-container dark:text-danger-container tabular-nums">0 in stock</span>
                </div>
              </div>
            </article>
          </section>
        </main>
        {/* Floating + Add item CTA */}
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 w-full max-w-[390px] sm:max-w-lg px-page-margin flex justify-end pointer-events-none z-30">
          <button onClick={(e) => { e.preventDefault(); nav('/stock/new') }} data-component-id="button-with-icon" data-component-type="button" data-component-variant="with-icon" type="button" className="pointer-events-auto inline-flex items-center justify-center gap-gutter-sm min-h-[48px] px-gutter-lg rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg shadow-[0_8px_20px_rgba(67,56,202,0.32)]">
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">add</span>
            <span data-design-text-token="label-lg">Add item</span>
          </button>
        </div>
        {/* Bottom Navigation (5 Tabs, Stock Active) */}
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
              <a onClick={(e) => { e.preventDefault(); nav('/stock') }} href="#" aria-current="page" className="flex flex-col items-center justify-center gap-0.5 min-h-[48px] text-light-primary dark:text-dark-primary">
                <span className="material-symbols-outlined text-[22px]" style={{fontVariationSettings: '"FILL" 1'}} aria-hidden="true">inventory_2</span>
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
