import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { post, useApi } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { dmy, rs } from '../lib/money'
import { openExternal } from '../lib/native'
import { Btn, Card, Failed, Icon, Page, Pill, Row, Section, Spinner, SupportLinks, useAction } from '../ui'

export default function Subscription() {
  const { t } = useI18n()
  const { me, refresh, signOut } = useAuth()
  const nav = useNavigate()
  const d = useApi('/subscription')
  const a = useAction()
  const [link, setLink] = useState<string | null>(null)
  const owner = me?.role === 'owner'
  const acc = me!.access
  const msg: Record<string, string> = {
    pending_approval: 'Your account is waiting for approval. Pay for a plan below, or wait for INFINCODE to approve you.',
    expired: 'Your subscription has ended. You can still view and export your data. Renew to make new bills again.',
    no_subscription: 'Choose a plan to start billing.',
    suspended: 'This shop is suspended. Contact INFINCODE support.',
    deactivated: 'This shop is deactivated. Contact INFINCODE support.',
    rejected: 'This registration was not approved. Contact INFINCODE support.',
    ok: '',
  }
  const pay = async (planId: number) => {
    const r = await a.run(() => post('/subscription/payment-link', { planId }))
    if (r) {
      setLink(r.url)
      await openExternal(r.url)
    }
  }
  return (
    <Page hero title={t('Subscription')} back={acc.level === 'blocked' ? undefined : '/more'} nav={acc.level !== 'blocked'}>
      <Card className={`mb-6 ${acc.level === 'full' ? '' : 'bg-amber-50'}`}>
        <div className="flex items-center gap-2">
          <Icon
            n={acc.level === 'full' ? 'verified' : 'lock_clock'}
            className={acc.level === 'full' ? 'text-green-800' : 'text-amber-800'}
          />
          <p className="text-lg font-semibold">
            {acc.level === 'full' ? t('Active') : acc.level === 'read_only' ? t('View only') : t('Blocked')}
          </p>
        </div>
        {acc.expiresAt && (
          <p className="mt-1 text-sm">
            {acc.level === 'full'
              ? t('Valid until {d}', { d: dmy(new Date(new Date(acc.expiresAt).getTime() - 1)) })
              : t('Ended on {d}', { d: dmy(new Date(new Date(acc.expiresAt).getTime() - 1)) })}
            {acc.daysLeft !== null && acc.level === 'full' && `, ${acc.daysLeft} ${t('days left')}`}
          </p>
        )}
        {msg[acc.reason] && <p className="mt-2 text-sm">{t(msg[acc.reason])}</p>}
      </Card>
      {d.loading && !d.data && <Spinner />}
      {d.error && <Failed e={d.error} retry={d.reload} />}
      {d.data && (
        <>
          {owner ? (
            <Section title={acc.level === 'full' ? 'Renew or extend' : 'Choose a plan'}>
              <Card className="py-0">
                {d.data.plans.map((p: any) => (
                  <div key={p.id} className="flex items-center gap-4 border-b border-slate-200 py-3 last:border-0">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{p.name}</p>
                      <p className="text-sm text-slate-500">
                        {p.duration_days} {t('days')}
                      </p>
                    </div>
                    <p className="tnum text-lg font-semibold">{rs(p.price_paise)}</p>
                    <Btn variant="soft" className="!h-11" busy={a.busy} aria-label={`${t('Pay now')}: ${p.name}`} onClick={() => pay(p.id)}>
                      {t('Pay now')}
                    </Btn>
                  </div>
                ))}
              </Card>
              <p className="mt-2 text-sm text-slate-600">
                {t(
                  'You pay by UPI on a secure page, then enter the UTR number. INFINCODE checks the payment and activates your plan. Nothing activates automatically.',
                )}
              </p>
              {link && (
                <Card className="mt-3 text-[15px]">
                  <p>{t('Payment page opened. When you are done, come back here and pull to refresh.')}</p>
                  <Btn
                    variant="soft"
                    className="mt-2 w-full"
                    onClick={() => {
                      refresh()
                      d.reload()
                    }}
                  >
                    {t('I have paid, refresh status')}
                  </Btn>
                </Card>
              )}
            </Section>
          ) : (
            <p className="mb-4 text-sm text-slate-600">{t('Only the shop owner can renew. Ask them to open Subscription.')}</p>
          )}
          {d.data.requests.length > 0 && (
            <Section title="Your payments">
              <Card className="py-0">
                {d.data.requests.map((r: any) => (
                  <Row
                    key={r.id}
                    left={rs(r.amount_paise)}
                    sub={r.admin_note ? `UTR ${r.utr}, ${r.admin_note}` : `UTR ${r.utr}, ${dmy(r.created_at)}`}
                    right={
                      <Pill tone={r.status === 'approved' ? 'green' : r.status === 'rejected' ? 'red' : 'amber'}>
                        {t(r.status === 'pending' ? 'Waiting for check' : r.status)}
                      </Pill>
                    }
                  />
                ))}
              </Card>
            </Section>
          )}
          {(d.data.support.email || d.data.support.phone || d.data.support.whatsapp) && (
            <Section title="Need help?">
              <Card className="py-0">
                <SupportLinks s={d.data.support} />
              </Card>
            </Section>
          )}
        </>
      )}
      {acc.level === 'blocked' && (
        <Btn
          variant="ghost"
          className="mt-4 w-full"
          onClick={async () => {
            await signOut()
            nav('/login')
          }}
        >
          {t('Sign out')}
        </Btn>
      )}
    </Page>
  )
}
