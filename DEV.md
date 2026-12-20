# AOM CRM — local working build

Working copy of `aom-crm-clean` (GitHub commit `829a3f0`, v2.9).

## Location
- App: `/workspace/aom/crm/`
- Local git only (branch `main`, initial commit: `baseline from aom-crm-clean`)
- Do **not** push to GitHub from here; milestone pushes will be deliberate later

## Dev server
- Command: `python3 -m http.server 8090 --bind 0.0.0.0 --directory /workspace/aom/crm`
- Port: **8090**
- Local URL: http://127.0.0.1:8090/
- Started: Sunday, Nov 29, 2026, 11:39 AM ET (America/New_York)

Static HTML/CSS/JS — no build step. Data lives in the browser's `localStorage`.

## Screenshots
Desktop baselines (1440×900) are saved under `/workspace/aom/screens/crm-baseline-*.png`.

## Printable invoice
- `invoice.html` + `invoice.css` = the dedicated print view (no app chrome or wallpaper). `invoice.js` holds the renderer and is also loaded by `index.html` for the buttons and the embedded Invoice document page (`invoice-app.css`).
- Fonts: Barlow Condensed (headings) and IBM Plex Mono (part and serial numbers), both SIL Open Font License, subset to Latin in `fonts/`.
- Test script: `/workspace/aom/tools/crm_invoice.py` (screenshots, PDFs, page PNGs into `/workspace/aom/screens/`).

## Customers, boats, motors
- `profiles.js` + `profiles.css` (loaded last in `index.html`, and in `invoice.html`). This is the only Customers list builder; the old ones in `app.js` and `pipeline.js` were removed.
- Test script: `/workspace/aom/tools/crm_customers.py` (`--shots` writes `/workspace/aom/screens/crm-cust-*.png`).
- Round 2: `tools/crm_customers.py` also tests engine hours, kicker, several contacts, and the three no-unit cases (record page + invoice.html). Screens: crm-cust-case-*.png.

## Parts and inventory
- `inventory.js` + `inventory.css` (loaded last in `index.html` and `inventory.js` in `invoice.html`). This is the Parts list, part detail, needs-ordering, and new-part builder; older renderers in `app.js` / `hub.js` are overridden.
- Test script: `/workspace/aom/tools/crm_parts.py` (`--shots` writes `/workspace/aom/screens/crm-parts-*.png`).
- Seed version flag `aom_parts_v` = 1. Stock counts, costs, and prices on the seeded catalog are sample placeholders.

## Parts round 2 (vendors, source, markup)
- Still in `inventory.js` + `inventory.css`. Vendors tab and vendor detail live on the Parts page (`show('vendor', id)`, `show('newvendor')`).
- Vendors: `aom_vendors`. Suggested markup: `aom_parts_settings` (40% placeholder).
- Job lines carry `source` (used / nos / new), `vendorId`, `cost`, `donorNote`. Used/salvaged lines are not listed as “not in catalog.”
- Test script: `/workspace/aom/tools/crm_parts.py` (`--shots` also writes `/workspace/aom/screens/crm-parts2-*.png`).

## Parts round 3 (25% markup, AOM Yard, NOS filter)
- Shop standard markup is 25% (no longer labeled a placeholder). Per-vendor and per-category overrides stay. Settings still live on the Vendors tab.
- Vendor **AOM Yard** (`v-aom-yard`) is for used/salvaged parts from donor motors. Used lines default to it. It never appears in Needs ordering and needs no part number. The donor motor note stays.
- New old stock stays in the regular catalog with a source tag. The catalog filters by source. NOS parts show **Count not verified** until marked verified (or stock is adjusted).
- Seed flag `aom_parts_v` = 3.
- Test script: `/workspace/aom/tools/crm_parts.py` (`--shots` also writes `/workspace/aom/screens/crm-parts3-*.png`).

