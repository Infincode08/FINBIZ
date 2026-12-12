import { useNavigate } from 'react-router-dom'
import { flow } from '../flow'
// Stitch screen: M Shop Setup Wizard - Business Manager
export default function ShopSetup() {
  const nav = useNavigate()
  return (
    <div className="bg-background text-on-background min-h-screen flex flex-col">
      {/* Top Header with 3-Step Progress Bar */}
      <header className="sticky top-0 z-40 bg-surface-container-lowest shadow-sm px-4 pt-3 pb-4">
        <div className="max-w-lg mx-auto">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2.5">
              <button onClick={(e) => { e.preventDefault(); nav(-1) }} aria-label="Back" className="w-9 h-9 rounded-lg flex items-center justify-center text-on-surface-variant hover:bg-surface-container-low transition-colors" type="button">
                <span className="material-symbols-outlined text-[20px]">arrow_back</span>
              </button>
              <h1 className="font-headline-sm text-headline-sm text-on-surface font-bold tracking-tight">Shop Setup</h1>
            </div>
            <span className="font-label-md text-label-md text-primary bg-primary-fixed px-2.5 py-1 rounded-full">Step 1 of 3</span>
          </div>
          {/* 3-Step Progress Indicator */}
          <div className="grid grid-cols-3 gap-2 items-center">
            {/* Step 1: Active */}
            <div className="flex flex-col gap-1.5">
              <div className="h-1.5 w-full rounded-full bg-primary-container" />
              <div className="flex items-center gap-1.5">
                <span className="w-4 h-4 rounded-full bg-primary-container text-on-primary font-label-sm text-label-sm flex items-center justify-center">1</span>
                <span className="font-label-sm text-label-sm text-primary font-semibold truncate">Shop Details</span>
              </div>
            </div>
            {/* Step 2: Upcoming */}
            <div className="flex flex-col gap-1.5">
              <div className="h-1.5 w-full rounded-full bg-surface-variant" />
              <div className="flex items-center gap-1.5">
                <span className="w-4 h-4 rounded-full bg-surface-variant text-on-surface-variant font-label-sm text-label-sm flex items-center justify-center">2</span>
                <span className="font-label-sm text-label-sm text-on-surface-variant truncate">GST Details</span>
              </div>
            </div>
            {/* Step 3: Upcoming */}
            <div className="flex flex-col gap-1.5">
              <div className="h-1.5 w-full rounded-full bg-surface-variant" />
              <div className="flex items-center gap-1.5">
                <span className="w-4 h-4 rounded-full bg-surface-variant text-on-surface-variant font-label-sm text-label-sm flex items-center justify-center">3</span>
                <span className="font-label-sm text-label-sm text-on-surface-variant truncate">Preferences</span>
              </div>
            </div>
          </div>
        </div>
      </header>
      {/* Main Scrollable Wizard Content */}
      <main className="flex-1 px-4 pt-5 pb-28 max-w-lg mx-auto w-full space-y-6">
        {/* STEP 1: Shop Details */}
        <section className="bg-surface-container-lowest rounded-xl border border-outline-variant/40 shadow-sm p-4 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-primary-fixed text-primary flex items-center justify-center">
                <span className="material-symbols-outlined text-[18px]">storefront</span>
              </div>
              <div>
                <h2 className="font-title-md text-title-md text-on-surface">1. Shop Details</h2>
                <p className="font-body-sm text-body-sm text-on-surface-variant">Basic information for your bills &amp; receipts</p>
              </div>
            </div>
          </div>
          {/* Shop Name Input */}
          <div className="space-y-1.5">
            <label className="block font-label-md text-label-md text-on-surface" htmlFor="shop-name">Shop Name</label>
            <input className="w-full h-12 px-3.5 rounded-lg bg-surface-container-lowest border border-outline-variant text-on-surface font-body-md text-body-md placeholder:text-outline focus:border-primary-container focus:ring-1 focus:ring-primary-container outline-none transition-colors" id="shop-name" placeholder="e.g., Sharma Garments" type="text" defaultValue="Sharma Garments" />
          </div>
          {/* Business Type Selectable Chips */}
          <div className="space-y-2">
            <label className="block font-label-md text-label-md text-on-surface">Business Type</label>
            <div className="flex flex-wrap gap-2" id="business-type-chips">
              <button className="chip-btn h-10 px-4 rounded-full font-label-lg text-label-lg bg-primary-container text-on-primary transition-all active:scale-95" data-chip="Clothing" type="button">
                Clothing
              </button>
              <button className="chip-btn h-10 px-4 rounded-full font-label-lg text-label-lg bg-surface-container-low text-on-surface-variant border border-outline-variant/60 hover:bg-surface-container transition-all active:scale-95" data-chip="Grocery" type="button">
                Grocery
              </button>
              <button className="chip-btn h-10 px-4 rounded-full font-label-lg text-label-lg bg-surface-container-low text-on-surface-variant border border-outline-variant/60 hover:bg-surface-container transition-all active:scale-95" data-chip="Electronics" type="button">
                Electronics
              </button>
              <button className="chip-btn h-10 px-4 rounded-full font-label-lg text-label-lg bg-surface-container-low text-on-surface-variant border border-outline-variant/60 hover:bg-surface-container transition-all active:scale-95" data-chip="Pharmacy" type="button">
                Pharmacy
              </button>
              <button className="chip-btn h-10 px-4 rounded-full font-label-lg text-label-lg bg-surface-container-low text-on-surface-variant border border-outline-variant/60 hover:bg-surface-container transition-all active:scale-95" data-chip="Restaurant" type="button">
                Restaurant
              </button>
              <button className="chip-btn h-10 px-4 rounded-full font-label-lg text-label-lg bg-surface-container-low text-on-surface-variant border border-outline-variant/60 hover:bg-surface-container transition-all active:scale-95" data-chip="Other" type="button">
                Other
              </button>
            </div>
          </div>
          {/* City Input */}
          <div className="space-y-1.5">
            <label className="block font-label-md text-label-md text-on-surface" htmlFor="shop-city">City</label>
            <div className="relative">
              <span className="material-symbols-outlined text-[18px] text-on-surface-variant absolute left-3.5 top-1/2 -translate-y-1/2">location_on</span>
              <input className="w-full h-12 pl-10 pr-3.5 rounded-lg bg-surface-container-lowest border border-outline-variant text-on-surface font-body-md text-body-md placeholder:text-outline focus:border-primary-container focus:ring-1 focus:ring-primary-container outline-none transition-colors" id="shop-city" placeholder="Enter your city" type="text" defaultValue="Jaipur" />
            </div>
          </div>
        </section>
        {/* STEP 2: GST Details */}
        <section className="bg-surface-container-lowest rounded-xl border border-outline-variant/40 shadow-sm p-4 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-primary-fixed text-primary flex items-center justify-center">
              <span className="material-symbols-outlined text-[18px]">receipt_long</span>
            </div>
            <div>
              <h2 className="font-title-md text-title-md text-on-surface">2. GST Details</h2>
              <p className="font-body-sm text-body-sm text-on-surface-variant">Select your tax registration type</p>
            </div>
          </div>
          {/* 3 Selectable Option Cards */}
          <div className="space-y-2.5" id="gst-options">
            {/* Option 1: Not registered */}
            <button className="gst-card w-full min-h-[48px] p-3.5 rounded-xl border border-outline-variant/60 bg-surface-container-lowest flex items-center justify-between text-left transition-all hover:bg-surface-container-low" data-gst="none" type="button">
              <div>
                <p className="font-label-lg text-label-lg text-on-surface">Not registered</p>
                <p className="font-body-sm text-body-sm text-on-surface-variant">For shops without GSTIN</p>
              </div>
              <span className="gst-indicator w-5 h-5 rounded-full border-2 border-outline flex items-center justify-center" />
            </button>
            {/* Option 2: Regular GST (Selected by default) */}
            <button className="gst-card w-full min-h-[48px] p-3.5 rounded-xl border-2 border-primary-container bg-primary-fixed/30 flex items-center justify-between text-left transition-all" data-gst="regular" type="button">
              <div>
                <p className="font-label-lg text-label-lg text-primary">Regular GST</p>
                <p className="font-body-sm text-body-sm text-on-surface-variant">CGST + SGST / IGST invoicing</p>
              </div>
              <span className="gst-indicator w-5 h-5 rounded-full bg-primary-container text-on-primary flex items-center justify-center">
                <span className="material-symbols-outlined text-[14px]">check</span>
              </span>
            </button>
            {/* Option 3: Composition */}
            <button className="gst-card w-full min-h-[48px] p-3.5 rounded-xl border border-outline-variant/60 bg-surface-container-lowest flex items-center justify-between text-left transition-all hover:bg-surface-container-low" data-gst="composition" type="button">
              <div>
                <p className="font-label-lg text-label-lg text-on-surface">Composition</p>
                <p className="font-body-sm text-body-sm text-on-surface-variant">Flat rate under composition scheme</p>
              </div>
              <span className="gst-indicator w-5 h-5 rounded-full border-2 border-outline flex items-center justify-center" />
            </button>
          </div>
          {/* GSTIN Input Field */}
          <div className="space-y-1.5 pt-1">
            <label className="block font-label-md text-label-md text-on-surface" htmlFor="gstin-input">GSTIN</label>
            <input className="w-full h-12 px-3.5 rounded-lg bg-surface-container-lowest border border-outline-variant text-on-surface font-body-md text-body-md placeholder:text-outline focus:border-primary-container focus:ring-1 focus:ring-primary-container outline-none transition-colors" id="gstin-input" maxLength={15} placeholder="e.g., 08AABCS1429B1ZS" type="text" />
            <p className="font-body-sm text-body-sm text-on-surface-variant">15-character Goods and Services Tax Identification Number</p>
          </div>
        </section>
        {/* STEP 3: Preferences & Opening Cash */}
        <section className="bg-surface-container-lowest rounded-xl border border-outline-variant/40 shadow-sm p-4 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-primary-fixed text-primary flex items-center justify-center">
              <span className="material-symbols-outlined text-[18px]">tune</span>
            </div>
            <div>
              <h2 className="font-title-md text-title-md text-on-surface">3. Preferences &amp; Opening Cash</h2>
              <p className="font-body-sm text-body-sm text-on-surface-variant">Customize your bills and starting register</p>
            </div>
          </div>
          {/* Add Logo Upload Card/Button */}
          <div className="space-y-1.5">
            <label className="block font-label-md text-label-md text-on-surface">Shop Logo</label>
            <button className="w-full p-4 rounded-xl border border-dashed border-outline-variant bg-surface-container-low/60 hover:bg-surface-container-low flex items-center gap-3.5 transition-colors active:scale-[0.99]" type="button">
              <div className="w-12 h-12 rounded-xl bg-surface-container-lowest border border-outline-variant/50 flex items-center justify-center text-primary shrink-0">
                <span className="material-symbols-outlined text-[24px]">add_a_photo</span>
              </div>
              <div className="text-left">
                <p className="font-label-lg text-label-lg text-primary">Add Logo</p>
                <p className="font-body-sm text-body-sm text-on-surface-variant">PNG or JPG up to 2MB for printed bills</p>
              </div>
            </button>
          </div>
          {/* Bill Prefix Input + Live Preview Badge */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="block font-label-md text-label-md text-on-surface" htmlFor="bill-prefix">Bill Prefix</label>
              <span className="font-label-sm text-label-sm bg-primary-fixed text-on-primary-fixed-variant px-2.5 py-1 rounded-full" id="bill-preview-badge">
                Preview: SG/26-27/0001
              </span>
            </div>
            <input className="w-full h-12 px-3.5 rounded-lg bg-surface-container-lowest border border-outline-variant text-on-surface font-body-md text-body-md placeholder:text-outline focus:border-primary-container focus:ring-1 focus:ring-primary-container outline-none transition-colors" id="bill-prefix" placeholder="e.g., SG/26-27/" type="text" defaultValue="SG/26-27/" />
          </div>
          {/* Opening Cash Input with ₹ Currency Prefix */}
          <div className="space-y-1.5">
            <label className="block font-label-md text-label-md text-on-surface" htmlFor="opening-cash">Opening Cash</label>
            <div className="relative">
              <span className="font-title-md text-title-md text-on-surface-variant absolute left-3.5 top-1/2 -translate-y-1/2">₹</span>
              <input className="w-full h-12 pl-9 pr-3.5 rounded-lg bg-surface-container-lowest border border-outline-variant text-on-surface font-body-md text-body-md placeholder:text-outline focus:border-primary-container focus:ring-1 focus:ring-primary-container outline-none transition-colors" id="opening-cash" inputMode="decimal" placeholder="0.00" type="number" />
            </div>
            <p className="font-body-sm text-body-sm text-on-surface-variant">Cash in drawer at the start of business</p>
          </div>
        </section>
      </main>
      {/* Fixed Bottom Continue Button */}
      <footer className="fixed bottom-0 left-0 right-0 z-40 bg-surface-container-lowest/95 backdrop-blur-sm shadow-[0_-4px_16px_rgba(19,27,46,0.06)] px-4 py-3">
        <div className="max-w-lg mx-auto">
          <button onClick={(e) => { e.preventDefault(); flow.set('shopReady'); nav('/') }} className="w-full h-12 rounded-xl bg-primary-container text-on-primary font-label-lg text-label-lg flex items-center justify-center gap-2 shadow-sm hover:opacity-95 active:scale-[0.98] transition-all" type="button">
            <span>Continue</span>
            <span className="material-symbols-outlined text-[20px]">arrow_forward</span>
          </button>
        </div>
      </footer>
    </div>
    
  )
}
