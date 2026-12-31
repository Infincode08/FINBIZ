export type Release = { version?: string; checksum?: string }
// The newest app release (published by CI next to the test APK). Cached for 2 minutes.
let latest: { at: number; body: unknown } | null = null
export async function latestRelease() {
  if (!latest || Date.now() - latest.at > 120000) {
    const r = await fetch('https://github.com/Infincode08/FINBIZ/releases/download/test-apk/latest.json', {
      signal: AbortSignal.timeout(10000),
    }).catch(() => null)
    if (r?.ok) latest = { at: Date.now(), body: await r.json().catch(() => null) }
  }
  return (latest?.body ?? null) as Release | null
}
export const forgetRelease = () => {
  latest = null
}