## Parts round 4 (stock off the shelf at sales order)
- A sales order deducts catalog part qty from `qtyOnHand` immediately (can go negative; shown as Short X). Receiving a vendor order adds the qty back. History records deducted / received / returned.
- Move back to Quote, or removing or changing a line, puts stock back or adjusts it. Merged sales orders do not double-deduct. AOM Yard and salvaged lines with no catalog part do not touch stock.
- Bin is an optional free-text Location field (the shop does not use formal bin numbers). Anyone can adjust a count if they type a reason.
- Seed flag `aom_parts_v` = 4.
- Test script: `/workspace/aom/tools/crm_parts.py` (`--shots` also writes `/workspace/aom/screens/crm-parts4-*.png`).

## Company settings
- `company.js` + `company.css` (loaded last in `index.html` and `invoice.html`). This is the Company page; older renderers in `app.js` and `hub.js` are overridden. Other pages read shop settings from here instead of hardcoding them.
- Storage: `aom_company` (version flag `aom_company_v` = 2). Business name is American Outboard Motors; city/state start as Cordova, MD. Street, phone, email, website, tax ID, and hours are left blank until entered.
- Pricing defaults (25% parts markup, labor rates $125 / $100 / $150, deposit rule, **6% sales tax on parts only**, **3% card payment fee**, shop-supplies/environmental fees off), invoice terms, numbering prefixes (**EST / QTE / SO / INV / ARC**, job `J`, invoice `INV`), payment methods, and the tech roster all live here. Vendor and category markup overrides stay on the Parts page. Older long document names are kept as search aliases.
- Round 2: tax is on by default and applies to parts only; card fee is 3% of each card payment chunk (not cash or check) and is disclosed on the invoice; document numbers are abbreviated.
- Test script: `/workspace/aom/tools/crm_company.py` (`--shots` writes `/workspace/aom/screens/crm-company-*.png` and `/workspace/aom/screens/crm-company2-*.png`). Sample contact info used on an invoice screenshot is temporary test data only and is not saved as a default.

## Techs and scheduling
- `techs.js` + `techs.css` (loaded last in `index.html`). This is the Techs dispatch board, tech detail, and the Assignment & Schedule bar on a job. Older Techs UI in `hub.js` is overridden. The roster itself still lives in `aom_company.techs` (same records as Company → Team).
- Default colors and roles are filled in on first load. Phone, email, and personal rates stay blank until entered.
- Round 2: scheduling is **any time that day** (default) or a **specific clock time** (optional end time or estimated hours). Morning / afternoon / all-day blocks were removed. Each tech has a Time off / Unavailable list (`techs[].timeOff`). Booking on a usual day off or over time off shows an amber warning but is still allowed. Sample time off is seeded on Bill (full day Dec 4, 2026; off after 12:00 PM on Dec 2, 2026) for a first look; seed flag `aom_timeoff_v` = 1.
- Script version tag: `cal2` (was `cal1`).
- Test script: `/workspace/aom/tools/crm_techs.py` (`--shots` writes `/workspace/aom/screens/crm-techs-*.png` and `/workspace/aom/screens/crm-techs2-*.png`).

## Calendar
- `calendar.js` + `calendar.css` (loaded last in `index.html`). This is the Calendar page; the older month/week renderer in `hub.js` is overridden. It reads jobs, `aom_company.techs` (including `timeOff` and `availability`), and shop hours — it does not keep a second copy of the schedule.
- Views: Week (default, Monday–Sunday), Month, and Day by Tech. An unscheduled queue uses the same `jobsNeedingAssignOrSchedule()` rule as the Techs page. Reschedule / time-off warnings reuse `scheduleConflicts`.
- Script version tag: `cal2`.
- Test script: `/workspace/aom/tools/crm_calendar.py` (`--shots` writes `/workspace/aom/screens/crm-cal-*.png`).

## Calendar round 2 (multiple techs)
- A job can be assigned to more than one person: `assignedTo` / `assignedTechId` stay as the primary tech, and `assignedTechIds` holds everyone. The Work assignment bar, Calendar drawer, and Techs unassigned queue use clickable tech chips. Removing every real tech (or leaving only AOM Shop) keeps the job in the needs-a-tech queue.
- Day by Tech shows the job in each assigned tech's column with a "with …" badge. Week and month pills show every assigned color dot. Time-off and Sunday warnings check all assigned techs.
- Sample sales order `j-mixed` (Taylor Brooks) is assigned to Jeremy and Bill on Dec 2, 2026 at 9:00 AM.
- Script version tag: `cal2`.
- Test scripts: `/workspace/aom/tools/crm_calendar.py` and `/workspace/aom/tools/crm_techs.py` (`--shots` also writes `/workspace/aom/screens/crm-cal2-*.png`).

