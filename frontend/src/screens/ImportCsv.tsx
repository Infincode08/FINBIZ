import { useNavigate } from 'react-router-dom'
// Stitch screen: T10 Import CSV
export default function ImportCsv() {
  const nav = useNavigate()
  return (
    <div className="bg-light-background dark:bg-dark-background text-light-on-background dark:text-dark-on-background font-body antialiased">
      <div className="min-h-screen w-full max-w-[390px] sm:max-w-lg mx-auto bg-light-background dark:bg-dark-background flex flex-col relative pb-24">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 bg-light-background dark:bg-dark-background border-b border-light-outline-variant dark:border-dark-outline-variant px-page-margin py-3 flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm">
            <a onClick={(e) => { e.preventDefault(); nav(-1) }} href="#" aria-label="Back to Inventory" className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">arrow_back</span>
            </a>
            <h1 data-design-text-token="title-lg" className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">Import stock CSV</h1>
          </div>
          <button type="button" className="font-label text-label-md text-light-primary dark:text-dark-primary">Sample .csv</button>
        </header>
        <main className="flex-1 px-page-margin pt-gutter-md flex flex-col gap-gutter-md">
          {/* Step 1: Upload Dropzone & Selected File */}
          <section aria-label="Upload CSV file" className="rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md shadow-[0_2px_8px_rgba(15,23,42,0.04)] flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between">
              <h2 data-design-text-token="title-md" className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">1. Choose CSV file</h2>
              <span data-design-text-token="label-sm" className="font-label text-label-sm px-2 py-0.5 rounded-full bg-success-container text-on-success-container">Uploaded</span>
            </div>
            <label htmlFor="csv-input" className="cursor-pointer rounded-md border-2 border-dashed border-light-primary/40 bg-light-primary-container/25 p-gutter-md flex flex-col items-center text-center gap-1">
              <span className="material-symbols-outlined text-[28px] text-light-primary dark:text-dark-primary" aria-hidden="true">upload_file</span>
              <span data-design-text-token="label-lg" className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">sharma_garments_stock.csv</span>
              <span data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">312 rows • 48 KB • Tap to replace file</span>
              <input id="csv-input" type="file" accept=".csv" className="sr-only" />
            </label>
          </section>
          {/* Step 2: Column Mapping */}
          <section aria-label="Column mapping" className="rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md shadow-[0_2px_8px_rgba(15,23,42,0.04)] flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between">
              <h2 data-design-text-token="title-md" className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">2. Match columns</h2>
              <span data-design-text-token="label-sm" className="font-label text-label-sm px-2 py-0.5 rounded-full bg-light-primary-container text-light-on-primary-container">Auto-matched</span>
            </div>
            <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant text-body-sm">
              <div className="py-2 flex items-center justify-between gap-2">
                <span className="font-mono text-mono-sm text-light-on-surface-variant">item_name</span>
                <span className="material-symbols-outlined text-[16px] text-light-on-surface-variant" aria-hidden="true">arrow_forward</span>
                <span className="font-medium text-light-on-surface dark:text-dark-on-surface">Item name</span>
              </div>
              <div className="py-2 flex items-center justify-between gap-2">
                <span className="font-mono text-mono-sm text-light-on-surface-variant">cost_inr</span>
                <span className="material-symbols-outlined text-[16px] text-light-on-surface-variant" aria-hidden="true">arrow_forward</span>
                <span className="font-medium text-light-on-surface dark:text-dark-on-surface">Cost price ₹</span>
              </div>
              <div className="py-2 flex items-center justify-between gap-2">
                <span className="font-mono text-mono-sm text-light-on-surface-variant">sell_inr</span>
                <span className="material-symbols-outlined text-[16px] text-light-on-surface-variant" aria-hidden="true">arrow_forward</span>
                <span className="font-medium text-light-on-surface dark:text-dark-on-surface">Selling price ₹</span>
              </div>
              <div className="py-2 flex items-center justify-between gap-2">
                <span className="font-mono text-mono-sm text-light-on-surface-variant">qty</span>
                <span className="material-symbols-outlined text-[16px] text-light-on-surface-variant" aria-hidden="true">arrow_forward</span>
                <span className="font-medium text-light-on-surface dark:text-dark-on-surface">Opening stock</span>
              </div>
            </div>
          </section>
          {/* Step 3: Validation Edge Cases */}
          <section aria-label="Validation summary" className="rounded-lg bg-warning-container text-on-warning-container p-gutter-md flex flex-col gap-gutter-xs">
            <div className="flex items-center justify-between">
              <span data-design-text-token="label-lg" className="font-label text-label-lg">308 ready • 4 warnings</span>
              <span data-design-text-token="label-sm" className="font-label text-label-sm px-2 py-0.5 rounded-full bg-light-surface/70 text-on-warning-container">Review</span>
            </div>
            <p data-design-text-token="body-sm" className="font-body text-body-sm">4 rows are missing HSN codes. They will default to 5% GST unless you fix them first.</p>
          </section>
        </main>
        {/* Sticky Import CTA */}
        <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[390px] sm:max-w-lg z-20 bg-light-surface dark:bg-dark-surface border-t border-light-outline-variant dark:border-dark-outline-variant px-page-margin py-3">
          <button onClick={(e) => { e.preventDefault(); nav('/stock') }} data-component-id="button-primary" data-component-type="button" data-component-variant="primary" type="button" className="w-full inline-flex items-center justify-center min-h-[48px] px-gutter-lg rounded-md bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg">
            <span data-design-text-token="label-lg">Import 308 items</span>
          </button>
        </div>
      </div>
    </div>
    
  )
}
