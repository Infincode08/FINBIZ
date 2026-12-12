import { useNavigate } from 'react-router-dom'
// Stitch screen: M Onboarding 1 - Billing in 10 seconds
export default function Onboarding1() {
  const nav = useNavigate()
  return (
    <div className="bg-surface text-on-surface min-h-screen flex justify-center">
      <main className="w-full max-w-md min-h-screen bg-surface-container-lowest flex flex-col justify-between px-4 py-6 shadow-sm">
        {/* Top Header Row */}
        <header className="flex items-center justify-between w-full pt-1">
          {/* Language Toggle Pill */}
          <button aria-label="Toggle Language" className="inline-flex items-center gap-1.5 bg-surface-container-low border border-outline-variant rounded-full px-3.5 py-2 min-h-[40px] active:scale-95 transition-all duration-200" id="lang-toggle" type="button">
            <span className="material-symbols-outlined text-primary-container text-[18px]">translate</span>
            <span className="font-label-lg text-label-lg text-on-surface" id="lang-label">EN / हिंदी</span>
          </button>
          {/* Skip Text Button */}
          <button onClick={(e) => { e.preventDefault(); nav('/login') }} className="font-label-lg text-label-lg text-on-surface-variant hover:text-primary-container px-3 py-2 min-h-[40px] rounded-lg active:scale-95 transition-all duration-200" type="button">
            Skip
          </button>
        </header>
        {/* Center Illustration & Copy */}
        <section className="flex-1 flex flex-col items-center justify-center py-6">
          {/* Flat Vector Illustration */}
          <div className="relative w-full max-w-[300px] aspect-square flex items-center justify-center mb-6">
            {/* Soft Tonal Backdrop */}
            <div className="absolute inset-4 bg-surface-container-low rounded-full" />
            <div className="absolute inset-10 bg-primary-fixed/60 rounded-full" />
            {/* Inline SVG: Smartphone with Digital Bill + Floating WhatsApp Share Badge */}
            <svg className="relative z-10 w-full h-full drop-shadow-sm" fill="none" viewBox="0 0 280 280" xmlns="http://www.w3.org/2000/svg">
              {/* Smartphone Body */}
              <rect fill="#131b2e" height={232} rx={22} width={132} x={74} y={24} />
              <rect fill="#ffffff" height={220} rx={17} width={120} x={80} y={30} />
              {/* Top Speaker Notch */}
              <rect fill="#dae2fd" height={5} rx="2.5" width={44} x={118} y={36} />
              {/* App Header inside Phone */}
              <rect fill="#f2f3ff" height={24} rx={6} width={104} x={88} y={48} />
              <circle cx={98} cy={60} fill="#4338ca" r={5} />
              <rect fill="#131b2e" height={6} rx={3} width={48} x={108} y={57} />
              {/* Digital Bill / Invoice Card */}
              <rect fill="#ffffff" height={136} rx={10} stroke="#c7c4d7" strokeWidth="1.5" width={104} x={88} y={78} />
              {/* Invoice Top Badge */}
              <rect fill="#e3dfff" height={12} rx={4} width={40} x={96} y={86} />
              <rect fill="#4338ca" height={4} rx={2} width={28} x={102} y={90} />
              <rect fill="#f2f3ff" height={8} rx={3} width={30} x={154} y={88} />
              {/* Line Items */}
              <rect fill="#464554" height={5} rx="2.5" width={52} x={96} y={108} />
              <rect fill="#131b2e" height={5} rx="2.5" width={24} x={160} y={108} />
              <rect fill="#777586" height={5} rx="2.5" width={44} x={96} y={121} />
              <rect fill="#131b2e" height={5} rx="2.5" width={20} x={164} y={121} />
              <rect fill="#777586" height={5} rx="2.5" width={56} x={96} y={134} />
              <rect fill="#131b2e" height={5} rx="2.5" width={26} x={158} y={134} />
              {/* Divider */}
              <line stroke="#dae2fd" strokeDasharray="3 3" strokeWidth="1.5" x1={96} x2={184} y1={149} y2={149} />
              {/* GST Row */}
              <rect fill="#777586" height={4} rx={2} width={32} x={96} y={157} />
              <rect fill="#464554" height={4} rx={2} width={20} x={164} y={157} />
              {/* Total Amount Box with ₹ Symbol */}
              <rect fill="#f2f3ff" height={34} rx={8} width={88} x={96} y={170} />
              <text fill="#464554" fontFamily="Inter, sans-serif" fontSize={8} fontWeight={600} x={104} y={185}>TOTAL</text>
              <text fill="#4338ca" fontFamily="Inter, sans-serif" fontSize={14} fontWeight={700} x={104} y={198}>₹ 1,450</text>
              <rect fill="#7cf994" height={12} rx={6} width={22} x={154} y={182} />
              <path d="M161 188L164 191L169 185" stroke="#005320" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" />
              {/* Bottom Action Bar inside Phone */}
              <rect fill="#4338ca" height={20} rx={6} width={104} x={88} y={222} />
              <rect fill="#ffffff" height={4} rx={2} width={48} x={116} y={230} />
              {/* Floating Green WhatsApp Share Badge */}
              <g className="animate-float">
                <circle cx={212} cy={126} fill="#ffffff" r={28} stroke="#dae2fd" strokeWidth={2} />
                <circle cx={212} cy={126} fill="#006e2d" r={22} />
                {/* WhatsApp-style Phone/Chat Icon */}
                <path d="M212 114C205.373 114 200 119.373 200 126C200 128.254 200.622 130.363 201.704 132.164L200.2 137.65L205.82 136.176C207.562 137.126 209.718 137.667 212 137.667C218.627 137.667 224 132.294 224 125.667C224 119.04 218.627 114 212 114Z" stroke="#ffffff" strokeLinejoin="round" strokeWidth={2} />
                <path d="M208.5 122.5C208.8 122.5 209.1 122.7 209.3 123L210.1 124.4C210.3 124.7 210.2 125.1 210 125.3L209.4 125.9C210 127 211 128 212.1 128.6L212.7 128C212.9 127.8 213.3 127.7 213.6 127.9L215 128.7C215.3 128.9 215.5 129.2 215.5 129.5C215.5 130.4 214.7 131.2 213.8 131.2C211.2 131.2 206.8 126.8 206.8 124.2C206.8 123.3 207.6 122.5 208.5 122.5Z" fill="#ffffff" />
              </g>
            </svg>
          </div>
          {/* Title & Subtitle */}
          <div className="text-center px-2 space-y-2.5 max-w-[320px]">
            <h1 className="font-display-lg-mobile text-display-lg-mobile text-on-surface">
              Billing in 10 seconds
            </h1>
            <p className="font-body-md text-body-md text-on-surface-variant">
              Create GST &amp; non-GST bills and share on WhatsApp instantly.
            </p>
          </div>
          {/* 3-Dot Swipe Carousel Indicator */}
          <div aria-label="Onboarding progress" className="flex items-center justify-center gap-2 mt-8" role="tablist">
            <span aria-selected="true" className="w-7 h-2 rounded-full bg-primary-container transition-all duration-300" />
            <span aria-selected="false" className="w-2 h-2 rounded-full bg-outline-variant transition-all duration-300" />
            <span aria-selected="false" className="w-2 h-2 rounded-full bg-outline-variant transition-all duration-300" />
          </div>
        </section>
        {/* Bottom Primary Action */}
        <footer className="w-full pt-4 pb-2">
          <button onClick={(e) => { e.preventDefault(); nav('/welcome/2') }} className="w-full min-h-[48px] bg-primary-container hover:bg-primary text-on-primary font-label-lg text-label-lg rounded-xl shadow-md active:scale-95 transition-all duration-200 flex items-center justify-center" type="button">
            Next
          </button>
        </footer>
      </main>
    </div>
    
  )
}
