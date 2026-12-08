# Poppy the Cat — Product Spec

Dec 8, 2026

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
4. A one-time **recovery key** (printable, 24 words) also wraps the data key. Losing both passphrase and recovery key means the data is gone. Setup does not continue until the user ticks "I saved my recovery key" (a label only, no explanatory text).
5. Unlock on each device once; afterwards use a device-held key (WebAuthn / passkey, or OS keychain via Capacitor) so daily opening is Face ID or fingerprint.

**What stays plaintext (minimum needed)**

- Record `id`, collection, `updatedAt`, `deleted`
- Reminder fire times only (`fireAt`, `repeat` + an opaque record id), so the Cloudflare Worker can send push. The push carries the encrypted title; the device's service worker decrypts it with the locally held key and shows it. If it can't, the notification says "Reminder due".
- Each device's FCM push token (not user content), so the Worker knows where to send.

**Everything else is ciphertext:** titles, amounts, notes, categories, tags, photos, receipts, vault files.

**Consequences**

- Search, filtering and statistics run on the device over the local database.
- Receipt scanning with a cloud AI model (optional, off by default) sends that one image out.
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

- Header: the theme's garden scene with the large title and date; on scroll it collapses (see Visual design)
- "Next up" list: tasks due today and overdue, subscriptions charging in the next 7 days, inventory items expiring or due for replacement in the next 14 days, vault documents due for renewal in the next 60 days; each row shows an icon, title and a due value (overdue in red)
- The "Tasks" link at the top of "Next up" opens the task views (Today, Upcoming, Inbox, by category, Done). Tasks have no tab of their own; they open from Today.
- Habits for today as large check circles with streak; the "Habits" header opens the habit list, a circle opens that habit
- Cards can be hidden or reordered in Settings → Today cards
- No journal input bar on Today or Journal; the quick-capture button is the way to log

**Quick capture**

- Phone: floating + button above the tab bar, opens a sheet: Journal, Task, Expense, Scan (barcode), Receipt
- Desktop: "New" button in the sidebar; shortcuts ⌘N (new), ⌘J (log journal), ⌘K (search)
- Android: app shortcuts from the icon long-press

**Tags and links**

- One shared tag list across all modules
- Any record can link to any other (a receipt to an inventory item, a task to a journal entry); links show both ways
- A link picker (search, pick one or more, "Link n") opens from the log entry and expense forms
- Settings → Tags lists all tags with usage; a tag opens a screen listing every record that has it (rename, merge, delete)

**Search**

- One search box over all modules, run on the device (MiniSearch or FlexSearch over decrypted data)
- Filters: module, tag, date range
- Opens from the search icon in the top bar (phone) or the search field (desktop). States: recent searches, results grouped by module, no results (with Clear filters)

**Reminders and notifications**

- One reminder engine for tasks, subscriptions, inventory, vault and journal reminders
- Journal reminders are one schedule for all categories (not one per category), e.g. every 2 h, 09:00–17:00, Mon–Fri; tapping one opens the journal log
- Options: at a time, X days before, repeating
- Delivered by FCM web push (iOS PWA, desktop) and native notifications (Android APK)
- Optional daily digest instead of many single pings: computed on the phone for the next 7 days (tasks due, overdue, habits), refreshed whenever the app syncs
- Quiet hours move one-off reminders to the end of the quiet period and trim the journal window
- Settings → Notifications: device permission state (on / off with an Enable button), which reminder kinds are on, quiet hours, daily digest

**Export and backup**

- Full export: one ZIP with JSON per module, CSV for finance and inventory, Markdown for journal and notes, plus attached files
- Automatic encrypted backup to Google Drive weekly (on by default), in the same hidden app folder
- Import from the same format
- Settings → Backup: last backup, Back up now, weekly toggle, Export and Import

**Settings**

- Currency (default IDR, others allowed per transaction), date format, week start (default Sunday), language
- Theme: picker of small garden previews. Flower themes Rose, Poppy (multicolour), Sakura, Lavender, Sunflower, Melati, Lotus, Moonflower (dark) and Wisteria (dark); optional automatic switch to a chosen night theme in dark mode
- Journal: categories (name, colour, icon, prompts with their answer type) and the journal reminder schedule
- Security: unlock method, passphrase, recovery key, auto-lock, lock now
- Data: sync status (last sync, pending changes, Sync now), backup, export, import
- App: General (currency, date format, week start, language), Today cards, Modules, Tags
- Alerts and calendar: Notifications and Google Calendar (connected: account, calendars to show, Import now, Disconnect; not connected: Connect)
- Security sub-screens: unlock and auto-lock, Passphrase change, Recovery key view
- Module on/off switches so unused modules disappear from navigation
- Opened from the gear in the top bar (phone) or the Settings item in the sidebar (desktop)

