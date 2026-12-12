import { useNavigate } from 'react-router-dom'
// Stitch screen: T09 Automation centre
export default function Automation() {
  const nav = useNavigate()
  return (
    <div className="bg-light-background dark:bg-dark-background text-light-on-background dark:text-dark-on-background font-body antialiased">
      <div className="min-h-screen w-full max-w-[390px] sm:max-w-lg mx-auto bg-light-background dark:bg-dark-background flex flex-col pb-10">
        {/* Top Header */}
        <header className="sticky top-0 z-20 bg-light-background dark:bg-dark-background border-b border-light-outline-variant dark:border-dark-outline-variant px-page-margin pt-3 pb-3 flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-gutter-sm">
              <a onClick={(e) => { e.preventDefault(); nav(-1) }} href="#" aria-label="Back to Home" className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">arrow_back</span>
              </a>
              <div className="flex items-center gap-gutter-xs">
                <h1 data-design-text-token="title-lg" className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">Automation centre</h1>
                <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-light-primary-container text-light-on-primary-container font-label text-label-sm">
                  <span className="material-symbols-outlined text-[14px]" style={{fontVariationSettings: '"FILL" 1'}} aria-hidden="true">bolt</span>
                  <span>Auto</span>
                </span>
              </div>
            </div>
          </div>
          {/* Tabs: Rules | Activity log */}
          <div className="grid grid-cols-2 gap-gutter-xs rounded-md bg-light-surface-container dark:bg-dark-surface-container p-1" role="tablist">
            <button id="tab-rules" type="button" role="tab" aria-selected="true" className="h-9 rounded-sm bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-label text-label-md shadow-sm">Rules (7)</button>
            <button id="tab-log" type="button" role="tab" aria-selected="false" className="h-9 rounded-sm text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-label-md">Activity log</button>
          </div>
        </header>
        {/* Rules Panel */}
        <main id="panel-rules" className="flex-1 px-page-margin pt-gutter-md flex flex-col gap-gutter-sm">
          <p data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Turn rules on so Business Manager handles alerts, reminders, and backups automatically.</p>
          {/* Rule 1 */}
          <article className="rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md shadow-[0_2px_8px_rgba(15,23,42,0.04)] flex items-center justify-between gap-gutter-sm">
            <div className="flex items-start gap-gutter-sm min-w-0">
              <div className="w-10 h-10 rounded-md bg-warning-container text-on-warning-container flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">inventory_2</span>
              </div>
              <div className="flex flex-col gap-0.5 min-w-0">
                <h2 data-design-text-token="title-md" className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">Low stock alert</h2>
                <p data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Notify when items fall below minimum</p>
                <span data-design-text-token="label-sm" className="font-label text-label-sm text-light-primary dark:text-dark-primary">Daily • 9:00 AM</span>
              </div>
            </div>
            <button type="button" role="switch" aria-checked="true" aria-label="Toggle Low stock alert" className="toggle-btn w-12 h-7 rounded-full bg-light-primary p-1 flex items-center justify-end shrink-0 transition-colors">
              <span className="w-5 h-5 rounded-full bg-light-surface shadow-sm" />
            </button>
          </article>
          {/* Rule 2 */}
          <article className="rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md shadow-[0_2px_8px_rgba(15,23,42,0.04)] flex items-center justify-between gap-gutter-sm">
            <div className="flex items-start gap-gutter-sm min-w-0">
              <div className="w-10 h-10 rounded-md bg-light-primary-container text-light-on-primary-container flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">chat</span>
              </div>
              <div className="flex flex-col gap-0.5 min-w-0">
                <h2 data-design-text-token="title-md" className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">Udhaar reminders</h2>
                <p data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Polite WhatsApp payment reminder</p>
                <span data-design-text-token="label-sm" className="font-label text-label-sm text-light-primary dark:text-dark-primary">Every Mon • 10:00 AM</span>
              </div>
            </div>
            <button type="button" role="switch" aria-checked="true" aria-label="Toggle Udhaar reminders" className="toggle-btn w-12 h-7 rounded-full bg-light-primary p-1 flex items-center justify-end shrink-0 transition-colors">
              <span className="w-5 h-5 rounded-full bg-light-surface shadow-sm" />
            </button>
          </article>
          {/* Rule 3 */}
          <article className="rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md shadow-[0_2px_8px_rgba(15,23,42,0.04)] flex items-center justify-between gap-gutter-sm">
            <div className="flex items-start gap-gutter-sm min-w-0">
              <div className="w-10 h-10 rounded-md bg-success-container text-on-success-container flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">bar_chart</span>
              </div>
              <div className="flex flex-col gap-0.5 min-w-0">
                <h2 data-design-text-token="title-md" className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">Daily P&amp;L on WhatsApp</h2>
                <p data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Send sales, profit &amp; cash summary</p>
                <span data-design-text-token="label-sm" className="font-label text-label-sm text-light-primary dark:text-dark-primary">Daily • 9:00 PM</span>
              </div>
            </div>
            <button type="button" role="switch" aria-checked="true" aria-label="Toggle Daily P&L summary" className="toggle-btn w-12 h-7 rounded-full bg-light-primary p-1 flex items-center justify-end shrink-0 transition-colors">
              <span className="w-5 h-5 rounded-full bg-light-surface shadow-sm" />
            </button>
          </article>
          {/* Rule 4 */}
          <article className="rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md shadow-[0_2px_8px_rgba(15,23,42,0.04)] flex items-center justify-between gap-gutter-sm">
            <div className="flex items-start gap-gutter-sm min-w-0">
              <div className="w-10 h-10 rounded-md bg-light-surface-container text-light-on-surface flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">cloud_done</span>
              </div>
              <div className="flex flex-col gap-0.5 min-w-0">
                <h2 data-design-text-token="title-md" className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">Cloud backup</h2>
                <p data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Encrypt and sync bills &amp; stock</p>
                <span data-design-text-token="label-sm" className="font-label text-label-sm text-light-primary dark:text-dark-primary">Every night • 11:30 PM</span>
              </div>
            </div>
            <button type="button" role="switch" aria-checked="true" aria-label="Toggle Cloud backup" className="toggle-btn w-12 h-7 rounded-full bg-light-primary p-1 flex items-center justify-end shrink-0 transition-colors">
              <span className="w-5 h-5 rounded-full bg-light-surface shadow-sm" />
            </button>
          </article>
        </main>
        {/* Activity Log Panel (hidden by default) */}
        <section id="panel-log" className="hidden flex-1 px-page-margin pt-gutter-md flex-col gap-gutter-sm">
          <ul className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant">
            <li className="p-gutter-md flex items-start justify-between gap-gutter-sm">
              <div className="flex flex-col">
                <span data-design-text-token="title-md" className="font-title text-title-md text-light-on-surface">Low stock alert sent</span>
                <span data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant">9 items flagged • Draft PO created</span>
              </div>
              <span data-design-text-token="label-sm" className="font-label text-label-sm text-light-on-surface-variant shrink-0">9:00 AM</span>
            </li>
            <li className="p-gutter-md flex items-start justify-between gap-gutter-sm">
              <div className="flex flex-col">
                <span data-design-text-token="title-md" className="font-title text-title-md text-light-on-surface">Birthday coupon sent</span>
                <span data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant">Sent 10% off to 3 customers</span>
              </div>
              <span data-design-text-token="label-sm" className="font-label text-label-sm text-light-on-surface-variant shrink-0">8:00 AM</span>
            </li>
          </ul>
        </section>
      </div>
    </div>
    
  )
}
