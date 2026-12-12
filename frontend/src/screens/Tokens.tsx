import { useNavigate } from 'react-router-dom'
// Stitch screen: M Token Management - Sharma Garments
export default function Tokens() {
  const nav = useNavigate()
  return (
    <div role="button" onClick={(e) => { e.preventDefault(); nav('/tokens/tv') }} className="bg-surface text-on-surface min-h-screen pb-24">
      {/* TopAppBar */}
      <header className="sticky top-0 z-40 bg-surface-container-lowest dark:bg-inverse-surface shadow-sm dark:shadow-none flex justify-between items-center w-full px-4 py-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-primary-fixed flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-primary" data-icon="storefront">storefront</span>
          </div>
          <h1 className="text-title-md font-title-md font-bold tracking-tight text-on-surface dark:text-inverse-on-surface truncate">
            Sharma Garments, Jaipur
          </h1>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button className="px-2.5 py-1.5 rounded-lg bg-surface-container-low text-primary font-label-md text-label-md font-semibold hover:bg-surface-container-high active:scale-95 transition-all duration-200" id="langToggle" type="button">
            EN / हि
          </button>
          <button onClick={(e) => { e.preventDefault(); nav('/automation') }} aria-label="Notifications" className="relative w-10 h-10 rounded-full flex items-center justify-center text-on-surface-variant hover:bg-surface-container-low active:scale-95 transition-all duration-200" type="button">
            <span className="material-symbols-outlined" data-icon="notifications">notifications</span>
            <span className="absolute top-2 right-2.5 w-2 h-2 rounded-full bg-error" />
          </button>
        </div>
      </header>
      {/* Main Content */}
      <main className="max-w-md mx-auto px-margin pt-space-md space-y-space-md">
        {/* Page Subtitle */}
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-headline-sm font-headline-sm text-on-surface">Token Management</h2>
            <p className="text-body-sm font-body-sm text-on-surface-variant">Live counter queue &amp; WhatsApp alerts</p>
          </div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-secondary-container text-on-secondary-container text-label-sm font-label-sm font-semibold">
            <span className="w-1.5 h-1.5 rounded-full bg-secondary animate-pulse" />
            Counter Open
          </span>
        </div>
        {/* 1. Big 'Now serving: 24' Hero Card */}
        <section className="rounded-2xl bg-primary-container text-on-primary p-5 shadow-lg">
          <div className="flex items-center justify-between mb-1">
            <span className="text-label-lg font-label-lg text-on-primary-container">Now serving</span>
            <span className="text-label-md font-label-md text-on-primary-container bg-primary/40 px-2.5 py-0.5 rounded-full">Counter 1</span>
          </div>
          <div className="my-3 flex items-baseline gap-2">
            <span className="text-[56px] leading-none font-extrabold tracking-tight tabular-nums text-on-primary" id="nowServingNumber">24</span>
            <span className="text-body-md font-body-md text-on-primary-container" id="nowServingCustomer">Ramesh Gupta</span>
          </div>
          <div className="grid grid-cols-2 gap-3 mt-5">
            <button className="h-12 rounded-xl bg-surface-container-lowest text-primary font-label-lg text-label-lg font-semibold flex items-center justify-center gap-2 shadow-sm hover:bg-surface-container-low active:scale-95 transition-all duration-200" id="nextBtn" type="button">
              <span>Next</span>
              <span className="material-symbols-outlined text-[20px]" data-icon="arrow_forward">arrow_forward</span>
            </button>
            <button className="h-12 rounded-xl border border-on-primary-container/40 bg-on-primary/10 text-on-primary font-label-lg text-label-lg font-semibold flex items-center justify-center gap-2 hover:bg-on-primary/20 active:scale-95 transition-all duration-200" id="skipBtn" type="button">
              <span className="material-symbols-outlined text-[20px]" data-icon="skip_next">skip_next</span>
              <span>Skip</span>
            </button>
          </div>
        </section>
        {/* 2. Stats Row */}
        <section className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl bg-surface-container-lowest border border-outline-variant/60 p-4 shadow-sm">
            <div className="flex items-center gap-2 text-on-surface-variant mb-1.5">
              <span className="material-symbols-outlined text-[18px] text-primary" data-icon="schedule">schedule</span>
              <span className="text-label-md font-label-md">Average wait</span>
            </div>
            <p className="text-headline-md font-headline-md text-on-surface tabular-nums">6 min</p>
          </div>
          <div className="rounded-2xl bg-surface-container-lowest border border-outline-variant/60 p-4 shadow-sm">
            <div className="flex items-center gap-2 text-on-surface-variant mb-1.5">
              <span className="material-symbols-outlined text-[18px] text-secondary" data-icon="check_circle">check_circle</span>
              <span className="text-label-md font-label-md">Served today</span>
            </div>
            <p className="text-headline-md font-headline-md text-on-surface tabular-nums" id="servedTodayCount">23</p>
          </div>
        </section>
        {/* 3. 'Issue new token' Card */}
        <section className="rounded-2xl bg-surface-container-lowest border border-outline-variant/60 p-4 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-title-md font-title-md text-on-surface">Issue new token</h3>
            <span className="text-label-md font-label-md text-primary bg-primary-fixed px-2.5 py-0.5 rounded-full font-semibold tabular-nums">
              Next: #<span id="nextTokenPreview">31</span>
            </span>
          </div>
          {/* Optional Customer Mobile Input */}
          <div>
            <label className="block text-label-md font-label-md text-on-surface-variant mb-1.5" htmlFor="customerMobile">
              Customer mobile number (optional)
            </label>
            <div className="flex items-center h-12 rounded-xl border border-outline-variant bg-surface-container-low/50 px-3 focus-within:border-primary focus-within:ring-1 focus-within:ring-primary transition-all">
              <span className="text-body-md font-body-md font-semibold text-on-surface-variant pr-2.5 border-r border-outline-variant">+91</span>
              <input className="w-full bg-transparent border-0 focus:ring-0 text-body-md font-body-md text-on-surface placeholder:text-outline pl-2.5 tabular-nums" id="customerMobile" inputMode="numeric" maxLength={10} placeholder="98290 XXXXX" type="tel" />
            </div>
          </div>
          {/* Auto WhatsApp Toggle */}
          <div className="flex items-center justify-between gap-3 py-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-body-md font-body-md text-on-surface">Auto WhatsApp when turn is near</span>
              <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-tertiary-fixed text-on-tertiary-fixed-variant text-label-sm font-label-sm font-semibold">
                <span className="material-symbols-outlined text-[13px]" data-icon="bolt">bolt</span>
                Auto
              </span>
            </div>
            <button aria-checked="true" className="relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent bg-primary-container transition-colors duration-200 ease-in-out focus:outline-none" id="whatsappToggle" role="switch" type="button">
              <span className="translate-x-5 pointer-events-none inline-block h-5 w-5 transform rounded-full bg-on-primary shadow ring-0 transition duration-200 ease-in-out" />
            </button>
          </div>
          {/* Prominent Issue New Token Button */}
          <button className="w-full h-12 rounded-xl bg-primary-container text-on-primary font-label-lg text-label-lg font-semibold flex items-center justify-center gap-2 shadow-sm hover:bg-primary active:scale-95 transition-all duration-200" id="issueTokenBtn" type="button">
            <span className="material-symbols-outlined text-[20px]" data-icon="confirmation_number">confirmation_number</span>
            <span>Issue new token #<span id="issueBtnNumber">31</span></span>
          </button>
        </section>
        {/* 4. 'Waiting list' Section */}
        <section className="space-y-3 pb-4">
          <div className="flex items-center justify-between">
            <h3 className="text-title-md font-title-md text-on-surface">Waiting list</h3>
            <span className="text-label-md font-label-md text-on-surface-variant bg-surface-container-high px-2.5 py-0.5 rounded-full tabular-nums" id="waitingCountBadge">
              6 waiting
            </span>
          </div>
          <div className="space-y-2.5" id="waitingListContainer">
            {/* Token #25 */}
            <div className="rounded-2xl bg-surface-container-lowest border border-outline-variant/60 p-3.5 shadow-sm flex items-center justify-between">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-primary-fixed text-primary font-title-md text-title-md font-bold flex items-center justify-center shrink-0 tabular-nums">
                  #25
                </div>
                <div className="min-w-0">
                  <p className="text-body-md font-body-md font-semibold text-on-surface truncate">Sunita Devi</p>
                  <p className="text-body-sm font-body-sm text-on-surface-variant">Issued 4:15 PM</p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-tertiary-fixed text-on-tertiary-fixed-variant text-label-sm font-label-sm font-semibold shrink-0 tabular-nums">
                14 min wait
              </span>
            </div>
            {/* Token #26 */}
            <div className="rounded-2xl bg-surface-container-lowest border border-outline-variant/60 p-3.5 shadow-sm flex items-center justify-between">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-primary-fixed text-primary font-title-md text-title-md font-bold flex items-center justify-center shrink-0 tabular-nums">
                  #26
                </div>
                <div className="min-w-0">
                  <p className="text-body-md font-body-md font-semibold text-on-surface truncate">Vikram Singh</p>
                  <p className="text-body-sm font-body-sm text-on-surface-variant">Issued 4:18 PM</p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-surface-container-low text-on-surface-variant text-label-sm font-label-sm font-medium shrink-0 tabular-nums">
                11 min wait
              </span>
            </div>
            {/* Token #27 */}
            <div className="rounded-2xl bg-surface-container-lowest border border-outline-variant/60 p-3.5 shadow-sm flex items-center justify-between">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-primary-fixed text-primary font-title-md text-title-md font-bold flex items-center justify-center shrink-0 tabular-nums">
                  #27
                </div>
                <div className="min-w-0">
                  <p className="text-body-md font-body-md font-semibold text-on-surface truncate">Anjali Agarwal</p>
                  <p className="text-body-sm font-body-sm text-on-surface-variant">Issued 4:21 PM</p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-surface-container-low text-on-surface-variant text-label-sm font-label-sm font-medium shrink-0 tabular-nums">
                8 min wait
              </span>
            </div>
            {/* Token #28 */}
            <div className="rounded-2xl bg-surface-container-lowest border border-outline-variant/60 p-3.5 shadow-sm flex items-center justify-between">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-primary-fixed text-primary font-title-md text-title-md font-bold flex items-center justify-center shrink-0 tabular-nums">
                  #28
                </div>
                <div className="min-w-0">
                  <p className="text-body-md font-body-md font-semibold text-on-surface truncate">Mahesh Khandelwal</p>
                  <p className="text-body-sm font-body-sm text-on-surface-variant">Issued 4:23 PM</p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-surface-container-low text-on-surface-variant text-label-sm font-label-sm font-medium shrink-0 tabular-nums">
                6 min wait
              </span>
            </div>
            {/* Token #29 */}
            <div className="rounded-2xl bg-surface-container-lowest border border-outline-variant/60 p-3.5 shadow-sm flex items-center justify-between">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-primary-fixed text-primary font-title-md text-title-md font-bold flex items-center justify-center shrink-0 tabular-nums">
                  #29
                </div>
                <div className="min-w-0">
                  <p className="text-body-md font-body-md font-semibold text-on-surface truncate">Pooja Rathore</p>
                  <p className="text-body-sm font-body-sm text-on-surface-variant">Issued 4:26 PM</p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-surface-container-low text-on-surface-variant text-label-sm font-label-sm font-medium shrink-0 tabular-nums">
                3 min wait
              </span>
            </div>
            {/* Token #30 */}
            <div className="rounded-2xl bg-surface-container-lowest border border-outline-variant/60 p-3.5 shadow-sm flex items-center justify-between">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-primary-fixed text-primary font-title-md text-title-md font-bold flex items-center justify-center shrink-0 tabular-nums">
                  #30
                </div>
                <div className="min-w-0">
                  <p className="text-body-md font-body-md font-semibold text-on-surface truncate">Deepak Joshi</p>
                  <p className="text-body-sm font-body-sm text-on-surface-variant">Issued 4:28 PM</p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-surface-container-low text-on-surface-variant text-label-sm font-label-sm font-medium shrink-0 tabular-nums">
                1 min wait
              </span>
            </div>
          </div>
        </section>
      </main>
      {/* BottomNavBar */}
      <nav className="fixed bottom-0 left-0 w-full z-50 flex justify-around items-center px-2 py-2 bg-surface-container-lowest dark:bg-inverse-surface shadow-sm dark:shadow-none md:hidden">
        <a onClick={(e) => { e.preventDefault(); nav('/') }} className="flex flex-col items-center justify-center text-on-surface-variant dark:text-surface-variant px-3 py-1.5 hover:bg-surface-container-low dark:hover:bg-surface-container-high hover:text-on-surface dark:hover:text-inverse-on-surface active:scale-95 transition-all duration-200" href="#">
          <span className="material-symbols-outlined text-[22px]" data-icon="home">home</span>
          <span className="text-label-sm font-label-sm mt-0.5">Home</span>
        </a>
        <a onClick={(e) => { e.preventDefault(); nav('/billing') }} className="flex flex-col items-center justify-center text-on-surface-variant dark:text-surface-variant px-3 py-1.5 hover:bg-surface-container-low dark:hover:bg-surface-container-high hover:text-on-surface dark:hover:text-inverse-on-surface active:scale-95 transition-all duration-200" href="#">
          <span className="material-symbols-outlined text-[22px]" data-icon="receipt_long">receipt_long</span>
          <span className="text-label-sm font-label-sm mt-0.5">Billing</span>
        </a>
        <a onClick={(e) => { e.preventDefault(); nav('/stock') }} className="flex flex-col items-center justify-center text-on-surface-variant dark:text-surface-variant px-3 py-1.5 hover:bg-surface-container-low dark:hover:bg-surface-container-high hover:text-on-surface dark:hover:text-inverse-on-surface active:scale-95 transition-all duration-200" href="#">
          <span className="material-symbols-outlined text-[22px]" data-icon="inventory_2">inventory_2</span>
          <span className="text-label-sm font-label-sm mt-0.5">Stock</span>
        </a>
        <a onClick={(e) => { e.preventDefault(); nav('/customers') }} className="flex flex-col items-center justify-center text-on-surface-variant dark:text-surface-variant px-3 py-1.5 hover:bg-surface-container-low dark:hover:bg-surface-container-high hover:text-on-surface dark:hover:text-inverse-on-surface active:scale-95 transition-all duration-200" href="#">
          <span className="material-symbols-outlined text-[22px]" data-icon="group">group</span>
          <span className="text-label-sm font-label-sm mt-0.5">Customers</span>
        </a>
        <a onClick={(e) => { e.preventDefault(); nav('/more') }} className="flex flex-col items-center justify-center bg-primary-fixed dark:bg-primary-container text-primary dark:text-on-primary-container rounded-xl px-3 py-1.5 active:scale-95 transition-all duration-200" href="#">
          <span className="material-symbols-outlined text-[22px]" data-icon="menu">menu</span>
          <span className="text-label-sm font-label-sm font-semibold mt-0.5">More</span>
        </a>
      </nav>
    </div>
    
  )
}
