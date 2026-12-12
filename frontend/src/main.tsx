import { StrictMode, useEffect, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import './index.css'
import { routes } from './routes'
import { flow } from './flow'
import PreviewMenu from './PreviewMenu'

/** Sends people through onboarding → login → setup before any app screen. */
function Gate({ open, children }: { open?: boolean; children: ReactNode }) {
  const to = open ? null : flow.gate()
  return to ? <Navigate to={to} replace /> : children
}

function ScrollTop() {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  return null
}

// HashRouter: works from the app's local files inside Capacitor without a server.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      <ScrollTop />
      <Routes>
        {routes.map(r => <Route key={r.path} path={r.path} element={<Gate open={r.open}>{r.element}</Gate>} />)}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      {import.meta.env.VITE_PREVIEW && <PreviewMenu />}
    </HashRouter>
  </StrictMode>,
)
