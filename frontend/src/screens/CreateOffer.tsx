import { useNavigate } from 'react-router-dom'
// Stitch screen: M Create Offer - Sharma Garments
export default function CreateOffer() {
  const nav = useNavigate()
  return (
    <div className="bg-surface text-on-surface font-body-md text-body-md antialiased min-h-screen flex flex-col">
      {/* Top App Bar (Task-Focused: Back Arrow, Title, Reset) */}
      <header className="sticky top-0 z-40 bg-surface-container-lowest shadow-sm px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button onClick={(e) => { e.preventDefault(); nav(-1) }} aria-label="Back" className="w-10 h-10 -ml-2 rounded-full flex items-center justify-center text-on-surface hover:bg-surface-container-low active:scale-95 transition-all" type="button">
            <span className="material-symbols-outlined">arrow_back</span>
          </button>
          <h1 className="font-headline-sm text-headline-sm text-on-surface font-bold tracking-tight">Create Offer</h1>
        </div>
        <button className="px-3 py-1.5 rounded-lg font-label-lg text-label-lg text-primary-container hover:bg-primary-fixed/40 active:scale-95 transition-all" id="resetBtn" type="button">
          Reset
        </button>
      </header>
      {/* Main Form Content */}
      <main className="flex-1 px-4 pt-4 pb-28 max-w-lg mx-auto w-full space-y-4">
        {/* 1. Offer Type Card */}
        <section className="bg-surface-container-lowest rounded-xl p-4 border border-outline-variant/60 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-title-md text-title-md text-on-surface">Offer Type</h2>
            <span className="px-2 py-0.5 rounded-full bg-tertiary-fixed text-on-tertiary-fixed-variant font-label-sm text-label-sm flex items-center gap-1">
              <span className="material-symbols-outlined text-[14px]">bolt</span>
              Auto GST
            </span>
          </div>
          {/* Selectable Offer Type Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5" id="offerTypeGrid">
            <button className="offer-type-btn min-h-[48px] px-3 py-2.5 rounded-xl border-2 border-primary-container bg-primary-fixed/50 text-primary font-label-lg text-label-lg flex items-center justify-center gap-2 transition-all active:scale-95" data-offer-type="% off" type="button">
              <span className="material-symbols-outlined text-[18px]">percent</span>
              <span>% off</span>
            </button>
            <button className="offer-type-btn min-h-[48px] px-3 py-2.5 rounded-xl border border-outline-variant bg-surface-container-lowest text-on-surface-variant font-label-lg text-label-lg flex items-center justify-center gap-2 hover:bg-surface-container-low transition-all active:scale-95" data-offer-type="Flat ₹ off" type="button">
              <span className="material-symbols-outlined text-[18px]">currency_rupee</span>
              <span>Flat ₹ off</span>
            </button>
            <button className="offer-type-btn min-h-[48px] px-3 py-2.5 rounded-xl border border-outline-variant bg-surface-container-lowest text-on-surface-variant font-label-lg text-label-lg flex items-center justify-center gap-2 hover:bg-surface-container-low transition-all active:scale-95" data-offer-type="Buy X Get Y" type="button">
              <span className="material-symbols-outlined text-[18px]">redeem</span>
              <span>Buy X Get Y</span>
            </button>
            <button className="offer-type-btn min-h-[48px] px-3 py-2.5 rounded-xl border border-outline-variant bg-surface-container-lowest text-on-surface-variant font-label-lg text-label-lg flex items-center justify-center gap-2 hover:bg-surface-container-low transition-all active:scale-95" data-offer-type="Combo" type="button">
              <span className="material-symbols-outlined text-[18px]">layers</span>
              <span>Combo</span>
            </button>
            <button className="offer-type-btn min-h-[48px] px-3 py-2.5 rounded-xl border border-outline-variant bg-surface-container-lowest text-on-surface-variant font-label-lg text-label-lg flex items-center justify-center gap-2 hover:bg-surface-container-low transition-all active:scale-95 col-span-2 sm:col-span-1" data-offer-type="Coupon code" type="button">
              <span className="material-symbols-outlined text-[18px]">confirmation_number</span>
              <span>Coupon code</span>
            </button>
          </div>
          {/* Value Inputs */}
          <div className="grid grid-cols-2 gap-3 pt-1">
            <div>
              <label className="block font-label-md text-label-md text-on-surface-variant mb-1.5" htmlFor="discountValue" id="discountValueLabel">Discount Percentage</label>
              <div className="relative">
                <input className="w-full min-h-[48px] px-3.5 rounded-xl border border-outline-variant bg-surface-container-lowest text-on-surface font-title-md text-title-md focus:border-primary-container focus:ring-1 focus:ring-primary-container outline-none" id="discountValue" type="text" defaultValue="15%" />
              </div>
            </div>
            <div>
              <label className="block font-label-md text-label-md text-on-surface-variant mb-1.5" htmlFor="maxDiscount">Max Discount (₹)</label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-on-surface-variant font-body-md text-body-md">₹</span>
                <input className="w-full min-h-[48px] pl-8 pr-3.5 rounded-xl border border-outline-variant bg-surface-container-lowest text-on-surface font-body-lg text-body-lg focus:border-primary-container focus:ring-1 focus:ring-primary-container outline-none" id="maxDiscount" placeholder="Optional" type="number" />
              </div>
            </div>
          </div>
          {/* Offer Name / Code */}
          <div>
            <label className="block font-label-md text-label-md text-on-surface-variant mb-1.5" htmlFor="offerCode">Offer Name / Code</label>
            <input className="w-full min-h-[48px] px-3.5 rounded-xl border border-outline-variant bg-surface-container-lowest text-on-surface font-title-md text-title-md tracking-wide focus:border-primary-container focus:ring-1 focus:ring-primary-container outline-none" id="offerCode" type="text" defaultValue="FESTIVE15" />
          </div>
        </section>
        {/* 2. Applies To Card */}
        <section className="bg-surface-container-lowest rounded-xl p-4 border border-outline-variant/60 shadow-sm space-y-3">
          <h2 className="font-title-md text-title-md text-on-surface">Applies To</h2>
          <div className="grid grid-cols-3 gap-2 p-1 bg-surface-container-low rounded-xl" id="appliesToGroup">
            <button className="applies-btn min-h-[44px] px-2 py-2 rounded-lg bg-surface-container-lowest text-primary font-label-lg text-label-lg shadow-sm transition-all" data-applies="All items" type="button">
              All items
            </button>
            <button className="applies-btn min-h-[44px] px-2 py-2 rounded-lg text-on-surface-variant font-label-md text-label-md hover:text-on-surface transition-all" data-applies="Category" type="button">
              Category
            </button>
            <button className="applies-btn min-h-[44px] px-2 py-2 rounded-lg text-on-surface-variant font-label-md text-label-md hover:text-on-surface transition-all" data-applies="Selected items" type="button">
              Selected items
            </button>
          </div>
        </section>
        {/* 3. Rules & Validity Card */}
        <section className="bg-surface-container-lowest rounded-xl p-4 border border-outline-variant/60 shadow-sm space-y-4">
          <h2 className="font-title-md text-title-md text-on-surface">Rules &amp; Validity</h2>
          {/* Minimum Bill Amount */}
          <div>
            <label className="block font-label-md text-label-md text-on-surface-variant mb-1.5" htmlFor="minBill">Minimum bill amount</label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-on-surface font-title-md text-title-md">₹</span>
              <input className="w-full min-h-[48px] pl-8 pr-3.5 rounded-xl border border-outline-variant bg-surface-container-lowest text-on-surface font-title-md text-title-md focus:border-primary-container focus:ring-1 focus:ring-primary-container outline-none" id="minBill" type="text" defaultValue="1,500" />
            </div>
          </div>
          {/* Start & End Date Side-by-Side */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-label-md text-label-md text-on-surface-variant mb-1.5" htmlFor="startDate">Start date</label>
              <div className="relative">
                <input className="w-full min-h-[48px] pl-3.5 pr-10 rounded-xl border border-outline-variant bg-surface-container-lowest text-on-surface font-body-md text-body-md focus:border-primary-container focus:ring-1 focus:ring-primary-container outline-none" id="startDate" type="text" defaultValue="18 Oct 2024" />
                <span className="material-symbols-outlined absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-[20px] pointer-events-none">calendar_today</span>
              </div>
            </div>
            <div>
              <label className="block font-label-md text-label-md text-on-surface-variant mb-1.5" htmlFor="endDate">End date</label>
              <div className="relative">
                <input className="w-full min-h-[48px] pl-3.5 pr-10 rounded-xl border border-outline-variant bg-surface-container-lowest text-on-surface font-body-md text-body-md focus:border-primary-container focus:ring-1 focus:ring-primary-container outline-none" id="endDate" type="text" defaultValue="03 Nov 2024" />
                <span className="material-symbols-outlined absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-[20px] pointer-events-none">calendar_today</span>
              </div>
            </div>
          </div>
          {/* Usage Limit per Customer */}
          <div className="flex items-center justify-between pt-1">
            <div>
              <p className="font-label-lg text-label-lg text-on-surface">Usage limit per customer</p>
              <p className="font-body-sm text-body-sm text-on-surface-variant">Max times a customer can use this</p>
            </div>
            <div className="flex items-center gap-2">
              <input className="w-16 min-h-[44px] px-2 text-center rounded-xl border border-outline-variant bg-surface-container-lowest text-on-surface font-title-md text-title-md focus:border-primary-container outline-none" id="usageLimit" min={1} type="number" defaultValue={1} />
              <button className="min-h-[44px] px-3 rounded-xl border border-outline-variant bg-surface-container-low text-on-surface-variant font-label-md text-label-md hover:bg-surface-container transition-all" id="unlimitedBtn" type="button">
                Unlimited
              </button>
            </div>
          </div>
        </section>
        {/* 4. Target Customers Card */}
        <section className="bg-surface-container-lowest rounded-xl p-4 border border-outline-variant/60 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-title-md text-title-md text-on-surface">Target Customers</h2>
            <span className="font-label-sm text-label-sm text-on-surface-variant" id="selectedCountLabel">2 segments selected</span>
          </div>
          <div className="flex flex-wrap gap-2" id="customerSegments">
            <button className="segment-chip min-h-[40px] px-4 py-1.5 rounded-full border border-outline-variant bg-surface-container-lowest text-on-surface-variant font-label-lg text-label-lg transition-all active:scale-95" data-segment="All" type="button">
              All
            </button>
            <button className="segment-chip active min-h-[40px] px-4 py-1.5 rounded-full border border-primary-container bg-primary-container text-on-primary font-label-lg text-label-lg transition-all active:scale-95" data-segment="VIP" type="button">
              VIP
            </button>
            <button className="segment-chip active min-h-[40px] px-4 py-1.5 rounded-full border border-primary-container bg-primary-container text-on-primary font-label-lg text-label-lg transition-all active:scale-95" data-segment="Regular" type="button">
              Regular
            </button>
            <button className="segment-chip min-h-[40px] px-4 py-1.5 rounded-full border border-outline-variant bg-surface-container-lowest text-on-surface-variant font-label-lg text-label-lg transition-all active:scale-95" data-segment="60 days inactive" type="button">
              60 days inactive
            </button>
          </div>
        </section>
        {/* 5. WhatsApp Announcement Card */}
        <section className="bg-surface-container-lowest rounded-xl p-4 border border-outline-variant/60 shadow-sm space-y-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-full bg-secondary-container/40 text-secondary flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[20px]">chat</span>
              </div>
              <label className="font-label-lg text-label-lg text-on-surface cursor-pointer" htmlFor="whatsappToggle">
                Announce on WhatsApp to selected customers
              </label>
            </div>
            <button aria-checked="true" className="relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent bg-secondary transition-colors duration-200 ease-in-out focus:outline-none" id="whatsappToggle" role="switch" type="button">
              <span className="translate-x-5 pointer-events-none inline-block h-6 w-6 transform rounded-full bg-surface-container-lowest shadow-sm transition duration-200 ease-in-out" />
            </button>
          </div>
          {/* Green-tinted WhatsApp Message Preview Box */}
          <div className="bg-secondary-container/25 border border-secondary/30 rounded-xl p-3.5 space-y-1.5" id="whatsappPreview">
            <div className="flex items-center justify-between">
              <span className="font-label-sm text-label-sm text-on-secondary-container font-semibold flex items-center gap-1">
                <span className="material-symbols-outlined text-[14px]">visibility</span>
                WhatsApp Preview
              </span>
              <span className="font-label-sm text-label-sm text-on-surface-variant">Sharma Garments</span>
            </div>
            <p className="font-body-md text-body-md text-on-surface leading-relaxed">
              Namaste! 🙏 Celebrate the season with <span className="font-semibold">Sharma Garments, Jaipur</span>. Get <span className="font-semibold text-secondary">15% OFF</span> on your shopping! Use code <span className="font-semibold">FESTIVE15</span> on bills above <span className="font-semibold">₹1,500</span> &amp; save big. Valid till 03 Nov. Visit us today!
            </p>
          </div>
        </section>
      </main>
      {/* Sticky Bottom Bar */}
      <div className="fixed bottom-0 left-0 right-0 z-40 bg-surface-container-lowest/95 backdrop-blur-sm px-4 py-3 shadow-[0_-4px_16px_rgba(19,27,46,0.06)]">
        <div className="max-w-lg mx-auto">
          <button onClick={(e) => { e.preventDefault(); nav('/offers') }} className="w-full min-h-[48px] rounded-xl bg-primary-container text-on-primary font-label-lg text-label-lg shadow-md hover:bg-primary active:scale-[0.98] transition-all flex items-center justify-center gap-2" id="createOfferBtn" type="button">
            <span>Create offer</span>
          </button>
        </div>
      </div>
    </div>
    
  )
}
