import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { del, download, post, put, useApi } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { dmy, hm } from '../lib/money'
import { alertSettings, canSetAlerts, forgetPrinter, inBackground, isNative, pairPrinter, printBytes, savedPrinter } from '../lib/native'
import { escpos } from '../lib/receipt'
import { TestCode } from './Auth'
import {
  Btn,
  Card,
  Empty,
  errMsg,
  Failed,
  Field,
  Icon,
  Page,
  Pill,
  Row,
  Section,
  Spinner,
  SupportLinks,
  Switch,
  TextBtn,
  toast,
  useAction,
} from '../ui'

export function Account() {
  const { t } = useI18n()
  const { me, signOut, refresh } = useAuth()
  const nav = useNavigate()
  const s = useApi('/me/sessions')
  const a = useAction(),
    b = useAction(),
    c = useAction()
  const [pw, setPw] = useState({ currentPassword: '', password: '', confirmPassword: '' }),
    [em, setEm] = useState({ newEmail: '', password: '' }),
    [code, setCode] = useState(''),
    [sent, setSent] = useState(false)
  return (
    <Page hero title={t('My account')} back="/more" nav={false}>
      <Card className="mb-6">
        <p className="text-lg font-semibold">{me?.user.name}</p>
        <p className="text-sm text-slate-500">{me?.user.email}</p>
      </Card>
      <Section title="Change password">
        <Card>
          <Field
            label="Current password"
            type="password"
            autoComplete="current-password"
            value={pw.currentPassword}
            onChange={e => setPw({ ...pw, currentPassword: e.target.value })}
            error={a.fields.currentPassword}
          />
          <Field
            label="New password"
            type="password"
            autoComplete="new-password"
            value={pw.password}
            onChange={e => setPw({ ...pw, password: e.target.value })}
            error={a.fields.password}
          />
          <Field
            label="Confirm new password"
            type="password"
            value={pw.confirmPassword}
            onChange={e => setPw({ ...pw, confirmPassword: e.target.value })}
            error={a.fields.confirmPassword}
          />
          {a.err && !Object.keys(a.fields).length && <p className="mb-3 text-[15px] font-medium text-red-700">{t(a.err.message)}</p>}
          <Btn
            busy={a.busy}
            className="w-full"
            onClick={async () => {
              const r = await a.run(() => post('/me/password', pw), t('Password changed. Other devices were signed out.'))
              if (r) setPw({ currentPassword: '', password: '', confirmPassword: '' })
            }}
          >
            {t('Change password')}
          </Btn>
        </Card>
      </Section>
      <Section title="Change email">
        <Card>
          {!sent ? (
            <>
              <Field
                label="New email"
                type="email"
                value={em.newEmail}
                onChange={e => setEm({ ...em, newEmail: e.target.value })}
                error={b.fields.newEmail}
              />
              <Field
                label="Your password"
                type="password"
                value={em.password}
                onChange={e => setEm({ ...em, password: e.target.value })}
                error={b.fields.password}
              />
              <Btn
                busy={b.busy}
                className="w-full"
                onClick={async () => {
                  const r = await b.run(() => post('/me/email', em))
                  if (r) setSent(true)
                }}
              >
                {t('Send code to the new email')}
              </Btn>
            </>
          ) : (
            <>
              <TestCode email={em.newEmail} onCode={setCode} />
              <Field
                label="6-digit code"
                inputMode="numeric"
                maxLength={6}
                value={code}
                onChange={e => setCode(e.target.value.replace(/\D/g, ''))}
              />
              <Btn
                busy={c.busy}
                className="w-full"
                onClick={async () => {
                  const r = await c.run(() => post('/me/email/verify', { code }), t('Email changed'))
                  if (r) {
                    setSent(false)
                    setCode('')
                    refresh()
                  }
                }}
              >
                {t('Confirm email change')}
              </Btn>
            </>
          )}
        </Card>
      </Section>
      <Section title="Signed-in devices">
        {s.loading && !s.data ? (
          <Spinner />
        ) : (
          <Card className="py-0">
            {s.data?.sessions.map((x: any) => (
              <Row
                key={x.id}
                left={x.user_agent?.slice(0, 40) || t('Device')}
                sub={`${dmy(x.created_at)} ${hm(x.created_at)}`}
                right={
                  x.current ? (
                    <Pill tone="green">{t('This phone')}</Pill>
                  ) : (
                    <TextBtn onClick={() => del(`/me/sessions/${x.id}`).then(s.reload)}>{t('Sign out')}</TextBtn>
                  )
                }
              />
            ))}
          </Card>
        )}
        <Btn
          variant="ghost"
          className="mt-3 w-full !text-red-700"
          onClick={async () => {
            await post('/auth/logout-all')
            await signOut()
            nav('/login')
          }}
        >
          {t('Sign out of all devices')}
        </Btn>
      </Section>
    </Page>
  )
}

