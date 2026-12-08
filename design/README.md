# Poppy the Cat design

The design is a garden scene that turns into a glass top bar as you scroll. This folder holds everything needed to build it.

| Path | What it is |
| --- | --- |
| `tokens.json` | Colours per theme, type, radius, sizes, layout metrics, motion, icon list |
| `blooms/*.svg`, `cat/*.svg` | Single poppy heads and the cat artwork (icon art, sitting, sleeping) |
| `gardens/*.svg` | One garden illustration per theme (1280×720, transparent background) |
| `gardens/sway.json` | How each garden is split into independently swaying parts |
| `icon/poppy-the-cat-app-icon.svg` | App icon (custom SVG, not Lucide) |
| `CHANGES.md` | UI and flow changes to apply in the app (gestures, navigation, layout, splits) |
| `mockups/` | The design canvas source: `Main.dc.html` (phone), `Desktop.dc.html`, `Setup.dc.html`, `Lock.dc.html`, `canvas.json`. About 100 boards: the tab screens, then flows left to right per area (journal, money, home, tools, settings, habits, search and shared states), with phone screens and desktop split-view boards. Boards link to each other (`<a href="Board.dc.html">`); Play from `Main.dc.html` or `Desktop.dc.html`. Read the markup for exact structure and spacing; the sample data is Indonesian. |

## Hard rules

1. No narrative or reassurance copy. Labels and values only.
2. All icons are Lucide. Never symbol characters or emoji as icons. Only the app icon is custom.
3. No filler counts or captions to fill space.

## Typography

Atkinson Hyperlegible Next, weights 400–800. Numbers use tabular figures.

| Use | Size / weight |
| --- | --- |
| Page title | 38 phone, 44 desktop, 800, tracking −0.035em; collapses to 22 / 24 |
| Subtitle (date) | 15, 700, muted; fades out while collapsing |
| Section title | 21, 800 |
| Row title | 16, 600 |
| Row value / meta | 13–15, 700 |
| Big number | 36, 800 |
| Keypad amount | 48, 800 |
| Tab label | 11.5, 700 |

## Shape and size

- Cards 30 radius, tiles 26, inputs 20–22, sheet top corners 40 (phone) / 44 (desktop), pills 999
- Touch targets at least 44; buttons 52, large buttons 60, list rows 60–64, chips 46, quick-capture button 62
- Phone content padding 22; desktop 36 with 48 between columns; 30 above each section title
- Rows are separated by a 1 px line (`--ln`, ink at 11%); cards are borderless

## Header (all tabs)

Structure, back to front: garden scene (fixed) → white sheet (scrolls) → top bar → tab bar / sidebar.

| | Phone (390×844) | Desktop (1360×860) |
| --- | --- | --- |
| Scene height | 335 | 410 |
| Top bar | 88 → 64 | 112 → 76 |
| Collapse distance | 331 | 466 |
| Title | 38 → 22 | 44 → 24 |
| Bar actions | search, settings (gear) | search field, bell |
| Shape | full width | rounded banner (radius 44, inset 272 / 24) widens to full width next to the sidebar |

- Progress `p` = scrollTop / collapse distance, clamped to 0–1, set as a CSS variable on the app root. Height, title size, subtitle fade and the desktop inset all interpolate with `calc(... var(--p) ...)`.
- At p = 0 the bar is solid sky over the scene. The solid layer fades out by p ≈ 0.25 while a glass layer fades in: sky colour at 62% with a 10 px blur and 1.5 saturation, exactly the bar height with no soft edge.
- The bottom hairline is white (`rgba(255,255,255,.85)`; dark themes `rgba(255,255,255,.16)`) and appears only when p reaches about 0.94, so only when the title has finished shrinking.
- Top-bar buttons stay on screen the whole time. Any screen with a back button keeps it in the top bar while scrolling.
- Switching tab resets scroll to the top.
- The white sheet is `--card` on phone (inner cards use `--bg`) and `--bg` on desktop (inner cards use `--card`).

## Navigation

- **Phone:** full-width glass bar at the bottom (card colour at 90%, 22 px blur, top line), five tabs with a 60×34 tinted pill behind the active icon, plus a 62 px round accent "+" button at right 20 / bottom 104.
- **Desktop:** 248 px sidebar: app icon and name, solid accent "New" button (with ⌘N hint), the five tabs, Settings at the bottom. The active item has a soft accent tint (18% accent on card), ink text and an accent icon, so it never matches the solid "New" button.
- Tabs: Today, Journal, Money, Home, Tools. Settings opens from the gear (phone) or the sidebar. Tasks open from the "Tasks" link on Today.

