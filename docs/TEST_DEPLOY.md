# Test deployment (to try the whole app on your phone)

This puts the real API and database online for free so the Android APK can talk to it. **Test mode** is on: there is no email provider, so the app
shows your 6-digit code on screen, and a new shop is active immediately (no owner approval). Turn `TEST_MODE` off before real customers and set `OWNER_CODES=1` (you pass on the codes from the owner panel's Sign-in codes page) or `SMTP_URL`.

1. **Database (Neon or Supabase, free; MongoDB will not work, the app is built on PostgreSQL):**
   - Neon: create a project at neon.tech and copy the *connection string* (starts with `postgresql://`).
   - Supabase: Project > Connect > **Session pooler** string (port 5432; the direct string is IPv6-only and Render cannot reach it). Replace `[YOUR-PASSWORD]`
     and add `?sslmode=no-verify` at the end.
   Keep this string secret: paste it only into Render's environment settings, never into the repository or a committed `.env` file (the repository is public).
2. **API (Render, free):** create an account at render.com, then *New > Blueprint*, choose the `Infincode08/FINBIZ` repository. Paste the Neon string
   as `DATABASE_URL`, then *Apply*. Wait until the service says *Live*. Copy its address (`https://finbiz-api-xxxx.onrender.com`).
   The free plan sleeps after 15 minutes idle; the first request afterwards takes about a minute.
3. **App:** download `finbiz.apk` from the repository's *Releases* page (`test-apk`) and install it on the phone. It already uses
   `https://finbiz.onrender.com`; for another server, tap **Server settings** at the bottom of the sign-in screen.
4. Create your shop account. The verification code appears on screen.

Uploaded files (payment screenshots, backups) are stored on the free server's disk and disappear on restart. That is fine for testing only.