**Shared states**

- Delete asks for confirmation (Delete / Cancel), then shows an undo toast
- Empty states for lists (Inbox, Income) with one action
- Offline: banner with Sync now. Sync error: Retry and Work offline

**Languages**

- Launch languages: English and Bahasa Indonesia; structure allows adding more
- Every interface string lives in per-language files (react-i18next or FormatJS); no text hard-coded in components
- Dates, numbers and currency use the Intl API with the chosen locale ("Senin, 7 Desember", "Rp 86.500"; 86.5k vs 86,5k)
- Follows the phone's language on first launch; Settings can override
- User content is not translated; default prompts and categories ship in both languages (Work / Kerja, Travel / Perjalanan, Eat / Makan, Personal / Pribadi, Health / Kesehatan)

**Setup and unlock**

- Setup is four steps with a progress bar: Appearance (language, theme), Passphrase (two fields, strength bar), Recovery key (24 words in a 3-column grid, Copy / Print / Save, a tick box that gates Continue), Unlock (Face ID or fingerprint, or passphrase only)
- Lock screen: app icon over the garden, an Unlock button (biometric), and Passphrase and Recovery key as alternatives
- Labels only; no reassurance or explanation text anywhere in these screens

**Gestures** (details in `design/CHANGES.md`)

- Swipe left or right moves between the views of a page (Journal Day / Month / Year, Money Expenses / Splits / Subscriptions); on the last or first view it hands over to the next or previous bottom tab; no wrap-around
- Pull down at the top of a page to sync (indicator in the garden sky: pull, release, syncing, done, failed)
- Drag a phone sheet or dialog down to close it
- Zoom is disabled: no pinch, no double-tap zoom, inputs at 16 px or larger
- Back from Review returns to the previous page; the gear on Settings closes Settings

**Hard rules (design)**

1. No narrative or reassurance copy such as "this file never leaves your device" or "encrypted before sync". Show values and labels.
2. Every icon is a Lucide icon. Never a symbol, emoji or Unicode character used as an icon. The app icon is the one exception: it is a custom SVG (`design/icon/roseatsix-app-icon.svg`).
3. Do not add counts or captions only to fill space (no "10 tools" next to a heading). Show a number only when it is data the user needs.

**Visual design**

The full visual spec is `design/README.md`; exact values are in `design/tokens.json`; the mockups are in `design/mockups/`.

- Font: Atkinson Hyperlegible Next for all text
- Layout: large titles, rounded cards (radius 24–30), pill buttons, touch targets at least 44 px
- Header: every tab starts with the theme's garden scene (sky, two hills, swaying flowers) under a large title. Scrolling slides a white sheet up over the scene until only the sky is left, with a small title and the top-bar actions (glass effect; a thin white line appears when fully collapsed). The same header is used on all tabs.
- Top bar buttons (back, search, settings) stay on screen while scrolling
- Phone: full-width glass tab bar (Today, Journal, Money, Home, Tools) and a floating quick-capture button
- Desktop (1024 px and wider): left sidebar with the app icon, a "New" button and the five tabs, Settings at the bottom; the header becomes a rounded banner that widens into a full-width bar on scroll; content in two columns
- Data is shown as numbers and statistics, not narrative sentences
- Gardens: one SVG per theme in `design/gardens/`, drawn as separate swaying plants (Sakura and Wisteria are a single tree on the right side)
- App icon follows the theme: one bloom over two hills

## Module 1: Journal, tasks and schedule

**Interstitial journal**

