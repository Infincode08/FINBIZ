import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { routes } from './routes'

// Preview builds only (VITE_PREVIEW=1): a floating list of every screen so people can click through the designs.
export default function PreviewMenu() {
  const [open, setOpen] = useState(false), nav = useNavigate(), loc = useLocation()
  const current = routes.find(r => r.path.replace(':id', '1') === loc.pathname)
  return (
    <>
      <button onClick={() => setOpen(true)} className="fixed left-3 top-1/2 z-[100] -translate-y-1/2 rounded-full bg-slate-900/85 px-3 py-2 text-xs font-semibold text-white shadow-lg [writing-mode:vertical-rl]">
        Screens · {routes.indexOf(current!) + 1}/{routes.length}
      </button>
      {open && (
        <div className="fixed inset-0 z-[101] flex bg-slate-900/50" onClick={() => setOpen(false)}>
          <div className="h-full w-72 max-w-[85vw] overflow-y-auto bg-white p-4 shadow-xl" onClick={e => e.stopPropagation()}>
            <div className="mb-1 text-lg font-bold">Business Manager</div>
            <p className="mb-3 text-xs text-slate-500">Preview of the screens built from the Stitch designs, with sample data.</p>
            {routes.map((r, i) => (
              <button key={r.path} onClick={() => { nav(r.path.replace(':id', '1')); setOpen(false); window.scrollTo(0, 0) }}
                className={`mb-1 flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm ${r === current ? 'bg-indigo-50 font-semibold text-indigo-700' : 'hover:bg-slate-50'}`}>
                <span className="w-5 text-xs text-slate-400">{i + 1}</span>{r.title}
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  )
}
