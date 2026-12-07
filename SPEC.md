# roseatsix — Product Spec

Dec 7, 2026

## Overview

roseatsix is one personal app for daily life: journaling and tasks, finance, home inventory and a document toolkit. It syncs across iPhone, iPad, Android, Windows and Mac, and the cloud stores only encrypted data. It has a single user (the owner); bill-split links are the only thing other people see.

**Design principles**

- **Fast capture first.** Any entry takes under 10 seconds from opening the app. Details can be added later.
- **Offline-first.** Every screen works with no connection; sync runs in the background when online.
- **Private by default.** Data is encrypted on the device before upload. Google stores only ciphertext.
- **Modules feed each other.** One Today screen, shared tags, shared reminders, cross-links between records.
- **Own your data.** Full export at any time in open formats (JSON, CSV, Markdown).

**Non-goals (v1)**

- Multi-user accounts, teams or collaboration
- App Store / Play Store distribution
- Bank account syncing (all finance input is manual or by receipt scan)
- Home-screen widgets and Siri on iOS (not possible for a PWA)

## Platforms and architecture

One web codebase runs everywhere: as an installed PWA on iPhone, iPad and desktop, and wrapped with Capacitor as a sideloaded APK on Android.

| Device | How it runs | Notes |
| --- | --- | --- |
| iPhone (main) | PWA, added to Home Screen from Safari | Push works only when installed; no background sync |
| iPad | PWA, same as iPhone | Phone layout in portrait, desktop layout in landscape |
| Android | Capacitor APK (sideloaded) | Native camera, file access and notifications via plugins |
| Windows / Mac | PWA installed from Chrome or Edge | Own window and taskbar/dock icon; keyboard shortcuts |

**Stack**

- **Frontend:** TypeScript + React, Vite, vite-plugin-pwa for the service worker and manifest
- **UI:** Tailwind (theme values as CSS variables, see `design/tokens.json`) + a headless component library; bottom tab bar on phones, sidebar on desktop
- **Local database:** IndexedDB via Dexie.js. This is the app's working copy; the UI only ever reads and writes here.
- **Cloud (no-cost, no billing account):** Firebase on the free **Spark** plan: Authentication (Google sign-in), Firestore for encrypted records, Cloud Messaging (FCM) for push, Hosting. **No Cloud Storage and no Cloud Functions** (both need the Blaze plan, which can't be enabled: the owner's Indonesian debit card is refused).
- **Files:** encrypted files (receipt photos, vault documents, item photos, backups) go to the user's own **Google Drive, hidden app folder** (`appDataFolder`, scope `drive.appdata`), via the Drive REST API from the client. Store the Drive file id in `attachments[]`.
- **Scheduled reminders:** a **Cloudflare Worker** with a cron trigger (every minute, free plan, no card). It reads due reminders from Firestore (REST API, service-account key kept as a Worker secret) and sends push through the FCM HTTP v1 API. Reminders may arrive up to about one minute late. After sending a repeating reminder the Worker moves its plaintext `fireAt` to the next time, so repeats continue while the app is closed.
- **After v1:** PDF ↔ Word/PPT conversion needs a server; choose a no-card host then (Cloud Run needs billing)

**Hosting**

- **Firebase Hosting**, in the same Firebase project as the database
- HTTPS (required for a PWA, camera and push) and a global CDN are included
- Address: `roseatsix.web.app`, or a custom domain connected in the Firebase console
- Deploys: `firebase deploy`, or a GitHub Action that deploys on every push to `main`; preview channels for testing
- Updates: the service worker shows an "Update available" banner and reloads on tap
- The Android APK bundles the same code and checks the site for new versions

**Sync model**

- Each record has `id` (UUID), `updatedAt`, `deleted` (soft delete) and `version`.
- On change: write locally → encrypt → push to Firestore. On app open and focus: pull changes since the last sync timestamp.
- Conflicts: last write wins per record; journal entries and notes keep the losing version as a history entry.
- Because iOS can clear PWA storage, Firestore is the source of truth; a wiped device re-downloads.

## Security and encryption

All record content and files are end-to-end encrypted on the device with AES-256-GCM (Web Crypto API); only a few metadata fields stay readable so the server can send reminders and sync.

**Keys**