## Timesheets (TimeChex office view)
- `timesheets.js` + `timesheets.css` — CRM Timesheets page in the same shell and nav. Techs punch in on the TimeChex phone app (updated later); the shop computer shows everyone's hours, sectioned by employee, then by day, then by customer / job.
- Open from the sidebar Timesheets item, the TimeChex app-switcher button, the More menu, the Hub Tech Status tile, or `show('timesheets')`. There is no clock-in screen in the CRM.
- Import from TimeChex accepts a TimeChex 1.0 book JSON (`kind: "timechex-book"`) or a `timechex-hours` packet, matches rows to CRM jobs, dedupes by punch UUID, and holds unmatched entries so they can be attached by hand.
- Script version tag: `est1` (was `ts2`, then `ts1`).
- Storage: job time on `jobs[].timesheets[]` (`aom_jobs` + `aom_docs`); shop / break time in `aom_shop_timesheets`; unmatched imports in `aom_unmatched_timesheets`; imported punch IDs in `aom_timechex_import_ids`. Seed flag `aom_timesheets_v` = 1.
- Test script: `/workspace/aom/tools/crm_timechex.py` (`--shots` writes `/workspace/aom/screens/crm-timesheets-*.png`).

## Estimates, quotes, and labor hour ranges
- Optional `labor[].hoursMax` on any labor line (New Estimate, Estimate, Quote, and Work detail). A compact Hrs – Max pair sits next to the description; leave Max blank for a single hours value.
- When `hoursMax` is greater than `hours`, the line shows `2–4 hrs` and `$250.00 – $500.00`. Estimate and Quote totals (and the 3% card-fee total) show the same low–high range. Parts and 6% parts tax stay exact. Deposit still uses priced parts, or 1 hour of labor. Invoice review bills a single exact hours value.
- Labor on Work detail is full-width so the Description field stays readable (260px minimum). Services and Parts sit side by side underneath.
- Printable Estimate and Quote use the same Letter invoice design via `invoice.html?id=...`. Existing invoice URLs keep the invoice layout. Estimate and Quote Work pages have **Print / Save PDF** and **Prepare to send**.
- Sample seed: Alex Rivera estimate (`j-rivera`) Winterize Labor is 2–4 hrs; Jordan Hale quote (`j-hale`) water pump is 2–4 hrs.
- Script version tag: `est1`.
- Test script: `/workspace/aom/tools/crm_estimates.py` (screens: `/workspace/aom/screens/crm-est-range-edit.png`, `crm-quote-print.png`, `crm-est-send.png`, plus a 1280px description-width check).

## TimeChex link (Dec 9, 2026)
- `timechex-link.js` (+ styles at the end of `timesheets.css`): *Send to TimeChex* (job list file) and *Import TimeChex timesheet* (preview, then apply) on the Timesheets page. The old book import is now labeled *Load TimeChex backup*.
- Phones: the header clock is hidden under 600px wide (it pushed the page wider than the screen).
- Test: `python3 -m http.server 8090 --directory /workspace/aom/crm` and TimeChex `dist` on :4199, then `/workspace/aom/tools/pwvenv/bin/python /workspace/aom/tools/crm_timechex_link.py` (full round trip: CRM send → TimeChex import → punch → TimeChex file → CRM import, twice).

## Labor balance (Dec 9, 2026)
- No separate TimeChex labor lines any more. Worked time is the log (`timesheets[]`); the sales order shows a computed labor balance: quoted labor starts it below zero, worked time adds to it ("1h under quote", "2h over quote", "Right on quote"; no minus signs). Code: `timechex-link.js` (balance, card, Invoice review, billing, migration), card is placed in `work.js` after the labor total, badges in the Work list and board cards.
- Invoice review: one "Labor to bill" row (Quoted, Worked, Balance, Hours to bill, Bill worked, Bill quoted, Why different). Details and edge cases are in DATA-MODEL.md ("Labor balance", "Billing on a sales order").
- Phones: the balance and billing cards are stacked, three small stat boxes in a row; wide tables still scroll inside their box.

