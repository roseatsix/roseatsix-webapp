# roseatsix design

The live designs are two Claude design canvases (open them on the web, in Play mode, to click through):

- Phone: https://claude.ai/artifact/9spQDQt7M1aGcfdG49hLSh
- Desktop / laptop: https://claude.ai/artifact/VM6QB5MibgK1azDCi14DQy

This folder is a snapshot of them for building.

## Files

- `tokens.json` — every theme's colours (9 themes), colour roles, font and radii. Use these as CSS variables (`--bg`, `--card`, `--accent`, …) switched by a `data-theme` attribute.
- `flowers.js` — the code that draws the flowers, gardens, small blooms (finished tasks, logo) and app icons as SVG paths. Port it into a `<Garden>` and `<Bloom>` React component.
- `motion.css` — all animation keyframes and the reduced-motion rule.
- `mascot.js`, `mascot.svg.html` — the garden buddy (the drawing is cropped tight, so its `size` is the buddy's visible size and it scales cleanly to any size; used at 120 px on Today, 76 px on the capture sheet, 52 px next to titles) (Pollen the bee, Petal the ladybug, Bud the sprout) and its moods.
- `mobile/*.dc.html`, `desktop/*.dc.html` — the screen mockups. They are HTML with inline styles plus a small script; treat them as the visual reference for layout, spacing, copy and behaviour, not as production code. The theme block at the bottom of each script repeats `tokens.json`.

## Phone screens (390 × 844)

| File | Screen |
| --- | --- |
| Main | Today: journal prompt, tasks, subscriptions/expiring, habits, garden at the bottom |
| Journal | Day timeline with category time bar and unlogged gaps |
| Year | Whole year on one screen, ‹ › years, legend toggles, Hijri and holidays |
| Capture | Quick-capture sheet: Journal, Task, Expense, Scan, Receipt |
| Appearance | Themes (9 cards), dark theme at night, language |
| Money | Month total vs budget, categories, actions, recent |
| Home | Inventory: needs attention, places |
| AddItem | Add item: scan barcode or no barcode (QR label) |
| Tools | Document tools grid, recent files |
| SplitBill | Multi-shop bill split with mark-paid and share |
| Subs | Subscriptions with monthly/yearly totals |
| Item | Item detail: batches, 30-day use chart |
| Redact | Hide details tool |
| Receipt | Receipt review: items, add to inventory, total check |
| Task | Task detail: subtasks, due, notes, journal links |
| Category | Journal category: colour, prompts, reminder schedule |
| Icon | App icon per theme |
| Spark | **Today, animated (the chosen style)**: buddy, drifting petals, swaying garden, task bloom pop |
| JournalS | Journal, animated: lifting week strip, growing category bar, entry cards |
| YearS | Year, animated: months rise in, today pulses |
| CaptureS | Quick capture, animated: sheet slides up, sliding tab pill, buddy peeking |
| Mascots | The three garden buddies and their moods |

Every phone screen now has an animated version ending in "S" (MoneyS, HomeS, ToolsS, AddItemS, AppearanceS, SplitBillS, SubsS, ItemS, RedactS, ReceiptS, TaskS, CategoryS, plus Spark/JournalS/YearS/CaptureS). **The S versions are the target look**; the plain versions are kept as layout references.

## Desktop screens (fluid, designed at 1440 wide)

Main (Today, 3 columns + garden), Journal (day log + year side by side), Money (summary + transactions table), Home (places / items / detail), Tools (drop zone + tools).

## Layout rules

- Phone: floating tab bar 66 px tall, 14 px from the sides, 26 px from the bottom; quick-capture button 58 px, floating above the bar on the right.
- Desktop (≥ 1024 px): sidebar 220–248 px; content max 1160 px; cards in auto-fit columns (min 300 px) that stack when narrow.
- Garden: only flower themes; drawn along the bottom of Today. Office themes show no garden.
- Sample data in the mockups (amounts, names, ID numbers) is illustrative only.
