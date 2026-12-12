import { useNavigate } from 'react-router-dom'
// Stitch screen: M TV Display - Token Queue
export default function TokenTv() {
  const nav = useNavigate()
  return (
    <div className="bg-surface text-on-surface min-h-screen w-full flex flex-col justify-between p-8 lg:p-12 overflow-hidden select-none">
      {/* Subtle Header */}
      <header className="flex items-center justify-between w-full pb-6">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-primary-fixed flex items-center justify-center text-primary">
            <span className="material-symbols-outlined text-3xl">storefront</span>
          </div>
          <div>
            <h1 className="font-headline-lg text-headline-lg text-on-surface tracking-tight">Sharma Garments, Jaipur</h1>
            <div className="flex items-center gap-2 mt-0.5">
              <span className="inline-block w-2.5 h-2.5 rounded-full bg-secondary animate-pulse" />
              <span className="font-body-md text-body-md text-on-surface-variant">Billing &amp; Pickup Queue • Live</span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-6 bg-surface-container-lowest px-6 py-3 rounded-xl border border-outline-variant/40 tv-card-shadow">
          <div className="text-right">
            <div className="font-headline-lg text-headline-lg text-on-surface tabular-nums" id="live-time">--:-- --</div>
            <div className="font-body-sm text-body-sm text-on-surface-variant" id="live-date">---, -- --- ----</div>
          </div>
          <span className="material-symbols-outlined text-primary text-3xl">schedule</span>
        </div>
      </header>
      {/* Main 16:9 Content Grid */}
      <main className="grid grid-cols-12 gap-8 lg:gap-10 flex-1 items-stretch my-2">
        {/* Center / Main Focus: NOW SERVING Hero Card */}
        <section role="button" onClick={(e) => { e.preventDefault(); nav(-1) }} className="col-span-12 lg:col-span-7 bg-primary-container text-on-primary rounded-xl p-10 lg:p-14 flex flex-col justify-between tv-hero-shadow relative overflow-hidden">
          {/* Subtle decorative background glow */}
          <div className="absolute -right-24 -top-24 w-96 h-96 rounded-full bg-surface-tint opacity-20 pointer-events-none" />
          <div className="absolute -left-16 -bottom-16 w-72 h-72 rounded-full bg-primary opacity-30 pointer-events-none" />
          <div className="flex items-center justify-between relative z-10">
            <div className="inline-flex items-center gap-3 bg-on-primary/15 backdrop-blur-sm px-5 py-2.5 rounded-full">
              <span className="w-3 h-3 rounded-full bg-secondary-fixed animate-ping" />
              <span className="font-headline-md text-headline-md tracking-widest text-on-primary">NOW SERVING</span>
            </div>
            <span className="font-title-md text-title-md text-primary-fixed">Token No.</span>
          </div>
          <div className="flex flex-col items-center justify-center my-auto py-6 relative z-10">
            <div className="tv-hero-number text-on-primary">24</div>
          </div>
          <div className="flex items-center justify-between pt-6 border-t border-on-primary/20 relative z-10">
            <div className="flex items-center gap-3">
              <span className="material-symbols-outlined text-primary-fixed text-3xl">point_of_sale</span>
              <div>
                <p className="font-headline-sm text-headline-sm text-on-primary">Counter 01 — Billing &amp; Pickup</p>
                <p className="font-body-md text-body-md text-primary-fixed">कृपया काउंटर 01 पर आएं • Please proceed to Counter 01</p>
              </div>
            </div>
          </div>
        </section>
        {/* Right Section: NEXT IN QUEUE */}
        <section role="button" onClick={(e) => { e.preventDefault(); nav(-1) }} className="col-span-12 lg:col-span-5 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-headline-md text-headline-md text-on-surface tracking-wide">NEXT IN QUEUE</h2>
            <span className="font-label-lg text-label-lg bg-surface-container-high text-primary px-3.5 py-1.5 rounded-full">3 Waiting</span>
          </div>
          <div className="flex flex-col gap-5 flex-1 justify-between">
            {/* Token #25 */}
            <div className="bg-surface-container-lowest rounded-xl p-6 lg:p-8 border border-outline-variant/50 tv-card-shadow flex items-center justify-between flex-1">
              <div className="flex items-center gap-6">
                <div className="w-16 h-16 rounded-xl bg-primary-fixed flex items-center justify-center text-primary">
                  <span className="material-symbols-outlined text-3xl">confirmation_number</span>
                </div>
                <div>
                  <div className="tv-queue-number text-on-surface">#25</div>
                  <p className="font-body-md text-body-md text-on-surface-variant mt-1">Counter 01 • Billing</p>
                </div>
              </div>
              <span className="font-label-lg text-label-lg bg-secondary-container text-on-secondary-fixed-variant px-4 py-2 rounded-full">Next Up</span>
            </div>
            {/* Token #26 */}
            <div className="bg-surface-container-lowest rounded-xl p-6 lg:p-8 border border-outline-variant/50 tv-card-shadow flex items-center justify-between flex-1">
              <div className="flex items-center gap-6">
                <div className="w-16 h-16 rounded-xl bg-surface-container-low flex items-center justify-center text-on-surface-variant">
                  <span className="material-symbols-outlined text-3xl">confirmation_number</span>
                </div>
                <div>
                  <div className="tv-queue-number text-on-surface">#26</div>
                  <p className="font-body-md text-body-md text-on-surface-variant mt-1">Est. wait ~3 mins</p>
                </div>
              </div>
              <span className="font-label-lg text-label-lg bg-surface-container text-on-surface-variant px-4 py-2 rounded-full">Waiting</span>
            </div>
            {/* Token #27 */}
            <div className="bg-surface-container-lowest rounded-xl p-6 lg:p-8 border border-outline-variant/50 tv-card-shadow flex items-center justify-between flex-1">
              <div className="flex items-center gap-6">
                <div className="w-16 h-16 rounded-xl bg-surface-container-low flex items-center justify-center text-on-surface-variant">
                  <span className="material-symbols-outlined text-3xl">confirmation_number</span>
                </div>
                <div>
                  <div className="tv-queue-number text-on-surface">#27</div>
                  <p className="font-body-md text-body-md text-on-surface-variant mt-1">Est. wait ~6 mins</p>
                </div>
              </div>
              <span className="font-label-lg text-label-lg bg-surface-container text-on-surface-variant px-4 py-2 rounded-full">Waiting</span>
            </div>
          </div>
        </section>
      </main>
      {/* Subtle Footer */}
      <footer className="flex items-center justify-between pt-6 text-on-surface-variant">
        <p className="font-body-md text-body-md">Thank you for shopping at <span className="font-title-md text-title-md text-on-surface">Sharma Garments, Jaipur</span></p>
        <div className="flex items-center gap-4 font-label-lg text-label-lg">
          <span className="inline-flex items-center gap-1.5 bg-surface-container-lowest px-3.5 py-1.5 rounded-full border border-outline-variant/40">
            <span className="material-symbols-outlined text-lg text-primary">qr_code_2</span> UPI Accepted
          </span>
          <span className="inline-flex items-center gap-1.5 bg-surface-container-lowest px-3.5 py-1.5 rounded-full border border-outline-variant/40">
            <span className="material-symbols-outlined text-lg text-primary">payments</span> Cash &amp; Card
          </span>
        </div>
      </footer>
    </div>
    
  )
}