## Estimate parts (Dec 10, 2026, t122u)
- `estimate-parts.js` + `estimate-parts.css` (loaded last): unknown vendor option and hint, Notes relabel, Parts markup % box, plain add-part button labels, Done / compact saved rows. Edit mode is kept in memory only (a WeakSet of line objects), so saved records always load compact.
- `inventory.js`: a typed price sets `priceTyped`; the Needs ordering table shows "Where to look" for unknown-vendor lines.
- Dec 10, 2026 (t124u): Miscellaneous suggestion changed to 5% of the whole bill before tax (labor + services + parts + supplies/environmental fees, minus Miscellaneous lines). See DATA-MODEL.md. Header version v13.

## Add part, one-time parts, price wording (Dec 10, 2026, t126u)
- Second IIFE at the end of `estimate-parts.js`: merges the part buttons into "Add part" (removes the other button), adds search suggestions to document part name boxes, the one-time note with "Save to my parts inventory", and label rewording after each render. `index.html` wraps `show` after this file loads, and calls through to it, so the link sync (`syncDocLinks`) in this wrapper still runs on every job render.
- `inventory.js`, `hub.js`, `app.js`, `company.js`: label text changed to Purchase price / Customer cost.
- Header version v14; changed files cache-busted with `?v=v14`.

## Scope of work and shorter parts (Dec 10, 2026, t127u, t128u)
- `work.js`: removed the work group checkboxes, renamed the Notes section to Scope of work, textarea `rows=9` with class `scope-box`.
- `pipeline.js`, `app.js`: removed the unused work group checkbox blocks from old new-estimate forms.
- `invoice.js`: removed `${groups}` bubbles from the printed scope heading. `invoice.css`: `.pinv-worknote` keeps line breaks; scope box may split across pages.
- `estimate-parts.js`: third IIFE adds `growScopeBox`, and inserts the Scope of work section after `#lines-section` on saved Estimate, Quote and Sales Order records (`scopeSaveDoc` saves `j.note` on change).
- `estimate-parts.css`: scope box styles, tighter part line spacing, wider customer cost column (118px) so the badge stays on one line.
- Cache-bust `?v=v14b` on changed files. Header stays v14 (not yet pushed).

## v14 EST-10010 fixes (live as 4d749e3)
Live on GitHub Pages (branch `crm-v5-milestone`, commit `4d749e3`).
- Customer/boat/motor card no longer repeats the scope as "Note" on Estimate, Quote and Sales Order (the Scope of work box shows it). Invoice/Archive still show it there.
- "Vendor needed" badge on folded Unknown vendor rows: the New Estimate save copied the unknown vendor onto the lines after the record was drawn, so the record is drawn again after saving.
- Miscellaneous "Suggested / Use suggested" hint hidden while the misc price equals the suggestion; returns when the bill changes the suggestion.
- Customer printouts (estimate, quote, sales order, invoice): no internal flags, no "No part # yet"; part # only when there is one.
- Order status dropdown hidden on Estimate and Quote; shown on Sales Order.
- Phone header: search box on its own full-width row under the title.
- Folded rows show "1 × $21.95" (no "customer cost"); edit mode keeps the Customer cost column label.
- Typing: autofill guard no longer sets readonly on focus, so the first typed letter is kept.
- Cache-bust `?v=v14c`.

