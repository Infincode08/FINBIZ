import { useEffect, useState } from 'react'
import { isNative } from './lib/native'
import { Mark } from './ui'

/** Shown once when the phone app starts: the logo, then an invoice being written and stamped. A tap skips it. */
export default function Splash() {
  const [on, setOn] = useState(isNative)
  useEffect(() => {
    if (!on) return
    const h = setTimeout(() => setOn(false), matchMedia('(prefers-reduced-motion: reduce)').matches ? 900 : 3200)
    return () => clearTimeout(h)
  }, [on])
  if (!on) return null
  return (
    <div className="splash" onClick={() => setOn(false)} role="img" aria-label="FinBiz, powered by InfinCode">
      <div className="splash-logo">
        <Mark className="h-16 w-16 rounded-2xl shadow-lg ring-2 ring-white/40" />
        <p>FinBiz</p>
      </div>
      <div className="splash-bill" aria-hidden="true">
        <div className="splash-head">
          <b>INVOICE</b>
          <span>#001</span>
        </div>
        {[0, 1, 2].map(i => (
          <div key={i} className="splash-line" style={{ animationDelay: `${0.9 + i * 0.3}s` }}>
            <i style={{ width: `${[62, 48, 55][i]}%` }} />
            <i />
          </div>
        ))}
        <div className="splash-total">
          <span>TOTAL</span>
          <span>₹ 1,250</span>
        </div>
        <div className="splash-stamp">PAID ✓</div>
      </div>
      <p className="splash-tag">Technology. Innovation. Growth.</p>
      <p className="splash-by">
        <span>Powered by</span>
        <b>InfinCode</b>
      </p>
    </div>
  )
}
