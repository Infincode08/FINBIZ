import { useState } from 'react'
import { post, token } from '../api'
import { Btn, Field, Mark, useAction } from '../ui'

export default function Login({ onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState(''),
    [password, setPassword] = useState(''),
    [totp, setTotp] = useState('')
  const a = useAction()
  const submit = async () => {
    const r = await a.run(() => post('/admin/auth/login', { email, password, totp: totp || undefined }))
    if (r) {
      token.set(r.token)
      onDone()
    }
  }
  const mfa = a.err?.code === 'MFA_REQUIRED' || a.err?.code === 'MFA_WRONG'
  return (
    <div className="flex min-h-screen items-center justify-center bg-brand p-4">
      <form
        onSubmit={e => {
          e.preventDefault()
          submit()
        }}
        className="w-full max-w-sm rounded-xl bg-white p-6"
      >
        <div className="mb-6 flex items-center gap-3">
          <Mark className="h-10 w-10" />
          <div>
            <p className="text-xl font-semibold leading-6">INFINCODE</p>
            <h1 className="text-slate-600">Owner panel</h1>
          </div>
        </div>
        <Field label="Email" type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} />
        <Field
          label="Password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={e => setPassword(e.target.value)}
        />
        {mfa && (
          <Field
            label="Authenticator code"
            inputMode="numeric"
            maxLength={6}
            autoComplete="one-time-code"
            autoFocus
            value={totp}
            onChange={e => setTotp(e.target.value.replace(/\D/g, ''))}
          />
        )}
        {a.err && (
          <p role="alert" className="mb-3 font-medium text-red-700">
            {a.err.message}
          </p>
        )}
        <Btn type="submit" busy={a.busy} className="w-full">
          Sign in
        </Btn>
      </form>
    </div>
  )
}