## Phone overflow fixes (live as 4d749e3)
- Home KPI cards were 4 across on phones because a later `.hub-kpis` rule overrode the 2-across phone rule, so "$3,760.00" and "$1,000.00" spilled into the next card. Phones now show 2 × 2, money uses `clamp()` sizing, and narrow phones (≤380px) get a smaller size so totals like $495,177.70 fit. Pipeline amounts get 11px at ≤380px.
- Calendar: the week grid made the whole page ~904px wide on phones. `.cal-layout` now uses `minmax(0, 1fr)` so the week scrolls sideways inside its own box.
- Techs > Manuals and parts sites: the table wrapper clipped the URL and Remove column. Wrappers can now scroll sideways, and this table fits the card with wrapping links and a one-line Remove button.
- Cache-bust `styles.css?v=v14d`, `calendar.css?v=v14d`.
- Techs > Manuals and parts sites on phones is two lines per row: Category, Label and Remove on top, the full URL underneath (`.tech-links-wrap` / `.tech-links-table` in `styles.css`, `techLinkUrlHtml` in `techs.js`).

## Clean-up and final check (Dec 11, 2026, t142u)
- Removed two dead `printInvoice` copies (`app.js` used `window.open("")` + `document.write` with an old hard-coded address; `pipeline.js` called `window.print()` on the record). `invoice.js` loads last and is the only live one: it opens `invoice.html?id=...`.
- `invoice.html` now has the same inline favicon as `index.html` (no `/favicon.ico` 404).
- Cache-bust `app.js?v=v14f`, `pipeline.js?v=v14f`.
- Tests: every `tools/crm_*.py` passes (the old `crm_e2e_v3..v8`, `crm_e2e_work`, `crm_e2e_work2`, `crm_techs` were updated to v14 behavior: parts tax in totals, ARC- numbers, tabbed Parts page, tech page layout, no "Not in catalog" strip on lines, no auto "Order parts" labor, date-proof clock and tech status). New `tools/crm_smoke.py` opens every screen at 1440x900 and 412x915 and fails on any console message, page error, failed/4xx request, external request, or phone page-level sideways scroll.

## Android APK (Capacitor) readiness (not built yet)
Notes written before the wrapper was built (see the next section for what was done). Packaging notes for wrapping the CRM like TimeChex (`/workspace/aom/timechex-work`, Capacitor 8, appId `com.timechex.app`).
- Offline: everything is local (fonts in `fonts/`, art in `assets/`). No CDN, no `fetch`, no service worker. Only external URLs are optional default tech links (opened in the system browser) and `https://` placeholders.
- Storage: all data is `localStorage` (`aom_jobs`, `aom_customers`, `aom_boats`, `aom_motors`, `aom_parts`, `aom_vendors`, `aom_docs`, `aom_company`, `aom_tech_links`, `aom_calendar_events`, `aom_shop_timesheets`, timechex link keys, plus `sessionStorage` `aom_newpart_prefill`). Data belongs to the WebView origin: keep the same `appId`, signing key, and Capacitor `server.hostname`/`androidScheme` so updates keep it. Uninstall or "Clear data" wipes it. The GitHub Pages copy and the APK do not share data.
- Print/PDF: `invoice.js` `openInvoicePrint()` does `window.open(invoice.html?id=...)` and falls back to same-window navigation (the invoice page has a Back button that falls back to `index.html`). The invoice page's `window.print()` does nothing in an Android WebView, so the APK needs a native print/PDF bridge (Android `PrintManager` / `createPrintDocumentAdapter` plugin, like TimeChex's `OfficeFilePlugin`) and a "Share PDF" path.
- Export/import: exports (`exportData`, TimeChex `timechex-jobs` file, estimate/invoice downloads) use Blob + `<a download>`. That is not reliable in an Android WebView, so route them through `@capacitor/filesystem` + `@capacitor/share` (as TimeChex does). Imports use `<input type=file>` (timesheet JSON, TimeChex backup, logo image), which works in a Capacitor WebView. The CRM has an Export all data button but no Restore button yet: add one before moving real data between the web copy and the APK.
- Wrap with TimeChex: use its own appId (for example `com.aom.crm`), sign with `/workspace/aom/android-keys/debug.keystore`, add VIEW/SEND `application/json` intent filters plus a FileProvider so a `timechex-timesheet` file shared from TimeChex opens in the CRM, keep both JSON formats unchanged (`timechex-jobs` v1, `timechex-timesheet` v1).
- `alert`/`confirm`/`prompt` work in Capacitor (native dialogs).

