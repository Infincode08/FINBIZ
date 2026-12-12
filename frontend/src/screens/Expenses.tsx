import { useNavigate } from 'react-router-dom'
// Stitch screen: M Expenses - Sharma Garments
export default function Expenses() {
  const nav = useNavigate()
  return (
    <div className="bg-surface text-on-surface min-h-screen pb-28">
      {/* TopAppBar */}
      <header className="sticky top-0 z-40 bg-surface-container-lowest dark:bg-inverse-surface shadow-sm dark:shadow-none">
        <div className="flex justify-between items-center w-full px-4 py-3 max-w-2xl mx-auto">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-primary-fixed flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-primary" data-icon="storefront">storefront</span>
            </div>
            <div className="min-w-0">
              <h1 className="text-title-md font-title-md text-on-surface dark:text-inverse-on-surface font-bold tracking-tight truncate">Sharma Garments, Jaipur</h1>
              <p className="text-label-md font-label-md text-on-surface-variant">Expenses</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button className="px-2.5 py-1.5 rounded-full bg-surface-container-low text-on-surface text-label-sm font-label-sm font-semibold hover:bg-surface-container-high active:scale-95 transition-all duration-200" id="langToggle" type="button">
              EN / हि
            </button>
            <button onClick={(e) => { e.preventDefault(); nav('/automation') }} aria-label="Notifications" className="relative w-10 h-10 rounded-full flex items-center justify-center text-on-surface-variant hover:bg-surface-container-low active:scale-95 transition-all duration-200" type="button">
              <span className="material-symbols-outlined" data-icon="notifications">notifications</span>
              <span className="absolute top-2 right-2.5 w-2 h-2 rounded-full bg-error" />
            </button>
          </div>
        </div>
      </header>
      {/* Main Content */}
      <main className="max-w-2xl mx-auto px-4 pt-4 space-y-5">
        {/* Month Selector Bar */}
        <section aria-label="Month selector" className="flex items-center justify-between">
          <div className="inline-flex items-center justify-between w-full bg-surface-container-lowest rounded-full px-2 py-1.5 shadow-sm border border-outline-variant/40">
            <button aria-label="Previous month" className="w-9 h-9 rounded-full flex items-center justify-center text-on-surface-variant hover:bg-surface-container-low active:scale-95 transition-all" id="prevMonth" type="button">
              <span className="material-symbols-outlined" data-icon="chevron_left">chevron_left</span>
            </button>
            <button className="flex items-center gap-1.5 px-3 py-1 rounded-full hover:bg-surface-container-low transition-colors" type="button">
              <span className="material-symbols-outlined text-primary text-[18px]" data-icon="calendar_month">calendar_month</span>
              <span className="text-title-md font-title-md text-on-surface" id="monthLabel">December 2026</span>
              <span className="material-symbols-outlined text-on-surface-variant text-[18px]" data-icon="expand_more">expand_more</span>
            </button>
            <button aria-label="Next month" className="w-9 h-9 rounded-full flex items-center justify-center text-on-surface-variant hover:bg-surface-container-low active:scale-95 transition-all" id="nextMonth" type="button">
              <span className="material-symbols-outlined" data-icon="chevron_right">chevron_right</span>
            </button>
          </div>
        </section>
        {/* Total Expenses Summary Card with SVG Donut Chart */}
        <section className="bg-surface-container-lowest rounded-xl p-4 shadow-sm border border-outline-variant/40">
          <div className="flex items-start justify-between mb-3">
            <div>
              <p className="text-label-md font-label-md text-on-surface-variant">Total Expenses</p>
              <p className="text-display-lg-mobile font-display-lg-mobile text-on-surface tabular-nums mt-0.5">₹42,600</p>
            </div>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-surface-container-low text-on-surface-variant text-label-sm font-label-sm">
              <span className="material-symbols-outlined text-[14px] text-secondary" data-icon="trending_down">trending_down</span>
              4% vs Nov
            </span>
          </div>
          <div className="flex items-center gap-5 pt-2">
            {/* SVG Donut Chart */}
            <div className="relative w-32 h-32 shrink-0">
              <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120">
                {/* Background track */}
                <circle cx={60} cy={60} fill="none" r={46} stroke="#eaedff" strokeWidth={14} />
                {/* Salary: 22,000 / 42,600 = 51.6% -> ~149.2 of 289 */}
                <circle cx={60} cy={60} fill="none" r={46} stroke="#4338ca" strokeDasharray="149.2 289" strokeDashoffset={0} strokeWidth={14} />
                {/* Rent: 15,000 / 42,600 = 35.2% -> ~101.7 */}
                <circle cx={60} cy={60} fill="none" r={46} stroke="#006e2d" strokeDasharray="101.7 289" strokeDashoffset="-149.2" strokeWidth={14} />
                {/* Electricity: 2,200 / 42,600 = 5.2% -> ~15 */}
                <circle cx={60} cy={60} fill="none" r={46} stroke="#ba1a1a" strokeDasharray="15 289" strokeDashoffset="-250.9" strokeWidth={14} />
                {/* Transport: 1,800 / 42,600 = 4.2% -> ~12.2 */}
                <circle cx={60} cy={60} fill="none" r={46} stroke="#7d4200" strokeDasharray="12.2 289" strokeDashoffset="-265.9" strokeWidth={14} />
                {/* Tea & snacks: 1,000 / 42,600 = 2.3% -> ~6.8 */}
                <circle cx={60} cy={60} fill="none" r={46} stroke="#5148d7" strokeDasharray="6.8 289" strokeDashoffset="-278.1" strokeWidth={14} />
                {/* Other: 600 / 42,600 = 1.4% -> ~4.1 */}
                <circle cx={60} cy={60} fill="none" r={46} stroke="#777586" strokeDasharray="4.1 289" strokeDashoffset="-284.9" strokeWidth={14} />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-label-sm font-label-sm text-on-surface-variant">6 items</span>
                <span className="text-label-lg font-label-lg text-on-surface tabular-nums">100%</span>
              </div>
            </div>
            {/* Compact Color-Coded Legend */}
            <div className="grid grid-cols-2 gap-x-3 gap-y-2 flex-1 min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full bg-primary-container shrink-0" />
                <span className="text-body-sm font-body-sm text-on-surface truncate">Salary</span>
              </div>
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full bg-secondary shrink-0" />
                <span className="text-body-sm font-body-sm text-on-surface truncate">Rent</span>
              </div>
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full bg-error shrink-0" />
                <span className="text-body-sm font-body-sm text-on-surface truncate">Electricity</span>
              </div>
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full bg-tertiary-container shrink-0" />
                <span className="text-body-sm font-body-sm text-on-surface truncate">Transport</span>
              </div>
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full bg-surface-tint shrink-0" />
                <span className="text-body-sm font-body-sm text-on-surface truncate">Tea &amp; snacks</span>
              </div>
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full bg-outline shrink-0" />
                <span className="text-body-sm font-body-sm text-on-surface truncate">Other</span>
              </div>
            </div>
          </div>
        </section>
        {/* Budget Bars Section */}
        <section className="bg-surface-container-lowest rounded-xl p-4 shadow-sm border border-outline-variant/40 space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-headline-sm font-headline-sm text-on-surface">Monthly Budgets</h2>
            <span className="text-label-sm font-label-sm text-on-surface-variant">Spent vs Budget</span>
          </div>
          {/* Electricity (Over Budget Alert) */}
          <div className="p-3 rounded-xl bg-error-container/40 border border-error/20 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="material-symbols-outlined text-error text-[18px]" data-icon="warning">warning</span>
                <span className="text-label-lg font-label-lg text-on-surface">Electricity</span>
                <span className="px-2 py-0.5 rounded-full bg-error text-on-error text-label-sm font-label-sm font-semibold">110% of budget</span>
              </div>
              <span className="text-label-md font-label-md text-error tabular-nums font-semibold">₹2,200 / ₹2,000</span>
            </div>
            <div className="w-full h-2 rounded-full bg-error-container overflow-hidden">
              <div className="h-full bg-error rounded-full" style={{width: '100%'}} />
            </div>
          </div>
          {/* Rent */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-label-lg font-label-lg text-on-surface">Rent</span>
              <span className="text-label-md font-label-md text-on-surface-variant tabular-nums">₹15,000 / ₹15,000</span>
            </div>
            <div className="w-full h-2 rounded-full bg-surface-container-high overflow-hidden">
              <div className="h-full bg-primary-container rounded-full" style={{width: '100%'}} />
            </div>
          </div>
          {/* Salary */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-label-lg font-label-lg text-on-surface">Salary</span>
              <span className="text-label-md font-label-md text-on-surface-variant tabular-nums">₹22,000 / ₹25,000</span>
            </div>
            <div className="w-full h-2 rounded-full bg-surface-container-high overflow-hidden">
              <div className="h-full bg-secondary rounded-full" style={{width: '88%'}} />
            </div>
          </div>
          {/* Transport */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-label-lg font-label-lg text-on-surface">Transport</span>
              <span className="text-label-md font-label-md text-on-surface-variant tabular-nums">₹1,800 / ₹3,000</span>
            </div>
            <div className="w-full h-2 rounded-full bg-surface-container-high overflow-hidden">
              <div className="h-full bg-primary-container rounded-full" style={{width: '60%'}} />
            </div>
          </div>
        </section>
        {/* Recurring Expenses List */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-headline-sm font-headline-sm text-on-surface">Recurring Expenses</h2>
            <span className="text-label-sm font-label-sm text-primary font-semibold">2 Active</span>
          </div>
          <div className="bg-surface-container-lowest rounded-xl shadow-sm border border-outline-variant/40 divide-y divide-outline-variant/30">
            {/* Rent */}
            <div className="flex items-center justify-between p-4 min-h-[48px]">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-primary-fixed flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-primary" data-icon="home_work">home_work</span>
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-title-md font-title-md text-on-surface truncate">Rent — ₹15,000</p>
                    <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-tertiary-fixed text-on-tertiary-fixed-variant text-label-sm font-label-sm font-semibold shrink-0">
                      <span className="material-symbols-outlined text-[13px]" data-icon="bolt" style={{fontVariationSettings: '"FILL" 1'}}>bolt</span>
                      Auto
                    </span>
                  </div>
                  <p className="text-body-sm font-body-sm text-on-surface-variant">On 1st of every month</p>
                </div>
              </div>
            </div>
            {/* Salary */}
            <div className="flex items-center justify-between p-4 min-h-[48px]">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-primary-fixed flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-primary" data-icon="badge">badge</span>
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-title-md font-title-md text-on-surface truncate">Salary — ₹22,000</p>
                    <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-tertiary-fixed text-on-tertiary-fixed-variant text-label-sm font-label-sm font-semibold shrink-0">
                      <span className="material-symbols-outlined text-[13px]" data-icon="bolt" style={{fontVariationSettings: '"FILL" 1'}}>bolt</span>
                      Auto
                    </span>
                  </div>
                  <p className="text-body-sm font-body-sm text-on-surface-variant">On 5th of every month</p>
                </div>
              </div>
            </div>
          </div>
        </section>
        {/* Expense Entries List */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-headline-sm font-headline-sm text-on-surface">Recent Entries</h2>
            <button className="text-label-md font-label-md text-primary font-semibold" type="button">View all</button>
          </div>
          <div className="bg-surface-container-lowest rounded-xl shadow-sm border border-outline-variant/40 divide-y divide-outline-variant/30">
            {/* Entry 1 */}
            <div className="flex items-center justify-between p-3.5 gap-3 min-h-[48px]">
              <div className="flex items-center gap-3 min-w-0">
                <img className="w-11 h-11 rounded-lg object-cover border border-outline-variant/40 shrink-0" data-alt="A clean, well-lit photograph of a printed Indian electricity utility bill receipt on a white shop counter, crisp paper texture, minimal modern fintech aesthetic, soft daylight." src="https://lh3.googleusercontent.com/aida-public/AB6AXuCvmQZe6IINKZ1N3x0uQIE9UMXow36ve6vaeR1ZCzpDPMLsDZ1dn5vvXVj2lbgnBcXj48kGF3ZAW6iJ3zHTeMfQHytcxvxlkLBdgiHGIEwpk52Ka_eXWShejcM7vZ-2O0k2d99gMZGGhoMkI80DNfRczMK3Az2jmkYkriKqmmGccmWMi1hbUHBgkw9MclPnC29q40iB_qCNhuiOiLEeSZ2-35gCMnQT2hLobTbNzuT01QPfJqAgpmzM3Bkrf5e2Bg" />
                <div className="min-w-0">
                  <p className="text-title-md font-title-md text-on-surface truncate">JVVNL Electricity Bill</p>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-body-sm font-body-sm text-on-surface-variant">Electricity • 18 Dec</span>
                    <span className="px-2 py-0.5 rounded-full bg-primary-fixed text-primary text-label-sm font-label-sm font-medium">UPI</span>
                  </div>
                </div>
              </div>
              <p className="text-title-md font-title-md text-on-surface tabular-nums shrink-0">₹2,200</p>
            </div>
            {/* Entry 2 */}
            <div className="flex items-center justify-between p-3.5 gap-3 min-h-[48px]">
              <div className="flex items-center gap-3 min-w-0">
                <img className="w-11 h-11 rounded-lg object-cover border border-outline-variant/40 shrink-0" data-alt="A neat handwritten transport and parcel delivery receipt from a Jaipur textile market, resting on a clean white surface, natural daylight, minimal business aesthetic." src="https://lh3.googleusercontent.com/aida-public/AB6AXuBGoP3TzLEfGRDR4TJ_OzH9UTIJ8FSE6Iqf_PhTTNLBxZTnW5axZ4sV0W1QNsB7-xzvESKeudE8j3IuOg3waDsaoLuKteYsZI3nuaWePoP6Yw8qkE-xPqqcFsty-JFUqYQIKS2kVekIiQOent-BhrG84DEKHb1hMM-8gWMcCgOCab6fOXOs5eh2Vi6YmTorLgFMoNQXtOsSCqXxmRzDoRH9cb-Zf5NTFObEua0pXatkzvR9XwMoQ2XvubfVjelx8Q" />
                <div className="min-w-0">
                  <p className="text-title-md font-title-md text-on-surface truncate">Sanganer Tempo Freight</p>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-body-sm font-body-sm text-on-surface-variant">Transport • 15 Dec</span>
                    <span className="px-2 py-0.5 rounded-full bg-surface-container-high text-on-surface-variant text-label-sm font-label-sm font-medium">Cash</span>
                  </div>
                </div>
              </div>
              <p className="text-title-md font-title-md text-on-surface tabular-nums shrink-0">₹1,800</p>
            </div>
            {/* Entry 3 */}
            <div className="flex items-center justify-between p-3.5 gap-3 min-h-[48px]">
              <div className="flex items-center gap-3 min-w-0">
                <img className="w-11 h-11 rounded-lg object-cover border border-outline-variant/40 shrink-0" data-alt="A small paper tea stall bill slip next to a clean white desk surface, soft bright shop lighting, minimal modern Indian retail aesthetic." src="https://lh3.googleusercontent.com/aida-public/AB6AXuAZv-jvIVsY7s-49Rq9_EHnwLjjBRY-9mI7GvFRvZktaWj7dehJqrKx0brAjst_g_g38HySfc0SCIWSXgoOzaB1fkd-YiVKCU_pwt9sPmPazhZwDROYBja9wlUaPbnQjyxk1mioMsLpWwGvsW-a5jD4VTZvgITQajh7Qz0VYQLgq7m-b36ftou-nGz2uZIxWRZTHMi2v6hDdydTlwV4Z69vqMz-hFuAHev5Clug5vLFBpI2g8p9h2bt6fZnVbJIEg" />
                <div className="min-w-0">
                  <p className="text-title-md font-title-md text-on-surface truncate">Staff Chai &amp; Samosa</p>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-body-sm font-body-sm text-on-surface-variant">Tea &amp; snacks • 14 Dec</span>
                    <span className="px-2 py-0.5 rounded-full bg-surface-container-high text-on-surface-variant text-label-sm font-label-sm font-medium">Cash</span>
                  </div>
                </div>
              </div>
              <p className="text-title-md font-title-md text-on-surface tabular-nums shrink-0">₹340</p>
            </div>
          </div>
        </section>
      </main>
      {/* Floating "+ Add expense" Pill FAB */}
      <button className="fixed right-4 bottom-20 z-40 inline-flex items-center gap-2 px-5 h-12 rounded-full bg-primary-container text-on-primary shadow-lg hover:bg-primary active:scale-95 transition-all duration-200" id="openAddExpenseBtn" type="button">
        <span className="material-symbols-outlined text-[20px]" data-icon="add">add</span>
        <span className="text-label-lg font-label-lg">Add expense</span>
      </button>
      {/* Interactive "+ Add expense" Bottom Sheet */}
      <div className="fixed inset-0 z-50 hidden" id="addExpenseSheet">
        {/* Backdrop */}
        <div className="absolute inset-0 bg-on-surface/40 backdrop-blur-[1px]" id="sheetBackdrop" />
        {/* Sheet Container */}
        <div className="absolute bottom-0 left-0 right-0 max-w-2xl mx-auto bg-surface-container-lowest rounded-t-2xl p-5 shadow-2xl space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-headline-sm font-headline-sm text-on-surface">Add Expense</h3>
            <button aria-label="Close" className="w-9 h-9 rounded-full flex items-center justify-center text-on-surface-variant hover:bg-surface-container-low" id="closeAddExpenseBtn" type="button">
              <span className="material-symbols-outlined" data-icon="close">close</span>
            </button>
          </div>
          {/* Amount Input */}
          <div>
            <label className="block text-label-md font-label-md text-on-surface-variant mb-1.5" htmlFor="expenseAmount">Amount</label>
            <div className="relative flex items-center">
              <span className="absolute left-3.5 text-headline-sm font-headline-sm text-on-surface">₹</span>
              <input className="w-full h-12 pl-9 pr-4 rounded-xl bg-surface-container-low border border-outline-variant/60 text-headline-sm font-headline-sm text-on-surface tabular-nums focus:outline-none focus:border-primary-container" id="expenseAmount" inputMode="numeric" placeholder="0" type="number" />
            </div>
          </div>
          {/* Category Chips */}
          <div>
            <span className="block text-label-md font-label-md text-on-surface-variant mb-2">Category</span>
            <div className="flex flex-wrap gap-2" id="categoryChips">
              <button className="category-chip px-3.5 py-2 rounded-full text-label-md font-label-md bg-primary-container text-on-primary transition-colors" type="button">Rent</button>
              <button className="category-chip px-3.5 py-2 rounded-full text-label-md font-label-md bg-surface-container-low text-on-surface-variant hover:bg-surface-container-high transition-colors" type="button">Salary</button>
              <button className="category-chip px-3.5 py-2 rounded-full text-label-md font-label-md bg-surface-container-low text-on-surface-variant hover:bg-surface-container-high transition-colors" type="button">Electricity</button>
              <button className="category-chip px-3.5 py-2 rounded-full text-label-md font-label-md bg-surface-container-low text-on-surface-variant hover:bg-surface-container-high transition-colors" type="button">Transport</button>
              <button className="category-chip px-3.5 py-2 rounded-full text-label-md font-label-md bg-surface-container-low text-on-surface-variant hover:bg-surface-container-high transition-colors" type="button">Tea &amp; snacks</button>
              <button className="category-chip px-3.5 py-2 rounded-full text-label-md font-label-md bg-surface-container-low text-on-surface-variant hover:bg-surface-container-high transition-colors" type="button">Other</button>
            </div>
          </div>
          {/* Note Input & Receipt Photo Button */}
          <div className="grid grid-cols-1 gap-3">
            <div>
              <label className="block text-label-md font-label-md text-on-surface-variant mb-1.5" htmlFor="expenseNote">Note</label>
              <input className="w-full h-12 px-3.5 rounded-xl bg-surface-container-low border border-outline-variant/60 text-body-md font-body-md text-on-surface focus:outline-none focus:border-primary-container" id="expenseNote" placeholder="e.g. Shop electricity bill" type="text" />
            </div>
            <button className="flex items-center justify-center gap-2 w-full h-12 rounded-xl bg-surface-container-low border border-dashed border-outline text-label-lg font-label-lg text-on-surface-variant hover:bg-surface-container-high active:scale-[0.99] transition-all" type="button">
              <span className="material-symbols-outlined text-[20px] text-primary" data-icon="add_a_photo">add_a_photo</span>
              <span>Attach photo of receipt</span>
            </button>
          </div>
          {/* Paid By Toggle & Save Button */}
          <div className="flex items-center justify-between gap-3 pt-1">
            <div className="inline-flex p-1 rounded-xl bg-surface-container-low border border-outline-variant/40">
              <button className="paid-toggle px-4 h-10 rounded-lg text-label-lg font-label-lg bg-surface-container-lowest text-primary shadow-sm transition-all" type="button">Cash</button>
              <button className="paid-toggle px-4 h-10 rounded-lg text-label-lg font-label-lg text-on-surface-variant transition-all" type="button">UPI</button>
            </div>
            <button className="flex-1 h-12 rounded-xl bg-primary-container text-on-primary text-label-lg font-label-lg hover:bg-primary active:scale-95 transition-all" id="saveExpenseBtn" type="button">
              Save
            </button>
          </div>
        </div>
      </div>
      {/* BottomNavBar */}
      <nav aria-label="Primary navigation" className="fixed bottom-0 left-0 w-full z-40 bg-surface-container-lowest dark:bg-inverse-surface shadow-sm dark:shadow-none flex justify-around items-center px-2 py-2">
        <a onClick={(e) => { e.preventDefault(); nav('/') }} className="flex flex-col items-center justify-center text-on-surface-variant dark:text-surface-variant px-3 py-1.5 hover:bg-surface-container-low dark:hover:bg-surface-container-high hover:text-on-surface dark:hover:text-inverse-on-surface active:scale-95 transition-all duration-200 rounded-xl" href="#">
          <span className="material-symbols-outlined text-[22px]" data-icon="home">home</span>
          <span className="text-label-sm font-label-sm mt-0.5">Home</span>
        </a>
        <a onClick={(e) => { e.preventDefault(); nav('/billing') }} className="flex flex-col items-center justify-center text-on-surface-variant dark:text-surface-variant px-3 py-1.5 hover:bg-surface-container-low dark:hover:bg-surface-container-high hover:text-on-surface dark:hover:text-inverse-on-surface active:scale-95 transition-all duration-200 rounded-xl" href="#">
          <span className="material-symbols-outlined text-[22px]" data-icon="receipt_long">receipt_long</span>
          <span className="text-label-sm font-label-sm mt-0.5">Billing</span>
        </a>
        <a onClick={(e) => { e.preventDefault(); nav('/stock') }} className="flex flex-col items-center justify-center text-on-surface-variant dark:text-surface-variant px-3 py-1.5 hover:bg-surface-container-low dark:hover:bg-surface-container-high hover:text-on-surface dark:hover:text-inverse-on-surface active:scale-95 transition-all duration-200 rounded-xl" href="#">
          <span className="material-symbols-outlined text-[22px]" data-icon="inventory_2">inventory_2</span>
          <span className="text-label-sm font-label-sm mt-0.5">Stock</span>
        </a>
        <a onClick={(e) => { e.preventDefault(); nav('/customers') }} className="flex flex-col items-center justify-center text-on-surface-variant dark:text-surface-variant px-3 py-1.5 hover:bg-surface-container-low dark:hover:bg-surface-container-high hover:text-on-surface dark:hover:text-inverse-on-surface active:scale-95 transition-all duration-200 rounded-xl" href="#">
          <span className="material-symbols-outlined text-[22px]" data-icon="group">group</span>
          <span className="text-label-sm font-label-sm mt-0.5">Customers</span>
        </a>
        <a onClick={(e) => { e.preventDefault(); nav('/more') }} aria-current="page" className="flex flex-col items-center justify-center bg-primary-fixed dark:bg-primary-container text-primary dark:text-on-primary-container rounded-xl px-3 py-1.5 active:scale-95 transition-all duration-200" href="#">
          <span className="material-symbols-outlined text-[22px]" data-icon="menu" style={{fontVariationSettings: '"FILL" 1'}}>menu</span>
          <span className="text-label-sm font-label-sm font-semibold mt-0.5">More</span>
        </a>
      </nav>
    </div>
    
  )
}
