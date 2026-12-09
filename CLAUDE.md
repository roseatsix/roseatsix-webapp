# Poppy the Cat

Personal daily-driver app (journal + tasks, finance, home inventory, document tools). Single user. Read `SPEC.md` for the full product spec and `design/README.md` for the visual design.

## Stack

- TypeScript + React + Vite, PWA via vite-plugin-pwa
- Tailwind; theme colours are CSS variables from `design/tokens.json`
- Icons: `lucide-react` only (see Hard rules)
- Dexie (IndexedDB) is the working copy; UI reads and writes only through it
- Firebase **Spark (free) plan only**: Auth, Firestore, FCM, Hosting. Do NOT use Cloud Storage or Cloud Functions and never ask to upgrade to Blaze (billing can't be enabled).
- Encrypted files: Google Drive `appDataFolder` (scope `drive.appdata`) via the Drive REST API from the client
- Scheduled reminders: Cloudflare Worker cron (`workers/reminders/`) → Firestore REST → FCM HTTP v1
- Capacitor for the Android APK (phase 6)
- i18n: react-i18next, English (`en`) and Bahasa Indonesia (`id`)

## Hard rules

These can't be broken.

1. **No narrative or reassurance copy** ("this file never leaves your device", "encrypted before sync" and similar). Screens show labels and values.
2. **Every icon is a Lucide icon. Never a symbol, emoji or Unicode character as an icon.** The only exception is the app icon, a custom SVG in `design/icon/`.
3. No filler text or counts that exist only to fill space (no "10 tools" under a heading).

## Rules

- **Never store plaintext user content in Firestore or Google Drive.** Everything except `id`, `createdAt`, `updatedAt`, `deleted`, `version` and reminder `fireAt`/`repeat`/`targetRef` goes inside the encrypted `payload` (AES-256-GCM, Web Crypto). Device FCM tokens (`devices` docs) are readable too; they are not user content. Google Calendar imports stay on the device (Dexie only).
- Write tests for the crypto and sync code before features that depend on them.
- No hard-coded UI strings: every label goes through i18n. Dates, numbers and money use `Intl` with the current locale (currency default IDR).
- Offline-first: every screen must work with no network.
- Document tools run on the device (Web Workers); never upload toolkit files.
- Show data as numbers and statistics, not narrative sentences.
- Work one build phase at a time (see SPEC.md "Build phases"); finish each phase's "done when" check before the next.

## Design (details in `design/README.md`, values in `design/tokens.json`)

- Font: Atkinson Hyperlegible Next. Rounded cards, pill buttons, touch targets ≥ 44 px.
- Every tab starts with the theme's garden scene under a large title. Scrolling slides a white sheet over the scene until only the sky is left, with a small title and the top-bar actions. The top bar uses a glass effect and shows a thin line only when fully collapsed. Top-bar buttons (back, search, settings) stay on screen while scrolling.
- Phone: full-width glass bottom tab bar (Today, Journal, Money, Home, Tools) + floating quick-capture button. Desktop (≥ 1024 px): left sidebar, rounded banner that widens into a bar on scroll, two-column content.
- Tasks open from the "Tasks" link on Today. There is no Tasks tab.
- App name: Poppy the Cat (page title, manifest, wordmark). The repo, Firebase project and roseatsix.web.app keep the old slug.
- Themes: Rose (default), Poppy (multicolour, see `design/CHANGES.md`), Sakura, Lavender, Sunflower, Melati, Lotus, Moonflower (dark), Wisteria (dark). Each has its own garden SVG in `design/gardens/`, split into swaying parts as described in `design/gardens/sway.json`. No sway when the user prefers reduced motion.
- Journal: default categories Work, Travel, Eat, Personal, Health (editable). Each prompt has an answer type: Short text (default), Rating 1–5, Number, Yes/No, Choice or Duration; there is no separate inputs list. One journal reminder schedule applies to all categories.
- App lock: lock screen with Face ID / fingerprint (a platform passkey on the device, a UI gate) or the passphrase, recovery key as fallback; auto-lock after a set time hidden. The keyring is cached on the device so the lock works offline.
- Gestures: swipe left/right between page views and, at the ends, between bottom tabs; pull down at the top to sync; drag sheets down to close; zoom disabled. See `design/CHANGES.md`.
- Workbench (a view of the Tools tab): convert recipes and fill-in templates, each with its own history table. See `SPEC.md` and `design/CHANGES.md`.
- Build order notes: Google Calendar import is phase 3; journal photos are phase 4 (after Google Drive storage); weekly and monthly reviews come after habits.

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
- `npm run build:apk` — web build, `cap sync`, signed release APK into `releases/android/` (gitignored). Bump `package.json` `version` first (it is the APK versionCode). Gradle cache and temp files go to `D:/Android/` (drive C: is full)
- `npm run release:apk` — publish that APK as GitHub release `v<version>` (public repo roseatsix/roseatsix-webapp; `gh` must be logged in; the commit must be pushed). The APK's update check reads the latest release. Firebase Hosting on Spark refuses .apk files
- `npm run android:res` — re-render Android launcher, splash, notification and shortcut icons
- Release signing: `android/keystore.properties` (gitignored) → keystore in `%USERPROFILE%\.poppy\`; both copies must be kept, or later APKs can't install over the old one. Its SHA-1/SHA-256 are registered on the Firebase Android app (Google sign-in needs them)
- APK specifics live in `src/native/` (`isNative` from `platform.ts`): Google sign-in and Drive token via `@capgo/capacitor-social-login` (web client id `VITE_GOOGLE_WEB_CLIENT_ID`), lock via `@capgo/capacitor-native-biometric`, reminders as local notifications (no FCM token), share/save via Filesystem + Share, files shared from other apps go to Tools