- Timeline of today: each entry shows time, category (colour dot) and text, plus its input values (for example a rating); unlogged gaps are visible ("40 min not logged"). Filter chips by category.
- New entry: category, the answers to that category's prompts (each in its answer type), text, tags, link to a task, photo (photos arrive in phase 4, after Google Drive storage exists)
- **Categories:** the defaults are Work, Travel, Eat, Personal and Health. They can be renamed, recoloured, reordered, deleted, and new ones added, each with a name, colour and icon.
- **Prompts:** each category has its own ordered prompts (e.g. Work → "What did I just finish?", "What's next?")
- **Prompts and answer types:** each prompt of a category is answered in one type: Short text (the default), **Rating (1–5)** (optional, not a fixed mood field), Number (with an optional unit), Yes/No, Choice (the prompt's own options) or Duration (hours and minutes). There is no separate list of inputs. Tap a prompt in the category editor to change its question, answer type, unit or options, or remove it. The quick log sheet shows the first short-text prompt and every prompt with another answer type.
- **Reminders:** one journal reminder schedule applies to all categories (see Reminders). There is no per-category schedule.
- Day summary bar: time per category, derived from the gaps between entries
- Entry detail: edit, delete (with confirm and undo), tags, linked task

**Tasks**

- Fields: title, notes (Markdown), due date/time, priority, category, tags, reminder, repeat rule
- Subtasks: one level, with progress (2/5 · 40%)
- Views: Today, Upcoming, Inbox (no date), by category, Done. Opened from the "Tasks" link on the Today tab; there is no Tasks tab.
- Completing a task can create a journal entry; linked journal entries show on the task

**Monthly schedule and events**

- Journal tab has a Day / Month / Year / Review switch. Month lists everything in the month grouped by day (not only the selected day), above a month grid.
- Month grid with tasks, subscription charges, inventory expiries and vault renewals as dots per day
- Simple events (title, date, time, location, notes)
- Google Calendar: read-only import shown in month and year views (phase 3)

**Year view**

- Whole year on one screen without scrolling: 12 mini-months (3 columns on phone; side by side with the day log on desktop)
- Previous / next year buttons (and swipe)
- Colour-coded per day: own events (category colour dots), Google events (grey dots, once the import exists in phase 3), Saturday and Sunday numbers in red, public holidays as amber text (no circle), Hijri month starts (green underline); legend chips toggle each source
- Indonesian holidays incl. cuti bersama: a yearly JSON bundled with the app
- Hijri dates computed on device (Intl, Umm al-Qura); allow a manual ±1 day adjustment per month

**Habits and reviews**

- Daily or weekly habits with check and streak, shown on Today
- Habit list, habit detail (month calendar, streak, best streak) and an edit form (name, frequency, reminder)
- Weekly and monthly review, built after habits: journal highlights, tasks done, spending by category, inventory flags, 2–3 reflection prompts

## Module 2: Finance tracker

**Expenses and income**

- Fields: amount, currency (IDR default), date/time, category, merchant, payment method (cash, debit, e-wallet, credit card), note, tags, receipt photo, links to inventory items
- Amount keypad first, category grid, rest optional; recent merchants suggested
- Month view: total spent vs budget, spending per category, recent transactions; desktop shows a full transactions table with filters

**Receipt scanning**

1. Photo or image.
2. On-device OCR (Tesseract.js) by default; optional "AI read" for hard receipts (sends the photo).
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
| Shrink ZIP | fflate | Makes an existing ZIP smaller (recompresses contents); no create or extract |
| Resize image | Canvas / pica | Change the ratio: presets Free, 1:1, 3:4, 4:3, 2:3, 3:2, 4:5, 9:16, 16:9; rotate, flip, fit, 2 MB limit |
| Convert images | Canvas, heic2any | HEIC, PNG, JPEG, WebP; PDF ↔ images via pdf.js / pdf-lib |
| OCR | Tesseract.js | Indonesian + English; text or searchable PDF |
| Watermark | pdf-lib / Canvas | Text or image, opacity, angle, tiled |
| Hide details (redact) | pdf.js + pdf-lib | Auto-detects ID numbers, addresses, dates of birth, phones, emails; manual boxes; page is flattened to an image so hidden text cannot be recovered |
| PDF ↔ Word/PPT | LibreOffice on Cloud Run | After v1; file deleted right after |

- Input: file picker, drag-and-drop on desktop, share target (Android, installed desktop PWA), camera
- Tools can be chained; heavy work in a Web Worker with progress
- Recent list shows files processed this session (not saved to cloud)

## Vault and notes

- **Vault:** encrypted documents (ID cards, passport, SIM, STNK, certificates, insurance, warranties, contracts) with number, issue and expiry dates, reminders, links; quick view requires biometric unlock
- **Notes on records:** any record can have a Markdown notes page; a Notes view lists them all
- **Reader:** after v1

## Workbench

A second view of the Tools tab (Tools | Workbench switch; swiping moves between them). It holds reusable formats that change often, kept apart from the fixed tools. Two kinds, each saved by name and run again and again:

**Convert recipe** (text to a table file)

- Source: pasted text or a .txt file (a PDF goes through text extraction first)
- The table header is defined once as a pasted header line. Column positions come from where each label sits (two or more spaces start a new column); dividers can be dragged
- Each column has a name, a type (text, number, date) and an alignment (text left, numbers right, detected and overridable)
- Only lines with a value under every column become rows; every other line (totals, notes, page numbers) is skipped. No start or end markers
- Option per recipe: fill an empty first cell from the kept row above (for data that writes the first column once per group)
- Unknown characters are removed (stray symbols, the replacement character, control characters); an allowed set can be edited
- Output: Excel or CSV with a file name
- Run screen: the raw text with kept, skipped and removed marked, counts, the resulting table, Export Excel and CSV. Export opens a result screen (Share, Save to Files); Done returns to Workbench

**Fill-in template** (text with fields)

- Plain text with `{field}` placeholders; a field used more than once is asked once. Word (.docx) templates come later; the model leaves room for a file source
- Field types: text, number, date, choice. Per field: default, required, format (for example Rupiah), remember last value
- `{= qty * price}` calculates, `{if status = "Paid"}...{else}...{end}` branches, `{words(total)}` writes the amount in Indonesian words with the rupiah currency (Indonesian only)
- Editor: insert buttons (Field, Calc, If, Words), a field list, a live preview; Run: a form plus the live result with Copy and Save .txt

**History** (per recipe or template, not shared)

- A one-page table opened from the history button on the run screen, one row per run with a timestamp
- Template history stores the values entered (one column per field); convert history stores source, kept, skipped, removed counts and the output file name, not the pasted text
- Row actions: Run again (opens with that run's values) and Copy (template) or Export again (recipe)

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
| journalEntries | timestamp, categoryId, text, promptAnswers[{promptId, answer}], values{inputId: value}, taskId |
| journalCategories | name, colour, icon, order, prompts[{id, question, order, type?, unit?, options?}] (legacy inputs[] are read as prompts) |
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
| devices | plaintext: FCM `token`, `updatedAt` (one doc per device; not user content) |
| workbenchItems | kind (convert or template), name, definition (header line and columns, or template text and fields) |
| workbenchRuns | itemId, runAt, values (template) or source, kept, skipped, removed, output (convert) |
| settings | currency, locale, weekStart, dateFormat, theme, nightTheme, autoNight, modules, todayCards, journalReminder {every, from, to, days, off}, notify {taskBefore, quiet, digest}, tagColors |

**Not synced:** search index, decrypted cache, toolkit working files, imported Google Calendar events, the app-lock settings and passkey of each device.

## Build phases

Give Claude Code one phase at a time.

1. **Foundation:** Vite + React + TypeScript + PWA, Firebase project on the Spark plan (no Storage, no Functions), Google sign-in, encryption layer (key setup, unlock, recovery key), Dexie, sync engine, app shell (collapsing garden header, glass top bar, tab bar on phone, sidebar on desktop), setup, lock and settings screens, themes, i18n (EN + ID). *Done when:* a test record syncs encrypted between iPhone and laptop, Firestore shows only ciphertext, and theme + language switch works.
2. **Journal and tasks:** journal timeline, categories with typed prompts (short text, rating and more), tasks with subtasks opened from Today, Today, quick capture, year view (own events, holidays, Hijri), on-device search. No photos and no Google Calendar yet. *Done when:* used daily for one week.
3. **Reminders:** reminder engine (including the single journal reminder schedule), FCM push on iOS PWA and desktop, Cloudflare Worker cron that sends due reminders, month view, **Google Calendar read-only import** (month and year views), habits, then **weekly and monthly reviews**. *Done when:* a task reminder arrives on a locked iPhone.
4. **Finance:** encrypted file storage in Google Drive appDataFolder (first needed for receipts), then **journal photos** on top of it, expenses, categories, budgets, subscriptions, receipt OCR and review, bill splitting with share links.
5. **Inventory:** items, batches, places, barcode scan, no-barcode add with QR labels, expiry and replacement, needs-attention review, shopping list.
6. **Toolkit, vault and Android:** on-device document tools, vault, notes, export/backup, Capacitor APK.

After v1: PDF ↔ Word/PPT server, Reader.

## Decisions

| Decision | Choice |
| --- | --- |
| App name | roseatsix (always lowercase) |
| Frontend | React + TypeScript |
| Hosting | Firebase Hosting (roseatsix.web.app; custom domain optional) |
| Visual style | Garden-scene header that collapses into a glass top bar, white content sheet, eight flower-garden themes, Atkinson Hyperlegible Next, English and Bahasa Indonesia. Details in `design/README.md` |
| Icons | Lucide only; the app icon is a custom SVG |
| Receipt scanning | On-device OCR by default; optional AI read toggle |
| PDF ↔ Word/PPT | After v1 |
| Google Calendar | Read-only import into month and year views, in phase 3 |
| Year view sources | Own events, Google Calendar, Indonesian holidays, Hijri month starts |
| Backup | Weekly automatic encrypted backup to Google Drive |
| Reader | After v1 |
| Firebase plan | Spark (free, no billing). Files in Google Drive app folder; reminders via Cloudflare Worker. Can move to Blaze later if a credit card becomes available |
| App icon | Per theme: one bloom over two hills |
| Journal categories | Defaults Work, Travel, Eat, Personal, Health; editable |
| Journal answer types | Per prompt: Short text (default), Rating 1–5, Number, Yes/No, Choice, Duration |
| Journal reminders | One schedule for all categories |
| Tasks | Open from the Today tab; no Tasks tab |
| Top bar | Back, search and settings buttons stay on screen while scrolling |
| Journal photos | Phase 4, after Google Drive storage |
| Reviews | Weekly and monthly reviews after habits |
