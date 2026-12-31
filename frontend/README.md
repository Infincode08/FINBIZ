# FinBiz app

The shopkeeper's app for Android and iPhone: React, Vite, Tailwind and Capacitor.

## Run
```bash
npm ci
npm run dev                   # http://localhost:5173, /api goes to the backend on :4000
npx vitest run
```

## Build for phones (needs Node 24+)
- Android: install Android Studio, then `npm run android`. Every merge to `main` also builds the APK in GitHub Actions, and installed apps offer it as an update.
- iPhone: on a Mac with Xcode, `npm run ios`.

Raise the number in `src/native-version.json` only when a plugin or a file in `android/` or `ios/` changes: those updates need a new APK. Everything else reaches the phone as an in-app update.

## Where things are
| Folder | What |
|---|---|
| `src/main.tsx` | The routes and the bottom bar. |
| `src/screens/` | One file per screen. The big ones are folders: `books/`, `stock/`. |
| `src/ui/` | The shared pieces: buttons, fields, sheets, cards, icons, messages. Import them from `../ui`. |
| `src/lib/` | No screens here: the API client, sign-in, money and dates, Hindi (`hi.ts`), printing, phone features (`native.ts`), updates. |
| `src/demo/` | "Try the demo": answers the same API calls from the phone, without a server. |

Every text a person sees goes through `t('…')`; add its Hindi in `src/lib/hi.ts`.
