# roseatsix

Personal daily-driver app (journal + tasks, finance, home inventory, document tools). Single user. Read `SPEC.md` for the full product spec and `design/README.md` for the visual design.

## Stack

- TypeScript + React + Vite, PWA via vite-plugin-pwa
- Tailwind; theme colours are CSS variables from `design/tokens.json`
- Dexie (IndexedDB) is the working copy; UI reads and writes only through it
- Firebase **Spark (free) plan only**: Auth, Firestore, FCM, Hosting. Do NOT use Cloud Storage or Cloud Functions and never ask to upgrade to Blaze (billing can't be enabled).
- Encrypted files: Google Drive `appDataFolder` (scope `drive.appdata`) via the Drive REST API from the client
- Scheduled reminders: Cloudflare Worker cron (`workers/reminders/`) → Firestore REST → FCM HTTP v1
- Capacitor for the Android APK (phase 6)
- i18n: react-i18next, English (`en`) and Bahasa Indonesia (`id`)

## Rules

- **Never store plaintext user content in Firestore or Google Drive.** Everything except `id`, `createdAt`, `updatedAt`, `deleted`, `version` and reminder `fireAt`/`repeat`/`targetRef` goes inside the encrypted `payload` (AES-256-GCM, Web Crypto). Device FCM tokens (`devices` docs) are readable too; they are not user content. Google Calendar imports stay on the device (Dexie only).
- Write tests for the crypto and sync code before features that depend on them.
- No hard-coded UI strings: every label goes through i18n. Dates, numbers and money use `Intl` with the current locale (currency default IDR).
- Offline-first: every screen must work with no network.
- Document tools run on the device (Web Workers); never upload toolkit files.
- Show data as numbers and statistics, not narrative sentences.
- Font: Atkinson Hyperlegible Next. Rounded cards (24–28 px radius), pill buttons, touch targets ≥ 44 px.
- Phone: floating bottom tab bar (Today, Journal, Money, Home, Tools) + floating quick-capture button. Desktop (≥ 1024 px): left sidebar, multi-column cards.
- Motion: follow `design/motion.css` (soft easing, 0.3–0.9 s); everything respects `prefers-reduced-motion`. Use CSS animations or Framer Motion, keep it smooth on an older iPhone (animate transform and opacity only).
- Garden buddy: port `design/mascot.js` + `design/mascot.svg.html` into a `<Buddy species mood />` component.
- Work one build phase at a time (see SPEC.md "Build phases"); finish each phase's "done when" check before the next.

## Commands (fill in as the project grows)

- `npm run dev` — local dev server
- `npm test` — unit tests (crypto, sync engine with in-memory server, UI smoke in jsdom)
- `npm run test:emu` — security rules + Firestore sync tests against the emulator (needs Java 21+)
- `npm run build` — regenerates `src/theme/themes.css` from `design/tokens.json`, typechecks, builds `dist/`
- `node --experimental-strip-types scripts/build-icons.ts` — re-render app icons into `public/`
- `firebase deploy` — deploy hosting and Firestore rules (run only after a successful `npm run build`)
- Firebase web config lives in `.env.local` (gitignored, `VITE_FB_*`); production `authDomain` is the site's own host so iOS PWA sign-in works
- New synced collections: add to `SYNCED_COLLECTIONS` (src/db/types.ts), the Dexie schema, and `synced()` in `firestore.rules`
- `npx wrangler deploy` (in `workers/reminders/`) — deploy the reminder worker
