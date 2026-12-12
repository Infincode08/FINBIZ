import { useNavigate } from 'react-router-dom'
// Stitch screen: M Plans - Business Manager
export default function Plans() {
  const nav = useNavigate()
  return (
    <div className="bg-background text-on-background min-h-screen flex flex-col antialiased">
      {/* Top Navigation Bar (Task-focused sub-page with Back action) */}
      <header className="sticky top-0 z-40 bg-surface-container-lowest shadow-sm">
        <div className="max-w-md mx-auto flex items-center gap-3 px-4 py-3">
          <button onClick={(e) => { e.preventDefault(); nav(-1) }} aria-label="Go back" className="w-10 h-10 -ml-2 rounded-full flex items-center justify-center text-on-surface hover:bg-surface-container-low active:scale-95 transition-all duration-200" type="button">
            <span className="material-symbols-outlined text-on-surface">arrow_back</span>
          </button>
          <div className="flex flex-col">
            <h1 className="font-headline-sm text-headline-sm text-on-surface font-bold tracking-tight">Plans &amp; Pricing</h1>
            <p className="font-body-sm text-body-sm text-on-surface-variant">Choose the right plan for your shop</p>
          </div>
        </div>
      </header>
      {/* Main Content Area */}
      <main className="flex-1 w-full max-w-md mx-auto px-4 pt-5 pb-36 space-y-6">
        {/* 1. Billing Cycle Toggle */}
        <section aria-label="Billing cycle">
          <div className="bg-surface-container-low p-1.5 rounded-full flex items-center justify-between border border-outline-variant/40">
            <button className="flex-1 py-2.5 px-4 rounded-full font-label-lg text-label-lg bg-surface-container-lowest text-primary-container shadow-sm transition-all duration-200" id="btn-monthly" type="button">
              Monthly
            </button>
            <button className="flex-1 py-2.5 px-3 rounded-full font-label-lg text-label-lg text-on-surface-variant flex items-center justify-center gap-1.5 transition-all duration-200" id="btn-yearly" type="button">
              <span>Yearly</span>
              <span className="bg-secondary-container text-on-secondary-container font-label-sm text-label-sm px-2 py-0.5 rounded-full">
                Save 20%
              </span>
            </button>
          </div>
        </section>
        {/* 2. Three Stacked Plan Cards */}
        <section aria-label="Subscription plans" className="space-y-4">
          {/* Card 1: Free */}
          <article className="bg-surface-container-lowest rounded-xl p-4 border border-outline-variant/60 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-headline-md text-headline-md text-on-surface">Free</h2>
                <div className="mt-1 flex items-baseline gap-1">
                  <span className="font-display-lg-mobile text-display-lg-mobile text-on-surface tabular-nums">₹0</span>
                  <span className="font-body-sm text-body-sm text-on-surface-variant">/month</span>
                </div>
              </div>
              <span className="inline-flex items-center px-3 py-1 rounded-full bg-surface-container-low text-on-surface-variant font-label-md text-label-md border border-outline-variant/50">
                Current Plan
              </span>
            </div>
            <ul className="mt-4 space-y-2.5">
              <li className="flex items-center gap-2.5 font-body-md text-body-md text-on-surface">
                <span className="material-symbols-outlined text-secondary text-[20px]">check_circle</span>
                <span>1 device</span>
              </li>
              <li className="flex items-center gap-2.5 font-body-md text-body-md text-on-surface">
                <span className="material-symbols-outlined text-secondary text-[20px]">check_circle</span>
                <span>50 bills/month</span>
              </li>
              <li className="flex items-center gap-2.5 font-body-md text-body-md text-on-surface">
                <span className="material-symbols-outlined text-secondary text-[20px]">check_circle</span>
                <span>Basic reports</span>
              </li>
            </ul>
          </article>
          {/* Card 2: Basic */}
          <article className="bg-surface-container-lowest rounded-xl p-4 border border-outline-variant/60 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-headline-md text-headline-md text-on-surface">Basic</h2>
                <div className="mt-1 flex items-baseline gap-1">
                  <span className="font-display-lg-mobile text-display-lg-mobile text-on-surface tabular-nums" id="price-basic">₹199</span>
                  <span className="font-body-sm text-body-sm text-on-surface-variant" id="period-basic">/month</span>
                </div>
                <p className="hidden font-body-sm text-body-sm text-secondary mt-0.5" id="note-basic">Billed ₹1,908/year</p>
              </div>
            </div>
            <ul className="mt-4 space-y-2.5">
              <li className="flex items-center gap-2.5 font-body-md text-body-md text-on-surface">
                <span className="material-symbols-outlined text-secondary text-[20px]">check_circle</span>
                <span>Unlimited bills</span>
              </li>
              <li className="flex items-center gap-2.5 font-body-md text-body-md text-on-surface">
                <span className="material-symbols-outlined text-secondary text-[20px]">check_circle</span>
                <span>Inventory management</span>
              </li>
              <li className="flex items-center gap-2.5 font-body-md text-body-md text-on-surface">
                <span className="material-symbols-outlined text-secondary text-[20px]">check_circle</span>
                <span>Udhaar reminders</span>
              </li>
            </ul>
            <button className="mt-5 w-full min-h-[48px] rounded-xl border border-outline-variant bg-surface-container-low text-primary-container font-label-lg text-label-lg hover:bg-surface-container active:scale-95 transition-all duration-200" type="button">
              Select Basic
            </button>
          </article>
          {/* Card 3: Pro (Highlighted) */}
          <article className="relative bg-surface-container-lowest rounded-xl p-4 border-2 border-primary-container shadow-md">
            <div className="absolute -top-3 right-4">
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-primary-container text-on-primary font-label-sm text-label-sm shadow-sm">
                Most Popular
              </span>
            </div>
            <div className="flex items-start justify-between gap-3 pt-1">
              <div>
                <h2 className="font-headline-md text-headline-md text-primary-container">Pro</h2>
                <div className="mt-1 flex items-baseline gap-1">
                  <span className="font-display-lg-mobile text-display-lg-mobile text-on-surface tabular-nums" id="price-pro">₹499</span>
                  <span className="font-body-sm text-body-sm text-on-surface-variant" id="period-pro">/month</span>
                </div>
                <p className="hidden font-body-sm text-body-sm text-secondary mt-0.5" id="note-pro">Billed ₹4,788/year</p>
              </div>
            </div>
            <ul className="mt-4 space-y-2.5">
              <li className="flex items-center gap-2.5 font-body-md text-body-md text-on-surface">
                <span className="material-symbols-outlined text-primary-container text-[20px]">check_circle</span>
                <span>P&amp;L &amp; advanced reports</span>
              </li>
              <li className="flex items-center gap-2.5 font-body-md text-body-md text-on-surface">
                <span className="material-symbols-outlined text-primary-container text-[20px]">check_circle</span>
                <span>Offers &amp; discounts</span>
              </li>
              <li className="flex items-center gap-2.5 font-body-md text-body-md text-on-surface">
                <span className="material-symbols-outlined text-primary-container text-[20px]">check_circle</span>
                <span>Staff &amp; role permissions</span>
              </li>
              <li className="flex items-center gap-2.5 font-body-md text-body-md text-on-surface">
                <span className="material-symbols-outlined text-primary-container text-[20px]">check_circle</span>
                <span>Automation centre</span>
              </li>
              <li className="flex items-center gap-2.5 font-body-md text-body-md text-on-surface">
                <span className="material-symbols-outlined text-primary-container text-[20px]">check_circle</span>
                <span>Multiple devices</span>
              </li>
            </ul>
            <button className="mt-5 w-full min-h-[48px] rounded-xl bg-primary-fixed text-primary-container font-label-lg text-label-lg hover:bg-primary-fixed-dim active:scale-95 transition-all duration-200" type="button">
              Select Pro
            </button>
          </article>
        </section>
        {/* 3. Feature Comparison Table */}
        <section aria-label="Feature comparison" className="pt-2">
          <h3 className="font-headline-sm text-headline-sm text-on-surface mb-3">Feature Comparison</h3>
          <div className="bg-surface-container-lowest rounded-xl border border-outline-variant/60 shadow-sm overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-container-low border-b border-outline-variant/50">
                  <th className="py-3 pl-4 pr-2 font-label-md text-label-md text-on-surface-variant">Feature</th>
                  <th className="py-3 px-2 text-center font-label-md text-label-md text-on-surface-variant">Free</th>
                  <th className="py-3 px-2 text-center font-label-md text-label-md text-on-surface-variant">Basic</th>
                  <th className="py-3 pl-2 pr-4 text-center font-label-md text-label-md text-primary-container">Pro</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/40 font-body-sm text-body-sm">
                <tr>
                  <td className="py-3 pl-4 pr-2 text-on-surface font-medium">Bills/month</td>
                  <td className="py-3 px-2 text-center text-on-surface-variant tabular-nums">50</td>
                  <td className="py-3 px-2 text-center text-on-surface font-medium">Unlimited</td>
                  <td className="py-3 pl-2 pr-4 text-center text-primary-container font-semibold">Unlimited</td>
                </tr>
                <tr>
                  <td className="py-3 pl-4 pr-2 text-on-surface font-medium">Devices</td>
                  <td className="py-3 px-2 text-center text-on-surface-variant tabular-nums">1</td>
                  <td className="py-3 px-2 text-center text-on-surface-variant tabular-nums">1</td>
                  <td className="py-3 pl-2 pr-4 text-center text-primary-container font-semibold">Multiple</td>
                </tr>
                <tr>
                  <td className="py-3 pl-4 pr-2 text-on-surface font-medium">Inventory</td>
                  <td className="py-3 px-2 text-center text-outline">
                    <span className="material-symbols-outlined text-[18px]">remove</span>
                  </td>
                  <td className="py-3 px-2 text-center text-secondary">
                    <span className="material-symbols-outlined text-[18px]">check</span>
                  </td>
                  <td className="py-3 pl-2 pr-4 text-center text-primary-container">
                    <span className="material-symbols-outlined text-[18px]">check</span>
                  </td>
                </tr>
                <tr>
                  <td className="py-3 pl-4 pr-2 text-on-surface font-medium">Udhaar reminders</td>
                  <td className="py-3 px-2 text-center text-outline">
                    <span className="material-symbols-outlined text-[18px]">remove</span>
                  </td>
                  <td className="py-3 px-2 text-center text-secondary">
                    <span className="material-symbols-outlined text-[18px]">check</span>
                  </td>
                  <td className="py-3 pl-2 pr-4 text-center text-primary-container">
                    <span className="material-symbols-outlined text-[18px]">check</span>
                  </td>
                </tr>
                <tr>
                  <td className="py-3 pl-4 pr-2 text-on-surface font-medium">P&amp;L &amp; Reports</td>
                  <td className="py-3 px-2 text-center text-outline">
                    <span className="material-symbols-outlined text-[18px]">remove</span>
                  </td>
                  <td className="py-3 px-2 text-center text-outline">
                    <span className="material-symbols-outlined text-[18px]">remove</span>
                  </td>
                  <td className="py-3 pl-2 pr-4 text-center text-primary-container">
                    <span className="material-symbols-outlined text-[18px]">check</span>
                  </td>
                </tr>
                <tr>
                  <td className="py-3 pl-4 pr-2 text-on-surface font-medium">Offers</td>
                  <td className="py-3 px-2 text-center text-outline">
                    <span className="material-symbols-outlined text-[18px]">remove</span>
                  </td>
                  <td className="py-3 px-2 text-center text-outline">
                    <span className="material-symbols-outlined text-[18px]">remove</span>
                  </td>
                  <td className="py-3 pl-2 pr-4 text-center text-primary-container">
                    <span className="material-symbols-outlined text-[18px]">check</span>
                  </td>
                </tr>
                <tr>
                  <td className="py-3 pl-4 pr-2 text-on-surface font-medium">Staff &amp; Roles</td>
                  <td className="py-3 px-2 text-center text-outline">
                    <span className="material-symbols-outlined text-[18px]">remove</span>
                  </td>
                  <td className="py-3 px-2 text-center text-outline">
                    <span className="material-symbols-outlined text-[18px]">remove</span>
                  </td>
                  <td className="py-3 pl-2 pr-4 text-center text-primary-container">
                    <span className="material-symbols-outlined text-[18px]">check</span>
                  </td>
                </tr>
                <tr>
                  <td className="py-3 pl-4 pr-2 text-on-surface font-medium">Automation Centre</td>
                  <td className="py-3 px-2 text-center text-outline">
                    <span className="material-symbols-outlined text-[18px]">remove</span>
                  </td>
                  <td className="py-3 px-2 text-center text-outline">
                    <span className="material-symbols-outlined text-[18px]">remove</span>
                  </td>
                  <td className="py-3 pl-2 pr-4 text-center text-primary-container">
                    <span className="material-symbols-outlined text-[18px]">check</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </main>
      {/* 4. Sticky Bottom CTA Section */}
      <footer className="fixed bottom-0 left-0 right-0 z-40 bg-surface-container-lowest/95 backdrop-blur-sm shadow-[0_-4px_16px_rgba(19,27,46,0.06)]">
        <div className="max-w-md mx-auto px-4 pt-3 pb-4 space-y-2.5">
          <p className="font-body-sm text-body-sm text-on-surface-variant text-center">
            Subscriptions are managed and purchased on our website, not inside the app.
          </p>
          <a className="w-full min-h-[48px] rounded-xl bg-primary-container text-on-primary font-label-lg text-label-lg flex items-center justify-center gap-2 shadow-md hover:bg-primary active:scale-95 transition-all duration-200" href="https://businessmanager.example.com/pricing" rel="noopener noreferrer" target="_blank">
            <span>Continue on website</span>
            <span className="material-symbols-outlined text-[20px]">open_in_new</span>
          </a>
        </div>
      </footer>
    </div>
    
  )
}
