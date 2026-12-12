import { useNavigate } from 'react-router-dom'
// Stitch screen: T02 Billing (POS)
export default function Billing() {
  const nav = useNavigate()
  return (
    <div className="bg-light-background dark:bg-dark-background text-light-on-background dark:text-dark-on-background font-body antialiased">
      <div className="min-h-screen w-full max-w-[390px] sm:max-w-lg mx-auto bg-light-background dark:bg-dark-background flex flex-col">
        {/* Top Search & Category Header */}
        <header className="sticky top-0 z-20 bg-light-background dark:bg-dark-background border-b border-light-outline-variant dark:border-dark-outline-variant px-page-margin pt-3 pb-3 flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-gutter-sm">
              <a onClick={(e) => { e.preventDefault(); nav(-1) }} href="#" aria-label="Back to Home" className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">arrow_back</span>
              </a>
              <h1 data-design-text-token="title-lg" className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">New Bill</h1>
            </div>
            <span data-design-text-token="label-md" className="font-label text-label-md px-gutter-sm py-1 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container">Token #27</span>
          </div>
          {/* Search Bar with Barcode & Mic */}
          <div className="flex items-center gap-gutter-xs rounded-md bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant px-3 min-h-[48px] shadow-[0_1px_4px_rgba(15,23,42,0.03)]">
            <span className="material-symbols-outlined text-[20px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0" aria-hidden="true">search</span>
            <input id="pos-search" type="search" placeholder="Search item, SKU or barcode..." aria-label="Search item, SKU or barcode" className="flex-1 bg-transparent border-0 p-0 text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant focus:ring-0" />
            <button type="button" aria-label="Voice search" className="inline-flex items-center justify-center w-9 h-9 rounded-full text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">mic</span>
            </button>
            <button type="button" aria-label="Scan barcode" className="inline-flex items-center justify-center w-9 h-9 rounded-full text-light-primary dark:text-dark-primary hover:bg-light-primary-container/50">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">qr_code_scanner</span>
            </button>
          </div>
          {/* Category Chips */}
          <div className="flex items-center gap-gutter-xs overflow-x-auto pb-0.5 no-scrollbar" role="tablist" aria-label="Categories">
            <button type="button" data-cat="all" role="tab" aria-selected="true" className="cat-chip shrink-0 h-9 px-3.5 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md">All</button>
            <button type="button" data-cat="shirts" role="tab" aria-selected="false" className="cat-chip shrink-0 h-9 px-3.5 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-md">Shirts</button>
            <button type="button" data-cat="jeans" role="tab" aria-selected="false" className="cat-chip shrink-0 h-9 px-3.5 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-md">Jeans</button>
            <button type="button" data-cat="sarees" role="tab" aria-selected="false" className="cat-chip shrink-0 h-9 px-3.5 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-md">Sarees</button>
            <button type="button" data-cat="kurtas" role="tab" aria-selected="false" className="cat-chip shrink-0 h-9 px-3.5 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-md">Kurtas</button>
            <button type="button" data-cat="kids" role="tab" aria-selected="false" className="cat-chip shrink-0 h-9 px-3.5 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-md">Kids</button>
          </div>
        </header>
        {/* 2-Column Item Grid */}
        <main id="pos-grid" className="px-page-margin pt-gutter-md pb-gutter-md grid grid-cols-2 gap-gutter-sm items-stretch">
          {/* Item 1: Added / Highlighted with Qty Stepper */}
          <article data-cat="kurtas" data-component-id="card-item-added" data-component-type="card" data-component-variant="outlined" className="pos-item h-full rounded-lg bg-light-surface dark:bg-dark-surface border-2 border-light-primary dark:border-dark-primary p-3 shadow-[0_2px_8px_rgba(67,56,202,0.08)] flex flex-col justify-between gap-gutter-sm">
            <div className="flex flex-col gap-0.5">
              <h2 data-design-text-token="title-md" className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">Linen Kurta</h2>
              <p data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Size L • Ivory</p>
              <p data-design-text-token="label-sm" className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">14 left</p>
            </div>
            <div className="flex items-center justify-between gap-1 pt-1 min-w-0">
              <span data-design-text-token="title-md" className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface tabular-nums">₹1,450</span>
              <div className="inline-flex items-center min-w-0 rounded-md bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary h-9 px-1 gap-0.5 shrink-0">
                <button type="button" aria-label="Decrease Linen Kurta quantity" className="w-6 h-7 flex items-center justify-center rounded-sm hover:bg-light-surface/15">
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">remove</span>
                </button>
                <span data-design-text-token="label-md" className="font-label text-label-md tabular-nums px-1">2</span>
                <button type="button" aria-label="Increase Linen Kurta quantity" className="w-6 h-7 flex items-center justify-center rounded-sm hover:bg-light-surface/15">
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">add</span>
                </button>
              </div>
            </div>
          </article>
          {/* Item 2 */}
          <article data-cat="jeans" data-component-id="card-item" data-component-type="card" data-component-variant="elevated" className="pos-item h-full rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-3 shadow-[0_2px_8px_rgba(15,23,42,0.04)] flex flex-col justify-between gap-gutter-sm">
            <div className="flex flex-col gap-0.5">
              <h2 data-design-text-token="title-md" className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">Denim Jeans</h2>
              <p data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">32 • Dark Blue</p>
              <p data-design-text-token="label-sm" className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">9 left</p>
            </div>
            <div className="flex items-center justify-between gap-1 pt-1">
              <span data-design-text-token="title-md" className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface tabular-nums">₹1,840</span>
              <button type="button" aria-label="Add Denim Jeans" className="inline-flex items-center justify-center w-9 h-9 rounded-md bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container hover:opacity-90">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">add</span>
              </button>
            </div>
          </article>
          {/* Item 3 */}
          <article data-cat="shirts" data-component-id="card-item" data-component-type="card" data-component-variant="elevated" className="pos-item h-full rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-3 shadow-[0_2px_8px_rgba(15,23,42,0.04)] flex flex-col justify-between gap-gutter-sm">
            <div className="flex flex-col gap-0.5">
              <h2 data-design-text-token="title-md" className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">Cotton Shirt</h2>
              <p data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Size M • Sky</p>
              <p data-design-text-token="label-sm" className="font-label text-label-sm text-on-warning-container dark:text-warning-container">3 left</p>
            </div>
            <div className="flex items-center justify-between gap-1 pt-1">
              <span data-design-text-token="title-md" className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface tabular-nums">₹950</span>
              <button type="button" aria-label="Add Cotton Shirt" className="inline-flex items-center justify-center w-9 h-9 rounded-md bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container hover:opacity-90">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">add</span>
              </button>
            </div>
          </article>
          {/* Item 4 */}
          <article data-cat="sarees" data-component-id="card-item" data-component-type="card" data-component-variant="elevated" className="pos-item h-full rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-3 shadow-[0_2px_8px_rgba(15,23,42,0.04)] flex flex-col justify-between gap-gutter-sm">
            <div className="flex flex-col gap-0.5">
              <h2 data-design-text-token="title-md" className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">Silk Saree</h2>
              <p data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Free • Crimson</p>
              <p data-design-text-token="label-sm" className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">6 left</p>
            </div>
            <div className="flex items-center justify-between gap-1 pt-1">
              <span data-design-text-token="title-md" className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface tabular-nums">₹3,250</span>
              <button type="button" aria-label="Add Silk Saree" className="inline-flex items-center justify-center w-9 h-9 rounded-md bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container hover:opacity-90">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">add</span>
              </button>
            </div>
          </article>
          {/* Empty Search / Filter State */}
          <div id="pos-empty" className="hidden col-span-2 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg text-center flex-col items-center gap-gutter-xs">
            <span className="material-symbols-outlined text-[28px] text-light-on-surface-variant" aria-hidden="true">inventory_2</span>
            <p data-design-text-token="title-md" className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">No items found</p>
            <p data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Try another category or scan a barcode.</p>
          </div>
        </main>
        {/* Expanded Bottom Sheet Cart */}
        <section aria-label="Current bill cart" className="mt-auto rounded-t-xl bg-light-surface dark:bg-dark-surface border-t border-light-outline-variant dark:border-dark-outline-variant shadow-[0_-8px_24px_rgba(15,23,42,0.08)] px-page-margin pt-3 pb-5 flex flex-col gap-gutter-sm">
          {/* Sheet Handle */}
          <div className="w-10 h-1 rounded-full bg-light-outline-variant dark:bg-dark-outline-variant mx-auto" aria-hidden="true" />
          {/* Customer Row */}
          <div className="flex items-center justify-between gap-gutter-sm rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2.5">
            <div className="flex items-center gap-gutter-sm min-w-0">
              <span className="material-symbols-outlined text-[20px] text-light-primary dark:text-dark-primary shrink-0" aria-hidden="true">person</span>
              <div className="flex flex-col min-w-0">
                <span data-design-text-token="label-lg" className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface truncate">Anjali Verma • 98290 45120</span>
                <span data-design-text-token="label-sm" className="font-label text-label-sm text-light-on-primary-container dark:text-dark-on-primary-container">Regular customer, 12 visits</span>
              </div>
            </div>
            <button onClick={(e) => { e.preventDefault(); nav('/customers') }} type="button" aria-label="Change customer" className="text-label-md font-label text-light-primary dark:text-dark-primary shrink-0">Change</button>
          </div>
          {/* Cart Line Items */}
          <div className="flex flex-col divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
            <div className="py-2 flex items-center justify-between gap-gutter-sm">
              <div className="flex flex-col">
                <span data-design-text-token="body-md" className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">Linen Kurta (L)</span>
                <span data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">₹1,450 × 2</span>
              </div>
              <div className="flex items-center gap-gutter-sm">
                <div className="inline-flex items-center border border-light-outline-variant dark:border-dark-outline-variant rounded-md h-8 px-1 gap-1">
                  <button type="button" aria-label="Decrease quantity" className="w-6 h-6 flex items-center justify-center text-light-on-surface dark:text-dark-on-surface">−</button>
                  <span data-design-text-token="label-md" className="font-label text-label-md tabular-nums px-1">2</span>
                  <button type="button" aria-label="Increase quantity" className="w-6 h-6 flex items-center justify-center text-light-on-surface dark:text-dark-on-surface">+</button>
                </div>
                <span data-design-text-token="title-md" className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface tabular-nums w-16 text-right">₹2,900</span>
              </div>
            </div>
            <div className="py-2 flex items-center justify-between gap-gutter-sm">
              <div className="flex flex-col">
                <span data-design-text-token="body-md" className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">Denim Jeans (32)</span>
                <span data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">₹1,840 × 1</span>
              </div>
              <div className="flex items-center gap-gutter-sm">
                <div className="inline-flex items-center border border-light-outline-variant dark:border-dark-outline-variant rounded-md h-8 px-1 gap-1">
                  <button type="button" aria-label="Decrease quantity" className="w-6 h-6 flex items-center justify-center text-light-on-surface dark:text-dark-on-surface">−</button>
                  <span data-design-text-token="label-md" className="font-label text-label-md tabular-nums px-1">1</span>
                  <button type="button" aria-label="Increase quantity" className="w-6 h-6 flex items-center justify-center text-light-on-surface dark:text-dark-on-surface">+</button>
                </div>
                <span data-design-text-token="title-md" className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface tabular-nums w-16 text-right">₹1,840</span>
              </div>
            </div>
          </div>
          {/* Auto Offer Applied Row */}
          <div className="rounded-md bg-success-container text-on-success-container px-3 py-2 flex items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-gutter-xs min-w-0">
              <span className="material-symbols-outlined text-[16px] shrink-0" style={{fontVariationSettings: '"FILL" 1'}} aria-hidden="true">bolt</span>
              <span data-design-text-token="label-md" className="font-label text-label-md truncate">Offer applied: FESTIVE10 −₹250</span>
            </div>
            <span data-design-text-token="label-sm" className="font-label text-label-sm px-2 py-0.5 rounded-full bg-light-surface/60 text-on-success-container shrink-0">Auto</span>
          </div>
          {/* Tax & Grand Total Breakdown */}
          <div className="flex flex-col gap-1 pt-1 text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            <div className="flex items-center justify-between">
              <span data-design-text-token="body-sm">Subtotal</span>
              <span data-design-text-token="body-sm" className="tabular-nums">₹4,740</span>
            </div>
            <div className="flex items-center justify-between">
              <span data-design-text-token="body-sm">Discount (FESTIVE10)</span>
              <span data-design-text-token="body-sm" className="tabular-nums text-on-success-container dark:text-success-container">−₹250</span>
            </div>
            <div className="flex items-center justify-between">
              <span data-design-text-token="body-sm">CGST 2.5% + SGST 2.5%</span>
              <span data-design-text-token="body-sm" className="tabular-nums">₹240</span>
            </div>
            <div className="flex items-center justify-between pt-1.5 mt-1 border-t border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface">
              <div className="flex flex-col">
                <span data-design-text-token="title-md" className="font-title text-title-md">Grand Total</span>
                <span data-design-text-token="label-sm" className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Margin on this bill: ₹1,180 (25%)</span>
              </div>
              <span data-design-text-token="headline-lg" className="font-headline text-headline-lg tabular-nums">₹4,730</span>
            </div>
          </div>
          {/* Payment Mode Chips */}
          <div className="grid grid-cols-4 gap-gutter-xs" role="radiogroup" aria-label="Payment mode">
            <button type="button" role="radio" aria-checked="false" className="pay-chip h-10 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-label text-label-md">Cash</button>
            <button type="button" role="radio" aria-checked="true" className="pay-chip h-10 rounded-md border border-light-primary dark:border-dark-primary bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label text-label-md">UPI</button>
            <button type="button" role="radio" aria-checked="false" className="pay-chip h-10 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-label text-label-md">Card</button>
            <button type="button" role="radio" aria-checked="false" className="pay-chip h-10 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-label text-label-md">Udhaar</button>
          </div>
          {/* Hold & Save & Share Buttons */}
          <div className="grid grid-cols-3 gap-gutter-sm pt-1">
            {/* COMPONENT: button-secondary */}
            <button data-component-id="button-secondary" data-component-type="button" data-component-variant="secondary" type="button" className="col-span-1 inline-flex items-center justify-center min-h-[48px] px-gutter-md rounded-md bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-lg transition-colors duration-state-change ease-state-change hover:bg-light-surface-container">
              <span data-design-text-token="label-lg">Hold</span>
            </button>
            {/* COMPONENT: button-primary */}
            <button onClick={(e) => { e.preventDefault(); nav('/bills/1') }} data-component-id="button-primary" data-component-type="button" data-component-variant="primary" type="button" className="col-span-2 inline-flex items-center justify-center gap-gutter-xs min-h-[48px] px-gutter-lg rounded-md bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg transition-colors duration-state-change ease-state-change hover:opacity-95 active:scale-[0.98]">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">check_circle</span>
              <span data-design-text-token="label-lg">Save &amp; Share</span>
            </button>
          </div>
        </section>
      </div>
    </div>
    
  )
}
