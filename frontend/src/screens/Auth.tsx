import { useEffect, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { apiBase, get, post, setApiBase } from '../lib/api'
import { setDemo } from '../lib/demo'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { Btn, Field, Mark, Sheet, toast, useAction } from '../ui'

function Shell({ title, sub, children, foot }: { title: string; sub?: string; children: ReactNode; foot?: ReactNode }) {
  const { t, lang, setLang } = useI18n()
  return (
    <div className="mx-auto flex min-h-full max-w-md flex-col bg-white">
      <header className="bg-brand pt-safe text-white">
        <div className="flex h-16 items-center justify-between px-5">
          <div className="flex items-center gap-3">
            <Mark className="h-9 w-9" />
            <div className="leading-tight">
              <p className="text-lg font-semibold">INFINCODE</p>
              <p className="text-[13px] text-white/85">Technology. Innovation. Growth.</p>
            </div>
          </div>
          <button
            onClick={() => setLang(lang === 'en' ? 'hi' : 'en')}
            className="-mr-2 h-11 rounded-lg px-2 text-[15px] font-medium active:bg-white/10"
          >
            {lang === 'en' ? 'हिन्दी' : 'English'}
          </button>
        </div>
      </header>
      <main className="flex flex-1 flex-col px-5 pb-6 pt-8">
        <h1 className="text-[28px] font-semibold leading-tight">{t(title)}</h1>
        {sub && <p className="mt-1 text-slate-600">{t(sub)}</p>}
        <div className="mt-6">{children}</div>
        <div className="mt-auto pt-10">
          {foot}
          <ServerLink />
        </div>
      </main>
    </div>
  )
}

function ServerLink() {
  const { t } = useI18n()
  const [open, setOpen] = useState(false),
    [url, setUrl] = useState(apiBase())
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="mx-auto mt-2 block h-11 text-sm text-slate-500">
        {t('Server settings')}
      </button>
      <Sheet open={open} title="Server address" onClose={() => setOpen(false)}>
        <p className="mb-3 text-sm text-slate-600">The address of your INFINCODE server, for example https://api.example.com</p>
        <Field label="Server address" inputMode="url" autoCapitalize="none" value={url} onChange={e => setUrl(e.target.value)} />
        <Btn
          className="w-full"
          onClick={async () => {
            setApiBase(url)
            try {
              await get('/health')
              toast('Connected to the server')
              setOpen(false)
            } catch {
              toast('Cannot reach that address', true)
            }
          }}
        >
          Save and test
        </Btn>
      </Sheet>
    </>
  )
}

export function Login() {
  const { t } = useI18n()
  const { signIn } = useAuth()
  const nav = useNavigate()
  const [email, setEmail] = useState(''),
    [password, setPassword] = useState('')
  const a = useAction()
  const submit = async () => {
    const r = await a.run(() => post('/auth/login', { email, password, remember: true }))
    if (r) {
      await signIn(r.token)
      nav('/', { replace: true })
    }
  }
  useEffect(() => {
    if (a.err?.code === 'EMAIL_NOT_VERIFIED') nav('/verify', { state: { email } })
  }, [a.err]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Shell
      title="Sign in to your shop"
      foot={
        <button
          type="button"
          onClick={async () => {
            setDemo(true)
            await signIn('demo')
            nav('/', { replace: true })
          }}
          className="block h-12 w-full border-t border-slate-200 text-[15px] font-semibold text-brand"
        >
          {t('Try the demo without an account')}
        </button>
      }
    >
      <form
        onSubmit={e => {
          e.preventDefault()
          submit()
        }}
      >
        <Field
          label="Email"
          type="email"
          autoComplete="email"
          inputMode="email"
          value={email}
          onChange={e => setEmail(e.target.value)}
          error={a.fields.email}
        />
        <Field
          label="Password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={e => setPassword(e.target.value)}
          error={a.fields.password}
        />
        {a.err && !Object.keys(a.fields).length && (
          <p role="alert" className="mb-3 text-[15px] font-medium text-red-700">
            {t(a.err.message)}
          </p>
        )}
        <Btn type="submit" busy={a.busy} className="w-full">
          {t('Sign in')}
        </Btn>
      </form>
      <Link to="/forgot" className="mt-3 flex h-11 items-center justify-center text-[15px] font-semibold text-brand">
        {t('Forgot password / first login')}
      </Link>
      <div className="mt-5 border-t border-slate-200 pt-5">
        <p className="mb-3 text-center text-[15px] text-slate-600">{t('New to INFINCODE?')}</p>
        <Link
          to="/register"
          className="flex h-12 items-center justify-center rounded-lg border border-slate-300 font-semibold active:bg-slate-100"
        >
          {t('Create shop account')}
        </Link>
      </div>
    </Shell>
  )
}

