import { useNavigate } from 'react-router-dom'
// Stitch screen: M Offers - Sharma Garments
export default function Offers() {
  const nav = useNavigate()
  return (
    <div className="bg-background text-on-background min-h-screen antialiased selection:bg-primary-fixed selection:text-on-primary-fixed">
      <div className="max-w-md mx-auto min-h-screen flex flex-col relative pb-28">
        {/* TopAppBar */}
        <header className="sticky top-0 z-40 bg-surface-container-lowest dark:bg-inverse-surface shadow-sm dark:shadow-none flex justify-between items-center w-full px-4 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-primary-fixed flex items-center justify-center shrink-0 text-primary">
              <span className="material-symbols-outlined text-[22px]" data-icon="storefront">storefront</span>
            </div>
            <div className="min-w-0">
              <h1 className="font-title-md text-title-md font-bold tracking-tight text-on-surface dark:text-inverse-on-surface truncate">
                Sharma Garments, Jaipur
              </h1>
              <p className="font-label-sm text-label-sm text-on-surface-variant truncate">
                Offers &amp; Promotions
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button className="px-2.5 py-1.5 rounded-full bg-surface-container-low text-on-surface-variant font-label-md text-label-md font-semibold hover:bg-surface-container-high transition-all duration-200 active:scale-95" id="lang-toggle" type="button">
              EN / हि
            </button>
            <button onClick={(e) => { e.preventDefault(); nav('/automation') }} aria-label="Notifications" className="relative w-10 h-10 rounded-full flex items-center justify-center text-on-surface-variant hover:bg-surface-container-low transition-all duration-200 active:scale-95" type="button">
              <span className="material-symbols-outlined text-[22px]" data-icon="notifications">notifications</span>
              <span className="absolute top-2 right-2.5 w-2 h-2 rounded-full bg-error" />
            </button>
          </div>
        </header>
        {/* Main Content */}
        <main className="flex-1 px-4 pt-4 space-y-4">
          {/* Segmented Tab Bar */}
          <div aria-label="Offer status" className="bg-surface-container-low p-1 rounded-xl flex items-center gap-1" role="tablist">
            <button aria-selected="true" className="tab-btn flex-1 py-2.5 px-3 rounded-lg bg-surface-container-lowest text-primary font-label-lg text-label-lg shadow-sm transition-all duration-200" data-tab="active" role="tab" type="button">
              Active
            </button>
            <button aria-selected="false" className="tab-btn flex-1 py-2.5 px-3 rounded-lg text-on-surface-variant font-label-lg text-label-lg hover:text-on-surface transition-all duration-200" data-tab="scheduled" role="tab" type="button">
              Scheduled
            </button>
            <button aria-selected="false" className="tab-btn flex-1 py-2.5 px-3 rounded-lg text-on-surface-variant font-label-lg text-label-lg hover:text-on-surface transition-all duration-200" data-tab="expired" role="tab" type="button">
              Expired
            </button>
          </div>
          {/* Smart Suggestions Section */}
          <section aria-label="Smart suggestion" className="rounded-xl bg-gradient-to-br from-primary-fixed/60 via-surface-container-low to-tertiary-fixed/40 border border-outline-variant/50 p-4 card-shadow">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-2 flex-1">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-tertiary-fixed text-on-tertiary-fixed-variant font-label-sm text-label-sm font-semibold">
                  ⚡ Auto
                </span>
                <p className="font-body-md text-body-md text-on-surface font-medium leading-snug">
                  14 jeans not sold in 45 days. Create a 15% clearance offer?
                </p>
              </div>
              <button onClick={(e) => { e.preventDefault(); nav('/offers/new') }} className="shrink-0 h-10 px-4 rounded-xl bg-primary-container text-on-primary font-label-lg text-label-lg hover:bg-primary transition-all duration-200 active:scale-95 self-center" type="button">
                Create
              </button>
            </div>
          </section>
          {/* Offer Cards List */}
          <section aria-label="Active offers" className="space-y-3">
            {/* Offer Card 1 */}
            <article className="bg-surface-container-lowest rounded-xl border border-outline-variant/60 p-4 card-shadow space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center px-3 py-1 rounded-full bg-gradient-to-r from-primary-container to-primary text-on-primary font-label-md text-label-md font-bold tracking-wide">
                  DIWALI20
                </span>
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-secondary-container/60 text-on-secondary-fixed-variant font-label-sm text-label-sm font-semibold">
                    Active
                  </span>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input aria-label="Toggle DIWALI20 offer" defaultChecked className="sr-only peer" type="checkbox" />
                    <div className="w-10 h-6 bg-outline-variant rounded-full peer peer-checked:bg-primary-container transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-on-primary after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-4" />
                  </label>
                </div>
              </div>
              <div>
                <h2 className="font-title-md text-title-md text-on-surface font-semibold">
                  20% off above ₹2,000
                </h2>
                <p className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">
                  Ends 5 Nov
                </p>
              </div>
              <div className="pt-2.5 border-t border-outline-variant/40 flex items-center justify-between font-body-md text-body-md">
                <span className="text-on-surface-variant">Used 84 times</span>
                <span className="text-secondary font-semibold">Earned ₹38,000</span>
              </div>
            </article>
            {/* Offer Card 2 */}
            <article className="bg-surface-container-lowest rounded-xl border border-outline-variant/60 p-4 card-shadow space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center px-3 py-1 rounded-full bg-gradient-to-r from-secondary to-on-secondary-container text-on-secondary font-label-md text-label-md font-bold tracking-wide">
                  BOGO
                </span>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input aria-label="Toggle BOGO offer" defaultChecked className="sr-only peer" type="checkbox" />
                  <div className="w-10 h-6 bg-outline-variant rounded-full peer peer-checked:bg-primary-container transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-on-primary after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-4" />
                </label>
              </div>
              <div>
                <h2 className="font-title-md text-title-md text-on-surface font-semibold">
                  Buy 2 Shirts get 1 free
                </h2>
                <p className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">
                  Valid on Formal &amp; Casual Shirts
                </p>
              </div>
              <div className="pt-2.5 border-t border-outline-variant/40 flex items-center gap-2 font-body-md text-body-md">
                <span className="text-on-surface-variant">Used 32 times</span>
                <span className="text-outline">•</span>
                <span className="text-secondary font-semibold">Earned ₹24,600</span>
              </div>
            </article>
            {/* Offer Card 3 */}
            <article className="bg-surface-container-lowest rounded-xl border border-outline-variant/60 p-4 card-shadow space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center px-3 py-1 rounded-full bg-gradient-to-r from-tertiary-container to-tertiary text-on-tertiary font-label-md text-label-md font-bold tracking-wide">
                  LOYALTY
                </span>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input aria-label="Toggle LOYALTY offer" defaultChecked className="sr-only peer" type="checkbox" />
                  <div className="w-10 h-6 bg-outline-variant rounded-full peer peer-checked:bg-primary-container transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-on-primary after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-4" />
                </label>
              </div>
              <div>
                <h2 className="font-title-md text-title-md text-on-surface font-semibold">
                  Loyalty: 1 point per ₹100
                </h2>
                <p className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">
                  Redeemable on next bill • 1 pt = ₹1
                </p>
              </div>
              <div className="pt-2.5 border-t border-outline-variant/40 flex items-center justify-between font-body-md text-body-md">
                <span className="text-on-surface-variant">412 members enrolled</span>
              </div>
            </article>
          </section>
        </main>
        {/* Floating Action Button */}
        <div className="fixed bottom-20 right-4 z-40 max-w-md">
          <button onClick={(e) => { e.preventDefault(); nav('/offers/new') }} className="h-12 px-5 rounded-full bg-primary-container text-on-primary font-label-lg text-label-lg flex items-center gap-2 fab-shadow hover:bg-primary transition-all duration-200 active:scale-95" type="button">
            <span>+ New offer</span>
          </button>
        </div>
        {/* BottomNavBar */}
        <nav aria-label="Primary navigation" className="fixed bottom-0 left-0 w-full z-50 bg-surface-container-lowest dark:bg-inverse-surface shadow-sm dark:shadow-none flex justify-around items-center px-2 py-2">
          <a onClick={(e) => { e.preventDefault(); nav('/') }} className="flex flex-col items-center justify-center text-on-surface-variant dark:text-surface-variant px-3 py-1.5 hover:bg-surface-container-low dark:hover:bg-surface-container-high hover:text-on-surface dark:hover:text-inverse-on-surface rounded-xl transition-all duration-200 active:scale-95" href="#">
            <span className="material-symbols-outlined text-[22px]" data-icon="home">home</span>
            <span className="font-label-sm text-label-sm mt-0.5">Home</span>
          </a>
          <a onClick={(e) => { e.preventDefault(); nav('/billing') }} className="flex flex-col items-center justify-center text-on-surface-variant dark:text-surface-variant px-3 py-1.5 hover:bg-surface-container-low dark:hover:bg-surface-container-high hover:text-on-surface dark:hover:text-inverse-on-surface rounded-xl transition-all duration-200 active:scale-95" href="#">
            <span className="material-symbols-outlined text-[22px]" data-icon="receipt_long">receipt_long</span>
            <span className="font-label-sm text-label-sm mt-0.5">Billing</span>
          </a>
          <a onClick={(e) => { e.preventDefault(); nav('/stock') }} className="flex flex-col items-center justify-center text-on-surface-variant dark:text-surface-variant px-3 py-1.5 hover:bg-surface-container-low dark:hover:bg-surface-container-high hover:text-on-surface dark:hover:text-inverse-on-surface rounded-xl transition-all duration-200 active:scale-95" href="#">
            <span className="material-symbols-outlined text-[22px]" data-icon="inventory_2">inventory_2</span>
            <span className="font-label-sm text-label-sm mt-0.5">Stock</span>
          </a>
          <a onClick={(e) => { e.preventDefault(); nav('/customers') }} className="flex flex-col items-center justify-center text-on-surface-variant dark:text-surface-variant px-3 py-1.5 hover:bg-surface-container-low dark:hover:bg-surface-container-high hover:text-on-surface dark:hover:text-inverse-on-surface rounded-xl transition-all duration-200 active:scale-95" href="#">
            <span className="material-symbols-outlined text-[22px]" data-icon="group">group</span>
            <span className="font-label-sm text-label-sm mt-0.5">Customers</span>
          </a>
          <a onClick={(e) => { e.preventDefault(); nav('/more') }} aria-current="page" className="flex flex-col items-center justify-center bg-primary-fixed dark:bg-primary-container text-primary dark:text-on-primary-container rounded-xl px-3 py-1.5 transition-all duration-200 active:scale-95" href="#">
            <span className="material-symbols-outlined text-[22px]" data-icon="menu" style={{fontVariationSettings: '"FILL" 1'}}>menu</span>
            <span className="font-label-sm text-label-sm font-semibold mt-0.5">More</span>
          </a>
        </nav>
      </div>
    </div>
    
  )
}