## Screens in the mockups

**Today:** "Next up" list with a "Tasks ›" link (tasks, subscriptions, expiring and due items; overdue in red); three habit circles with streaks.

**Journal:** Day / Month / Year / Review switch; category filter chips (All, Work, Travel, Eat, Personal, Health); timeline with a colour dot per category, optional rating value, and a dashed "40 min not logged" gap marker; day summary bar with time per category.

**Money:** switch between Expenses, Splits and Subscriptions. Expenses: month budget card (spent, budget, left, progress), categories with bars, transactions. Splits: what is owed, shops, Share link and Copy text. Subscriptions: monthly and yearly totals, next charges.

**Home:** Scan and No barcode buttons; needs-attention items with Keep / Toss / Donate / Sell / Replace; places grid; shopping list.

**Tools:** a Tools | Workbench switch; ten document tools in a grid; vault rows with days to expiry; Quick view; notes and export.

**Settings:** App rows (General, Today cards, Modules, Tags), theme grid with small garden previews, language switch, journal rows (categories, inputs, reminders), security rows (unlock, passphrase, recovery key, auto-lock, lock now), data rows (sync, export, import).

**Quick capture sheet:** menu of Journal, Task, Expense, Scan, Receipt. Expense: amount keypad with 000 and delete, category chips, Save. Journal: category chips, the category's first prompt, text, Rating 1–5, Photo / Tag / Task / Input buttons, Save. Task: title, due (Today, Tomorrow, Pick), priority (Low, Medium, High), Save. On desktop the sheet is centred (460 wide). The Photo button appears once journal photos exist (phase 4).

**Setup (phone):** four steps with a progress bar: Appearance, Passphrase, Recovery key, Unlock.

**Lock (phone):** icon over the garden, Unlock, Passphrase, Recovery key.

## Detail screens (mockups)

Each area is a row of boards in `canvas.json`.

- **Journal:** log entry, entry detail, categories and category edit, add input, reminders, tasks and task detail, month, year, review. Month and year share one calendar source so static and interactive views match.
- **Money:** scan, receipt review, transaction, expense form, month, budgets, splits, split detail, assign items, subscription, add subscription.
- **Home:** scan, item detail, add item, places, inventory, needs attention, shopping.
- **Tools:** merge, split, compress PDF, compress image, resize image (ratio presets), convert, OCR, watermark, hide details, Shrink ZIP, result.
- **Vault:** vault, document, locked, add, notes, note editor, export.
- **Settings:** notifications (on / off), Google Calendar (connected / not connected), today cards, general, modules, security, passphrase, recovery key, sync, backup.
- **Workbench:** new recipe, convert recipe (run, editor, result), fill-in template (run, editor, field settings, result), per-item history tables, desktop split views.
- **Habits:** list, detail, edit.
- **Gestures and flow:** pull to sync (five states), swipe to the next view, hand-over to the next tab, drag a sheet down, Back from Review, Settings gear. The full change list for the app is `CHANGES.md`.
- **Search, tags, links:** search, results, no results, tags, tag detail, link picker.
- **Shared states:** delete confirm, undo toast, empty Inbox, empty Income, offline, sync error.
- Desktop split-view boards exist for journal, tasks, month, year, transactions, receipt, split, inventory, places, merge, vault, habits and search.

Not designed: Bahasa Indonesia strings, payment method and finance category editors.

## Themes

Every theme sets the same CSS variables. Colours below are accent, background, card, sky (top → bottom), hills (back / front).

