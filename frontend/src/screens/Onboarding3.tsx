import { useNavigate } from 'react-router-dom'
import { flow } from '../flow'
// Stitch screen: M Onboarding 3 - Your shop runs on autopilot
export default function Onboarding3() {
  const nav = useNavigate()
  return (
    <div className="bg-surface text-on-surface antialiased selection:bg-primary-fixed selection:text-on-primary-fixed">
      <main className="min-h-screen w-full max-w-md mx-auto flex flex-col justify-between px-4 py-6">
        {/* Top Header Row */}
        <header className="w-full flex justify-end items-center">
          <button onClick={(e) => { e.preventDefault(); flow.set('onboarded'); nav('/login') }} className="px-3 py-2 rounded-lg font-label-lg text-label-lg text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface active:scale-95 transition-all duration-200" type="button">
            Skip
          </button>
        </header>
        {/* Center Content: Illustration + Copy + Carousel Dots */}
        <section className="flex-1 flex flex-col items-center justify-center py-6">
          {/* Flat Vector Illustration */}
          <div className="w-full max-w-[340px] mb-8">
            <svg className="w-full h-auto" fill="none" viewBox="0 0 340 280" xmlns="http://www.w3.org/2000/svg">
              {/* Soft Background Aura */}
              <circle cx={170} cy={140} fill="#F2F3FF" r={112} />
              <circle cx={170} cy={140} fill="#EAEDFF" r={82} />
              {/* Connecting Lines from Hub to Mini-Cards */}
              <path d="M170 112 L94 68" stroke="#C3C0FF" strokeDasharray="5 5" strokeLinecap="round" strokeWidth="2.5" />
              <path d="M170 112 L246 68" stroke="#C3C0FF" strokeDasharray="5 5" strokeLinecap="round" strokeWidth="2.5" />
              <path d="M170 172 L170 210" stroke="#C3C0FF" strokeDasharray="5 5" strokeLinecap="round" strokeWidth="2.5" />
              {/* Connection Nodes */}
              <circle cx={94} cy={68} fill="#4338CA" r={4} />
              <circle cx={246} cy={68} fill="#4338CA" r={4} />
              <circle cx={170} cy={210} fill="#4338CA" r={4} />
              {/* Central Automation Hub */}
              <g className="hub-pulse">
                <circle cx={170} cy={140} fill="#E3DFFF" r={38} />
                <circle cx={170} cy={140} fill="#4338CA" r={30} />
                {/* Lightning Bolt Icon */}
                <path d="M173.5 124L159 142.5H170L166.5 156L181 137.5H170L173.5 124Z" fill="#FFFFFF" stroke="#FFFFFF" strokeLinejoin="round" strokeWidth="1.5" />
              </g>
              {/* Mini-Card 1: Stock alerts (Top Left) */}
              <g filter="url(#card-shadow)">
                <rect fill="#FFFFFF" height={44} rx={14} stroke="#E2E7FF" strokeWidth="1.5" width={136} x={18} y={26} />
                <rect fill="#FFDCC3" height={24} rx={8} width={24} x={28} y={36} />
                {/* Box/Alert Icon */}
                <path d="M40 42.5V48.5M40 51.5H40.01" stroke="#7D4200" strokeLinecap="round" strokeWidth={2} />
                <text fill="#131B2E" fontFamily="Inter, sans-serif" fontSize={12} fontWeight={600} x={60} y="52.5">Stock alerts</text>
              </g>
              {/* Mini-Card 2: Udhaar reminders (Top Right) */}
              <g filter="url(#card-shadow)">
                <rect fill="#FFFFFF" height={44} rx={14} stroke="#E2E7FF" strokeWidth="1.5" width={146} x={176} y={26} />
                <rect fill="#E3DFFF" height={24} rx={8} width={24} x={186} y={36} />
                {/* Bell/Reminder Icon */}
                <path d="M198 42.5C196.3 42.5 195 43.8 195 45.5V48.5L193.5 50.5H202.5L201 48.5V45.5C201 43.8 199.7 42.5 198 42.5Z" stroke="#4338CA" strokeLinejoin="round" strokeWidth="1.6" />
                <text fill="#131B2E" fontFamily="Inter, sans-serif" fontSize={12} fontWeight={600} x={218} y="52.5">Udhaar reminders</text>
              </g>
              {/* Mini-Card 3: Daily reports (Bottom Center) */}
              <g filter="url(#card-shadow)">
                <rect fill="#FFFFFF" height={44} rx={14} stroke="#E2E7FF" strokeWidth="1.5" width={146} x={97} y={210} />
                <rect fill="#7CF994" fillOpacity="0.45" height={24} rx={8} width={24} x={107} y={220} />
                {/* Chart/Report Icon */}
                <path d="M115 236V232M119 236V228M123 236V230" stroke="#006E2D" strokeLinecap="round" strokeWidth={2} />
                <text fill="#131B2E" fontFamily="Inter, sans-serif" fontSize={12} fontWeight={600} x={139} y="236.5">Daily reports</text>
              </g>
              <defs>
                <filter colorInterpolationFilters="sRGB" filterUnits="userSpaceOnUse" height={280} id="card-shadow" width={340} x={0} y={0}>
                  <feDropShadow dx={0} dy={4} floodColor="#131B2E" floodOpacity="0.05" stdDeviation={6} />
                </filter>
              </defs>
            </svg>
          </div>
          {/* Title & Subtitle */}
          <div className="text-center px-2">
            <h1 className="font-display-lg-mobile text-display-lg-mobile text-on-surface">
              Your shop runs on autopilot
            </h1>
            <p className="font-body-md text-body-md text-on-surface-variant mt-2">
              Automated alerts, payment reminders, and daily summaries.
            </p>
          </div>
          {/* 3-Dot Swipe Carousel Indicator (3rd dot active) */}
          <div aria-label="Onboarding step 3 of 3" className="flex items-center justify-center gap-2 mt-8">
            <span className="w-2 h-2 rounded-full bg-outline-variant" />
            <span className="w-2 h-2 rounded-full bg-outline-variant" />
            <span className="w-6 h-2 rounded-full bg-primary-container" />
          </div>
        </section>
        {/* Bottom Primary CTA */}
        <footer className="w-full pt-4">
          <button onClick={(e) => { e.preventDefault(); flow.set('onboarded'); nav('/login') }} className="w-full min-h-[48px] bg-primary-container text-on-primary font-label-lg text-label-lg rounded-xl shadow-md hover:bg-primary active:scale-95 transition-all duration-200 flex items-center justify-center" type="button">
            Get Started
          </button>
        </footer>
      </main>
    </div>
    
  )
}