export function Register() {
  const { t } = useI18n()
  const nav = useNavigate()
  const [f, setF] = useState({ shopName: '', ownerName: '', email: '', mobile: '', password: '', confirmPassword: '', city: '' })
  const a = useAction()
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value })
  const submit = async () => {
    const r = await a.run(() => post('/auth/register', f))
    if (r) nav('/verify', { state: { email: f.email } })
  }
  return (
    <Shell title="Create your shop account" sub="Takes two minutes. We verify your email first.">
      <form
        onSubmit={e => {
          e.preventDefault()
          submit()
        }}
      >
        <Field label="Shop name" value={f.shopName} onChange={set('shopName')} error={a.fields.shopName} />
        <Field label="Your name" value={f.ownerName} onChange={set('ownerName')} error={a.fields.ownerName} />
        <Field
          label="Email"
          type="email"
          inputMode="email"
          autoComplete="email"
          value={f.email}
          onChange={set('email')}
          error={a.fields.email}
        />
        <Field
          label="Mobile number"
          type="tel"
          inputMode="numeric"
          maxLength={10}
          value={f.mobile}
          onChange={set('mobile')}
          error={a.fields.mobile}
        />
        <Field label="City" value={f.city} onChange={set('city')} error={a.fields.city} />
        <Field
          label="Password"
          type="password"
          autoComplete="new-password"
          value={f.password}
          onChange={set('password')}
          error={a.fields.password}
          hint="At least 8 characters with letters and numbers"
        />
        <Field
          label="Confirm password"
          type="password"
          autoComplete="new-password"
          value={f.confirmPassword}
          onChange={set('confirmPassword')}
          error={a.fields.confirmPassword}
        />
        {a.err && !Object.keys(a.fields).length && (
          <p role="alert" className="mb-3 text-[15px] font-medium text-red-700">
            {t(a.err.message)}
          </p>
        )}
        <Btn type="submit" busy={a.busy} className="w-full">
          {t('Create account')}
        </Btn>
      </form>
      <p className="mt-5 text-center text-[15px]">
        <Link to="/login" className="font-semibold text-brand">
          {t('I already have an account')}
        </Link>
      </p>
    </Shell>
  )
}

/** Without an email service: a test server shows the code on screen, a live one says to ask INFINCODE for it. Renders nothing once emails are sent. Remount (key) after sending a new code. */
export function TestCode({ email, onCode }: { email: string; onCode: (code: string) => void }) {
  const { t } = useI18n()
  const [code, setCode] = useState(''),
    [ask, setAsk] = useState(false)
  useEffect(() => {
    let live = true
    setCode('')
    ;(async () => {
      const c = await get('/app-config')
      if (live) setAsk(!!c.ownerCodes)
      if (!email || !c.testMode) return
      for (let i = 0; i < 5 && live; i++) {
        // some mails are written just after the reply
        const c = (await get(`/test/code?email=${encodeURIComponent(email)}`)).code
        if (c) {
          if (live) {
            setCode(c)
            onCode(c)
          }
          return
        }
        await new Promise(r => setTimeout(r, 1000))
      }
    })().catch(() => {})
    return () => {
      live = false
    }
  }, [email]) // eslint-disable-line react-hooks/exhaustive-deps
  if (ask)
    return (
      <div className="mb-4 rounded-lg bg-amber-100 p-3 text-[15px] text-amber-950">
        {t(
          'We do not send emails yet. Call or WhatsApp INFINCODE to get your 6-digit code, then type it here. The code works for one hour.',
        )}
      </div>
    )
  return code ? (
    <div className="mb-4 rounded-lg bg-amber-100 p-3 text-[15px] text-amber-950">
      <b>Test server:</b> no email is sent. Your code is <b className="tnum">{code}</b> (filled in for you).
    </div>
  ) : null
}

export function Verify() {
  const { t } = useI18n()
  const nav = useNavigate()
  const { signIn } = useAuth()
  const email = (useLocation().state as { email?: string } | null)?.email ?? ''
  const [e, setE] = useState(email),
    [code, setCode] = useState('')
  const a = useAction(),
    r = useAction()
  const [sent, setSent] = useState(0)
  const submit = async () => {
    const out = await a.run(() => post('/auth/verify-email', { email: e, code, remember: true }))
    if (out) {
      await signIn(out.token)
      nav('/', { replace: true })
    }
  }
  return (
    <Shell title="Enter the code" sub="Your 6-digit code confirms this email is yours">
      <TestCode key={sent} email={e} onCode={setCode} />
      <form
        onSubmit={ev => {
          ev.preventDefault()
          submit()
        }}
      >
        <Field label="Email" type="email" value={e} onChange={x => setE(x.target.value)} />
        <Field
          label="6-digit code"
          inputMode="numeric"
          maxLength={6}
          autoComplete="one-time-code"
          value={code}
          onChange={x => setCode(x.target.value.replace(/\D/g, ''))}
          error={a.fields.code}
        />
        {a.err && !Object.keys(a.fields).length && (
          <p role="alert" className="mb-3 text-[15px] font-medium text-red-700">
            {t(a.err.message)}
          </p>
        )}
        <Btn type="submit" busy={a.busy} className="w-full">
          {t('Verify and continue')}
        </Btn>
      </form>
      <Btn
        variant="ghost"
        busy={r.busy}
        className="mt-3 w-full"
        onClick={() =>
          r
            .run(() => post('/auth/resend-verification', { email: e }), t('If the email is registered, a new code is on its way'))
            .then(ok => ok && setSent(sent + 1))
        }
      >
        {t('Send the code again')}
      </Btn>
      <p className="mt-5 text-center text-[15px]">
        <Link to="/login" className="font-semibold text-brand">
          {t('Back to sign in')}
        </Link>
      </p>
    </Shell>
  )
}