export function Notifications() {
  const { t } = useI18n()
  const d = useApi('/notifications?limit=100')
  const p = useApi('/notifications/prefs'),
    test = useAction()
  const [allowed, setAllowed] = useState<boolean>()
  useEffect(() => {
    const look = () => {
      if (!document.hidden) inBackground().then(setAllowed, () => {})
    }
    look()
    window.addEventListener('focus', look)
    return () => window.removeEventListener('focus', look)
  }, []) // also after Android's own window
  useEffect(() => {
    if (d.data?.unread) post('/notifications/read').catch(() => {})
  }, [d.data])
  const tog = (k: string, v: boolean) =>
    put('/notifications/prefs', { [k]: v })
      .then(p.reload)
      .catch(e => toast(errMsg(e), true))
  return (
    <Page title={t('Notifications')} back="/">
      {p.data && (
        <Section title="What to notify you about">
          <Card className="py-0">
            {[
              ['sales_summary', 'Sales summary every 3 hours'],
              ['low_stock', 'Low stock alerts'],
              ['udhaar', 'Udhaar reminders'],
              ['subscription', 'Subscription reminders'],
              ['push', 'Push notifications on this phone'],
            ].map(([k, l]) => (
              <Switch key={k} label={l} checked={!!p.data.prefs[k]} onChange={e => tog(k, e.target.checked)} />
            ))}
          </Card>
        </Section>
      )}
      {canSetAlerts && (
        <Section title="When the app is closed">
          <Card>
            {allowed === false && (
              <>
                <p className="mb-3 text-[15px] text-slate-600">
                  {t(
                    'Your phone stops the app when you close it, so alerts come only when you open it. Allow it to run in the background.',
                  )}
                </p>
                <Btn className="mb-3 w-full" onClick={() => inBackground(true)}>
                  {t('Allow in background')}
                </Btn>
              </>
            )}
            <Btn
              variant="soft"
              className="w-full"
              busy={test.busy}
              onClick={() => test.run(() => post('/notifications/test'), t('Close the app now. The alert comes within a minute.'))}
            >
              {t('Send a test alert')}
            </Btn>
            <p className="mt-3 text-[15px] text-slate-600">
              {t('It came, but did not pop up? Turn on pop-up or floating notifications for FinBiz.')}
            </p>
            <TextBtn onClick={alertSettings}>{t('Open phone settings')}</TextBtn>
          </Card>
        </Section>
      )}
      {d.loading && !d.data && <Spinner />}
      {d.error && <Failed e={d.error} retry={d.reload} />}
      {d.data && (
        <Section title="Recent">
          <Card className="py-0">
            {d.data.notifications.length === 0 ? (
              <Empty icon="notifications" text="Nothing yet. Sales summaries and alerts appear here." />
            ) : (
              d.data.notifications.map((n: any) => (
                <div key={n.id} className="border-b border-slate-200 py-3 last:border-0">
                  <p className="font-medium">{n.title}</p>
                  <p className="text-[15px] text-slate-600">{n.body}</p>
                  <p className="mt-1 text-[13px] text-slate-500">
                    {dmy(n.created_at)}, {hm(n.created_at)}
                  </p>
                </div>
              ))
            )}
          </Card>
        </Section>
      )}
    </Page>
  )
}

export function Printer() {
  const { t } = useI18n()
  const [p, setP] = useState(savedPrinter())
  const a = useAction()
  return (
    <Page title={t('Bluetooth printer')} back="/more" nav={false}>
      {!isNative && (
        <Card className="mb-4 bg-amber-50 text-[15px]">
          {t('Printer pairing works in the installed Android/iOS app, not in a browser.')}
        </Card>
      )}
      <Card className="mb-4">
        {p ? (
          <>
            <p className="font-semibold">{p.name}</p>
            <p className="text-[13px] text-slate-500">{p.id}</p>
          </>
        ) : (
          <p className="text-slate-500">{t('No printer paired yet.')}</p>
        )}
      </Card>
      <div className="grid gap-3">
        <Btn
          busy={a.busy}
          onClick={async () => {
            const r = await a.run(pairPrinter)
            if (r) setP(r)
          }}
        >
          <Icon n="bluetooth_searching" />
          {t(p ? 'Pair a different printer' : 'Find and pair printer')}
        </Btn>
        {p && (
          <Btn
            variant="soft"
            busy={a.busy}
            onClick={() =>
              a.run(
                () =>
                  printBytes(
                    escpos(['INFINCODE', 'Test print', 'If you can read this,', 'your printer works.', '--------------------------------']),
                  ),
                t('Test page sent'),
              )
            }
          >
            <Icon n="print" />
            {t('Print a test page')}
          </Btn>
        )}
        {p && (
          <Btn
            variant="ghost"
            onClick={() => {
              forgetPrinter()
              setP(null)
            }}
          >
            {t('Forget this printer')}
          </Btn>
        )}
      </div>
      <p className="mt-4 text-sm text-slate-600">
        {t(
          'Works with Bluetooth Low Energy thermal printers (58 mm and 80 mm). Older printers that use classic Bluetooth may not appear. Hindi text prints as plain English letters on most thermal printers.',
        )}
      </p>
    </Page>
  )
}