## Backup / restore and the Android app (Dec 12, 2026, t144u)
- New `native-bridge.js` (loaded last on `index.html` and `invoice.html`).
- **Export backup / Restore backup** (Company and Hub admin utilities). The backup is `AOM-CRM-backup-YYYY-MM-DD.json`: `{ format: "aom-crm-backup", version: 1, exportedAt, summary, storage }`, where `storage` holds every `aom_*` localStorage key as its raw string. Restore checks the file first (valid JSON, right format, not newer, has a records list, arrays are arrays) and rejects TimeChex files with a clear message. It shows a confirmation sheet with counts ("This replaces all CRM data…"), then removes every `aom_*` key, writes the backup keys, and reloads. Older `aom-crm-export.json` files (jobs/customers/parts arrays) still restore.
- **Android app hooks** (only when `window.Capacitor.isNativePlatform()`; a browser works exactly as before):
  - Print buttons (`invoice.html` and the in-app invoice view) call `crmPrint()` → native `CrmNative.print` (Android print screen; "Save as PDF" makes a PDF). In a browser it is `window.print()`.
  - Export backup and Send to TimeChex (`timechex-jobs`) show "Save to phone / Share" → native `saveFile` (system Save picker) or `shareFile` (FileProvider + share sheet). In a browser they download as before.
  - A `.json` file opened into the app (`fileOpened` event): `timechex-timesheet` goes to the TimeChex import preview, a CRM backup goes to the Restore confirmation, a `timechex-jobs` file gets a "open it in TimeChex" note.
  - `window.open` of a CRM page navigates in place (one window in the app); the printout's Back button returns to `index.html`.
- Android wrapper project: `/workspace/aom/crm-android` (Capacitor 8.6, appId `com.aom.crm`, versionName 14.0 / versionCode 1). `scripts/build-apk.sh` copies this repo's committed files (`git archive HEAD`) into `www/`, installs `native/android` (`CrmNativePlugin.java`, `MainActivity.java`, manifest with VIEW/SEND `application/json` filters, icons), builds, and copies the signed APK to `/workspace/aom/apk/AOM-CRM-v14-debug.apk`. Signed with `/workspace/aom/android-keys/debug.keystore` (same key as TimeChex).
- Tests: `tools/crm_restore.py` (export → change → restore round trip, cancel, 7 bad files rejected with no change, old export format, Android hooks with a stubbed Capacitor) plus the full `tools/crm_*.py` suite.
- Cache-bust `?v=v14g` on `styles.css`, `pipeline.js`, `hub.js`, `company.js`, `timechex-link.js`, `native-bridge.js`.

## ShopChex Phase 1 — 3D shop day view (Dec 15, 2026, t148u)
- Page: `shopchex.js` + `shopchex.css`, opened by `show('shopchex')`, the header ShopChex button, the Hub tile, and the Calendar links (`openShopChex(day, jobId)`).
- three.js r187 is bundled in `assets/vendor/three/` (three.module.js, three.core.js, GLTFLoader, OrbitControls, BufferGeometryUtils, SkeletonUtils; imports rewritten to relative paths, MIT license kept). Loaded with `import()` only when the page opens. No CDN.
- Shop model: `assets/models/marine_shop_2bay.glb` from the Fleet Master CP04. Roof, hoist and rolled-up door hidden; walls clipped at 3 m (dollhouse view). Boats sit on the `socket_bay_1_boat` / `socket_bay_2_boat` spots.
- Boats are gray stand-ins (hull + deck + console + outboard) sized from `boat.size`. No boat record fields changed.
- Overlays stay small: one-row date strip (◀ date ▶ · Today · Day/Week), week row only in Week mode, bottom-left Jobs/Needs chip, bottom-right reset + legend. The list and the boat card open on demand and close with ✕, Esc, or a tap on empty world. Wide screens (≥1100 px) open the list as a short right panel.
- Labels shrink to the name, then to a dot, when they would overlap.
- Leaving the page disposes the WebGL renderer. Devices without WebGL2 get a short message; the list still works.
- Test: `tools/crm_shopchex.py` (phone 412×915 + desktop 1440×900 + no-3D). Screens: `/workspace/aom/screens/shopchex-p1-*.png`.