/** Forgot password, and also the first login of an invited team member (their emailed code works here). */
export function Forgot() {
  const { t } = useI18n()
  const nav = useNavigate()
  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [email, setEmail] = useState(''),
    [code, setCode] = useState(''),
    [rt, setRt] = useState(''),
    [pw, setPw] = useState(''),
    [pw2, setPw2] = useState(''),
    [sent, setSent] = useState(0)
  const a = useAction()
  const title = step === 1 ? 'Reset your password' : step === 2 ? 'Enter the code' : 'Choose a new password'
  return (
    <Shell
      title={title}
      sub={
        step === 1
          ? 'We email you a 6-digit code. Invited by a shop? Use the same screen.'
          : step === 2
            ? 'The code works once'
            : 'You will be signed out everywhere else'
      }
    >
      {step === 1 && (
        <form
          onSubmit={e => {
            e.preventDefault()
            a.run(() => post('/auth/forgot', { email })).then(r => r && setStep(2))
          }}
        >
          <Field
            label="Email"
            type="email"
            inputMode="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            error={a.fields.email}
          />
          <Btn type="submit" busy={a.busy} className="w-full">
            {t('Send code')}
          </Btn>
        </form>
      )}
      {step === 2 && (
        <form
          onSubmit={e => {
            e.preventDefault()
            a.run(() => post('/auth/forgot/verify', { email, code })).then(r => {
              if (r) {
                setRt(r.resetToken)
                setStep(3)
              }
            })
          }}
        >
          <p className="mb-3 text-sm text-slate-600">{t('If this email has an account, a code is on its way.')}</p>
          <TestCode key={sent} email={email} onCode={setCode} />
          <Field
            label="6-digit code"
            inputMode="numeric"
            maxLength={6}
            autoComplete="one-time-code"
            value={code}
            onChange={e => setCode(e.target.value.replace(/\D/g, ''))}
            error={a.fields.code}
          />
          {a.err && !Object.keys(a.fields).length && (
            <p role="alert" className="mb-3 text-[15px] font-medium text-red-700">
              {t(a.err.message)}
            </p>
          )}
          <Btn type="submit" busy={a.busy} className="w-full">
            {t('Continue')}
          </Btn>
          <Btn
            type="button"
            variant="ghost"
            className="mt-3 w-full"
            onClick={() =>
              a
                .run(() => post('/auth/forgot', { email }), t('If the email is registered, a new code is on its way'))
                .then(ok => ok && setSent(sent + 1))
            }
          >
            {t('Send the code again')}
          </Btn>
        </form>
      )}
      {step === 3 && (
        <form
          onSubmit={e => {
            e.preventDefault()
            a.run(
              () => post('/auth/reset', { resetToken: rt, password: pw, confirmPassword: pw2 }),
              t('Password changed. Sign in with the new one.'),
            ).then(r => r && nav('/login', { replace: true }))
          }}
        >
          <Field
            label="New password"
            type="password"
            autoComplete="new-password"
            value={pw}
            onChange={e => setPw(e.target.value)}
            error={a.fields.password}
            hint="At least 8 characters with letters and numbers"
          />
          <Field
            label="Confirm new password"
            type="password"
            autoComplete="new-password"
            value={pw2}
            onChange={e => setPw2(e.target.value)}
            error={a.fields.confirmPassword}
          />
          {a.err && !Object.keys(a.fields).length && (
            <p role="alert" className="mb-3 text-[15px] font-medium text-red-700">
              {t(a.err.message)}
            </p>
          )}
          <Btn type="submit" busy={a.busy} className="w-full">
            {t('Save new password')}
          </Btn>
        </form>
      )}
      <p className="mt-5 text-center text-[15px]">
        <Link to="/login" className="font-semibold text-brand">
          {t('Back to sign in')}
        </Link>
      </p>
    </Shell>
  )
}