| Theme | Mode | Accent | Background | Card | Sky | Hills | Garden |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Rose | light | `#C6335B` | `#FBF7F2` | `#FFFFFF` | `#D3E8F3` → `#FBF7F2` | `#CBE8CF` / `#9CD0A8` | row of 7 roses |
| Sakura | light | `#BC3B7C` | `#FBF7F8` | `#FFFFFF` | `#D3E8F3` → `#FBF7F8` | `#CDEBD3` / `#9FD6AE` | single tree, right side |
| Lavender | light | `#6A4BC2` | `#F7F6FB` | `#FFFFFF` | `#DCE6F7` → `#F7F6FB` | `#CDE8DF` / `#A3D3C4` | 3 clumps |
| Sunflower | light | `#9A5A00` | `#FBF8EE` | `#FFFFFF` | `#D9EAF6` → `#FBF8EE` | `#CFE8BE` / `#A3D38A` | 5 sunflowers |
| Melati | light | `#2B7A4B` | `#F4F8F4` | `#FFFFFF` | `#D3EAEA` → `#F4F8F4` | `#BFE3C8` / `#8FCCA1` | 4 plants |
| Lotus | light | `#A5276A` | `#F8F6F7` | `#FFFFFF` | `#D3E8F0` → `#F8F6F7` | `#BDE5E0` / `#8CCFC6` | 5 plants over pads |
| Moonflower | dark | `#AFC2FF` | `#0F1424` | `#1A2138` | `#1F2B57` → `#0F1424` | `#1C3350` / `#1B4A4A` | vine cluster |
| Wisteria | dark | `#D2A9F2` | `#18121F` | `#271C32` | `#3A2A5E` → `#18121F` | `#2B3A4E` / `#2A4A45` | single tree, right side |

Status colours: light `ok #1F7A47`, `warn #9A5B00`, `bad #B3261E`; dark `ok #7BD99B`, `warn #FFC46B`, `bad #FF8E86`. Category colours: Work `#3F7FE0`, Travel `#0E9AA7`, Eat `#E0752F`, Personal `#E0527A`, Health `#2FA37A`.

Pick the theme in Settings (swatch grid) or in Setup. The Moonflower theme also draws stars in the sky (`--star`).

## Gardens

- Each theme has its own SVG in `gardens/`. Colours inside the art are fixed; only sky, hills and UI colours change with the theme. The Lotus file is the tidied version.
- The scene is a sky gradient, a back hill, the garden, then a front hill. Phone shows the centre of the 1280-wide art (viewBox 180–1100); desktop shows -320 to 1600 with the garden repeated at -1280, 0 and +1280 (except the trees).
- Sakura and Wisteria are a single tree on the right side: phone shifts the art left (128 / 148 units) so the tree is not cut off; desktop shifts it right (350 / 340).
- Sway: see `gardens/sway.json`. Each part rotates about its bottom centre by ±2.2° over 6–8 s (ease-in-out, offset delay per part). Wisteria clusters hang from their top. Lotus pads and the tree trunks stay still. Switch it off for `prefers-reduced-motion`.
- Inline the SVG (or a symbol per theme) so the sway classes and the sky and hills can sit in the same document.

## Journal inputs and categories

- Default categories: Work, Travel, Eat, Personal, Health; editable; each has a colour dot used in the timeline, filter chips and day summary.
- The log form shows the inputs of the chosen category. Rating 1–5 is a row of five equal buttons (selected: ink background). An "Input" button leads to more input types.
- Journal reminders are one schedule in Settings, not per category.

## Icons

Lucide, 2 px stroke, 20–28 px (tab icons 24, row leading icons 22, tool tiles 28). Icons used in the mockups:

`arrow-left, banknote, blocks, layout-dashboard, settings-2, wifi-off, bath, bed-double, bell, book-open, book-user, calendar-days, car, check, chevron-right, circle, circle-check, clock, coffee, combine, command, cooking-pot, copy, delete, download, droplets, eye-off, file-archive, file-down, filter, flag, flame, heart-handshake, heart-pulse, house, id-card, image, image-down, key-round, languages, link, lock, lock-keyhole, lock-open, milk, notebook-pen, package-open, package-plus, palette, pen-line, plus, printer, receipt, refresh-cw, repeat, repeat-2, scaling, scan-barcode, scan-face, scan-text, scissors, search, settings, shield-check, shopping-bag, sliders-horizontal, smile, square, square-check, stamp, store, sun, tag, tags, timer, trash-2, upload, utensils, wallet, wrench, x, zap`

Suggested icons for the default categories: Work `briefcase`, Travel `plane`, Eat `utensils`, Personal `user`, Health `heart-pulse`.

## Implementation notes

- Theme = a class on the app root that sets the CSS variables; derive lines and tints with `color-mix` from `--ink`, `--acc` and `--card`.
- Respect `prefers-reduced-motion`.
- Keep the quick-capture sheet as a bottom sheet on phone and a centred dialog on desktop.
- Dates, numbers and money follow the locale (`Intl`); the mockup text is sample data only.
