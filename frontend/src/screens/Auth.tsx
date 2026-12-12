import { useEffect, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { post } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { Btn, Field, useAction } from '../ui'

function Shell({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  const { t, lang, setLang } = useI18n()
  return (
    <div className="flex min-h-full flex-col bg-brand-dark">
      <div className="pt-safe flex items-center justify-between px-5 pt-4 text-white">
        <div><div className="text-xl font-bold tracking-tight">INFINCODE</div><div className="text-xs text-white/60">Technology. Innovation. Growth.</div></div>
        <button onClick={() => setLang(lang === 'en' ? 'hi' : 'en')} className="rounded-full bg-white/10 px-3 py-1.5 text-sm font-medium">{lang === 'en' ? 'हिन्दी' : 'English'}</button>
      </div>
      <div className="px-5 pb-6 pt-8 text-white"><h1 className="text-2xl font-bold">{t(title)}</h1>{sub && <p className="mt-1 text-white/70">{t(sub)}</p>}</div>
      <div className="pb-safe flex-1 rounded-t-3xl bg-white px-5 pt-6 pb-8">{children}</div>
    </div>)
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
  const submit = async () => { const out = await a.run(() => post('/auth/verify-email', { email: e, code, remember: true })); if (out) { await signIn(out.token); nav('/', { replace: true }) } }
  return (
    <Shell title="Check your email" sub="Enter the 6-digit code we sent you">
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
