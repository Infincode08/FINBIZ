import 'dotenv/config'

const e = process.env
export const isProd = e.NODE_ENV === 'production'
const isTest = e.NODE_ENV === 'test'
const list = (v?: string) =>
  (v ?? '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean)

function secret(name: string, devValue: string) {
  const v = e[name]
  if (v && v.length >= 32) return v
  if (isProd) throw new Error(`${name} must be set to a random string of at least 32 characters`)
  return devValue
}

/** A pasted file with a mistake in it switches off that one feature, not the whole server. */
function pasted<T>(name: string, whole: (x: T) => boolean): T | undefined {
  const v = e[name]?.trim()
  if (!v) return
  try {
    const x = JSON.parse(v.startsWith('{') ? v : Buffer.from(v, 'base64').toString()) as T
    if (whole(x)) return x
  } catch {
    /* said below */
  }
  console.error(`${name} is not the file Firebase gives; push stays off`)
}

export const config = {
  port: Number(e.PORT ?? 4000),
  databaseUrl: e.DATABASE_URL ?? 'postgres://infincode_app:infincode_app@localhost:5432/business_manager',
  dbPoolMax: Number(e.DB_POOL_MAX ?? 10),
  /** HMAC key for OTP and token hashes. */
  secretKey: secret('SECRET_KEY', 'dev-only-secret-key-change-me-0123456789'),
  /** Browsers allowed to call the shop API (shop web app, Capacitor origins). */
  shopOrigins: list(e.SHOP_ORIGINS ?? 'http://localhost:5173,capacitor://localhost,http://localhost,https://localhost'),
  /** Owner admin portal origin(s); only these may call /api/admin. */
  adminOrigins: list(e.ADMIN_ORIGINS ?? 'http://localhost:5174'),
  /** Public site (marketing + payment page). */
  siteOrigins: list(e.SITE_ORIGINS ?? 'http://localhost:5175'),
  /** Public base URL of this API (used in payment links). */
  apiUrl: e.API_URL ?? e.RENDER_EXTERNAL_URL ?? `http://localhost:${e.PORT ?? 4000}`,
  appDeepLink: e.APP_DEEP_LINK ?? 'infincode://subscription',
  shopAppUrl: e.SHOP_APP_URL ?? 'http://localhost:5173',
  trustProxy: e.TRUST_PROXY ?? (isProd ? '1' : 'loopback'),

  sessionHours: Number(e.SESSION_HOURS ?? 12),
  rememberDays: Number(e.REMEMBER_DAYS ?? 7),
  adminSessionHours: Number(e.ADMIN_SESSION_HOURS ?? 8),
  otpMinutes: Number(e.OTP_MINUTES ?? 5),
  otpMaxAttempts: Number(e.OTP_MAX_ATTEMPTS ?? 5),
  otpResendSeconds: Number(e.OTP_RESEND_SECONDS ?? 60),
  paymentLinkMinutes: Number(e.PAYMENT_LINK_MINUTES ?? 30),

  smtpUrl: e.SMTP_URL, // e.g. smtps://user:pass@smtp.example.com:465
  mailFrom: e.MAIL_FROM ?? 'INFINCODE <no-reply@infincode.local>',

  storageDriver: (e.STORAGE_DRIVER ?? 'local') as 'local' | 's3' | 'db',
  storageDir: e.STORAGE_DIR ?? './storage-data',
  s3: {
    endpoint: e.S3_ENDPOINT,
    region: e.S3_REGION ?? 'auto',
    bucket: e.S3_BUCKET ?? '',
    accessKeyId: e.S3_ACCESS_KEY_ID ?? '',
    secretAccessKey: e.S3_SECRET_ACCESS_KEY ?? '',
  },

  whatsapp: {
    token: e.WA_TOKEN,
    phoneNumberId: e.WA_PHONE_NUMBER_ID,
    appSecret: e.WA_APP_SECRET,
    verifyToken: e.WA_VERIFY_TOKEN,
    apiVersion: e.WA_API_VERSION ?? 'v21.0',
  },
  /** The two files Firebase gives, pasted as they are or in base64. The service account sends pushes; google-services.json is what the Android app signs in to Firebase with. */
  fcmServiceAccount: pasted<{ project_id: string; client_email: string; private_key: string }>(
    'FCM_SERVICE_ACCOUNT_B64',
    x => !!(x.project_id && x.client_email && x.private_key),
  ),
  fcmAndroid: pasted<{
    project_info: { project_id: string; project_number: string }
    client: {
      client_info: { mobilesdk_app_id: string; android_client_info: { package_name: string } }
      api_key: { current_key: string }[]
    }[]
  }>('FCM_ANDROID_CONFIG', x => !!(x.project_info?.project_number && x.client?.[0]?.api_key?.[0]?.current_key)),

  /** AI assistant. Each provider works only when its key is set; with no key the assistant stays hidden in the app. */
  ai: {
    groqKey: e.GROQ_API_KEY,
    geminiKey: e.GEMINI_API_KEY,
    textProvider: (e.AI_TEXT_PROVIDER === 'gemini' ? 'gemini' : 'groq') as 'groq' | 'gemini',
    voiceProvider: (e.AI_VOICE_PROVIDER === 'groq' ? 'groq' : 'gemini') as 'groq' | 'gemini',
    /** Tried in order. Free limits count per model, so a second model doubles them. */
    groqModels: list(e.AI_GROQ_MODELS ?? 'openai/gpt-oss-120b,openai/gpt-oss-20b,qwen/qwen3.8-27b'),
    geminiModels: list(e.AI_GEMINI_MODELS ?? 'gemini-3.5-flash-lite,gemini-3.1-flash-lite'),
    /** Our own daily stop per model, for all shops together, kept under the provider's free limit. */
    groqDaily: Number(e.AI_GROQ_DAILY ?? 90),
    geminiDaily: Number(e.AI_GEMINI_DAILY ?? 450),
    /** AI questions per shop per day. */
    textDaily: Number(e.AI_TEXT_DAILY ?? 20),
    voiceDaily: Number(e.AI_VOICE_DAILY ?? 25),
    /** "Listen again": Groq's speech to text, for all shops together and per shop. */
    hearModel: e.AI_HEAR_MODEL ?? 'whisper-large-v3',
    hearDaily: Number(e.AI_HEAR_DAILY ?? 90),
    hearShopDaily: Number(e.AI_HEAR_SHOP_DAILY ?? 8),
  },

  /** TEST DEPLOYMENTS ONLY. Shows email codes through /api/test/code and activates shops on sign-up, so the app can be tried without SMTP or an owner approving payments. Never set in production. */
  testMode: e.TEST_MODE === '1',
  /** No email service yet: codes are kept for the owner panel (Sign-in codes), and the owner passes them on. Ignored once SMTP_URL is set. */
  ownerCodes: e.OWNER_CODES === '1' && !e.SMTP_URL,
  testActivateDays: Number(e.TEST_ACTIVATE_DAYS ?? 30),

  /** Run the in-process scheduler (turn off on all but one instance if you prefer the /api/internal/tick endpoint). */
  jobsEnabled: e.JOBS_ENABLED !== 'false' && !isTest,
  cronSecret: e.CRON_SECRET,
}
