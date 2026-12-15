import { useEffect, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { apiBase, get, post, setApiBase } from '../lib/api'
import { resetDemo, setDemo } from '../lib/demo'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { Btn, Field, Icon, Sheet, toast, useAction } from '../ui'

function Shell({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  const { t, lang, setLang } = useI18n()
  return (
    <div className="relative flex min-h-full flex-col overflow-hidden bg-gradient-to-b from-brand-dark via-[#2d1a5e] to-brand-deep">
      <div className="pointer-events-none absolute -left-16 top-10 h-56 w-56 rounded-full bg-brand/40 blur-3xl" /><div className="pointer-events-none absolute -right-10 top-40 h-48 w-48 rounded-full bg-gold/20 blur-3xl" />
      <div className="pt-safe relative flex items-center justify-between px-5 pt-4 text-white">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-[#7a6bff] to-brand font-display text-xl font-bold shadow-glow">I</div>
          <div><div className="font-display text-lg font-semibold tracking-wide">INFINCODE</div><div className="text-[11px] tracking-wider text-gold">TECHNOLOGY · INNOVATION · GROWTH</div></div>
        </div>
        <button onClick={() => setLang(lang === 'en' ? 'hi' : 'en')} className="rounded-full bg-white/10 px-3 py-1.5 text-sm font-medium backdrop-blur">{lang === 'en' ? 'हिन्दी' : 'English'}</button>
      </div>
      <div className="relative px-6 pb-7 pt-9 text-white"><h1 className="font-display text-3xl font-semibold leading-tight">{t(title)}</h1>{sub && <p className="mt-2 text-white/70">{t(sub)}</p>}</div>
      <div className="pb-safe relative flex-1 rounded-t-[36px] bg-white px-6 pb-8 pt-7 shadow-float">{children}<ServerLink /></div>
    </div>)
}

function ServerLink() {
  const [open, setOpen] = useState(false), [url, setUrl] = useState(apiBase())
  const host = (() => { try { return new URL(apiBase()).host } catch { return 'not set' } })()
  return <>
    <button type="button" onClick={() => setOpen(true)} className="mx-auto mt-8 flex items-center gap-1 text-xs text-slate-400"><Icon n="dns" className="text-[16px]" />Server: {host}</button>
    <Sheet open={open} title="Server address" onClose={() => setOpen(false)}>
      <p className="mb-3 text-sm text-slate-600">The address of your INFINCODE server, for example https://finbiz-api.onrender.com</p>
      <Field label="Server address" inputMode="url" autoCapitalize="none" value={url} onChange={e => setUrl(e.target.value)} />
      <Btn className="w-full" onClick={async () => { setApiBase(url); try { await get('/health'); toast('Connected to the server'); setOpen(false) } catch { toast('Cannot reach that address', true) } }}>Save and test</Btn>
    </Sheet></>
}

export function Login() {
  const { t } = useI18n(); const { signIn } = useAuth(); const nav = useNavigate()
  const [email, setEmail] = useState(''), [password, setPassword] = useState(''), [show, setShow] = useState(false)
  const a = useAction()
  const submit = async () => {
    const r = await a.run(() => post('/auth/login', { email, password, remember: true }))
    if (r) { await signIn(r.token); nav('/', { replace: true }) }
  }
  useEffect(() => { if (a.err?.code === 'EMAIL_NOT_VERIFIED') nav('/verify', { state: { email } }) }, [a.err]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Shell title="Welcome back" sub="Sign in to your shop">
      <form onSubmit={e => { e.preventDefault(); submit() }}>
        <Field label="Email" type="email" autoComplete="email" inputMode="email" value={email} onChange={e => setEmail(e.target.value)} error={a.fields.email} />
        <div className="relative"><Field label="Password" type={show ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} error={a.fields.password} />
          <button type="button" onClick={() => setShow(!show)} className="absolute right-3 top-9 text-sm font-medium text-brand">{show ? t('Hide') : t('Show')}</button></div>
        {a.err && !Object.keys(a.fields).length && <p role="alert" className="mb-3 text-sm font-medium text-red-600">{t(a.err.message)}</p>}
        <Btn type="submit" busy={a.busy} className="w-full">{t('Sign in')}</Btn>
      </form>
      <button type="button" onClick={async () => { setDemo(true); await signIn('demo'); nav('/', { replace: true }) }} className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-gold/60 bg-gold-soft font-semibold text-amber-900"><Icon n="play_circle" />{t('Try the demo (no server needed)')}</button>
      <button type="button" onClick={async () => { resetDemo(); setDemo(true); await signIn('demo'); nav('/', { replace: true }) }} className="mt-2 w-full text-center text-xs text-slate-400 underline">{t('Start the demo from scratch (erases demo data)')}</button>
      <div className="mt-5 flex justify-between text-sm font-medium text-brand"><Link to="/forgot">{t('Forgot password / first login')}</Link><Link to="/register">{t('Create shop account')}</Link></div>
    </Shell>)
}

export function Register() {
  const { t } = useI18n(); const nav = useNavigate()
  const [f, setF] = useState({ shopName: '', ownerName: '', email: '', mobile: '', password: '', confirmPassword: '', city: '' })
  const a = useAction()
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value })
  const submit = async () => { const r = await a.run(() => post('/auth/register', f)); if (r) nav('/verify', { state: { email: f.email } }) }
  return (
    <Shell title="Create your shop account" sub="Takes two minutes. We verify your email first.">
      <form onSubmit={e => { e.preventDefault(); submit() }}>
        <Field label="Shop name" value={f.shopName} onChange={set('shopName')} error={a.fields.shopName} />
        <Field label="Your name" value={f.ownerName} onChange={set('ownerName')} error={a.fields.ownerName} />
        <Field label="Email" type="email" inputMode="email" autoComplete="email" value={f.email} onChange={set('email')} error={a.fields.email} />
        <Field label="Mobile number" type="tel" inputMode="numeric" maxLength={10} value={f.mobile} onChange={set('mobile')} error={a.fields.mobile} />
        <Field label="City" value={f.city} onChange={set('city')} error={a.fields.city} />
        <Field label="Password" type="password" autoComplete="new-password" value={f.password} onChange={set('password')} error={a.fields.password} hint="At least 8 characters with letters and numbers" />
        <Field label="Confirm password" type="password" autoComplete="new-password" value={f.confirmPassword} onChange={set('confirmPassword')} error={a.fields.confirmPassword} />
        {a.err && !Object.keys(a.fields).length && <p role="alert" className="mb-3 text-sm font-medium text-red-600">{t(a.err.message)}</p>}
        <Btn type="submit" busy={a.busy} className="w-full">{t('Create account')}</Btn>
      </form>
      <p className="mt-5 text-center text-sm"><Link to="/login" className="font-medium text-brand">{t('I already have an account')}</Link></p>
    </Shell>)
}

export function Verify() {
  const { t } = useI18n(); const nav = useNavigate(); const { signIn } = useAuth()
  const email = (useLocation().state as { email?: string } | null)?.email ?? ''
  const [e, setE] = useState(email), [code, setCode] = useState('')
  const a = useAction(), r = useAction()
  const [testCode, setTestCode] = useState<string | null>(null)
  useEffect(() => { // test servers have no email provider: they show the code on screen
    get('/app-config').then(c => c.testMode && e ? get(`/test/code?email=${encodeURIComponent(e)}`).then(x => { setTestCode(x.code); if (x.code) setCode(x.code) }) : null).catch(() => {})
  }, [e])
  const submit = async () => { const out = await a.run(() => post('/auth/verify-email', { email: e, code, remember: true })); if (out) { await signIn(out.token); nav('/', { replace: true }) } }
  return (
    <Shell title="Check your email" sub="Enter the 6-digit code we sent you">
      {testCode && <div className="mb-4 rounded-2xl bg-gold-soft p-3 text-sm text-amber-900"><b>Test server:</b> no email is sent. Your code is <b className="tracking-widest">{testCode}</b> (filled in for you).</div>}
      <form onSubmit={ev => { ev.preventDefault(); submit() }}>
        <Field label="Email" type="email" value={e} onChange={x => setE(x.target.value)} />
        <Field label="6-digit code" inputMode="numeric" maxLength={6} autoComplete="one-time-code" value={code} onChange={x => setCode(x.target.value.replace(/\D/g, ''))} error={a.fields.code} />
        {a.err && !Object.keys(a.fields).length && <p role="alert" className="mb-3 text-sm font-medium text-red-600">{t(a.err.message)}</p>}
        <Btn type="submit" busy={a.busy} className="w-full">{t('Verify and continue')}</Btn>
      </form>
      <Btn variant="ghost" busy={r.busy} className="mt-3 w-full" onClick={() => r.run(() => post('/auth/resend-verification', { email: e }), t('If the email is registered, a new code is on its way'))}>{t('Send the code again')}</Btn>
      <p className="mt-5 text-center text-sm"><Link to="/login" className="font-medium text-brand">{t('Back to sign in')}</Link></p>
    </Shell>)
}

/** Forgot password, and also the first login of an invited team member (their emailed code works here). */
export function Forgot() {
  const { t } = useI18n(); const nav = useNavigate()
  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [email, setEmail] = useState(''), [code, setCode] = useState(''), [rt, setRt] = useState(''), [pw, setPw] = useState(''), [pw2, setPw2] = useState('')
  const a = useAction()
  const title = step === 1 ? 'Reset your password' : step === 2 ? 'Enter the code' : 'Choose a new password'
  return (
    <Shell title={title} sub={step === 1 ? 'We email you a 6-digit code. Invited by a shop? Use the same screen.' : step === 2 ? 'The code is valid for 5 minutes' : 'You will be signed out everywhere else'}>
      {step === 1 && <form onSubmit={e => { e.preventDefault(); a.run(() => post('/auth/forgot', { email })).then(r => r && setStep(2)) }}>
        <Field label="Email" type="email" inputMode="email" value={email} onChange={e => setEmail(e.target.value)} error={a.fields.email} />
        <Btn type="submit" busy={a.busy} className="w-full">{t('Send code')}</Btn></form>}
      {step === 2 && <form onSubmit={e => { e.preventDefault(); a.run(() => post('/auth/forgot/verify', { email, code })).then(r => { if (r) { setRt(r.resetToken); setStep(3) } }) }}>
        <p className="mb-3 text-sm text-slate-600">{t('If this email has an account, a code is on its way.')}</p>
        <Field label="6-digit code" inputMode="numeric" maxLength={6} autoComplete="one-time-code" value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} error={a.fields.code} />
        {a.err && !Object.keys(a.fields).length && <p role="alert" className="mb-3 text-sm font-medium text-red-600">{t(a.err.message)}</p>}
        <Btn type="submit" busy={a.busy} className="w-full">{t('Continue')}</Btn>
        <Btn type="button" variant="ghost" className="mt-3 w-full" onClick={() => a.run(() => post('/auth/forgot', { email }), t('If the email is registered, a new code is on its way'))}>{t('Send the code again')}</Btn></form>}
      {step === 3 && <form onSubmit={e => { e.preventDefault(); a.run(() => post('/auth/reset', { resetToken: rt, password: pw, confirmPassword: pw2 }), t('Password changed. Sign in with the new one.')).then(r => r && nav('/login', { replace: true })) }}>
        <Field label="New password" type="password" autoComplete="new-password" value={pw} onChange={e => setPw(e.target.value)} error={a.fields.password} hint="At least 8 characters with letters and numbers" />
        <Field label="Confirm new password" type="password" autoComplete="new-password" value={pw2} onChange={e => setPw2(e.target.value)} error={a.fields.confirmPassword} />
        {a.err && !Object.keys(a.fields).length && <p role="alert" className="mb-3 text-sm font-medium text-red-600">{t(a.err.message)}</p>}
        <Btn type="submit" busy={a.busy} className="w-full">{t('Save new password')}</Btn></form>}
      <p className="mt-5 text-center text-sm"><Link to="/login" className="font-medium text-brand">{t('Back to sign in')}</Link></p>
    </Shell>)
}
