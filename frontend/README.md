# Business Manager – app (React)

The phone app for Android and iPhone. Every screen in `src/screens/` is a direct conversion of its Stitch design (same Tailwind classes and theme), so it looks exactly like Stitch.

## Run
```bash
npm install
npm run dev            # open the address it prints, switch DevTools to a phone size
```
All 27 screens have a route, listed in `src/routes.tsx` (e.g. `#/billing`, `#/stock`, `#/offers/new`).

## Build for phones (Capacitor, needs Node 24+)
- Android: install Android Studio, then `npm run android`, then *Build → Build APK(s)*.
- iPhone: on a Mac with Xcode, `npm run ios`.

## Files
- `src/screens/*.tsx` – one file per Stitch screen
- `src/screens/stitch.css` – the small custom CSS Stitch used (icons, animations)
- `tailwind.config.js` – colours, fonts, sizes from the Stitch design system
- `scripts/stitch-convert.mjs` – the converter used to turn the Stitch HTML into these files

Status: the screens show the Stitch sample data. Next step is connecting each one to the backend API.
