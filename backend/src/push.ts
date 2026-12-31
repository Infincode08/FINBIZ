import crypto from 'node:crypto'
import { config } from './config'

// FCM HTTP v1 push (Android, and iOS through APNs via Firebase). Needs FCM_SERVICE_ACCOUNT_B64 and, for the Android app, FCM_ANDROID_CONFIG; without them pushes
// are reported as 'not_configured', never as sent.
let cached: { token: string; exp: number } | null = null
async function accessToken() {
  const sa = config.fcmServiceAccount!
  if (cached && cached.exp > Date.now() + 60000) return cached.token
  const now = Math.floor(Date.now() / 1000)
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url')
  const unsigned = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 })}`
  const sig = crypto.createSign('RSA-SHA256').update(unsigned).sign(sa.private_key).toString('base64url')
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${sig}` }),
  })
  const d = (await r.json()) as { access_token?: string; expires_in?: number }
  if (!d.access_token) throw new Error('FCM auth failed')
  cached = { token: d.access_token, exp: Date.now() + (d.expires_in ?? 3600) * 1000 }
  return cached.token
}

/** What the Android app needs to register for push. Not secret: Firebase puts the same values inside every app. */
export function androidPush() {
  const c = config.fcmAndroid,
    app = c?.client.find(x => x.client_info?.android_client_info?.package_name === 'com.infincode.manager')
  return config.fcmServiceAccount && c && app
    ? {
        appId: app.client_info.mobilesdk_app_id,
        apiKey: app.api_key[0].current_key,
        projectId: c.project_info.project_id,
        senderId: c.project_info.project_number,
      }
    : null
}
export const pushConfigured = () => !!config.fcmServiceAccount
/** Returns per-token result. 'invalid' means the device token should be deleted. */
export async function sendPush(
  tokens: string[],
  n: { title: string; body: string; data?: Record<string, string> },
): Promise<('sent' | 'invalid' | 'failed')[]> {
  if (!config.fcmServiceAccount) throw new Error('not_configured')
  const at = await accessToken()
  return Promise.all(
    tokens.map(async token => {
      try {
        const r = await fetch(`https://fcm.googleapis.com/v1/projects/${config.fcmServiceAccount!.project_id}/messages:send`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${at}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: {
              token,
              notification: { title: n.title, body: n.body },
              data: n.data ?? {},
              android: { priority: 'HIGH', notification: { channel_id: 'finbiz-alerts', default_sound: true } },
            },
          }),
        })
        if (r.ok) return 'sent' as const
        console.warn('Push refused:', r.status)
        return r.status === 404 ? ('invalid' as const) : ('failed' as const) // 404: the app was removed from that phone
      } catch {
        return 'failed' as const
      }
    }),
  )
}
