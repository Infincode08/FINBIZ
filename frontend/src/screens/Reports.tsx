import { useNavigate } from 'react-router-dom'
// Stitch screen: T08 Reports & P&L
export default function Reports() {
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
              <h1 data-design-text-token="title-lg" className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">Reports &amp; P&amp;L</h1>
            </div>
            <button type="button" className="inline-flex items-center gap-1 h-9 px-3 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label text-label-sm">
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">download</span>
              <span>Export CA</span>
            </button>
          </div>
          {/* Period Chips */}
          <div className="flex items-center gap-gutter-xs overflow-x-auto pb-0.5" role="tablist" aria-label="Report period">
            <button type="button" role="tab" aria-selected="false" className="shrink-0 h-9 px-3.5 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-md">Today</button>
            <button type="button" role="tab" aria-selected="false" className="shrink-0 h-9 px-3.5 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-md">Week</button>
            <button type="button" role="tab" aria-selected="true" className="shrink-0 h-9 px-3.5 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md">Month</button>
            <button type="button" role="tab" aria-selected="false" className="shrink-0 h-9 px-3.5 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-md">FY 2026-27</button>
            <button type="button" role="tab" aria-selected="false" className="shrink-0 h-9 px-3.5 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-md">Custom</button>
          </div>
        </header>
        <main className="flex-1 px-page-margin pt-gutter-md flex flex-col gap-gutter-md">
          {/* P&L Waterfall Card */}
          <section aria-label="Profit and loss summary" className="rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md shadow-[0_2px_8px_rgba(15,23,42,0.04)] flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between">
              <div className="flex flex-col">
                <span data-design-text-token="label-sm" className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Net Profit (Dec 2026)</span>
                <span data-design-text-token="display-lg-mobile" className="font-display text-display-lg-mobile text-on-success-container dark:text-success-container tabular-nums">₹1,89,400</span>
              </div>
              <span data-design-text-token="label-sm" className="font-label text-label-sm px-2.5 py-1 rounded-full bg-success-container text-on-success-container">29.5% net</span>
            </div>
            {/* Clean Waterfall Bars */}
            <div className="flex flex-col gap-2 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant text-body-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="w-24 text-light-on-surface-variant dark:text-dark-on-surface-variant">Sales</span>
                <div className="flex-1 h-2.5 rounded-full bg-light-surface-container-high overflow-hidden">
                  <div className="h-full w-full rounded-full bg-light-primary dark:bg-dark-primary" />
                </div>
                <span className="w-20 text-right font-medium tabular-nums">₹6,42,000</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="w-24 text-light-on-surface-variant dark:text-dark-on-surface-variant">− Cost of goods</span>
                <div className="flex-1 h-2.5 rounded-full bg-light-surface-container-high overflow-hidden">
                  <div className="h-full w-[64%] rounded-full bg-warning" />
                </div>
                <span className="w-20 text-right font-medium tabular-nums">₹4,10,000</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="w-24 text-light-on-surface dark:text-dark-on-surface font-medium">= Gross profit</span>
                <div className="flex-1 h-2.5 rounded-full bg-light-surface-container-high overflow-hidden">
                  <div className="h-full w-[36%] rounded-full bg-light-primary/70" />
                </div>
                <span className="w-20 text-right font-semibold tabular-nums">₹2,32,000</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="w-24 text-light-on-surface-variant dark:text-dark-on-surface-variant">− Expenses</span>
                <div className="flex-1 h-2.5 rounded-full bg-light-surface-container-high overflow-hidden">
                  <div className="h-full w-[12%] rounded-full bg-danger" />
                </div>
                <span className="w-20 text-right font-medium tabular-nums">₹42,600</span>
              </div>
            </div>
          </section>
          {/* Bar Chart: Daily Sales vs Profit */}
          <section aria-label="Daily sales vs profit chart" className="rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md shadow-[0_2px_8px_rgba(15,23,42,0.04)] flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between">
              <h2 data-design-text-token="title-md" className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">Daily Sales vs Profit</h2>
              <div className="flex items-center gap-3 text-label-sm font-label">
                <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-light-primary inline-block" />Sales</span>
                <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-success inline-block" />Profit</span>
              </div>
            </div>
            <svg viewBox="0 0 320 130" className="w-full h-36" role="img" aria-label="7-day bar chart comparing daily sales and profit">
              {/* Baseline */}
              <line x1={10} y1={105} x2={310} y2={105} stroke="#E2E8F0" strokeWidth={1} />
              {/* Mon */}
              <rect x={20} y={45} width={12} height={60} rx={3} fill="#4338CA" />
              <rect x={34} y={82} width={12} height={23} rx={3} fill="#16A34A" />
              <text x={33} y={122} textAnchor="middle" fontSize={10} fill="#64748B">Mon</text>
              {/* Tue */}
              <rect x={64} y={35} width={12} height={70} rx={3} fill="#4338CA" />
              <rect x={78} y={76} width={12} height={29} rx={3} fill="#16A34A" />
              <text x={77} y={122} textAnchor="middle" fontSize={10} fill="#64748B">Tue</text>
              {/* Wed */}
              <rect x={108} y={52} width={12} height={53} rx={3} fill="#4338CA" />
              <rect x={122} y={85} width={12} height={20} rx={3} fill="#16A34A" />
              <text x={121} y={122} textAnchor="middle" fontSize={10} fill="#64748B">Wed</text>
              {/* Thu */}
              <rect x={152} y={28} width={12} height={77} rx={3} fill="#4338CA" />
              <rect x={166} y={72} width={12} height={33} rx={3} fill="#16A34A" />
              <text x={165} y={122} textAnchor="middle" fontSize={10} fill="#64748B">Thu</text>
              {/* Fri */}
              <rect x={196} y={20} width={12} height={85} rx={3} fill="#4338CA" />
              <rect x={210} y={68} width={12} height={37} rx={3} fill="#16A34A" />
              <text x={209} y={122} textAnchor="middle" fontSize={10} fill="#64748B">Fri</text>
              {/* Sat */}
              <rect x={240} y={12} width={12} height={93} rx={3} fill="#4338CA" />
              <rect x={254} y={62} width={12} height={43} rx={3} fill="#16A34A" />
              <text x={253} y={122} textAnchor="middle" fontSize={10} fill="#64748B">Sat</text>
              {/* Sun */}
              <rect x={284} y={38} width={12} height={67} rx={3} fill="#4338CA" />
              <rect x={298} y={78} width={12} height={27} rx={3} fill="#16A34A" />
              <text x={297} y={122} textAnchor="middle" fontSize={10} fill="#64748B">Sun</text>
            </svg>
          </section>
          {/* Pie / Donut Chart: Sales by Category */}
          <section aria-label="Sales by category pie chart" className="rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md shadow-[0_2px_8px_rgba(15,23,42,0.04)] flex flex-col gap-gutter-sm">
            <h2 data-design-text-token="title-md" className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">Sales by category</h2>
            <div className="flex items-center gap-gutter-md">
              {/* Donut Chart SVG */}
              <svg width={112} height={112} viewBox="0 0 100 100" className="shrink-0" role="img" aria-label="Category breakdown donut chart">
                <circle cx={50} cy={50} r={36} fill="none" stroke="#E2E8F0" strokeWidth={14} />
                {/* Kurtas 38% */}
                <circle cx={50} cy={50} r={36} fill="none" stroke="#4338CA" strokeWidth={14} strokeDasharray="86 140" strokeDashoffset={0} transform="rotate(-90 50 50)" />
                {/* Sarees 28% */}
                <circle cx={50} cy={50} r={36} fill="none" stroke="#16A34A" strokeWidth={14} strokeDasharray="63 163" strokeDashoffset={-86} transform="rotate(-90 50 50)" />
                {/* Jeans 20% */}
                <circle cx={50} cy={50} r={36} fill="none" stroke="#D97706" strokeWidth={14} strokeDasharray="45 181" strokeDashoffset={-149} transform="rotate(-90 50 50)" />
                {/* Shirts 14% */}
                <circle cx={50} cy={50} r={36} fill="none" stroke="#64748B" strokeWidth={14} strokeDasharray="32 194" strokeDashoffset={-194} transform="rotate(-90 50 50)" />
                <text x={50} y={48} textAnchor="middle" fontSize={11} fontWeight={700} fill="#0F172A">₹6.4L</text>
                <text x={50} y={60} textAnchor="middle" fontSize={8} fill="#64748B">Total</text>
              </svg>
              <ul className="flex-1 flex flex-col gap-1.5 text-body-sm">
                <li className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-light-primary inline-block" />Kurtas</span>
                  <span className="font-medium tabular-nums">38%</span>
                </li>
                <li className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-success inline-block" />Sarees</span>
                  <span className="font-medium tabular-nums">28%</span>
                </li>
                <li className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-warning inline-block" />Jeans</span>
                  <span className="font-medium tabular-nums">20%</span>
                </li>
                <li className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-light-secondary inline-block" />Shirts</span>
                  <span className="font-medium tabular-nums">14%</span>
                </li>
              </ul>
            </div>
          </section>
          {/* Top Items & Busiest Hours */}
          <section aria-label="Top items by profit" className="rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md shadow-[0_2px_8px_rgba(15,23,42,0.04)] flex flex-col gap-gutter-sm">
            <h2 data-design-text-token="title-md" className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">Top items by profit</h2>
            <ul className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant text-body-sm">
              <li className="py-2 flex items-center justify-between">
                <span>Linen Festive Kurta</span>
                <span className="tabular-nums font-medium text-on-success-container bg-success-container px-2 py-0.5 rounded-full">₹48,200 (34%)</span>
              </li>
              <li className="py-2 flex items-center justify-between">
                <span>Banarasi Silk Saree</span>
                <span className="tabular-nums font-medium text-on-success-container bg-success-container px-2 py-0.5 rounded-full">₹39,600 (31%)</span>
              </li>
              <li className="py-2 flex items-center justify-between">
                <span>Stretch Denim Jeans</span>
                <span className="tabular-nums font-medium text-on-success-container bg-success-container px-2 py-0.5 rounded-full">₹26,400 (28%)</span>
              </li>
            </ul>
            <div className="pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-1.5">
              <span data-design-text-token="label-md" className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">Busiest hours</span>
              <div className="grid grid-cols-6 gap-1 text-center text-label-sm font-label">
                <div className="rounded-sm bg-light-surface-container py-1.5">10a</div>
                <div className="rounded-sm bg-light-primary-container text-light-on-primary-container py-1.5">12p</div>
                <div className="rounded-sm bg-light-surface-container py-1.5">2p</div>
                <div className="rounded-sm bg-light-primary-container text-light-on-primary-container py-1.5">4p</div>
                <div className="rounded-sm bg-light-primary text-light-on-primary py-1.5">6p</div>
                <div className="rounded-sm bg-light-primary text-light-on-primary py-1.5">8p</div>
              </div>
            </div>
          </section>
          {/* GST & Auto CA Summary Card */}
          <article className="rounded-lg bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container p-gutter-md flex flex-col gap-gutter-xs">
            <div className="flex items-center justify-between">
              <span data-design-text-token="label-lg" className="font-label text-label-lg">GST &amp; Auto CA Report</span>
              <span data-design-text-token="label-sm" className="font-label text-label-sm px-2 py-0.5 rounded-full bg-light-surface/70 text-light-on-primary-container">Auto</span>
            </div>
            <p data-design-text-token="body-sm" className="font-body text-body-sm">Output GST: ₹32,100 (GSTR-1 &amp; GSTR-3B ready). Daily summary sent at 9 PM; CA report emailed on 1st.</p>
          </article>
        </main>
      </div>
    </div>
    
  )
}