1. A random 256-bit **data key** is generated on first setup.
2. A **passphrase** (separate from the login password) is stretched with Argon2id (or PBKDF2-SHA256, 600k iterations, as fallback) into a **wrapping key**.
3. The data key, wrapped by the wrapping key, is stored in Firestore. A new device unlocks it with the passphrase.
4. A one-time **recovery key** (printable, 24 words) also wraps the data key. Losing both passphrase and recovery key means the data is gone; the app must say this clearly at setup.
5. Unlock on each device once; afterwards use a device-held key (WebAuthn / passkey, or OS keychain via Capacitor) so daily opening is Face ID or fingerprint.

**What stays plaintext (minimum needed)**

- Record `id`, collection, `updatedAt`, `deleted`
- Reminder fire times only (`fireAt`, `repeat` + an opaque record id), so the Cloudflare Worker can send push. The push carries the encrypted title; the device's service worker decrypts it with the locally held key and shows it. If it can't, the notification says "Reminder due".
- Each device's FCM push token (not user content), so the Worker knows where to send.

**Everything else is ciphertext:** titles, amounts, notes, categories, tags, photos, receipts, vault files.

**Consequences**

- Search, filtering and statistics run on the device over the local database.
- Receipt scanning with a cloud AI model (optional, off by default, labelled) sends that one image out.
- Encrypted files live in the user's Google Drive app folder; Google sees only ciphertext there too.
- Google Calendar events are imported read-only and kept apart from encrypted data: each device keeps its own local copy (refreshed from Settings), never written to Firestore.

**Sharing (bill splits)**

- A shared bill is copied into a separate snapshot encrypted with a fresh random key.
- The link is `https://<app>/s/<id>#<key>`. The key after `#` never reaches the server.
- Snapshots can be revoked and expire after 90 days by default.

**Other protections**

- Firestore security rules: a user can read and write only their own documents.
- Auto-lock after a set idle time; optional hiding of amounts on Today.

## Core shared features

