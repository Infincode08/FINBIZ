import { useNavigate } from 'react-router-dom'
// Stitch screen: M Permissions - Sharma Garments
export default function Permissions() {
  const nav = useNavigate()
  return (
    <div className="bg-surface text-on-surface min-h-screen flex flex-col antialiased">
      {/* TopAppBar (Task-Focused Sub-page with Back Arrow) */}
      <header className="sticky top-0 z-40 bg-surface-container-lowest shadow-sm">
        <div className="max-w-2xl mx-auto flex justify-between items-center w-full px-4 py-3">
          <div className="flex items-center gap-3">
            <button onClick={(e) => { e.preventDefault(); nav(-1) }} aria-label="Go back" className="flex items-center justify-center w-10 h-10 -ml-2 rounded-full text-on-surface hover:bg-surface-container-low active:scale-95 transition-all duration-200" type="button">
              <span className="material-symbols-outlined">arrow_back</span>
            </button>
            <div>
              <h1 className="font-headline-sm text-headline-sm font-bold tracking-tight text-on-surface">Role Permissions</h1>
              <p className="font-label-sm text-label-sm text-on-surface-variant">Sharma Garments, Jaipur</p>
            </div>
          </div>
          <button className="px-2.5 py-1.5 rounded-lg bg-surface-container-low text-primary font-label-md text-label-md hover:bg-surface-container active:scale-95 transition-all duration-200" id="lang-toggle" type="button">
            EN / हि
          </button>
        </div>
      </header>
      {/* Main Content */}
      <main className="flex-1 w-full max-w-2xl mx-auto px-4 pt-4 pb-28 space-y-4">
        {/* Role Selector Segmented Control */}
        <section aria-label="Select Role">
          <div className="bg-surface-container-low p-1 rounded-xl grid grid-cols-3 gap-1" role="tablist">
            <button aria-selected="false" className="role-tab min-h-[44px] rounded-lg font-label-lg text-label-lg text-on-surface-variant hover:text-on-surface transition-all duration-200 active:scale-95" data-role="owner" role="tab" type="button">
              Owner
            </button>
            <button aria-selected="true" className="role-tab min-h-[44px] rounded-lg font-label-lg text-label-lg bg-surface-container-lowest text-primary shadow-sm transition-all duration-200 active:scale-95" data-role="manager" role="tab" type="button">
              Manager
            </button>
            <button aria-selected="false" className="role-tab min-h-[44px] rounded-lg font-label-lg text-label-lg text-on-surface-variant hover:text-on-surface transition-all duration-200 active:scale-95" data-role="cashier" role="tab" type="button">
              Cashier
            </button>
          </div>
        </section>
        {/* Permissions Card */}
        <section className="bg-surface-container-lowest rounded-xl p-4 shadow-sm border border-outline-variant/40">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="font-title-md text-title-md text-on-surface" id="permissions-heading">Manager Permissions</h2>
              <p className="font-body-sm text-body-sm text-on-surface-variant" id="permissions-sub">Control what this role can do during billing &amp; stock updates</p>
            </div>
          </div>
          <div className="divide-y divide-outline-variant/30">
            {/* 1. Can give discount above 10% */}
            <label className="flex items-center justify-between gap-4 min-h-[56px] py-2 cursor-pointer">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-surface-container-low flex items-center justify-center text-primary shrink-0">
                  <span className="material-symbols-outlined text-[20px]">percent</span>
                </div>
                <div>
                  <span className="block font-label-lg text-label-lg text-on-surface">Can give discount above 10%</span>
                  <span className="block font-body-sm text-body-sm text-on-surface-variant">Apply custom discounts on ₹ bills</span>
                </div>
              </div>
              <div className="relative inline-flex items-center shrink-0">
                <input defaultChecked className="perm-toggle sr-only peer" data-perm="discount" type="checkbox" />
                <div className="w-11 h-6 bg-outline-variant/60 rounded-full peer peer-checked:bg-primary-container transition-colors duration-200 after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-surface-container-lowest after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-5" />
              </div>
            </label>
            {/* 2. Can cancel bill */}
            <label className="flex items-center justify-between gap-4 min-h-[56px] py-2 cursor-pointer">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-surface-container-low flex items-center justify-center text-primary shrink-0">
                  <span className="material-symbols-outlined text-[20px]">cancel</span>
                </div>
                <div>
                  <span className="block font-label-lg text-label-lg text-on-surface">Can cancel bill</span>
                  <span className="block font-body-sm text-body-sm text-on-surface-variant">Void or delete completed invoices</span>
                </div>
              </div>
              <div className="relative inline-flex items-center shrink-0">
                <input defaultChecked className="perm-toggle sr-only peer" data-perm="cancel_bill" type="checkbox" />
                <div className="w-11 h-6 bg-outline-variant/60 rounded-full peer peer-checked:bg-primary-container transition-colors duration-200 after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-surface-container-lowest after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-5" />
              </div>
            </label>
            {/* 3. Can see profit */}
            <label className="flex items-center justify-between gap-4 min-h-[56px] py-2 cursor-pointer">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-surface-container-low flex items-center justify-center text-primary shrink-0">
                  <span className="material-symbols-outlined text-[20px]">trending_up</span>
                </div>
                <div>
                  <span className="block font-label-lg text-label-lg text-on-surface">Can see profit</span>
                  <span className="block font-body-sm text-body-sm text-on-surface-variant">View purchase cost &amp; ₹ margin</span>
                </div>
              </div>
              <div className="relative inline-flex items-center shrink-0">
                <input className="perm-toggle sr-only peer" data-perm="see_profit" type="checkbox" />
                <div className="w-11 h-6 bg-outline-variant/60 rounded-full peer peer-checked:bg-primary-container transition-colors duration-200 after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-surface-container-lowest after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-5" />
              </div>
            </label>
            {/* 4. Can edit stock */}
            <label className="flex items-center justify-between gap-4 min-h-[56px] py-2 cursor-pointer">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-surface-container-low flex items-center justify-center text-primary shrink-0">
                  <span className="material-symbols-outlined text-[20px]">inventory_2</span>
                </div>
                <div>
                  <span className="block font-label-lg text-label-lg text-on-surface">Can edit stock</span>
                  <span className="block font-body-sm text-body-sm text-on-surface-variant">Adjust item quantities &amp; prices</span>
                </div>
              </div>
              <div className="relative inline-flex items-center shrink-0">
                <input defaultChecked className="perm-toggle sr-only peer" data-perm="edit_stock" type="checkbox" />
                <div className="w-11 h-6 bg-outline-variant/60 rounded-full peer peer-checked:bg-primary-container transition-colors duration-200 after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-surface-container-lowest after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-5" />
              </div>
            </label>
          </div>
        </section>
        {/* Alerts Card */}
        <section className="bg-surface-container-lowest rounded-xl p-4 shadow-sm border border-outline-variant/40">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <h2 className="font-title-md text-title-md text-on-surface">Alerts</h2>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-tertiary-fixed text-on-tertiary-fixed-variant font-label-sm text-label-sm font-semibold">
                <span>⚡</span>
                <span>Auto</span>
              </span>
            </div>
          </div>
          <label className="flex items-center justify-between gap-4 min-h-[48px] cursor-pointer">
            <p className="font-body-md text-body-md text-on-surface-variant">
              Notify owner when a bill is cancelled or a discount above 15% is given
            </p>
            <div className="relative inline-flex items-center shrink-0">
              <input defaultChecked className="sr-only peer" id="alert-toggle" type="checkbox" />
              <div className="w-11 h-6 bg-outline-variant/60 rounded-full peer peer-checked:bg-primary-container transition-colors duration-200 after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-surface-container-lowest after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-5" />
            </div>
          </label>
        </section>
      </main>
      {/* Sticky Bottom Action Bar */}
      <div className="fixed bottom-0 left-0 right-0 z-40 bg-surface-container-lowest shadow-[0_-2px_10px_rgba(19,27,46,0.06)] px-4 py-3">
        <div className="max-w-2xl mx-auto">
          <button onClick={(e) => { e.preventDefault(); nav(-1) }} className="w-full min-h-[48px] rounded-xl bg-primary-container text-on-primary font-label-lg text-label-lg flex items-center justify-center gap-2 hover:bg-primary active:scale-95 transition-all duration-200" id="save-btn" type="button">
            <span className="material-symbols-outlined text-[20px]">check_circle</span>
            <span>Save permissions</span>
          </button>
        </div>
      </div>
      {/* Toast Notification */}
      <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 hidden items-center gap-2 px-4 py-2.5 rounded-xl bg-inverse-surface text-inverse-on-surface font-label-md text-label-md shadow-lg" id="toast">
        <span className="material-symbols-outlined text-secondary-fixed text-[18px]">check_circle</span>
        <span>Permissions saved for Sharma Garments</span>
      </div>
    </div>
    
  )
}