export function Backups() {
  const { t } = useI18n()
  const d = useApi('/backups')
  const a = useAction()
  const dl = async (id: number) => {
    try {
      await download(`/backups/${id}/download`, `infincode-backup-${id}.json.gz`)
    } catch (e) {
      toast(errMsg(e), true)
    }
  }
  return (
    <Page title={t('Backup')} back="/more" nav={false}>
      <p className="mb-4 text-[15px] text-slate-600">
        {t(
          'A backup is a full copy of your shop data. One is made every night. You can download it any time, even after your subscription ends.',
        )}
      </p>
      <Btn
        busy={a.busy}
        className="mb-4 w-full"
        onClick={async () => {
          const r = await a.run(() => post('/backups'), t('Backup created'))
          if (r) d.reload()
        }}
      >
        <Icon n="backup" />
        {t('Back up now')}
      </Btn>
      {d.loading && !d.data && <Spinner />}
      {d.error && <Failed e={d.error} retry={d.reload} />}
      {d.data && (
        <Card className="py-0">
          {d.data.backups.length === 0 ? (
            <Empty icon="cloud_off" text="No backups yet." />
          ) : (
            d.data.backups.map((b: any) => (
              <Row
                key={b.id}
                left={`${dmy(b.created_at)} ${hm(b.created_at)}`}
                sub={[b.kind, b.size_bytes && `${Math.round(b.size_bytes / 1024)} KB`].filter(Boolean).join(', ')}
                right={
                  b.status === 'done' ? <TextBtn onClick={() => dl(b.id)}>{t('Download')}</TextBtn> : <Pill tone="red">{t('Failed')}</Pill>
                }
              />
            ))
          )}
        </Card>
      )}
      <p className="mt-4 text-sm text-slate-600">
        {t('To restore a backup, contact INFINCODE support. Restoring replaces current data, so it is done with you on the line.')}
      </p>
    </Page>
  )
}

export function Automation() {
  const { t } = useI18n()
  const d = useApi('/automation')
  const names: Record<string, string> = {
    sales_summary: 'Sales summary (every 3 hours)',
    low_stock: 'Low stock alert (9 am)',
    udhaar_reminder: 'Udhaar overdue reminder (10 am)',
    attendance: 'Attendance reminder',
    recurring_expenses: 'Add recurring expenses (6 am)',
    backup: 'Nightly backup',
  }
  return (
    <Page title={t('Automation & alerts')} back="/more" nav={false}>
      {d.loading && !d.data && <Spinner />}
      {d.error && <Failed e={d.error} retry={d.reload} />}
      {d.data && (
        <>
          <Card className="mb-6 py-0">
            {d.data.rules.map((r: any) => (
              <Switch
                key={r.key}
                label={names[r.key] ?? r.key}
                checked={r.enabled}
                onChange={e =>
                  put(`/automation/${r.key}`, { enabled: e.target.checked })
                    .then(d.reload)
                    .catch(x => toast(errMsg(x), true))
                }
              />
            ))}
          </Card>
          <Section title="Recent runs">
            <Card className="py-0">
              {d.data.log.length === 0 ? (
                <Empty text="Nothing has run yet." />
              ) : (
                d.data.log.map((l: any) => (
                  <Row
                    key={l.id}
                    left={names[l.job]?.split(' (')[0] ?? l.job}
                    sub={`${dmy(l.created_at ?? l.started_at)} ${hm(l.created_at ?? l.started_at)}`}
                    right={<Pill tone={l.status === 'done' ? 'slate' : 'red'}>{t(l.status === 'done' ? 'Done' : 'Failed')}</Pill>}
                  />
                ))
              )}
            </Card>
          </Section>
        </>
      )}
    </Page>
  )
}

export function Help() {
  const { t } = useI18n()
  const d = useApi('/subscription')
  const sp = d.data?.support ?? {}
  return (
    <Page title={t('Help & support')} back="/more" nav={false}>
      <Section title="Contact INFINCODE">
        <Card className="py-0">
          {sp.phone || sp.email || sp.whatsapp ? (
            <SupportLinks s={sp} />
          ) : (
            <p className="py-4 text-[15px] text-slate-600">{t('Support details have not been set yet.')}</p>
          )}
        </Card>
      </Section>
      <Section title="Quick tips">
        <Card className="py-0 text-[15px]">
          {[
            'Tap the scan button in New bill to add a product by its QR code.',
            'Bills save as drafts automatically. Open Drafts in New bill to resume one.',
            'Udhaar needs the customer mobile number.',
            'If your subscription ends you can still view and export everything.',
          ].map(x => (
            <p key={x} className="border-b border-slate-200 py-3 last:border-0">
              {t(x)}
            </p>
          ))}
        </Card>
      </Section>
    </Page>
  )
}
