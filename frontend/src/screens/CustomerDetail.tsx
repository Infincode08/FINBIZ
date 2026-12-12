import { useNavigate } from 'react-router-dom'
// Stitch screen: M Customer Detail - Rakesh Jain
export default function CustomerDetail() {
  const nav = useNavigate()
  return (
    <div className="bg-background text-on-surface min-h-screen antialiased">
      {/* Mobile App Container */}
      <div className="max-w-md mx-auto min-h-screen flex flex-col bg-background">
        {/* Top App Bar (Task-Focused Sub-page: Back arrow + Title + Call & WhatsApp) */}
        <header className="sticky top-0 z-40 bg-surface-container-lowest shadow-sm px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button onClick={(e) => { e.preventDefault(); nav(-1) }} aria-label="Go back" className="w-10 h-10 -ml-2 rounded-full flex items-center justify-center text-on-surface hover:bg-surface-container-low active:scale-95 transition-all duration-200" type="button">
              <span className="material-symbols-outlined text-[22px]">arrow_back</span>
            </button>
            <h1 className="font-headline-sm text-headline-sm text-on-surface font-bold tracking-tight">Customer Details</h1>
          </div>
          <div className="flex items-center gap-1">
            <a aria-label="Call Rakesh Jain" className="w-10 h-10 rounded-full flex items-center justify-center text-primary-container hover:bg-surface-container-low active:scale-95 transition-all duration-200" href="tel:+919829011234">
              <span className="material-symbols-outlined text-[22px]">call</span>
            </a>
            <button aria-label="WhatsApp Rakesh Jain" className="w-10 h-10 rounded-full flex items-center justify-center text-secondary hover:bg-secondary-container/30 active:scale-95 transition-all duration-200" type="button">
              <span className="material-symbols-outlined text-[22px]">chat</span>
            </button>
          </div>
        </header>
        {/* Main Content Canvas */}
        <main className="flex-1 px-4 py-4 space-y-4 pb-8">
          {/* Profile Header Card */}
          <section className="bg-surface-container-lowest rounded-xl p-4 border border-outline-variant/40 shadow-sm">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-full bg-primary-fixed text-on-primary-fixed-variant flex items-center justify-center shrink-0">
                <span className="font-headline-md text-headline-md font-bold">RJ</span>
              </div>
              <div className="flex-1 min-w-0">
                <h2 className="font-headline-sm text-headline-sm text-on-surface truncate">Rakesh Jain</h2>
                <p className="font-body-md text-body-md text-on-surface-variant tabular-nums mt-0.5">+91 98290 11234</p>
                <div className="flex flex-wrap items-center gap-2 mt-2.5">
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-primary-fixed text-on-primary-fixed-variant font-label-md text-label-md">
                    Regular
                  </span>
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-tertiary-fixed text-on-tertiary-fixed-variant font-label-md text-label-md">
                    Udhaar due
                  </span>
                </div>
              </div>
            </div>
          </section>
          {/* Stats Row (2x2 Compact Bento Grid) */}
          <section aria-label="Customer Summary" className="grid grid-cols-2 gap-3">
            <div className="bg-surface-container-lowest rounded-xl p-3.5 border border-outline-variant/40 shadow-sm">
              <p className="font-label-md text-label-md text-on-surface-variant">Visits</p>
              <p className="font-headline-md text-headline-md text-on-surface tabular-nums mt-1">12</p>
            </div>
            <div className="bg-surface-container-lowest rounded-xl p-3.5 border border-outline-variant/40 shadow-sm">
              <p className="font-label-md text-label-md text-on-surface-variant">Spent</p>
              <p className="font-headline-md text-headline-md text-on-surface tabular-nums mt-1">₹24,500</p>
            </div>
            <div className="bg-surface-container-lowest rounded-xl p-3.5 border border-outline-variant/40 shadow-sm">
              <p className="font-label-md text-label-md text-on-surface-variant">Average bill</p>
              <p className="font-headline-md text-headline-md text-on-surface tabular-nums mt-1">₹2,040</p>
            </div>
            <div className="bg-tertiary-fixed/45 rounded-xl p-3.5 border border-tertiary-fixed-dim shadow-sm">
              <p className="font-label-md text-label-md text-on-tertiary-fixed-variant">Udhaar balance</p>
              <p className="font-headline-md text-headline-md text-tertiary tabular-nums mt-1">₹3,200</p>
            </div>
          </section>
          {/* Action Buttons */}
          <section className="grid grid-cols-1 gap-2.5">
            <button className="w-full min-h-[48px] px-4 rounded-xl bg-primary-container text-on-primary font-label-lg text-label-lg flex items-center justify-center gap-2 shadow-sm hover:bg-primary active:scale-[0.98] transition-all duration-200" type="button">
              <span className="material-symbols-outlined text-[20px]">payments</span>
              <span>Record payment received</span>
            </button>
            <button className="w-full min-h-[48px] px-4 rounded-xl bg-surface-container-lowest text-on-surface border border-outline-variant font-label-lg text-label-lg flex items-center justify-center gap-2 hover:bg-surface-container-low active:scale-[0.98] transition-all duration-200" type="button">
              <span className="material-symbols-outlined text-[20px] text-primary-container">send</span>
              <span>Send statement</span>
            </button>
          </section>
          {/* Auto Reminder Card */}
          <section className="bg-surface-container-lowest rounded-xl p-4 border border-outline-variant/40 shadow-sm space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1.5">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-tertiary-fixed text-on-tertiary-fixed-variant font-label-sm text-label-sm">
                  <span className="material-symbols-outlined text-[14px]" style={{fontVariationSettings: '"FILL" 1'}}>bolt</span>
                  <span>Auto</span>
                </span>
                <p className="font-title-md text-title-md text-on-surface">Auto reminder every Monday 10 AM</p>
              </div>
              {/* Interactive Toggle Switch */}
              <button aria-checked="true" aria-label="Toggle auto reminder" className="relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent bg-primary-container transition-colors duration-200 ease-in-out focus:outline-none mt-1" id="auto-reminder-toggle" role="switch" type="button">
                <span className="pointer-events-none inline-block h-6 w-6 transform rounded-full bg-on-primary shadow-sm ring-0 transition duration-200 ease-in-out translate-x-5" id="auto-reminder-knob" />
              </button>
            </div>
            {/* Embedded WhatsApp Message Preview Box */}
            <div className="rounded-xl bg-secondary-container/25 border border-secondary-fixed-dim/50 p-3.5 transition-opacity duration-200" id="whatsapp-preview">
              <div className="flex items-center gap-1.5 mb-1">
                <span className="material-symbols-outlined text-[16px] text-secondary">chat</span>
                <span className="font-label-sm text-label-sm text-secondary">WhatsApp Preview</span>
              </div>
              <p className="font-body-md text-body-md text-on-secondary-fixed">
                "Namaste Rakesh ji, your balance at Sharma Garments is ₹3,200."
              </p>
            </div>
          </section>
          {/* Khata Ledger Timeline */}
          <section className="space-y-3 pt-1">
            <div className="flex items-center justify-between">
              <h3 className="font-title-md text-title-md text-on-surface">Khata Ledger</h3>
              <span className="font-label-md text-label-md text-on-surface-variant">Recent entries</span>
            </div>
            <div className="bg-surface-container-lowest rounded-xl border border-outline-variant/40 shadow-sm divide-y divide-outline-variant/30">
              {/* Entry 1 */}
              <div className="p-4 flex items-center justify-between gap-3 min-h-[64px]">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-error-container/60 text-error flex items-center justify-center shrink-0 mt-0.5">
                    <span className="material-symbols-outlined text-[18px]">receipt_long</span>
                  </div>
                  <div className="min-w-0">
                    <p className="font-label-lg text-label-lg text-on-surface truncate">Bill SG/26-27/0410</p>
                    <p className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">10 Dec • Credit (Udhaar)</p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-label-lg text-label-lg text-error tabular-nums">+₹3,200</p>
                  <p className="font-body-sm text-body-sm text-on-surface-variant tabular-nums mt-0.5">Bal: ₹3,200</p>
                </div>
              </div>
              {/* Entry 2 */}
              <div className="p-4 flex items-center justify-between gap-3 min-h-[64px]">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-secondary-container/40 text-secondary flex items-center justify-center shrink-0 mt-0.5">
                    <span className="material-symbols-outlined text-[18px]">payments</span>
                  </div>
                  <div className="min-w-0">
                    <p className="font-label-lg text-label-lg text-on-surface truncate">Payment Received (UPI)</p>
                    <p className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">2 Dec • Settled</p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-label-lg text-label-lg text-secondary tabular-nums">−₹2,000</p>
                  <p className="font-body-sm text-body-sm text-on-surface-variant tabular-nums mt-0.5">Bal: ₹0</p>
                </div>
              </div>
              {/* Entry 3 */}
              <div className="p-4 flex items-center justify-between gap-3 min-h-[64px]">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-error-container/60 text-error flex items-center justify-center shrink-0 mt-0.5">
                    <span className="material-symbols-outlined text-[18px]">receipt_long</span>
                  </div>
                  <div className="min-w-0">
                    <p className="font-label-lg text-label-lg text-on-surface truncate">Bill SG/26-27/0388</p>
                    <p className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">25 Nov • Credit (Udhaar)</p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-label-lg text-label-lg text-error tabular-nums">+₹2,000</p>
                  <p className="font-body-sm text-body-sm text-on-surface-variant tabular-nums mt-0.5">Bal: ₹2,000</p>
                </div>
              </div>
            </div>
          </section>
        </main>
      </div>
      {/* Subtle Toast Feedback */}
      <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-full bg-inverse-surface text-inverse-on-surface font-body-sm text-body-sm shadow-lg opacity-0 pointer-events-none transition-opacity duration-200 whitespace-nowrap" id="toast">
      </div>
    </div>
    
  )
}
