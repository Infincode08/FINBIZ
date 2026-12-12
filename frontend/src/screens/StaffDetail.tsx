import { useNavigate } from 'react-router-dom'
// Stitch screen: M Staff Detail - Sharma Garments
export default function StaffDetail() {
  const nav = useNavigate()
  return (
    <div className="bg-background text-on-background min-h-screen flex flex-col">
      {/* Top App Bar (Task-Focused Sub-page) */}
      <header className="sticky top-0 z-40 bg-surface-container-lowest shadow-sm w-full">
        <div className="max-w-3xl mx-auto flex justify-between items-center px-4 py-3">
          <div className="flex items-center gap-3">
            <button onClick={(e) => { e.preventDefault(); nav(-1) }} aria-label="Go back" className="w-10 h-10 rounded-full flex items-center justify-center text-on-surface hover:bg-surface-container-low active:scale-95 transition-all duration-200" type="button">
              <span className="material-symbols-outlined" data-icon="arrow_back">arrow_back</span>
            </button>
            <div>
              <h1 className="font-headline-sm text-headline-sm text-on-surface font-bold tracking-tight">Staff Details</h1>
              <p className="font-label-sm text-label-sm text-on-surface-variant">Sharma Garments, Jaipur</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <a aria-label="Call Priya Verma" className="w-10 h-10 rounded-full flex items-center justify-center bg-primary-fixed text-primary hover:bg-primary-fixed-dim active:scale-95 transition-all duration-200" href="tel:+919829045123">
              <span className="material-symbols-outlined" data-icon="call">call</span>
            </a>
            <button onClick={(e) => { e.preventDefault(); nav('/staff/permissions') }} aria-label="Edit staff details" className="w-10 h-10 rounded-full flex items-center justify-center bg-surface-container-low text-on-surface hover:bg-surface-container-high active:scale-95 transition-all duration-200" type="button">
              <span className="material-symbols-outlined" data-icon="edit">edit</span>
            </button>
          </div>
        </div>
      </header>
      {/* Main Content */}
      <main className="flex-1 w-full max-w-3xl mx-auto px-4 py-6 space-y-6">
        {/* Staff Profile Header Card */}
        <section className="bg-surface-container-lowest rounded-xl p-5 border border-outline-variant/40 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="relative shrink-0">
                <img className="w-16 h-16 sm:w-20 sm:h-20 rounded-full object-cover border-2 border-primary-fixed" data-alt="A professional, warm portrait of an Indian woman in her early thirties wearing a neat pastel kurta in a bright, modern retail garment boutique. Soft natural daylight illuminates her confident, friendly expression, with subtle blurred clothing racks in the background. Clean, minimalist corporate fintech aesthetic with crisp focus and light-mode tones." src="https://lh3.googleusercontent.com/aida-public/AB6AXuCQHccQtl5KS__MXKGlD6kMxm2Tz2TEyLe3Ipr-5scUIOYlyUPyrEgeodV8WDktFfqdC4QQPdVa5fcsjdouHg5s71R2mAUmQxJl8aUrDnUCtj4V_qDyS592oBhGj7H3VV8S29KfZ6O5ziFcXOHGfRyALNQ4if6SGNO_k2QggGeGHHhE57AGgyEbcku6LGxxZ4jou5ex6PNcLosi_0UwYjyvleQNZP4Z50C3RggvdLl2Z1tT2ppMaJs5zDQM-U7GBA" />
                <span className="absolute bottom-0.5 right-0.5 w-4 h-4 rounded-full bg-secondary border-2 border-surface-container-lowest" title="Online / Present" />
              </div>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-headline-md text-headline-md text-on-surface">Priya Verma</h2>
                  <span className="px-2.5 py-0.5 rounded-full bg-primary-fixed text-primary font-label-sm text-label-sm">Manager</span>
                </div>
                <div className="flex items-center gap-1.5 text-on-surface-variant font-body-md text-body-md">
                  <span className="material-symbols-outlined text-[18px]" data-icon="phone_iphone">phone_iphone</span>
                  <span className="tabular-nums">+91 98290 45123</span>
                </div>
              </div>
            </div>
            {/* Present/Absent Status Badge */}
            <div className="flex items-center sm:self-start">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-secondary-container text-on-secondary-container font-label-md text-label-md">
                <span className="w-2 h-2 rounded-full bg-secondary" />
                Present Today
              </span>
            </div>
          </div>
        </section>
        {/* Performance Metrics Grid (2x2 Bento) */}
        <section aria-labelledby="performance-heading" className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-title-md text-title-md text-on-surface" id="performance-heading">This Month's Performance</h3>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-tertiary-fixed text-on-tertiary-fixed font-label-sm text-label-sm">
              <span className="material-symbols-outlined text-[14px]" data-icon="bolt">bolt</span>
              Auto
            </span>
          </div>
          <div className="grid grid-cols-2 gap-4">
            {/* Sales this month */}
            <div className="bg-surface-container-lowest rounded-xl p-4 border border-outline-variant/40 shadow-sm flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between">
                <span className="font-label-md text-label-md text-on-surface-variant">Sales this month</span>
                <span className="w-8 h-8 rounded-lg bg-primary-fixed text-primary flex items-center justify-center">
                  <span className="material-symbols-outlined text-[18px]" data-icon="trending_up">trending_up</span>
                </span>
              </div>
              <div>
                <p className="font-headline-lg text-headline-lg text-on-surface tabular-nums">₹1,24,000</p>
                <p className="font-body-sm text-body-sm text-secondary mt-0.5">+12% vs last month</p>
              </div>
            </div>
            {/* Commission */}
            <div className="bg-surface-container-lowest rounded-xl p-4 border border-outline-variant/40 shadow-sm flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between">
                <span className="font-label-md text-label-md text-on-surface-variant">Commission</span>
                <span className="w-8 h-8 rounded-lg bg-secondary-container text-on-secondary-container flex items-center justify-center">
                  <span className="material-symbols-outlined text-[18px]" data-icon="payments">payments</span>
                </span>
              </div>
              <div>
                <p className="font-headline-lg text-headline-lg text-on-surface tabular-nums">₹2,480</p>
                <p className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">2% on net sales</p>
              </div>
            </div>
            {/* Bills made */}
            <div className="bg-surface-container-lowest rounded-xl p-4 border border-outline-variant/40 shadow-sm flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between">
                <span className="font-label-md text-label-md text-on-surface-variant">Bills made</span>
                <span className="w-8 h-8 rounded-lg bg-surface-container-high text-primary flex items-center justify-center">
                  <span className="material-symbols-outlined text-[18px]" data-icon="receipt_long">receipt_long</span>
                </span>
              </div>
              <div>
                <p className="font-headline-lg text-headline-lg text-on-surface tabular-nums">142</p>
                <p className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">Avg ₹873 / bill</p>
              </div>
            </div>
            {/* Discounts given */}
            <div className="bg-surface-container-lowest rounded-xl p-4 border border-outline-variant/40 shadow-sm flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between">
                <span className="font-label-md text-label-md text-on-surface-variant">Discounts given</span>
                <span className="w-8 h-8 rounded-lg bg-tertiary-fixed text-on-tertiary-fixed flex items-center justify-center">
                  <span className="material-symbols-outlined text-[18px]" data-icon="sell">sell</span>
                </span>
              </div>
              <div>
                <p className="font-headline-lg text-headline-lg text-on-surface tabular-nums">₹3,150</p>
                <p className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">2.5% of gross</p>
              </div>
            </div>
          </div>
        </section>
        {/* Attendance Calendar Card */}
        <section aria-labelledby="attendance-heading" className="bg-surface-container-lowest rounded-xl p-5 border border-outline-variant/40 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-title-md text-title-md text-on-surface" id="attendance-heading">Attendance Calendar</h3>
              <p className="font-body-sm text-body-sm text-on-surface-variant">October 2023</p>
            </div>
            {/* Summary Count Badges */}
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-secondary-container text-on-secondary-container font-label-md text-label-md tabular-nums">
                <span className="w-2 h-2 rounded-full bg-secondary" />
                24 Present
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-error-container text-on-error-container font-label-md text-label-md tabular-nums">
                <span className="w-2 h-2 rounded-full bg-error" />
                2 Absent
              </span>
            </div>
          </div>
          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-1 text-center pt-1">
            <span className="font-label-sm text-label-sm text-on-surface-variant py-1">Sun</span>
            <span className="font-label-sm text-label-sm text-on-surface-variant py-1">Mon</span>
            <span className="font-label-sm text-label-sm text-on-surface-variant py-1">Tue</span>
            <span className="font-label-sm text-label-sm text-on-surface-variant py-1">Wed</span>
            <span className="font-label-sm text-label-sm text-on-surface-variant py-1">Thu</span>
            <span className="font-label-sm text-label-sm text-on-surface-variant py-1">Fri</span>
            <span className="font-label-sm text-label-sm text-on-surface-variant py-1">Sat</span>
          </div>
          {/* Calendar Days Grid (Populated cleanly) */}
          <div className="grid grid-cols-7 gap-1.5 text-center" id="calendar-grid">
            {/* Days injected via JS for clean structure */}
          </div>
          {/* Selected Day Detail Footer */}
          <div className="pt-3 border-t border-outline-variant/40 flex items-center justify-between text-on-surface-variant font-body-sm text-body-sm" id="day-detail">
            <span>Tap any date to view check-in status</span>
            <span className="font-label-md text-label-md text-primary">Shift: 10:00 AM – 8:30 PM</span>
          </div>
        </section>
      </main>
    </div>
    
  )
}
