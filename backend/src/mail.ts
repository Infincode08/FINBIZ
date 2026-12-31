import nodemailer from 'nodemailer'
import { config, isProd } from './config'
import { db } from './db'

const transport = config.smtpUrl ? nodemailer.createTransport(config.smtpUrl) : null
const mailConfigured = () => !!transport

/**
 * Sends an email through the configured SMTP provider. Without SMTP, development and tests write it to the
 * email_outbox table instead (OWNER_CODES=1 does the same and the owner panel lists the codes); production refuses (a reset code must never be silently dropped or logged).
 */
export async function sendMail(to: string, subject: string, text: string) {
  if (transport) {
    await transport.sendMail({ from: config.mailFrom, to, subject, text, html: htmlFrom(text, subject) })
    return
  }
  if (isProd && !config.testMode && !config.ownerCodes)
    throw Object.assign(new Error('Email is not configured on the server (SMTP_URL)'), { status: 503, code: 'EMAIL_NOT_CONFIGURED' })
  if (config.ownerCodes) await db('email_outbox').where('created_at', '<', db.raw("now() - interval '2 days'")).del()
  await db('email_outbox').insert({ to, subject, body: text })
}

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
function htmlFrom(text: string, subject: string) {
  return `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px;border:1px solid #e5e3f0;border-radius:12px">
  <div style="font-weight:800;font-size:20px;color:#21143D">INFINCODE</div>
  <div style="color:#5140D9;font-size:12px;margin-bottom:16px">Technology. Innovation. Growth.</div>
  <h2 style="color:#21143D;font-size:18px">${esc(subject)}</h2>
  ${text
    .split('\n\n')
    .map(
      p =>
        `<p style="color:#333;line-height:1.5">${esc(p)
          .replace(/\n/g, '<br>')
          .replace(/\b(\d{6})\b/, '<b style="font-size:26px;letter-spacing:4px;color:#21143D">$1</b>')}</p>`,
    )
    .join('')}
</div>`
}

export const mails = {
  verify: (code: string) =>
    [
      'Verify your email',
      `Your INFINCODE verification code is ${code}\n\nIt expires in ${config.otpMinutes} minutes. If you did not sign up, ignore this email.`,
    ] as const,
  reset: (code: string) =>
    [
      'Your password reset code',
      `Your INFINCODE password reset code is ${code}\n\nIt expires in ${config.otpMinutes} minutes and works once. If you did not ask for this, ignore this email; your password stays the same.`,
    ] as const,
  invite: (code: string, shop: string) =>
    [
      `You're invited to ${shop}`,
      `${shop} added you to INFINCODE.\n\nOpen the app, tap "Forgot password / first login", enter this email and the code ${code}\n\nThe code expires in 48 hours.`,
    ] as const,
  passwordChanged: () =>
    [
      'Your password was changed',
      'The password for your INFINCODE account was just changed and you were signed out on all devices.\n\nIf this was not you, reset your password now and contact support.',
    ] as const,
  alreadyRegistered: () =>
    [
      'Someone tried to register with your email',
      'An INFINCODE account already exists for this email. If this was you, log in or use "Forgot password". If not, you can ignore this email.',
    ] as const,
  changeEmail: (code: string) =>
    [
      'Confirm your new email',
      `Your code to confirm this new email address is ${code}\n\nIt expires in ${config.otpMinutes} minutes.`,
    ] as const,
}