**Today screen** (the app's home)

- Journal prompt card with a write button
- Tasks due today and overdue
- Subscriptions charging in the next 7 days; inventory items expiring or due for replacement in the next 14 days
- Vault documents due for renewal in the next 60 days
- Habits for today
- Flower themes draw a small garden along the bottom of the screen
- Cards can be hidden or reordered in settings

**Quick capture**

- Phone: floating + button above the tab bar, opens a sheet: Journal, Task, Expense, Scan (barcode), Receipt
- Desktop: "New" button in the sidebar; shortcuts ⌘N (new), ⌘J (log journal), ⌘K (search)
- Android: app shortcuts from the icon long-press

**Tags and links**

- One shared tag list across all modules
- Any record can link to any other (a receipt to an inventory item, a task to a journal entry); links show both ways

**Search**

- One search box over all modules, run on the device (MiniSearch or FlexSearch over decrypted data)
- Filters: module, tag, date range

**Reminders and notifications**

- One reminder engine for tasks, subscriptions, inventory, vault and journal prompts
- Options: at a time, X days before, repeating
- Delivered by FCM web push (iOS PWA, desktop) and native notifications (Android APK)
- Optional daily digest instead of many single pings

**Export and backup**

- Full export: one ZIP with JSON per module, CSV for finance and inventory, Markdown for journal and notes, plus attached files
- Automatic encrypted backup to Google Drive weekly (on by default), in the same hidden app folder
- Import from the same format

**Settings**

- Currency (default IDR, others allowed per transaction), date format, week start (default Sunday), language
- Theme: flower themes Rose, Sakura, Lavender, Sunflower, Melati, Lotus and Moonflower (dark), plus Office and Office Night with no garden; optional automatic switch to a chosen night theme in dark mode
- Module on/off switches so unused modules disappear from navigation

**Languages**

- Launch languages: English and Bahasa Indonesia; structure allows adding more
- Every interface string lives in per-language files (react-i18next or FormatJS); no text hard-coded in components
- Dates, numbers and currency use the Intl API with the chosen locale ("Senin, 7 Desember", "Rp 86.500"; 86.5k vs 86,5k)
- Follows the phone's language on first launch; Settings can override
- User content is not translated; default prompts and categories ship in both languages

**Visual design**

- Font: Atkinson Hyperlegible Next for all text
- iOS-like layout: large titles, rounded cards (radius 24–28), pill buttons, floating tab bar (Today, Journal, Money, Home, Tools)
- Data is shown as numbers and statistics, not narrative sentences
- App icon follows the theme: one bloom over two hills (Office themes: a card with a tick)
- Exact colours and the flower drawing code: `design/tokens.json` and `design/flowers.js`

**Motion and garden buddy**

- The app is lively but calm: everything animates with soft easing (cubic-bezier(.2,.8,.2,1)), 0.3–0.9 s. All motion switches off when the phone's Reduce Motion setting is on (`prefers-reduced-motion`).
- Screens open with cards rising in one by one (about 70 ms apart); bottom sheets slide up.
- Garden flowers sway at their own pace; petals drift slowly across the Today header (flower themes only).
- Completing a task: the checkbox pops into a bloom of the theme flower with a small petal burst, the progress bar fills, and the buddy jumps.
- Segmented controls use a sliding pill; the selected day in the week strip lifts; the newest journal dot and today's date pulse softly.
- **Garden buddy (mascot):** a small animated character on Today, Journal and the quick-capture sheet. Three to choose from in Settings, or None: **Pollen** the bee, **Petal** the ladybug, **Bud** the sprout. Expressions: happy (default, floats and blinks), cheer (task done), love / heart eyes (streak milestone or all tasks done), wink (entry saved), surprised (new reminder), worried (overdue task or over budget), focused (focus timer), sleep (night / Moonflower). Its antennae or leaf tips use the theme colour. Shapes, moods and timings: `design/mascot.js`, `design/mascot.svg.html`, `design/motion.css`.

## Module 1: Journal, tasks and schedule

**Interstitial journal**

- Timeline of today: each entry shows time, category and text; unlogged gaps are visible ("40 min not logged")
- New entry: text, category, prompt answers, photo, tags, link to a task
- Categories: user-defined with name, colour and icon; each has its own ordered prompts (e.g. Work → "What did I just finish?", "What's next?"); each prompt is answered as text or on a 1–5 scale, set per prompt in Categories and prompts
- One journal reminder schedule for the whole journal, set in Settings (e.g. every 2 h, 09:00–17:00, Mon–Fri); not per category
- Day summary bar: time per category, derived from the gaps between entries

**Tasks**

- Fields: title, notes (Markdown), due date/time, priority, category, tags, reminder, repeat rule
- Subtasks: one level, with progress (2/5 · 40%)
- Views: Today, Upcoming, Inbox (no date), by category, Done
- Completing a task can create a journal entry; linked journal entries show on the task

**Monthly schedule and events**

- Month grid with tasks, subscription charges, inventory expiries and vault renewals as dots per day
- Simple events (title, date, time, location, notes)
- Google Calendar: read-only import shown in month and year views

**Year view**

- Whole year on one screen without scrolling: 12 mini-months (3 columns on phone; side by side with the day log on desktop)
- Previous / next year buttons (and swipe)
- Colour-coded per day: own events (category colour dots), Google events (grey dots), holidays and Sundays (red numbers), Hijri month starts (green underline); legend chips toggle each source
- Indonesian holidays incl. cuti bersama: a yearly JSON bundled with the app
- Hijri dates computed on device (Intl, Umm al-Qura); allow a manual ±1 day adjustment per month

**Habits and reviews**

- Daily or weekly habits with check and streak, shown on Today
- Weekly and monthly review: journal highlights, tasks done, spending by category, inventory flags, 2–3 reflection prompts

## Module 2: Finance tracker

**Expenses and income**

- Fields: amount, currency (IDR default), date/time, category, merchant, payment method (cash, debit, e-wallet, credit card), note, tags, receipt photo, links to inventory items
- Amount keypad first, category grid, rest optional; recent merchants suggested
- Month view: total spent vs budget, spending per category, recent transactions; desktop shows a full transactions table with filters

**Receipt scanning**

1. Photo or image.
2. On-device OCR (Tesseract.js) by default; optional "AI read" for hard receipts (sends the photo, labelled).
3. Parse merchant, date, line items, tax, service and total into an editable draft; flag low-confidence lines; check items add up to the total.
4. Each line item can be sent to inventory with one tap.
5. Save stores the encrypted image and creates the expense.

**Bill splitting**

- A split has one or more shops; each shop has items, tax, service and discount (applied proportionally)
- People: saved contacts (name, optional payment info); "Me" always included
- Each item assigned to one or more people; shared items split equally or by custom shares
- Result: who owes you, simplified across shops; mark each person paid
- Share as encrypted read-only link or plain text; your share is saved as an expense

**Subscriptions**

- Fields: name, amount, cycle (weekly, monthly, yearly, custom), next charge, payment method, category, trial end, cancel URL, notes
- Monthly and yearly totals (yearly plans count as 1/12 per month); list sorted by next charge
- Reminders before charges and trial ends; after a charge date, prompt "Charged?" to create the expense
- Cancelled subscriptions kept with yearly savings

## Module 3: Home inventory

**Items and batches**

- **Item:** name, barcodes or QR label, category, default place, photo, unit, low-stock threshold, replacement interval, warranty end, notes
- **Batch:** quantity, place, purchase date and price, expiry date, opened date, link to the expense/receipt
- Quantity = sum of batches; expiry warnings per batch

**Adding items**

- "Add item" sheet with two modes: **Scan barcode** and **No barcode**
- Known barcode → adds a batch to that item; unknown → form with the code filled in (optional name lookup from Open Food Facts / Open Products Facts, sends only the barcode)
- No barcode → manual form (photo, name, category, place, quantity, expiry, replace every) with an option to print a **QR label**, which then works like a barcode
- Desktop: USB barcode readers type into the search box

**Places and categories**

- Trees: room → storage → shelf/box, and category → subcategory
- Browse by place or category; QR label on a box opens its contents

**Tracking**

- Expiry warnings at 30, 7 and 0 days
- Replacement interval with reminder; "Replaced" resets it
- "Used today" logs use (does not change quantity); 30-day use chart with frequency
- Low stock → shopping list

**Needs attention / keep-or-toss**

- Counts: expiring in 14 days, replacement due, unused 6+ months
- Actions: Keep (snooze 6 months), Toss, Donate, Sell, Replace; history keeps the reason

**Shopping list**

- Filled from low stock, expiring and replacement-due items plus manual entries
- Ticking an item can create a batch and an expense

## Module 4: Document toolkit

All tools run on the device; files are not saved to the cloud unless the user chooses "Save to vault".

| Tool | Library | Notes |
| --- | --- | --- |
| Merge PDFs and images | pdf-lib | Reorder pages; images become pages |
| Split PDF | pdf-lib | By range, every N pages, or picked pages |
| Compress PDF | pdf.js + pdf-lib | Re-encode images; show before/after size |
| Compress image | browser-image-compression | Quality slider, JPEG/WebP |
| ZIP create / extract | fflate | |
| Resize image | Canvas / pica | Pixels, percent, presets (3×4 photo, 2 MB limit) |
| Convert images | Canvas, heic2any | HEIC, PNG, JPEG, WebP; PDF ↔ images via pdf.js / pdf-lib |
| OCR | Tesseract.js | Indonesian + English; text or searchable PDF |
| Watermark | pdf-lib / Canvas | Text or image, opacity, angle, tiled |
| Hide details (redact) | pdf.js + pdf-lib | Auto-detects ID numbers, addresses, dates of birth, phones, emails; manual boxes; page is flattened to an image so hidden text cannot be recovered |
| PDF ↔ Word/PPT | LibreOffice on Cloud Run | After v1; file deleted right after; labelled "leaves your device" |

- Input: file picker, drag-and-drop on desktop, share target (Android, installed desktop PWA), camera
- Tools can be chained; heavy work in a Web Worker with progress
- Recent list shows files processed this session (not saved to cloud)

## Vault and notes

- **Vault:** encrypted documents (ID cards, passport, SIM, STNK, certificates, insurance, warranties, contracts) with number, issue and expiry dates, reminders, links; quick view requires biometric unlock
- **Notes on records:** any record can have a Markdown notes page; a Notes view lists them all
- **Reader:** after v1

## Data model

Every entity is stored in Firestore as `users/{uid}/{collection}/{id}` with an encrypted `payload`; fields below live inside the payload unless marked plaintext.

**Base fields (plaintext):** `id` (UUID), `createdAt`, `updatedAt`, `deleted`, `version`, `payload` (ciphertext + IV)

**Shared inside payload:** `tags[]`, `links[]` (collection + id), `notesMd`, `attachments[]` (Google Drive appDataFolder file id of the encrypted file)

| Collection | Key fields (inside payload) |
| --- | --- |
| journalEntries | timestamp, categoryId, text, promptAnswers[{promptId, answer}], taskId |
| journalCategories | name, colour, icon, prompts[{id, question, order, kind: text or scale}] |
| tasks | title, notes, dueAt, priority, categoryId, repeatRule, reminderIds[], subtasks[{id, title, done}], doneAt |
| events | title, startAt, endAt, location, notes |
| habits | name, frequency, checkins[date] |
| transactions | type, amount, currency, occurredAt, categoryId, merchant, method, receiptFileId, splitId, subscriptionId |
| financeCategories | name, icon, colour, monthlyBudget |
| subscriptions | name, amount, currency, cycle, nextChargeAt, trialEndsAt, afterTrialAmount, method, cancelUrl, status |
| splits | title, date, shops[{name, items[{name, price, qty, people[{personId, share}]}], tax, service, discount}], payments[{personId, paidAt}], shareSnapshotId |
| people | name, payInfo |
| items | name, barcodes[], qrLabelId, categoryId, defaultLocationId, unit, lowStockAt, replaceEveryDays, lastReplacedAt, warrantyEnd, photoFileId |
| batches | itemId, qty, locationId, purchasedAt, expiresAt, openedAt, price, transactionId |
| usageLogs | itemId, batchId, usedAt |
| locations | name, parentId |
| inventoryCategories | name, parentId |
| shoppingList | text, itemId, qty, done |
| vaultDocs | title, type, number, issuedAt, expiresAt, fileIds[] |
| reminders | plaintext: `fireAt`, `repeat`, `targetRef` (opaque); payload: title |
| settings | currency, locale, weekStart, theme, nightTheme, autoNight, buddy (bee/ladybug/sprout/none), modulesEnabled, todayCards, journalReminder {every, from, to, days} |
| devices | plaintext: FCM `token`, `updatedAt` (one doc per device; not user content) |

**Not synced:** search index, decrypted cache, toolkit working files, imported Google Calendar events.

## Build phases

Give Claude Code one phase at a time.

1. **Foundation:** Vite + React + TypeScript + PWA, Firebase project on the Spark plan (no Storage, no Functions), Google sign-in, encryption layer (key setup, unlock, recovery key), Dexie, sync engine, app shell (tab bar on phone, sidebar on desktop), themes, i18n (EN + ID). *Done when:* a test record syncs encrypted between iPhone and laptop, Firestore shows only ciphertext, and theme + language switch works.
2. **Journal and tasks:** journal timeline, categories and prompts, tasks with subtasks, Today, quick capture, year view, on-device search. *Done when:* used daily for one week.
3. **Reminders:** reminder engine, FCM push on iOS PWA and desktop, Cloudflare Worker cron that sends due reminders, month view, habits. *Done when:* a task reminder arrives on a locked iPhone.
4. **Finance:** encrypted file storage in Google Drive appDataFolder (first needed for receipts), expenses, categories, budgets, subscriptions, receipt OCR and review, bill splitting with share links.
5. **Inventory:** items, batches, places, barcode scan, no-barcode add with QR labels, expiry and replacement, needs-attention review, shopping list.
6. **Toolkit, vault and Android:** on-device document tools, vault, notes, export/backup, Capacitor APK.

After v1: PDF ↔ Word/PPT server, Reader.

## Decisions

| Decision | Choice |
| --- | --- |
| App name | roseatsix (always lowercase) |
| Frontend | React + TypeScript |
| Hosting | Firebase Hosting (roseatsix.web.app; custom domain optional) |
| Visual style | iOS-like layout, flower-garden themes plus Office themes, Atkinson Hyperlegible Next, English and Bahasa Indonesia |
| Receipt scanning | On-device OCR by default; optional AI read toggle |
| PDF ↔ Word/PPT | After v1 |
| Google Calendar | Read-only import into month and year views |
| Year view sources | Own events, Google Calendar, Indonesian holidays, Hijri month starts |
| Backup | Weekly automatic encrypted backup to Google Drive |
| Reader | After v1 |
| Firebase plan | Spark (free, no billing). Files in Google Drive app folder; reminders via Cloudflare Worker. Can move to Blaze later if a credit card becomes available |
| App icon | Per theme: one bloom over two hills; Office: card with tick |
| Motion and mascot | Animated "spectacular" style; garden buddy Pollen (bee), Petal (ladybug) or Bud (sprout), switchable or off |
