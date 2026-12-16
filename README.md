# AOM CRM (Clean)

American Outboard Motors CRM. A static HTML/JS/CSS app: no server, no build step. Data lives in the browser's `localStorage`.

Fully mocked customer data. Generic job IDs. No real customer names, phones, emails, or addresses exist in this repository or its history.

Live preview: https://chexwave.github.io/aom-crm-clean/ (GitHub Pages, branch `crm-v5-milestone`).

## Structure
- `index.html` — app shell; `invoice.html` — customer printout (`invoice.html?id=...`)
- `app.js` (base logic + seed), `pipeline.js`, `work.js`, `hub.js`, `invoice.js`, `profiles.js`, `inventory.js`, `company.js`, `techs.js`, `calendar.js`, `timesheets.js`, `timechex-link.js`, `estimate-parts.js` — loaded in that order; later files wrap or replace earlier functions
- `*.css` — styles per area; `fonts/`, `assets/` — local fonts and art (no CDN)
- `DEV.md` — developer notes and round-by-round changes; `DATA-MODEL.md` — data shapes

## Mock customers
Alex Rivera, Jordan Hale, Sam Carter, Taylor Brooks, Morgan Ellis, Riley Quinn.

## Before real customer data goes in
This repository is public. Make it private first.
