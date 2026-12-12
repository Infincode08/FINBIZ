import { useNavigate } from 'react-router-dom'
import { flow } from '../flow'
// Stitch screen: M Login - Business Manager
export default function Login() {
  const nav = useNavigate()
  return (
    <div className="bg-surface text-on-surface min-h-screen flex flex-col justify-center px-margin py-space-xl">
      <main className="w-full max-w-md mx-auto flex flex-col items-center">
        {/* Top Brand Header */}
        <div className="flex flex-col items-center text-center mb-space-xl">
          <div className="w-16 h-16 rounded-xl bg-primary-container text-on-primary flex items-center justify-center primary-btn-shadow mb-space-md">
            <span className="material-symbols-outlined text-[32px]" style={{fontVariationSettings: '"FILL" 1'}}>storefront</span>
          </div>
          <h1 className="font-display-lg-mobile text-display-lg-mobile text-on-surface">Welcome</h1>
          <p className="font-body-md text-body-md text-on-surface-variant mt-space-xs">Sign in to manage your business</p>
        </div>
        {/* Login Card */}
        <section className="w-full bg-surface-container-lowest rounded-xl p-space-lg border border-outline-variant/60 card-shadow">
          <form onSubmit={e => e.preventDefault()} className="flex flex-col gap-space-md" id="login-form">
            {/* Mobile Number Input */}
            <div className="flex flex-col gap-space-sm">
              <label className="font-label-lg text-label-lg text-on-surface" htmlFor="mobile-number">
                Mobile Number
              </label>
              <div className="flex items-center h-12 rounded-xl border border-outline-variant bg-surface-container-lowest focus-within:border-primary-container focus-within:ring-2 focus-within:ring-primary-fixed transition-all overflow-hidden">
                <span className="h-full px-space-md flex items-center justify-center bg-surface-container-low text-on-surface font-label-lg text-label-lg border-r border-outline-variant/60 select-none">
                  +91
                </span>
                <input autoComplete="tel-national" className="w-full h-full px-space-md bg-transparent border-none focus:ring-0 font-body-lg text-body-lg text-on-surface placeholder:text-outline tracking-wide" id="mobile-number" inputMode="numeric" maxLength={10} placeholder="98765 43210" type="tel" />
              </div>
            </div>
            {/* Send OTP Button */}
            <button onClick={(e) => { e.preventDefault(); flow.set('loggedIn'); nav('/setup') }} className="w-full h-12 rounded-xl bg-primary-container text-on-primary font-label-lg text-label-lg flex items-center justify-center gap-space-sm primary-btn-shadow active:scale-[0.98] transition-all duration-150" id="send-otp-btn" type="button">
              <span>Send OTP</span>
              <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
            </button>
            {/* Subtle Divider */}
            <div className="relative flex items-center py-space-sm">
              <div className="flex-grow border-t border-outline-variant/50" />
              <span className="flex-shrink mx-space-md font-label-md text-label-md text-on-surface-variant">
                Enter 6-digit OTP
              </span>
              <div className="flex-grow border-t border-outline-variant/50" />
            </div>
            {/* 6-Box OTP Entry Row */}
            <div className="flex flex-col gap-space-md">
              <div className="grid grid-cols-6 gap-space-sm" id="otp-container">
                <input aria-label="OTP digit 1" className="otp-input w-full h-12 text-center rounded-xl border border-outline-variant bg-surface-container-low/50 focus:bg-surface-container-lowest focus:border-primary-container focus:ring-2 focus:ring-primary-fixed font-headline-sm text-headline-sm text-on-surface transition-all" inputMode="numeric" maxLength={1} type="text" />
                <input aria-label="OTP digit 2" className="otp-input w-full h-12 text-center rounded-xl border border-outline-variant bg-surface-container-low/50 focus:bg-surface-container-lowest focus:border-primary-container focus:ring-2 focus:ring-primary-fixed font-headline-sm text-headline-sm text-on-surface transition-all" inputMode="numeric" maxLength={1} type="text" />
                <input aria-label="OTP digit 3" className="otp-input w-full h-12 text-center rounded-xl border border-outline-variant bg-surface-container-low/50 focus:bg-surface-container-lowest focus:border-primary-container focus:ring-2 focus:ring-primary-fixed font-headline-sm text-headline-sm text-on-surface transition-all" inputMode="numeric" maxLength={1} type="text" />
                <input aria-label="OTP digit 4" className="otp-input w-full h-12 text-center rounded-xl border border-outline-variant bg-surface-container-low/50 focus:bg-surface-container-lowest focus:border-primary-container focus:ring-2 focus:ring-primary-fixed font-headline-sm text-headline-sm text-on-surface transition-all" inputMode="numeric" maxLength={1} type="text" />
                <input aria-label="OTP digit 5" className="otp-input w-full h-12 text-center rounded-xl border border-outline-variant bg-surface-container-low/50 focus:bg-surface-container-lowest focus:border-primary-container focus:ring-2 focus:ring-primary-fixed font-headline-sm text-headline-sm text-on-surface transition-all" inputMode="numeric" maxLength={1} type="text" />
                <input aria-label="OTP digit 6" className="otp-input w-full h-12 text-center rounded-xl border border-outline-variant bg-surface-container-low/50 focus:bg-surface-container-lowest focus:border-primary-container focus:ring-2 focus:ring-primary-fixed font-headline-sm text-headline-sm text-on-surface transition-all" inputMode="numeric" maxLength={1} type="text" />
              </div>
              {/* Resend Timer */}
              <div className="flex items-center justify-center">
                <p className="font-body-sm text-body-sm text-on-surface-variant" id="resend-text">
                  Resend OTP in <span className="font-label-md text-label-md text-primary tabular-nums" id="otp-timer">00:30</span>
                </p>
              </div>
            </div>
          </form>
        </section>
        {/* Trust Footer */}
        <p className="font-body-sm text-body-sm text-on-surface-variant text-center mt-space-lg flex items-center justify-center gap-space-xs">
          <span className="material-symbols-outlined text-[16px] text-secondary">verified_user</span>
          <span>Secured with 256-bit encryption</span>
        </p>
      </main>
    </div>
    
  )
}
