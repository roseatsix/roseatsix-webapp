# UI and flow changes for the app

Each item says what to change in `roseatsix-webapp`. The matching boards are in `design/mockups/`.

## Gestures

**Swipe between views** (boards GS1, GS2)
- Applies to every page with a segmented switch: Journal (Day, Month, Year), Money (Expenses, Splits, Subscriptions), and any later switch or chip row.
- Swipe left = next view, swipe right = previous view. The content slides with the finger; release past 25% of the width or a fast flick commits.
- No wrap-around. On the last view, a further swipe left goes to the next bottom tab; on the first view, a swipe right goes to the previous tab. Pages without a switch (Today) go straight to the next or previous tab. Tab order: Today, Journal, Money, Home, Tools.
- Review is a separate round button, not part of the sequence.
- Journal Day, Month and Year are views of one `/journal` page (state in the URL query), not separate routes. Remove the separate `/journal/month` and `/journal/year` pages.
- Ignore horizontal swipes that start on horizontally scrollable rows (filter chips, source chips).

**Pull to sync** (boards GP1 to GP5)
- Only when the page is scrolled to the very top. The garden stretches down and an indicator shows in the sky under the top bar.
- Stages: Pull to sync (arrow down, turns as you pull), Release (past about 90 px), Syncing (refresh icon spinning), Synced hh:mm (check, shown for 1.5 s), Sync failed (cloud-off; tapping opens Settings, Sync).
- Offline: shows the offline state and does not start a sync.
- Runs the same sync as Settings, Sync now. Not active inside sheets or dialogs. Remove `overscroll-behavior-y: none` only on the scroll container this uses, or implement with pointer events.

**Drag a sheet down to close** (board GQ1)
- Quick capture and every other bottom sheet or dialog on phone: drag down on the handle or header, or anywhere in the sheet when its content is scrolled to the top. Past 25% of the height or a fast flick closes it; otherwise it springs back. The backdrop fades with the drag.
- Desktop keeps the centred dialog with X and Esc; no drag.
- `Sheet.tsx` is a `<dialog>`; add pointer handlers on the inner panel and translate it with `transform`.

**No zoom**
- Viewport: `width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover`.
- `touch-action: manipulation` on `html, body` (stops double-tap zoom; needed on iOS, which ignores the viewport limit).
- Every input and textarea at least 16 px so iOS does not zoom on focus.
- No pinch gestures anywhere, including the calendar.

## Navigation fixes

- **Back from Review** (GR1): remove the hard-coded `back="/journal"` in `Review.tsx` so Back goes to the previous history entry (Day, Month or Year).
- **Settings gear on Settings** (GG1): the gear is shown active (accent fill); tapping it closes Settings and returns to the previous page.
- **Day navigation** (Journal Day): previous and next arrows around the date, plus a Today chip; same on desktop.
- **Review** is a separate round icon button (notebook-text) to the right of the Day / Month / Year switch, no text.

## Layout fixes

- **Sheet corners:** the white sheet's top radius shrinks with scroll progress (`40px * (1 - p)` phone, `44px * (1 - p)` desktop) and is 0 when the header is fully collapsed.
- **Journal Month and Year** open with the garden header and large title like every other tab (no separate page with a collapsed bar).
- **Inputs:** no outline on `input` and `textarea`. A focused field shows a 1.5 px accent ring at 40% on its wrapper (`:focus-within`). Buttons keep the 3 px focus ring.
- **Year and Month views:** Saturday and Sunday numbers are red. Public holidays are amber (`--warn`) text only, no circle or fill. Today keeps its accent circle.

## Splits

- The Splits tab lists splits only (Open, Settled) with "Owed to you" on top and a New split button. No shops or people on the tab.
- A split shows the total, who owes you, and its Shops (name, item count, total). Items are not listed here.
- A shop opens its own screen where items are listed and assigned to people; Add item and Save live there. Add shop is on the split screen.
- Desktop: shop tabs above the item table, then totals and people on the right.

## Workbench (new)

Full behaviour is in `SPEC.md`, section Workbench. Boards: W02 to W13 and WD1 to WD4 in `design/mockups/`.

- Tools tab gets a Tools | Workbench switch (same pattern as Money; swipe moves between them). Workbench is a view of the same page, not a new tab.
- Convert recipe: header-line columns, per-column alignment, matching lines only, unknown characters removed, Excel or CSV out.
- Fill-in template: typed fields with reuse and last value, calculations, if/else, amount in Indonesian words (rupiah).
- Exporting or saving opens a result screen; Done and Back return to Tools with the Workbench view open (not the Tools grid).
- History is per recipe or template: one table, one row per run, Run again and Copy or Export again on each row. No detail pages.

## Name and Poppy theme

- **App name is Poppy the Cat** (was roseatsix). Wordmark in the desktop sidebar, lock screen and setup uses "Poppy the Cat". The repo `roseatsix-webapp` and `roseatsix.web.app` keep the old slug until renamed; page title, manifest `name` and `short_name` ("Poppy the Cat") are the app-side change.
- **New app icon:** a black cat sitting among red, orange, yellow and white poppies, on the active theme's sky and hills. File `design/icon/poppy-the-cat-app-icon.svg`; the old rose icon is removed. Regenerate the PWA icon sizes and maskable icon from it. The cat and poppy artwork (icon art, sitting cat, sleeping cat) is in `design/cat/`, single poppy heads in white, yellow, orange, coral and red are in `design/blooms/`.
- **New theme Poppy** (ninth, listed after Rose): multicolour Iceland poppies. Colours in `tokens.json`; garden `design/gardens/poppy-garden.svg` (white, yellow, orange, coral and red heads, two nodding buds, five swaying plants). Accent is poppy red `#C62828`; the flower centre colour is yellow.
- Theme picker is 3 columns on phone (three rows) and 5 on desktop.
- Default theme stays Rose.
- **Poppy uses several colours, not one accent.** Poppy red (`--acc`) is only the base accent (focus ring, fallbacks). The quick capture button is always poppy red. Segmented controls (Day/Month/Year, Expenses/Splits/Subscriptions, Tools/Workbench) fill the active segment with a colour by its position: 1st orange, 2nd gold, 3rd pink, 4th plum, 5th green (`--pc1` to `--pc5`). Each bottom tab (and desktop sidebar item) has its own colour when active, none of them red: Today orange, Journal gold, Money pink, Home plum (`--pc4`, `#8A3F9E`), Tools green (`--pc5`, `#3F9150`), Settings orange. The active tab icon and its tint use that colour. Icons, buttons, list items and chips each take one of four poppy colours: list icon tiles and row icons, primary buttons and the capture button (filled), check and done circles, toggles that are on, chips (tinted when not selected, filled when selected), and progress bars without their own category colour, section links (Tasks, Habits), unchecked and checked task circles, habit check buttons, action icons (Keep, Toss, Sell) and tool icons. Assign by position (index mod 4) in a list, and by screen for a lone button; keep the same colour for a given item between renders.
- Theme variables: `--pc0` to `--pc3` (red `#D62B2B`, orange `#EB7A0C`, gold `#F2B01E`, pink `#E0488C`), icon and text colour on a tint `--pc0d` to `--pc3d`, colour on a fill `--pc0o` to `--pc3o` (white, dark `#3A1A14` on gold). Tints are the colour at 14 to 16% over the card. Every other theme leaves these unset and falls back to its own accent (`var(--pcN, var(--acc))`).
