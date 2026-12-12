import { useNavigate } from 'react-router-dom'
// Stitch screen: M Staff - Sharma Garments
export default function Staff() {
  const nav = useNavigate()
  return (
    <div className="bg-surface text-on-surface min-h-screen pb-24 md:pb-10">
      {/* TopAppBar */}
      <header className="sticky top-0 z-40 bg-surface-container-lowest dark:bg-inverse-surface shadow-sm dark:shadow-none">
        <div className="max-w-5xl mx-auto flex justify-between items-center w-full px-4 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-primary-fixed flex items-center justify-center text-primary shrink-0">
              <span className="material-symbols-outlined" data-icon="storefront">storefront</span>
            </div>
            <div className="min-w-0">
              <h1 className="font-title-md text-title-md font-bold tracking-tight text-on-surface dark:text-inverse-on-surface truncate">
                Sharma Garments, Jaipur
              </h1>
              <p className="font-label-md text-label-md text-on-surface-variant dark:text-surface-variant" data-i18n="subtitle">
                Staff
              </p>
            </div>
          </div>
          {/* Desktop Navigation Cluster (hidden on mobile) */}
          <nav className="hidden md:flex items-center gap-1">
            <a onClick={(e) => { e.preventDefault(); nav('/') }} className="px-3 py-2 rounded-lg font-label-lg text-label-lg text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface transition-all duration-200" href="#">Home</a>
            <a onClick={(e) => { e.preventDefault(); nav('/billing') }} className="px-3 py-2 rounded-lg font-label-lg text-label-lg text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface transition-all duration-200" href="#">Billing</a>
            <a onClick={(e) => { e.preventDefault(); nav('/stock') }} className="px-3 py-2 rounded-lg font-label-lg text-label-lg text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface transition-all duration-200" href="#">Stock</a>
            <a onClick={(e) => { e.preventDefault(); nav('/customers') }} className="px-3 py-2 rounded-lg font-label-lg text-label-lg text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface transition-all duration-200" href="#">Customers</a>
            <a onClick={(e) => { e.preventDefault(); nav('/more') }} className="px-3 py-2 rounded-lg font-label-lg text-label-lg text-primary font-semibold bg-primary-fixed transition-all duration-200" href="#">More</a>
          </nav>
          {/* Trailing Actions: EN / हि Toggle & Notification Bell */}
          <div className="flex items-center gap-2 shrink-0">
            <button className="h-9 px-3 rounded-full bg-surface-container-low hover:bg-surface-container-high text-on-surface font-label-md text-label-md font-semibold transition-all duration-200 active:scale-95" id="langToggle" type="button">
              EN / हि
            </button>
            <button onClick={(e) => { e.preventDefault(); nav('/automation') }} aria-label="Notifications" className="relative w-10 h-10 rounded-full flex items-center justify-center text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface transition-all duration-200 active:scale-95" type="button">
              <span className="material-symbols-outlined" data-icon="notifications">notifications</span>
              <span className="absolute top-2 right-2.5 w-2 h-2 rounded-full bg-error" />
            </button>
          </div>
        </div>
      </header>
      {/* Main Content */}
      <main className="max-w-5xl mx-auto px-4 md:px-6 pt-5 space-y-6">
        {/* Summary Stats Row & Invite Staff Action */}
        <section className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
          {/* Total Staff Card */}
          <div className="md:col-span-4 bg-surface-container-lowest rounded-xl p-4 border border-outline-variant/50 shadow-sm flex items-center justify-between">
            <div>
              <p className="font-label-md text-label-md text-on-surface-variant" data-i18n="total_staff_label">Total Staff</p>
              <p className="font-display-lg-mobile text-display-lg-mobile text-on-surface tabular-nums mt-1">6</p>
            </div>
            <div className="w-12 h-12 rounded-xl bg-surface-container-low flex items-center justify-center text-primary">
              <span className="material-symbols-outlined" data-icon="badge">badge</span>
            </div>
          </div>
          {/* Present Today Card */}
          <div className="md:col-span-4 bg-surface-container-lowest rounded-xl p-4 border border-outline-variant/50 shadow-sm flex items-center justify-between">
            <div>
              <p className="font-label-md text-label-md text-on-surface-variant" data-i18n="present_today_label">Present Today</p>
              <div className="flex items-baseline gap-2 mt-1">
                <p className="font-display-lg-mobile text-display-lg-mobile text-secondary tabular-nums">5</p>
                <span className="font-label-sm text-label-sm text-on-secondary-container bg-secondary-container/50 px-2 py-0.5 rounded-full">1 Absent</span>
              </div>
            </div>
            <div className="w-12 h-12 rounded-xl bg-secondary-container/40 flex items-center justify-center text-secondary">
              <span className="material-symbols-outlined" data-icon="how_to_reg">how_to_reg</span>
            </div>
          </div>
          {/* Prominent Invite Staff Primary Button */}
          <div className="md:col-span-4 flex items-center">
            <button className="w-full min-h-[48px] h-full bg-primary-container hover:bg-primary text-on-primary rounded-xl px-5 py-3 font-label-lg text-label-lg flex items-center justify-center gap-2.5 shadow-md transition-all duration-200 active:scale-95" id="openInviteBtn" type="button">
              <span className="material-symbols-outlined" data-icon="person_add">person_add</span>
              <span data-i18n="invite_staff_btn">Invite staff</span>
            </button>
          </div>
        </section>
        {/* Filter Chips Row */}
        <section className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <button className="filter-chip min-h-[36px] px-4 rounded-full bg-primary-container text-on-primary font-label-md text-label-md transition-all duration-200" data-filter="all" type="button">
              All (6)
            </button>
            <button className="filter-chip min-h-[36px] px-4 rounded-full bg-surface-container-lowest border border-outline-variant/60 text-on-surface-variant hover:bg-surface-container-low font-label-md text-label-md transition-all duration-200" data-filter="present" type="button">
              Present (5)
            </button>
            <button className="filter-chip min-h-[36px] px-4 rounded-full bg-surface-container-lowest border border-outline-variant/60 text-on-surface-variant hover:bg-surface-container-low font-label-md text-label-md transition-all duration-200" data-filter="absent" type="button">
              Absent (1)
            </button>
          </div>
          <p className="font-body-sm text-body-sm text-on-surface-variant" data-i18n="sales_note">
            Today's sales updated live
          </p>
        </section>
        {/* Staff Cards Grid */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4" id="staffGrid">
          {/* Staff Card 1: Ramesh Sharma (Owner) */}
          <article role="button" onClick={(e) => { e.preventDefault(); nav('/staff/1') }} className="staff-card bg-surface-container-lowest rounded-xl p-4 border border-outline-variant/50 shadow-sm flex items-center justify-between gap-4 hover:bg-surface-container-low/40 transition-all duration-200" data-status="present">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="relative shrink-0">
                <img className="w-12 h-12 rounded-full object-cover bg-surface-container" data-alt="A warm, natural portrait of a 48-year-old Indian retail shop owner named Ramesh Sharma wearing a crisp light blue collared shirt in a bright, modern garment store in Jaipur. Soft natural daylight illuminates his confident, friendly expression. The background features neatly folded colorful textiles out of focus, matching a clean, minimalist, trustworthy light-mode fintech aesthetic." src="https://lh3.googleusercontent.com/aida-public/AB6AXuC9XurzPLHf49zCOXsr-btHXXA2x6a-f3TDGfaRBEAHNwXj7VJ_55B50Z4sQDj_ViANS52bYCZ_uL_nhwl7ETevZVjG3scE-WtdGsS2NO0bDpVRJ0bmER7OVLn0jkrXeRYhmJFJ4_fpMPSzILG1pD6T6n_GtNDyqVNgRTiWmIZHSRx6n8CGta3VwVsiGJ1CkehiMvLi9xJF6lfcwMnKUXH4g_2BE3dtCHm9OYfbDUBpEDO6AGo3Fb1sERPFq8rMPg" />
                <span className="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full bg-secondary ring-2 ring-surface-container-lowest" title="Present" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="font-title-md text-title-md text-on-surface truncate">Ramesh Sharma</h2>
                  <span className="px-2.5 py-0.5 rounded-full bg-primary-fixed text-primary font-label-sm text-label-sm">Owner</span>
                </div>
                <div className="flex items-center gap-1.5 mt-1">
                  <span className="w-2 h-2 rounded-full bg-secondary" />
                  <span className="font-body-sm text-body-sm text-secondary font-medium">Present</span>
                </div>
              </div>
            </div>
            <div className="text-right shrink-0">
              <p className="font-label-sm text-label-sm text-on-surface-variant">Today's Sales</p>
              <p className="font-headline-sm text-headline-sm text-on-surface tabular-nums">₹24,800</p>
            </div>
          </article>
          {/* Staff Card 2: Priya Verma (Manager) */}
          <article role="button" onClick={(e) => { e.preventDefault(); nav('/staff/1') }} className="staff-card bg-surface-container-lowest rounded-xl p-4 border border-outline-variant/50 shadow-sm flex items-center justify-between gap-4 hover:bg-surface-container-low/40 transition-all duration-200" data-status="present">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="relative shrink-0">
                <img className="w-12 h-12 rounded-full object-cover bg-surface-container" data-alt="A professional, approachable portrait of a 32-year-old Indian woman named Priya Verma, a retail store manager, wearing a smart pastel kurti in a well-lit modern apparel showroom. Bright, clean indoor lighting creates a calm and organized atmosphere. Soft white and indigo tones in the blurred background complement a minimalist, high-trust light-mode business aesthetic." src="https://lh3.googleusercontent.com/aida-public/AB6AXuDO0pfSDVp-5aG-CClXbPF7-Cc8AB2ghtyxr6xvn7cLUdGrilvupiia0gdDfCMvKj43YbbaixFnnpeTSiECy5KnGnMiuCxLImMLeETliRt_vyqzMClLL8QxgqUZECwLPfVSTfiS5N5BrNAC69TzUQeyD7afTC67oS_XeygVCsl1-70UuedNrX77SOZ6bmArYX2vTfF-M5vsa21WdYNdAxL81NwXjxXXvFnoOStJyeu4TLI6to0aATk2CwHwY0qb1w" />
                <span className="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full bg-secondary ring-2 ring-surface-container-lowest" title="Present" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="font-title-md text-title-md text-on-surface truncate">Priya Verma</h2>
                  <span className="px-2.5 py-0.5 rounded-full bg-tertiary-fixed text-on-tertiary-fixed-variant font-label-sm text-label-sm">Manager</span>
                </div>
                <div className="flex items-center gap-1.5 mt-1">
                  <span className="w-2 h-2 rounded-full bg-secondary" />
                  <span className="font-body-sm text-body-sm text-secondary font-medium">Present</span>
                </div>
              </div>
            </div>
            <div className="text-right shrink-0">
              <p className="font-label-sm text-label-sm text-on-surface-variant">Today's Sales</p>
              <p className="font-headline-sm text-headline-sm text-on-surface tabular-nums">₹18,450</p>
            </div>
          </article>
          {/* Staff Card 3: Amit Patel (Cashier) */}
          <article role="button" onClick={(e) => { e.preventDefault(); nav('/staff/1') }} className="staff-card bg-surface-container-lowest rounded-xl p-4 border border-outline-variant/50 shadow-sm flex items-center justify-between gap-4 hover:bg-surface-container-low/40 transition-all duration-200" data-status="present">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="relative shrink-0">
                <img className="w-12 h-12 rounded-full object-cover bg-surface-container" data-alt="A crisp, friendly portrait of a 27-year-old Indian male cashier named Amit Patel wearing a neat white polo shirt behind a modern billing counter. Bright, even store lighting highlights his attentive and polite smile. The background is softly blurred with clean white surfaces, matching a minimalist, modern Indian retail fintech light-mode aesthetic." src="https://lh3.googleusercontent.com/aida-public/AB6AXuC7G0iomzVbS1xq_5qHCXRQn-PQ1rfz1e7GVSpAd8sz58vzsPEwSMQIM6__OCR-pSRSyvPflzyCdw6bR3sq937ZU5-X2DvSqyMXvVpnkt2fNW5VsnD9zuaAgo7-eR_WYfOnvlni7UrAJ4s_w1ro7pT6WwBE3ztiSjJl4RtjELCEQgxYw0xFNE8hJOp0YCdEYYbziV5N6H3XpR6gxzo8ORUYJYgLf4JgMa4yfDJoWj3VEGwalVsE5I7pmZ5eLp5uPw" />
                <span className="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full bg-secondary ring-2 ring-surface-container-lowest" title="Present" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="font-title-md text-title-md text-on-surface truncate">Amit Patel</h2>
                  <span className="px-2.5 py-0.5 rounded-full bg-surface-container-high text-on-surface-variant font-label-sm text-label-sm">Cashier</span>
                </div>
                <div className="flex items-center gap-1.5 mt-1">
                  <span className="w-2 h-2 rounded-full bg-secondary" />
                  <span className="font-body-sm text-body-sm text-secondary font-medium">Present</span>
                </div>
              </div>
            </div>
            <div className="text-right shrink-0">
              <p className="font-label-sm text-label-sm text-on-surface-variant">Today's Sales</p>
              <p className="font-headline-sm text-headline-sm text-on-surface tabular-nums">₹14,200</p>
            </div>
          </article>
          {/* Staff Card 4: Neha Gupta (Cashier - Absent) */}
          <article role="button" onClick={(e) => { e.preventDefault(); nav('/staff/1') }} className="staff-card bg-surface-container-lowest rounded-xl p-4 border border-outline-variant/50 shadow-sm flex items-center justify-between gap-4 hover:bg-surface-container-low/40 transition-all duration-200" data-status="absent">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="relative shrink-0">
                <img className="w-12 h-12 rounded-full object-cover bg-surface-container opacity-75" data-alt="A clean, natural portrait of a 25-year-old Indian woman named Neha Gupta, a retail cashier, wearing a neat navy blue top in a bright boutique setting. Soft, high-key lighting gives a calm and professional feel. The minimalist blurred background features neutral off-white tones that harmonize with a modern light-mode business UI." src="https://lh3.googleusercontent.com/aida-public/AB6AXuDksV2ZcQRlVtLRHzuhXm-ShhVRvATwHIJpaQjgVU0aI1wHTlHeLslYPWlvOvAJIqqxnuk_EQo5Nwc9zsX_KQ-arGm_fGLLIHSo9pYIEkdYBuzinL_ltyWgDiYza6nRZRMRNPN_i0v-jeXoDGtJRk5rdlaNjOH5lvauglU3d-Ag1mV7DfA6fsXYm2kp--tbChaICpiPVVQflwu4krjeOuSmfMN9FjbP9pi6bBksRKHaA4V-KXxxEer3rxdx_vTYBg" />
                <span className="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full bg-error ring-2 ring-surface-container-lowest" title="Absent" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="font-title-md text-title-md text-on-surface truncate">Neha Gupta</h2>
                  <span className="px-2.5 py-0.5 rounded-full bg-surface-container-high text-on-surface-variant font-label-sm text-label-sm">Cashier</span>
                </div>
                <div className="flex items-center gap-1.5 mt-1">
                  <span className="w-2 h-2 rounded-full bg-error" />
                  <span className="font-body-sm text-body-sm text-error font-medium">Absent</span>
                </div>
              </div>
            </div>
            <div className="text-right shrink-0">
              <p className="font-label-sm text-label-sm text-on-surface-variant">Today's Sales</p>
              <p className="font-headline-sm text-headline-sm text-on-surface-variant tabular-nums">₹0</p>
            </div>
          </article>
          {/* Staff Card 5: Vikram Rathore (Cashier) */}
          <article role="button" onClick={(e) => { e.preventDefault(); nav('/staff/1') }} className="staff-card bg-surface-container-lowest rounded-xl p-4 border border-outline-variant/50 shadow-sm flex items-center justify-between gap-4 hover:bg-surface-container-low/40 transition-all duration-200" data-status="present">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="relative shrink-0">
                <img className="w-12 h-12 rounded-full object-cover bg-surface-container" data-alt="A realistic, high-key portrait of a 30-year-old Indian man named Vikram Rathore wearing a clean grey casual button-down shirt inside a bright garment shop in Jaipur. Natural daylight and soft shadows create a trustworthy, calm mood. The background is softly out of focus with crisp white shelving, fitting a modern light-mode fintech aesthetic." src="https://lh3.googleusercontent.com/aida-public/AB6AXuBV59salAWGH4J6sBGgXRZ7tRyjiePjQJatHOWWLPXBnsxD9Pf3MEtF3Q2CVvhpJC0BX6D4qnZu4uKsjy-XXqwjvjhtUtAfBA69DcFuxCCBTGLM008TaSEPhbAg9L6mUHUkH9cxiv4YDBeh6BjHM2dJa52wXOq5CXq2foYHkMVUVohj_jM566CdKmij17XjeAxHv1BNDXDrkv8o8yPHjse1YtYO_1OLWNXtzX108n3BloQycN6FBYscxhs2uVUCug" />
                <span className="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full bg-secondary ring-2 ring-surface-container-lowest" title="Present" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="font-title-md text-title-md text-on-surface truncate">Vikram Rathore</h2>
                  <span className="px-2.5 py-0.5 rounded-full bg-surface-container-high text-on-surface-variant font-label-sm text-label-sm">Cashier</span>
                </div>
                <div className="flex items-center gap-1.5 mt-1">
                  <span className="w-2 h-2 rounded-full bg-secondary" />
                  <span className="font-body-sm text-body-sm text-secondary font-medium">Present</span>
                </div>
              </div>
            </div>
            <div className="text-right shrink-0">
              <p className="font-label-sm text-label-sm text-on-surface-variant">Today's Sales</p>
              <p className="font-headline-sm text-headline-sm text-on-surface tabular-nums">₹11,650</p>
            </div>
          </article>
          {/* Staff Card 6: Sunita Meena (Cashier) */}
          <article role="button" onClick={(e) => { e.preventDefault(); nav('/staff/1') }} className="staff-card bg-surface-container-lowest rounded-xl p-4 border border-outline-variant/50 shadow-sm flex items-center justify-between gap-4 hover:bg-surface-container-low/40 transition-all duration-200" data-status="present">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="relative shrink-0">
                <img className="w-12 h-12 rounded-full object-cover bg-surface-container" data-alt="A warm, clear portrait of a 28-year-old Indian woman named Sunita Meena wearing a simple, neat cotton kurta in a brightly lit retail garment store. Soft, even lighting emphasizes her friendly and reliable demeanor. The clean, minimalist background in off-white and soft indigo hues aligns with a calm light-mode business management interface." src="https://lh3.googleusercontent.com/aida-public/AB6AXuB_j9wfQAFRqRBb7TivNBPaHMvUjJmj43j1QE1RI910OgzEhebxHkI9Dld5w_sX5ktC7ut-9BoBbP-GYrRFU1J0S5tIww04ZkrkGBNWq71EeUnrbl3_QlyfTorqSfJimy4PF4aHXtJQGbEx8wPMXeY2Pk39jyz36Aak0v2ea1OtsokHwg2KaKlqh9X9L9aLvvlctYtSsLItdjwpMxzAU515CIyaep4kjLG9kqt2YEOkGh2gvFhoFl4xIDwcSUuUDg" />
                <span className="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full bg-secondary ring-2 ring-surface-container-lowest" title="Present" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="font-title-md text-title-md text-on-surface truncate">Sunita Meena</h2>
                  <span className="px-2.5 py-0.5 rounded-full bg-surface-container-high text-on-surface-variant font-label-sm text-label-sm">Cashier</span>
                </div>
                <div className="flex items-center gap-1.5 mt-1">
                  <span className="w-2 h-2 rounded-full bg-secondary" />
                  <span className="font-body-sm text-body-sm text-secondary font-medium">Present</span>
                </div>
              </div>
            </div>
            <div className="text-right shrink-0">
              <p className="font-label-sm text-label-sm text-on-surface-variant">Today's Sales</p>
              <p className="font-headline-sm text-headline-sm text-on-surface tabular-nums">₹9,300</p>
            </div>
          </article>
        </section>
      </main>
      {/* Invite Staff by Mobile Number Modal */}
      <div className="fixed inset-0 z-50 hidden items-end md:items-center justify-center bg-on-background/40 backdrop-blur-xs p-0 md:p-4" id="inviteModal">
        <div className="bg-surface-container-lowest w-full md:max-w-md rounded-t-xl md:rounded-xl p-6 shadow-xl space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-headline-sm text-headline-sm text-on-surface">Invite Staff Member</h3>
              <p className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">Send an SMS invite to join Sharma Garments</p>
            </div>
            <button className="w-9 h-9 rounded-full flex items-center justify-center text-on-surface-variant hover:bg-surface-container-low" id="closeInviteBtn" type="button">
              <span className="material-symbols-outlined" data-icon="close">close</span>
            </button>
          </div>
          <form onSubmit={e => e.preventDefault()} className="space-y-4" id="inviteForm">
            <div>
              <label className="block font-label-md text-label-md text-on-surface mb-1.5" htmlFor="staffMobile">Mobile Number</label>
              <div className="flex items-center min-h-[48px] rounded-xl border border-outline-variant bg-surface-container-lowest px-3 focus-within:border-primary-container focus-within:ring-1 focus-within:ring-primary-container">
                <span className="font-body-md text-body-md text-on-surface-variant pr-2 border-r border-outline-variant/60">+91</span>
                <input className="w-full border-0 bg-transparent focus:ring-0 font-body-md text-body-md text-on-surface pl-3 tabular-nums" id="staffMobile" maxLength={10} pattern="[0-9]{10}" placeholder="98290 12345" required type="tel" />
              </div>
            </div>
            <div>
              <label className="block font-label-md text-label-md text-on-surface mb-1.5">Assign Role</label>
              <div className="grid grid-cols-2 gap-2">
                <label className="cursor-pointer">
                  <input defaultChecked className="peer sr-only" name="role" type="radio" defaultValue="Cashier" />
                  <div className="min-h-[48px] rounded-xl border border-outline-variant peer-checked:border-primary-container peer-checked:bg-primary-fixed/50 peer-checked:text-primary flex items-center justify-center font-label-lg text-label-lg text-on-surface-variant transition-all">
                    Cashier
                  </div>
                </label>
                <label className="cursor-pointer">
                  <input className="peer sr-only" name="role" type="radio" defaultValue="Manager" />
                  <div className="min-h-[48px] rounded-xl border border-outline-variant peer-checked:border-primary-container peer-checked:bg-primary-fixed/50 peer-checked:text-primary flex items-center justify-center font-label-lg text-label-lg text-on-surface-variant transition-all">
                    Manager
                  </div>
                </label>
              </div>
            </div>
            <button className="w-full min-h-[48px] bg-primary-container hover:bg-primary text-on-primary rounded-xl font-label-lg text-label-lg flex items-center justify-center gap-2 transition-all active:scale-95" type="submit">
              <span className="material-symbols-outlined" data-icon="send">send</span>
              <span>Send Invite via SMS</span>
            </button>
          </form>
        </div>
      </div>
      {/* Toast Notification */}
      <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 hidden bg-inverse-surface text-inverse-on-surface px-4 py-2.5 rounded-xl shadow-lg font-body-md text-body-md flex items-center gap-2" id="toast">
        <span className="material-symbols-outlined text-secondary-fixed" data-icon="check_circle">check_circle</span>
        <span id="toastMsg">Invite sent!</span>
      </div>
      {/* BottomNavBar (Mobile Only) */}
      <nav className="fixed bottom-0 left-0 w-full z-50 flex justify-around items-center px-2 py-2 bg-surface-container-lowest dark:bg-inverse-surface shadow-sm dark:shadow-none md:hidden">
        <a onClick={(e) => { e.preventDefault(); nav('/') }} className="flex flex-col items-center justify-center text-on-surface-variant dark:text-surface-variant px-3 py-1.5 hover:bg-surface-container-low dark:hover:bg-surface-container-high hover:text-on-surface dark:hover:text-inverse-on-surface active:scale-95 transition-all duration-200" href="#">
          <span className="material-symbols-outlined" data-icon="home">home</span>
          <span className="font-label-sm text-label-sm mt-0.5">Home</span>
        </a>
        <a onClick={(e) => { e.preventDefault(); nav('/billing') }} className="flex flex-col items-center justify-center text-on-surface-variant dark:text-surface-variant px-3 py-1.5 hover:bg-surface-container-low dark:hover:bg-surface-container-high hover:text-on-surface dark:hover:text-inverse-on-surface active:scale-95 transition-all duration-200" href="#">
          <span className="material-symbols-outlined" data-icon="receipt_long">receipt_long</span>
          <span className="font-label-sm text-label-sm mt-0.5">Billing</span>
        </a>
        <a onClick={(e) => { e.preventDefault(); nav('/stock') }} className="flex flex-col items-center justify-center text-on-surface-variant dark:text-surface-variant px-3 py-1.5 hover:bg-surface-container-low dark:hover:bg-surface-container-high hover:text-on-surface dark:hover:text-inverse-on-surface active:scale-95 transition-all duration-200" href="#">
          <span className="material-symbols-outlined" data-icon="inventory_2">inventory_2</span>
          <span className="font-label-sm text-label-sm mt-0.5">Stock</span>
        </a>
        <a onClick={(e) => { e.preventDefault(); nav('/customers') }} className="flex flex-col items-center justify-center text-on-surface-variant dark:text-surface-variant px-3 py-1.5 hover:bg-surface-container-low dark:hover:bg-surface-container-high hover:text-on-surface dark:hover:text-inverse-on-surface active:scale-95 transition-all duration-200" href="#">
          <span className="material-symbols-outlined" data-icon="group">group</span>
          <span className="font-label-sm text-label-sm mt-0.5">Customers</span>
        </a>
        <a onClick={(e) => { e.preventDefault(); nav('/more') }} className="flex flex-col items-center justify-center bg-primary-fixed dark:bg-primary-container text-primary dark:text-on-primary-container rounded-xl px-3 py-1.5 active:scale-95 transition-all duration-200" href="#">
          <span className="material-symbols-outlined" data-icon="menu">menu</span>
          <span className="font-label-sm text-label-sm mt-0.5">More</span>
        </a>
      </nav>
    </div>
    
  )
}
