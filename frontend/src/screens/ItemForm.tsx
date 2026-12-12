import { useNavigate } from 'react-router-dom'
// Stitch screen: T6
export default function ItemForm() {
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
            <h1 data-design-text-token="title-lg" className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">Add item</h1>
          </div>
          <span data-design-text-token="label-sm" className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Required fields *</span>
        </header>
        <main className="flex-1 px-page-margin pt-gutter-md flex flex-col gap-gutter-md">
          {/* Photo Upload + Basic Info */}
          <section className="rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md shadow-[0_2px_8px_rgba(15,23,42,0.04)] flex flex-col gap-gutter-sm">
            <div className="flex items-center gap-gutter-md">
              <button type="button" className="w-20 h-20 rounded-md border-2 border-dashed border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low flex flex-col items-center justify-center gap-1 text-light-on-surface-variant shrink-0">
                <span className="material-symbols-outlined text-[22px]" aria-hidden="true">add_a_photo</span>
                <span data-design-text-token="label-sm" className="font-label text-label-sm">Photo</span>
              </button>
              <div className="flex-1 flex flex-col gap-1">
                <label htmlFor="item-name" className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">Item name *</label>
                <input id="item-name" type="text" defaultValue="Linen Festive Kurta" className="w-full h-11 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface px-3 text-body-md text-light-on-surface dark:text-dark-on-surface" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-gutter-sm">
              <div className="flex flex-col gap-1">
                <label htmlFor="item-cat" className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">Category</label>
                <select id="item-cat" className="w-full h-11 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface px-3 text-body-md text-light-on-surface dark:text-dark-on-surface">
                  <option>Kurtas</option>
                  <option>Shirts</option>
                  <option>Jeans</option>
                  <option>Sarees</option>
                  <option>Kids</option>
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="item-brand" className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">Brand</label>
                <input id="item-brand" type="text" defaultValue="Jaipur Loom" className="w-full h-11 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface px-3 text-body-md text-light-on-surface dark:text-dark-on-surface" />
              </div>
            </div>
            {/* Barcode + HSN */}
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <label htmlFor="item-barcode" className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">Barcode</label>
                <button type="button" className="font-label text-label-sm text-light-primary dark:text-dark-primary">Generate barcode</button>
              </div>
              <div className="flex items-center gap-gutter-xs">
                <input id="item-barcode" type="text" defaultValue={8901425004128} className="flex-1 h-11 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface px-3 font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface" />
                <button type="button" aria-label="Scan barcode" className="w-11 h-11 rounded-md bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container flex items-center justify-center">
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">qr_code_scanner</span>
                </button>
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-gutter-sm">
                <label htmlFor="item-hsn" className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">HSN code</label>
                <span data-design-text-token="label-sm" className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">GST rate</span>
              </div>
              <div className="flex items-center gap-gutter-xs">
                <input id="item-hsn" type="text" defaultValue={6205} className="w-24 h-10 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface px-3 font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface shrink-0" />
                <div className="flex-1 flex items-center gap-1 overflow-x-auto" role="radiogroup" aria-label="GST rate">
                  <button type="button" className="gst-chip h-9 px-2.5 rounded-full border border-light-outline-variant text-label-sm font-label">0%</button>
                  <button type="button" className="gst-chip h-9 px-2.5 rounded-full bg-light-primary text-light-on-primary text-label-sm font-label">5%</button>
                  <button type="button" className="gst-chip h-9 px-2.5 rounded-full border border-light-outline-variant text-label-sm font-label">12%</button>
                  <button type="button" className="gst-chip h-9 px-2.5 rounded-full border border-light-outline-variant text-label-sm font-label">18%</button>
                  <button type="button" className="gst-chip h-9 px-2.5 rounded-full border border-light-outline-variant text-label-sm font-label">28%</button>
                </div>
              </div>
            </div>
          </section>
          {/* Pricing Card with Live Margin */}
          <section aria-label="Pricing" className="rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md shadow-[0_2px_8px_rgba(15,23,42,0.04)] flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between gap-gutter-sm">
              <h2 data-design-text-token="title-md" className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">Pricing</h2>
              <span id="margin-pill" data-design-text-token="label-md" className="font-label text-label-md px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container tabular-nums">Margin ₹420 (41%)</span>
            </div>
            <div className="grid grid-cols-3 gap-gutter-xs">
              <div className="flex flex-col gap-1">
                <label htmlFor="cost-price" className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Cost ₹</label>
                <input id="cost-price" type="number" defaultValue={600} className="w-full h-11 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface px-2.5 text-body-md tabular-nums" />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="mrp-price" className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">MRP ₹</label>
                <input id="mrp-price" type="number" defaultValue={1299} className="w-full h-11 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface px-2.5 text-body-md tabular-nums" />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="sell-price" className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Selling ₹ *</label>
                <input id="sell-price" type="number" defaultValue={1020} className="w-full h-11 rounded-md border border-light-primary dark:border-dark-primary bg-light-surface dark:bg-dark-surface px-2.5 text-body-md font-semibold tabular-nums" />
              </div>
            </div>
          </section>
          {/* Variants Section */}
          <section aria-label="Variants" className="rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md shadow-[0_2px_8px_rgba(15,23,42,0.04)] flex flex-col gap-gutter-sm">
            <h2 data-design-text-token="title-md" className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">Variants &amp; stock</h2>
            <div className="flex items-center gap-gutter-xs flex-wrap">
              <span className="h-8 px-3 rounded-full bg-light-surface-container text-label-sm font-label inline-flex items-center">S</span>
              <span className="h-8 px-3 rounded-full bg-light-primary text-light-on-primary text-label-sm font-label inline-flex items-center">M</span>
              <span className="h-8 px-3 rounded-full bg-light-primary text-light-on-primary text-label-sm font-label inline-flex items-center">L</span>
              <span className="h-8 px-3 rounded-full bg-light-surface-container text-label-sm font-label inline-flex items-center">XL</span>
              <span className="h-8 px-3 rounded-full bg-light-surface-container text-label-sm font-label inline-flex items-center">XXL</span>
            </div>
            <table className="w-full text-left border-collapse text-body-sm">
              <thead>
                <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant">
                  <th className="py-1.5 font-label text-label-sm">Variant</th>
                  <th className="py-1.5 font-label text-label-sm text-right">Opening stock</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                <tr>
                  <td className="py-2">M • Ivory</td>
                  <td className="py-2 text-right font-mono tabular-nums">12</td>
                </tr>
                <tr>
                  <td className="py-2">L • Ivory</td>
                  <td className="py-2 text-right font-mono tabular-nums">14</td>
                </tr>
              </tbody>
            </table>
          </section>
          {/* Stock Settings */}
          <section aria-label="Stock settings" className="rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md shadow-[0_2px_8px_rgba(15,23,42,0.04)] grid grid-cols-2 gap-gutter-sm">
            <div className="flex flex-col gap-1">
              <label htmlFor="low-alert" className="font-label text-label-sm text-light-on-surface-variant">Low-stock alert at</label>
              <input id="low-alert" type="number" defaultValue={5} className="w-full h-11 rounded-md border border-light-outline-variant bg-light-surface px-3 text-body-md tabular-nums" />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="supplier" className="font-label text-label-sm text-light-on-surface-variant">Preferred supplier</label>
              <select id="supplier" className="w-full h-11 rounded-md border border-light-outline-variant bg-light-surface px-3 text-body-md">
                <option>Jaipur Textiles</option>
                <option>Aravalli Fabrics</option>
              </select>
            </div>
          </section>
        </main>
        {/* Sticky Save Item Button */}
        <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[390px] sm:max-w-lg z-20 bg-light-surface dark:bg-dark-surface border-t border-light-outline-variant dark:border-dark-outline-variant px-page-margin py-3">
          <button onClick={(e) => { e.preventDefault(); nav(-1) }} data-component-id="button-primary" data-component-type="button" data-component-variant="primary" type="button" className="w-full inline-flex items-center justify-center min-h-[48px] px-gutter-lg rounded-md bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg">
            <span data-design-text-token="label-lg">Save item</span>
          </button>
        </div>
      </div>
    </div>
    
  )
}
