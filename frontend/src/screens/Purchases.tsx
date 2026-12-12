import { useNavigate } from 'react-router-dom'
// Stitch screen: M Purchases _ Suppliers - Sharma Garments
export default function Purchases() {
  const nav = useNavigate()
  return (
    <div className="bg-background text-on-background min-h-screen pb-24">
      {/* TopAppBar */}
      <header className="sticky top-0 z-40 w-full bg-surface-container-lowest dark:bg-inverse-surface shadow-sm dark:shadow-none">
        <div className="flex justify-between items-center w-full px-4 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-primary-fixed flex items-center justify-center shrink-0 text-primary">
              <span className="material-symbols-outlined">storefront</span>
            </div>
            <div className="min-w-0">
              <h1 className="font-title-md text-title-md font-bold tracking-tight text-on-surface dark:text-inverse-on-surface truncate">
                Sharma Garments, Jaipur
              </h1>
              <p className="font-body-sm text-body-sm text-on-surface-variant truncate">
                Purchases &amp; Suppliers
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button className="px-2.5 py-1.5 rounded-lg bg-surface-container-low text-on-surface font-label-sm text-label-sm hover:bg-surface-container-high active:scale-95 transition-all duration-200" type="button">
              EN / हि
            </button>
            <button onClick={(e) => { e.preventDefault(); nav('/automation') }} aria-label="Notifications" className="w-10 h-10 rounded-xl flex items-center justify-center text-on-surface-variant hover:bg-surface-container-low active:scale-95 transition-all duration-200 relative" type="button">
              <span className="material-symbols-outlined">notifications</span>
              <span className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-error" />
            </button>
          </div>
        </div>
      </header>
      {/* Main Content */}
      <main className="px-4 pt-4 max-w-2xl mx-auto space-y-5">
        {/* Two-Tab Switcher */}
        <div aria-label="Purchases and Suppliers" className="bg-surface-container-low p-1 rounded-xl grid grid-cols-2 gap-1" role="tablist">
          <button aria-controls="panel-purchases" aria-selected="true" className="h-11 rounded-lg bg-surface-container-lowest text-primary font-label-lg text-label-lg shadow-sm transition-all duration-200 flex items-center justify-center gap-2" id="tab-purchases" role="tab" type="button">
            <span className="material-symbols-outlined text-[20px]">receipt</span>
            <span>Purchases</span>
          </button>
          <button aria-controls="panel-suppliers" aria-selected="false" className="h-11 rounded-lg text-on-surface-variant font-label-lg text-label-lg hover:text-on-surface transition-all duration-200 flex items-center justify-center gap-2" id="tab-suppliers" role="tab" type="button">
            <span className="material-symbols-outlined text-[20px]">local_shipping</span>
            <span>Suppliers</span>
          </button>
        </div>
        {/* PURCHASES TAB PANEL */}
        <section aria-labelledby="tab-purchases" className="space-y-6" id="panel-purchases" role="tabpanel">
          {/* 1. Prominent Scan Purchase Bill Card */}
          <button className="w-full text-left bg-surface-container-lowest rounded-xl p-4 border border-outline-variant/40 shadow-sm hover:bg-surface-container-low active:scale-[0.99] transition-all duration-200 flex items-center justify-between gap-4" type="button">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-12 h-12 rounded-xl bg-primary-container text-on-primary flex items-center justify-center shrink-0 shadow-sm">
                <span className="material-symbols-outlined">photo_camera</span>
              </div>
              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-title-md text-title-md text-on-surface">Scan purchase bill</span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-tertiary-fixed text-on-tertiary-fixed-variant font-label-sm text-label-sm">
                    ⚡ Auto
                  </span>
                </div>
                <p className="font-body-sm text-body-sm text-on-surface-variant">
                  we read items and prices from the photo
                </p>
              </div>
            </div>
            <span className="material-symbols-outlined text-on-surface-variant shrink-0">chevron_right</span>
          </button>
          {/* 2. Draft Purchase Orders Section */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h2 className="font-headline-sm text-headline-sm text-on-surface">Draft purchase orders</h2>
                <span className="px-2 py-0.5 rounded-full bg-primary-fixed text-primary font-label-sm text-label-sm">2</span>
              </div>
              <span className="font-label-sm text-label-sm text-on-surface-variant">Auto-created</span>
            </div>
            <div className="space-y-3">
              {/* Draft PO 1 */}
              <div className="bg-surface-container-lowest rounded-xl p-4 border border-outline-variant/40 shadow-sm space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-label-sm text-label-sm px-2 py-0.5 rounded bg-surface-container-low text-on-surface-variant">PO #1042</span>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-tertiary-fixed text-on-tertiary-fixed-variant font-label-sm text-label-sm">⚡ Auto</span>
                    </div>
                    <h3 className="font-title-md text-title-md text-on-surface">Cotton Formal Shirts (40 pcs)</h3>
                    <p className="font-body-sm text-body-sm text-on-surface-variant">To: Oswal Textiles, Johari Bazar</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-title-md text-title-md text-on-surface tabular-nums">₹22,400</p>
                    <p className="font-body-sm text-body-sm text-on-surface-variant">Est. total</p>
                  </div>
                </div>
                <button className="w-full h-12 rounded-xl bg-secondary text-on-secondary font-label-lg text-label-lg flex items-center justify-center gap-2 hover:opacity-95 active:scale-95 transition-all duration-200" type="button">
                  <span className="material-symbols-outlined text-[20px]">chat</span>
                  <span>Send on WhatsApp</span>
                </button>
              </div>
              {/* Draft PO 2 */}
              <div className="bg-surface-container-lowest rounded-xl p-4 border border-outline-variant/40 shadow-sm space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-label-sm text-label-sm px-2 py-0.5 rounded bg-surface-container-low text-on-surface-variant">PO #1043</span>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-tertiary-fixed text-on-tertiary-fixed-variant font-label-sm text-label-sm">⚡ Auto</span>
                    </div>
                    <h3 className="font-title-md text-title-md text-on-surface">Slim Fit Denim Jeans (25 pcs)</h3>
                    <p className="font-body-sm text-body-sm text-on-surface-variant">To: Mahaveer Apparels, MI Road</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-title-md text-title-md text-on-surface tabular-nums">₹18,750</p>
                    <p className="font-body-sm text-body-sm text-on-surface-variant">Est. total</p>
                  </div>
                </div>
                <button className="w-full h-12 rounded-xl bg-secondary text-on-secondary font-label-lg text-label-lg flex items-center justify-center gap-2 hover:opacity-95 active:scale-95 transition-all duration-200" type="button">
                  <span className="material-symbols-outlined text-[20px]">chat</span>
                  <span>Send on WhatsApp</span>
                </button>
              </div>
            </div>
          </div>
          {/* 3. Purchase Entries List */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-headline-sm text-headline-sm text-on-surface">Purchase entries</h2>
              <button className="font-label-md text-label-md text-primary hover:underline" type="button">View all</button>
            </div>
            <div className="space-y-2.5">
              {/* Entry 1 */}
              <div className="bg-surface-container-lowest rounded-xl p-4 border border-outline-variant/40 shadow-sm flex items-center justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2">
                    <h3 className="font-title-md text-title-md text-on-surface truncate">Oswal Textiles</h3>
                  </div>
                  <p className="font-body-sm text-body-sm text-on-surface-variant truncate">
                    28 Cotton Shirts, 15 Linen Kurtas
                  </p>
                  <p className="font-label-sm text-label-sm text-outline">14 May 2025 • Bill #OSW-882</p>
                </div>
                <div className="text-right shrink-0 space-y-1.5">
                  <p className="font-title-md text-title-md text-on-surface tabular-nums">₹24,600</p>
                  <span className="inline-block px-2.5 py-0.5 rounded-full bg-secondary-container text-on-secondary-container font-label-sm text-label-sm">
                    Paid
                  </span>
                </div>
              </div>
              {/* Entry 2 */}
              <div className="bg-surface-container-lowest rounded-xl p-4 border border-outline-variant/40 shadow-sm flex items-center justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2">
                    <h3 className="font-title-md text-title-md text-on-surface truncate">Mahaveer Apparels</h3>
                  </div>
                  <p className="font-body-sm text-body-sm text-on-surface-variant truncate">
                    20 Slim Fit Denim, 12 Chinos
                  </p>
                  <p className="font-label-sm text-label-sm text-outline">11 May 2025 • Bill #MA-419</p>
                </div>
                <div className="text-right shrink-0 space-y-1.5">
                  <p className="font-title-md text-title-md text-on-surface tabular-nums">₹18,500</p>
                  <span className="inline-block px-2.5 py-0.5 rounded-full bg-error-container text-on-error-container font-label-sm text-label-sm">
                    Due
                  </span>
                </div>
              </div>
              {/* Entry 3 */}
              <div className="bg-surface-container-lowest rounded-xl p-4 border border-outline-variant/40 shadow-sm flex items-center justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2">
                    <h3 className="font-title-md text-title-md text-on-surface truncate">Jaipur Ethnic Hub</h3>
                  </div>
                  <p className="font-body-sm text-body-sm text-on-surface-variant truncate">
                    18 Bandhani Dupattas, 10 Kurtis
                  </p>
                  <p className="font-label-sm text-label-sm text-outline">08 May 2025 • Bill #JEH-109</p>
                </div>
                <div className="text-right shrink-0 space-y-1.5">
                  <p className="font-title-md text-title-md text-on-surface tabular-nums">₹14,200</p>
                  <span className="inline-block px-2.5 py-0.5 rounded-full bg-secondary-container text-on-secondary-container font-label-sm text-label-sm">
                    Paid
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>
        {/* SUPPLIERS TAB PANEL (Hidden by default) */}
        <section aria-labelledby="tab-suppliers" className="hidden space-y-3" id="panel-suppliers" role="tabpanel">
          <div className="flex items-center justify-between">
            <h2 className="font-headline-sm text-headline-sm text-on-surface">Your suppliers (4)</h2>
            <span className="font-label-sm text-label-sm text-error">Total due: ₹31,700</span>
          </div>
          <div className="space-y-3">
            {/* Supplier Card 1 */}
            <div className="bg-surface-container-lowest rounded-xl p-4 border border-outline-variant/40 shadow-sm space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <h3 className="font-title-md text-title-md text-on-surface truncate">Mahaveer Apparels</h3>
                  <p className="font-body-sm text-body-sm text-on-surface-variant">+91 98290 44120</p>
                  <p className="font-body-sm text-body-sm text-on-surface">
                    Items: <span className="text-on-surface-variant">Slim Fit Denim, Chinos</span>
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-title-md text-title-md text-error tabular-nums">₹18,500 due</p>
                  <p className="font-label-sm text-label-sm text-outline mt-0.5">Last: 11 May 2025</p>
                </div>
              </div>
              <div className="flex items-center gap-2 pt-1">
                <a className="flex-1 h-11 rounded-xl bg-surface-container-low text-on-surface font-label-lg text-label-lg flex items-center justify-center gap-2 hover:bg-surface-container-high active:scale-95 transition-all duration-200" href="tel:+919829044120">
                  <span className="material-symbols-outlined text-[20px]">call</span>
                  <span>Call</span>
                </a>
                <button className="flex-1 h-11 rounded-xl bg-secondary-container text-on-secondary-container font-label-lg text-label-lg flex items-center justify-center gap-2 hover:opacity-90 active:scale-95 transition-all duration-200" type="button">
                  <span className="material-symbols-outlined text-[20px]">chat</span>
                  <span>WhatsApp</span>
                </button>
              </div>
            </div>
            {/* Supplier Card 2 */}
            <div className="bg-surface-container-lowest rounded-xl p-4 border border-outline-variant/40 shadow-sm space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <h3 className="font-title-md text-title-md text-on-surface truncate">Oswal Textiles</h3>
                  <p className="font-body-sm text-body-sm text-on-surface-variant">+91 94140 77319</p>
                  <p className="font-body-sm text-body-sm text-on-surface">
                    Items: <span className="text-on-surface-variant">Formal Shirts, Linen Kurtas</span>
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-title-md text-title-md text-secondary tabular-nums">₹0 due</p>
                  <p className="font-label-sm text-label-sm text-outline mt-0.5">Last: 14 May 2025</p>
                </div>
              </div>
              <div className="flex items-center gap-2 pt-1">
                <a className="flex-1 h-11 rounded-xl bg-surface-container-low text-on-surface font-label-lg text-label-lg flex items-center justify-center gap-2 hover:bg-surface-container-high active:scale-95 transition-all duration-200" href="tel:+919414077319">
                  <span className="material-symbols-outlined text-[20px]">call</span>
                  <span>Call</span>
                </a>
                <button className="flex-1 h-11 rounded-xl bg-secondary-container text-on-secondary-container font-label-lg text-label-lg flex items-center justify-center gap-2 hover:opacity-90 active:scale-95 transition-all duration-200" type="button">
                  <span className="material-symbols-outlined text-[20px]">chat</span>
                  <span>WhatsApp</span>
                </button>
              </div>
            </div>
            {/* Supplier Card 3 */}
            <div className="bg-surface-container-lowest rounded-xl p-4 border border-outline-variant/40 shadow-sm space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <h3 className="font-title-md text-title-md text-on-surface truncate">Pinkcity Knitwear</h3>
                  <p className="font-body-sm text-body-sm text-on-surface-variant">+91 97821 12098</p>
                  <p className="font-body-sm text-body-sm text-on-surface">
                    Items: <span className="text-on-surface-variant">Polo T-Shirts, Cotton Vests</span>
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-title-md text-title-md text-error tabular-nums">₹13,200 due</p>
                  <p className="font-label-sm text-label-sm text-outline mt-0.5">Last: 04 May 2025</p>
                </div>
              </div>
              <div className="flex items-center gap-2 pt-1">
                <a className="flex-1 h-11 rounded-xl bg-surface-container-low text-on-surface font-label-lg text-label-lg flex items-center justify-center gap-2 hover:bg-surface-container-high active:scale-95 transition-all duration-200" href="tel:+919782112098">
                  <span className="material-symbols-outlined text-[20px]">call</span>
                  <span>Call</span>
                </a>
                <button className="flex-1 h-11 rounded-xl bg-secondary-container text-on-secondary-container font-label-lg text-label-lg flex items-center justify-center gap-2 hover:opacity-90 active:scale-95 transition-all duration-200" type="button">
                  <span className="material-symbols-outlined text-[20px]">chat</span>
                  <span>WhatsApp</span>
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>
      {/* Toast Notification */}
      <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 hidden bg-inverse-surface text-inverse-on-surface px-4 py-2.5 rounded-xl shadow-lg font-body-sm text-body-sm whitespace-nowrap" id="toast">
      </div>
      {/* BottomNavBar */}
      <nav aria-label="Primary Navigation" className="fixed bottom-0 left-0 w-full z-50 bg-surface-container-lowest dark:bg-inverse-surface shadow-sm dark:shadow-none flex justify-around items-center px-2 py-2">
        <a onClick={(e) => { e.preventDefault(); nav('/') }} className="flex flex-col items-center justify-center text-on-surface-variant dark:text-surface-variant px-3 py-1.5 hover:bg-surface-container-low dark:hover:bg-surface-container-high hover:text-on-surface dark:hover:text-inverse-on-surface active:scale-95 transition-all duration-200" href="#">
          <span className="material-symbols-outlined">home</span>
          <span className="font-label-sm text-label-sm mt-0.5">Home</span>
        </a>
        <a onClick={(e) => { e.preventDefault(); nav('/billing') }} className="flex flex-col items-center justify-center text-on-surface-variant dark:text-surface-variant px-3 py-1.5 hover:bg-surface-container-low dark:hover:bg-surface-container-high hover:text-on-surface dark:hover:text-inverse-on-surface active:scale-95 transition-all duration-200" href="#">
          <span className="material-symbols-outlined">receipt_long</span>
          <span className="font-label-sm text-label-sm mt-0.5">Billing</span>
        </a>
        <a onClick={(e) => { e.preventDefault(); nav('/stock') }} aria-current="page" className="flex flex-col items-center justify-center bg-primary-fixed dark:bg-primary-container text-primary dark:text-on-primary-container rounded-xl px-3 py-1.5 font-semibold active:scale-95 transition-all duration-200" href="#">
          <span className="material-symbols-outlined" style={{fontVariationSettings: '"FILL" 1'}}>inventory_2</span>
          <span className="font-label-sm text-label-sm mt-0.5">Stock</span>
        </a>
        <a onClick={(e) => { e.preventDefault(); nav('/customers') }} className="flex flex-col items-center justify-center text-on-surface-variant dark:text-surface-variant px-3 py-1.5 hover:bg-surface-container-low dark:hover:bg-surface-container-high hover:text-on-surface dark:hover:text-inverse-on-surface active:scale-95 transition-all duration-200" href="#">
          <span className="material-symbols-outlined">group</span>
          <span className="font-label-sm text-label-sm mt-0.5">Customers</span>
        </a>
        <a onClick={(e) => { e.preventDefault(); nav('/more') }} className="flex flex-col items-center justify-center text-on-surface-variant dark:text-surface-variant px-3 py-1.5 hover:bg-surface-container-low dark:hover:bg-surface-container-high hover:text-on-surface dark:hover:text-inverse-on-surface active:scale-95 transition-all duration-200" href="#">
          <span className="material-symbols-outlined">menu</span>
          <span className="font-label-sm text-label-sm mt-0.5">More</span>
        </a>
      </nav>
    </div>
    
  )
}
