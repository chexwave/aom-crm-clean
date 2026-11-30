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