## ShopChex — AOM storage boats (Dec 15, 2026, t149u/t150u)
- All 12 fleet boat models are in `assets/models/fleet/`, and the 4 kit parts (V6 outboard, sterndrive, jack stand, keel blocks) are in `assets/models/kit/`. They load only after the ShopChex page opens, and only while "Show AOM storage boats" is on. Loaded models are cached for the session.
- The AOM storage area sits behind the customer yard. The lot now runs to z = 64. Boats sit on blue pads in two rows, with supports picked per hull: keel blocks plus jack stands for V-hulls and the sailboat (keel on blocks), blocks under the pontoon logs, and blocks under the jon boat and PWC. The kit parts are displayed by a small parts shed on the right.
- Labels read "AOM storage" under the model name. Labels that would sit under the date strip are hidden.
- Tapping a storage item opens the model card: name, model number and version, length, beam, hull type, triangles, show/hide toggles, Focus (close-up you can orbit), and ◀ ▶ to step through the models. Esc leaves the close-up.
- The legend (?) holds "Show AOM storage boats" (default ON, remembered in `aom_shopchex_storage`) plus "Go to storage" / "Go to shop".
- These are not CRM records. Nothing is read from or written to customer or boat data, and customer job boats stay gray placeholders.
- Lighting: Neutral tone mapping (exposure 1.12), a stronger sun, a fill light, sky-based environment light, and a gradient sky. The fog starts farther out.
- Screens: `/workspace/aom/screens/shopchex-storage-*.png`.

## ShopChex — the real AOM site (Dec 16, 2026, t152u–t156u)
- The world now follows Michael's zone map + satellite view. Site meters: +X east, +Z south (north is -Z); US Route 50 runs north-south on the west edge. Scale is a guess (~0.09 m per screenshot pixel).
- Building 1 (work shop & office) = the 2-bay shop GLB, turned so the bay doors face the road, plus a coded office end. Roof off (cutaway) as before. Building 2 = front office & sales. Every other building is storage (12613, sheds, round-roof building, box trailers, more sheds). House 12607 at the south end.
- Zones on the ground: C (orange) customer boats & parking strip by the road, S (yellow) AOM storage boats (north row + along the driveway), M (green) motor section.
- Placement: day jobs → Bay 1, Bay 2, work stands (south of building 1), then zone C. Boats at the shop/yard: In Progress → free bay/stand; waiting/ready/stored → zone C (spot 1 is by the shop). Gray placeholders, tech pads and labels unchanged.
- AOM storage boats sit in zone S; kit parts sit in zone M by building 2.
- Zone M: instanced rust-red racks (239 bays) with 2,042 stylized motors (12 cowl colors, 3 sizes) plus loose motors — 3 instanced draw calls.
- Static site pieces are merged by material (a few draw calls). `scPerf()` returns draw calls + triangles for the current view.
- Legend has camera presets: Whole yard, Shop, Customer boats, AOM storage, Motor section (`scPickView(name)`, `SC_VIEWS`). ⟲ = Shop. Soft building labels hide when crowded and never block taps.
- Tests: `tools/crm_shopchex.py` adds `run_site` (zones, placements, labels, presets, perf, screenshots `shopchex-aom-*.png`, side-by-side `shopchex-aom-compare.png`).

## ShopChex — Michael's site corrections (Dec 16, 2026, t157u)
- Building 1 has no interior workspace: it is packed full. `scBuildShopStorage()` fills it with instanced shelves, crates/boxes and stored motors (3 instanced draw calls) and outlines one empty spot labeled "Future bay (2027)" (`SC_FUTURE_BAY`). Roof stays off so it shows.
- `SC_BAYS` removed. `SC_STANDS` = 8 outdoor work stands south of the shop (rows z 136.5 and 146). Day jobs fill the stands, then zone C. In-progress shop/yard boats take a free stand; the rest go to zone C. Nothing is placed inside building 1.
- 12607 is the owners' house: house colors, chimney, porch, windows, lawn; label "Owners' house (12607)".
- "North entrance" / "South entrance" labels at the two Route 50 driveways. Cache-bust `sc4`.
