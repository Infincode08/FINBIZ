import { useNavigate } from 'react-router-dom'
// Stitch screen: T03 Bill preview & share
export default function BillPreview() {
  const nav = useNavigate()
  return (
    <div className="bg-light-background dark:bg-dark-background text-light-on-background dark:text-dark-on-background font-body antialiased">
      <div className="min-h-screen w-full max-w-[390px] mx-auto bg-light-background dark:bg-dark-background flex flex-col pb-8">
        {/* Top Bar */}
        <header className="px-page-margin pt-4 pb-2 flex items-center justify-between">
          <a onClick={(e) => { e.preventDefault(); nav('/') }} href="#" aria-label="Back to Home" className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container">
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">close</span>
          </a>
          <span data-design-text-token="label-md" className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">Tax Invoice</span>
          <div className="w-10" aria-hidden="true" />
        </header>
        <main className="flex-1 px-page-margin pt-gutter-sm flex flex-col gap-gutter-md">
          {/* Success Confirmation Banner */}
          <section aria-label="Bill saved confirmation" className="flex flex-col items-center text-center gap-gutter-xs py-2">
            <div className="w-14 h-14 rounded-full bg-success-container text-on-success-container flex items-center justify-center">
              <span className="material-symbols-outlined text-[32px]" style={{fontVariationSettings: '"FILL" 1'}} aria-hidden="true">check_circle</span>
            </div>
            <h1 data-design-text-token="headline-md" className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">Bill SG/26-27/0412 saved</h1>
            <p data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">10 Dec 2026 • 11:20 AM • Token #27</p>
          </section>
          {/* Realistic Invoice Preview Card */}
          <article data-component-id="card-invoice" data-component-type="card" data-component-variant="elevated" className="rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md shadow-[0_4px_16px_rgba(15,23,42,0.06)] flex flex-col gap-gutter-md">
            {/* Shop Header */}
            <header className="flex items-start justify-between gap-gutter-sm pb-gutter-sm border-b border-light-outline-variant dark:border-dark-outline-variant">
              <div className="flex items-center gap-gutter-sm">
                <div className="w-10 h-10 rounded-md bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex items-center justify-center font-headline text-title-md shrink-0">SG</div>
                <div className="flex flex-col">
                  <h2 data-design-text-token="title-md" className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">Sharma Garments</h2>
                  <p data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Johari Bazaar, Jaipur 302003</p>
                  <p data-design-text-token="mono-sm" className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">GSTIN: 08AABCS1429B1Z5</p>
                </div>
              </div>
              <span data-design-text-token="label-sm" className="font-label text-label-sm px-2 py-0.5 rounded-full bg-success-container text-on-success-container shrink-0">Paid • UPI</span>
            </header>
            {/* Customer Meta */}
            <div className="flex items-center justify-between text-body-sm">
              <div className="flex flex-col">
                <span data-design-text-token="label-sm" className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Billed to</span>
                <span data-design-text-token="label-lg" className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Anjali Verma</span>
              </div>
              <span data-design-text-token="mono-sm" className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">+91 98290 45120</span>
            </div>
            {/* Item Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-y border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <th className="py-2 pr-2 font-label text-label-sm">Item</th>
                    <th className="py-2 px-1 font-label text-label-sm">HSN</th>
                    <th className="py-2 px-1 font-label text-label-sm text-right">Qty</th>
                    <th className="py-2 px-1 font-label text-label-sm text-right">Rate</th>
                    <th className="py-2 pl-2 font-label text-label-sm text-right">Amt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant text-body-sm text-light-on-surface dark:text-dark-on-surface">
                  <tr>
                    <td className="py-2.5 pr-2 font-medium">Linen Kurta</td>
                    <td className="py-2.5 px-1 font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">6205</td>
                    <td className="py-2.5 px-1 text-right tabular-nums">2</td>
                    <td className="py-2.5 px-1 text-right tabular-nums">₹1,450</td>
                    <td className="py-2.5 pl-2 text-right font-medium tabular-nums">₹2,900</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-2 font-medium">Denim Jeans</td>
                    <td className="py-2.5 px-1 font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">6203</td>
                    <td className="py-2.5 px-1 text-right tabular-nums">1</td>
                    <td className="py-2.5 px-1 text-right tabular-nums">₹1,840</td>
                    <td className="py-2.5 pl-2 text-right font-medium tabular-nums">₹1,840</td>
                  </tr>
                </tbody>
              </table>
            </div>
            {/* Invoice Totals */}
            <div className="flex flex-col gap-1 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <div className="flex items-center justify-between">
                <span data-design-text-token="body-sm">Subtotal</span>
                <span data-design-text-token="body-sm" className="tabular-nums">₹4,740</span>
              </div>
              <div className="flex items-center justify-between">
                <span data-design-text-token="body-sm">Discount (FESTIVE10)</span>
                <span data-design-text-token="body-sm" className="tabular-nums text-on-success-container dark:text-success-container">−₹250</span>
              </div>
              <div className="flex items-center justify-between">
                <span data-design-text-token="body-sm">CGST (2.5%)</span>
                <span data-design-text-token="body-sm" className="tabular-nums">₹120</span>
              </div>
              <div className="flex items-center justify-between">
                <span data-design-text-token="body-sm">SGST (2.5%)</span>
                <span data-design-text-token="body-sm" className="tabular-nums">₹120</span>
              </div>
              <div className="flex items-center justify-between pt-2 mt-1 border-t border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface">
                <span data-design-text-token="title-md" className="font-title text-title-md">Total Paid</span>
                <span data-design-text-token="headline-md" className="font-headline text-headline-md tabular-nums">₹4,730</span>
              </div>
            </div>
            <footer className="pt-2 border-t border-dashed border-light-outline-variant dark:border-dark-outline-variant text-center">
              <p data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Thank you, visit again • Token #27</p>
            </footer>
          </article>
          {/* Action Buttons */}
          <section aria-label="Share and print actions" className="flex flex-col gap-gutter-sm">
            <button type="button" className="w-full inline-flex items-center justify-center gap-gutter-sm min-h-[48px] px-gutter-lg rounded-md bg-success text-on-success font-label text-label-lg shadow-[0_4px_12px_rgba(22,163,74,0.2)] transition-opacity duration-state-change ease-state-change hover:opacity-95">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">chat</span>
              <span data-design-text-token="label-lg">Send on WhatsApp</span>
            </button>
            <div className="grid grid-cols-2 gap-gutter-sm">
              {/* COMPONENT: button-secondary */}
              <button data-component-id="button-secondary" data-component-type="button" data-component-variant="secondary" type="button" className="inline-flex items-center justify-center gap-gutter-xs min-h-[48px] px-gutter-md rounded-md bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-md hover:bg-light-surface-container">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">picture_as_pdf</span>
                <span data-design-text-token="label-md">Share PDF</span>
              </button>
              {/* COMPONENT: button-secondary */}
              <button data-component-id="button-secondary" data-component-type="button" data-component-variant="secondary" type="button" className="inline-flex items-center justify-center gap-gutter-xs min-h-[48px] px-gutter-md rounded-md bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-md hover:bg-light-surface-container">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">print</span>
                <span data-design-text-token="label-md">Print (Bluetooth)</span>
              </button>
            </div>
            {/* COMPONENT: button-primary */}
            <button onClick={(e) => { e.preventDefault(); nav('/billing') }} data-component-id="button-primary" data-component-type="button" data-component-variant="primary" type="button" className="w-full inline-flex items-center justify-center gap-gutter-xs min-h-[48px] px-gutter-lg rounded-md bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-95">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">add</span>
              <span data-design-text-token="label-lg">New Bill</span>
            </button>
            <p data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant text-center pt-1">
              Bill saved to customer history automatically
            </p>
          </section>
        </main>
      </div>
    </div>
    
  )
}
