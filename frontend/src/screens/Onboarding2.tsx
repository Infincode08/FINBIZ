import { useNavigate } from 'react-router-dom'
// Stitch screen: M Onboarding 2 - Know your real profit
export default function Onboarding2() {
  const nav = useNavigate()
  return (
    <div className="bg-surface text-on-surface min-h-screen flex flex-col justify-between antialiased selection:bg-primary-fixed selection:text-on-primary-fixed">
      {/* Top Header Row: Skip aligned top-right */}
      <header className="w-full max-w-md mx-auto px-margin pt-space-md pb-space-sm flex items-center justify-end">
        <button onClick={(e) => { e.preventDefault(); nav('/login') }} className="font-label-lg text-label-lg text-on-surface-variant hover:text-primary-container px-space-sm py-space-xs rounded-lg transition-colors duration-200 active:scale-95" type="button">
          Skip
        </button>
      </header>
      {/* Center Content: Illustration, Title, Subtitle, Carousel Dots */}
      <main className="w-full max-w-md mx-auto px-margin flex-1 flex flex-col items-center justify-center text-center">
        {/* Flat Vector Illustration: Rising Profit Chart */}
        <div className="w-full max-w-[300px] mb-space-xl">
          <svg aria-label="Rising profit chart illustration" className="w-full h-auto drop-shadow-sm" fill="none" viewBox="0 0 320 260" xmlns="http://www.w3.org/2000/svg">
            {/* Soft background card */}
            <rect fill="#FFFFFF" height={212} rx={24} stroke="#E2E7FF" strokeWidth={2} width={280} x={20} y={24} />
            {/* Subtle horizontal grid lines */}
            <line stroke="#F2F3FF" strokeLinecap="round" strokeWidth={2} x1={48} x2={272} y1={84} y2={84} />
            <line stroke="#F2F3FF" strokeLinecap="round" strokeWidth={2} x1={48} x2={272} y1={124} y2={124} />
            <line stroke="#F2F3FF" strokeLinecap="round" strokeWidth={2} x1={48} x2={272} y1={164} y2={164} />
            <line stroke="#EAEDFF" strokeLinecap="round" strokeWidth={2} x1={48} x2={272} y1={200} y2={200} />
            {/* Rising Bar Chart */}
            <rect fill="#E3DFFF" height={40} rx={6} width={28} x={58} y={160} />
            <rect fill="#C3C0FF" height={64} rx={6} width={28} x={102} y={136} />
            <rect fill="#5148D7" height={88} rx={6} width={28} x={146} y={112} />
            <rect fill="#4338CA" height={116} rx={6} width={28} x={190} y={84} />
            <rect fill="#006E2D" height={144} rx={6} width={28} x={234} y={56} />
            {/* Upward Trend Line */}
            <path d="M72 146 L116 120 L160 96 L204 68 L248 42" stroke="#006E2D" strokeLinecap="round" strokeLinejoin="round" strokeWidth={4} />
            {/* Trend Arrowhead */}
            <path d="M236 40 L250 40 L250 54" stroke="#006E2D" strokeLinecap="round" strokeLinejoin="round" strokeWidth={4} />
            {/* Data Points */}
            <circle cx={72} cy={146} fill="#FFFFFF" r={5} stroke="#006E2D" strokeWidth={3} />
            <circle cx={116} cy={120} fill="#FFFFFF" r={5} stroke="#006E2D" strokeWidth={3} />
            <circle cx={160} cy={96} fill="#FFFFFF" r={5} stroke="#006E2D" strokeWidth={3} />
            <circle cx={204} cy={68} fill="#FFFFFF" r={5} stroke="#006E2D" strokeWidth={3} />
            {/* Floating Green Growth Pill Badge */}
            <rect fill="#7CF994" height={28} rx={14} width={84} x={44} y={42} />
            <text fill="#005320" fontFamily="Inter, sans-serif" fontSize={12} fontWeight={700} textAnchor="middle" x={86} y={60}>+24.8% ↑</text>
            {/* Floating ₹ Currency Coin Badges */}
            <circle cx={268} cy={122} fill="#4338CA" r={18} />
            <text fill="#FFFFFF" fontFamily="Inter, sans-serif" fontSize={16} fontWeight={700} textAnchor="middle" x={268} y={128}>₹</text>
            <circle cx={52} cy={108} fill="#E3DFFF" r={14} />
            <text fill="#2A14B4" fontFamily="Inter, sans-serif" fontSize={13} fontWeight={700} textAnchor="middle" x={52} y={113}>₹</text>
          </svg>
        </div>
        {/* Title & Subtitle */}
        <h1 className="font-display-lg-mobile text-display-lg-mobile text-on-surface mb-space-sm">
          Know your real profit
        </h1>
        <p className="font-body-md text-body-md text-on-surface-variant max-w-xs">
          Track daily sales, expenses, and net margins in real time.
        </p>
        {/* 3-Dot Swipe Carousel Indicator (2nd dot active) */}
        <div aria-label="Onboarding progress" className="flex items-center justify-center gap-2 mt-space-xl" role="tablist">
          <span aria-label="Step 1" className="w-2 h-2 rounded-full bg-outline-variant" />
          <span aria-current="step" aria-label="Step 2, current" className="w-6 h-2 rounded-full bg-primary-container" />
          <span aria-label="Step 3" className="w-2 h-2 rounded-full bg-outline-variant" />
        </div>
      </main>
      {/* Bottom Action: Full-width Rounded Primary Button */}
      <footer className="w-full max-w-md mx-auto px-margin pb-space-xl pt-space-md">
        <button onClick={(e) => { e.preventDefault(); nav('/welcome/3') }} className="w-full h-12 bg-primary-container text-on-primary font-label-lg text-label-lg rounded-xl shadow-sm hover:opacity-95 active:scale-95 transition-all duration-200 flex items-center justify-center" type="button">
          Next
        </button>
      </footer>
    </div>
    
  )
}
