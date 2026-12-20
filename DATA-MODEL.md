# American Outboard Motors — shared document model

This is the one record that moves through the shop: **Estimate → Quote → Sales Order → Invoice → Archive**. TimeChex (timesheets) and ShopChex (schedule / 4D yard) will read and write the same fields. There is no banking connection; every payment and deposit is entered by hand.

Storage today: the browser’s `localStorage` key `aom_docs` (also copied to `aom_jobs` so older builds don’t break). Later this should live in a file or API all three apps share.

## Stages

| Stage | Meaning |
|---|---|
| **Estimate** | Scratch pad. Parts, labor, and services can be added. A customer, boat, or motor is optional. |
| **Quote** | A customer and at least one line (part, labor, or service) are attached. Waiting on approval and a deposit before it can become a sales order. |
| **Sales Order** | The customer approved the quote and a deposit was collected (or a recorded override). This is the working record — formerly called job, work order, or ticket. Timesheets attach here. |
| **Invoice** | The sales order was marked complete (from a timesheet “Job Complete” flag, or a manual stand-in until TimeChex is connected). After a review of the full history, a formal invoice is created. The customer owes the remaining balance. |
| **Archive** | The invoice is paid in full (balance $0 or a credit). The whole history is bundled and kept for the file. A document merged into another sales order is also stored here, marked Merged. |

## Sub-states (derived, not typed in by hand)

- Estimate: **Draft** (missing a customer or any line) or **Ready to quote**
- Quote: **Waiting approval**, **Waiting deposit**, or **Ready for sales order**
- Sales Order: **Needs scheduling**, **In progress**, or **Ready for invoicing**. **Parts need ordering** is a flag, not a sub-state — it can appear alongside any of these.
- Invoice: **Awaiting payment**, **Partially paid**, or **Paid**
- Archive: **Paid and archived** or **Merged**

## Document fields

```
id, punchId, jobNumber          // jobNumber is the stable numeric id, e.g. J-10001
stage                           // one of the five stages above
customerId, customerName, customerNumber
boat, motor, year, sn, family, received, created, workGroups[], note
labor[]    { hours, hoursMax, desc, rate, source, billedHours, tech }  // hours = quoted, or the low end of a range; hoursMax = optional high-end hours on an Estimate or Quote (e.g. 2–4 hrs). Omit or leave blank when there is a single hours value. billedHours is set at invoice review as a single exact number (default = quoted / low-end hours); source: desk | timesheet | system; tech = person for this line (optional; defaults to assignedTo)
services[] { qty, desc, amount }
parts[]    { qty, desc, price, sku, catalogId, orderStatus }  // none | needs-ordering | ordered | received  (needsOrder kept only for older records)
assignedTo                      // primary technician name: "AOM Shop", "Bill", "Dora", "Jeremy", or "Michael" (first real tech, for older builds)
assignedTechId                  // primary technician id (e.g. t-jeremy), kept in sync with assignedTo
assignedTechIds[]               // all assigned technician ids; a job can have one or more people. AOM Shop / empty means unassigned
schedule   { start, end, note, window, durationHours, tentative, allDay }  // start/end date-time (what ShopChex will show); window: any (any time that day; start is stored as that date at 12:00 so the calendar day stays stable) or timed (a specific clock time, with optional end or durationHours); tentative is set when a sales order is moved back to a quote
approvals[] { who, when, how, note }
payments[]  { id, date, amount, method, note, kind, cardFeeId, cardFeeAmount, parentPaymentId, paid }  // kind: deposit | payment | credit | fee
depositOverride { reason, who, when, requiredAmount }
timesheets[] { id, date, tech, hours, notes, needParts, extraLabor, jobComplete, source }
mergedFrom[] { id, jobNumber, at, summary }
mergedInto                      // id of the sales order this record was merged into, if any
invoicedAt, archivedAt, invoiceNumber
history[]  { at, event, detail, by }       // full audit log from first estimate onward
jobComplete                     // true after timesheet Job Complete (or the manual stand-in)
```

Display number is **`{Prefix}-{NNNNN}`**, with abbreviated prefixes **EST**, **QTE**, **SO**, **INV**, and **ARC** (for example `EST-10001`, `SO-10001`). The stable job number stays `J-10001`. Older long names (`Estimate-10001`, `Sales Order-10001`, and so on) are kept in `numberAliases[]` so search still finds them. The TimeChex punch ID is the food+animal+MMDD value in `punchId` (for example `pizzamonkey1022`), never the display number.

## Money rules

- **Labor value** uses shop rates from Company settings (defaults: Tech $125/hr, Bench $100/hr, Sea Trial $150/hr). Lines default to the tech rate unless a rate is set.
- **Document total** before invoicing = quoted labor + services + parts (parts may still be $0, flagged “price needed”). After invoicing, labor uses **billed hours**, which the shop sets on the invoice review (default = quoted hours, the low end if a range was given).
- **Optional labor hour ranges:** a labor line may include `hoursMax` greater than `hours` (for example 2–4 hrs). On an Estimate or Quote the line and the document total then show a low–high range at that line’s rate (e.g. Labor `$250.00 – $500.00`, Estimated Total `$410.20 – $660.20`). Parts, services, and **6% sales tax on parts** stay exact. The **3% card-fee** total is also shown as a range. When no labor line has a range, totals stay ordinary single numbers. The required deposit still follows the usual rule (priced parts total, or 1 hour of labor if there are no priced parts) and does not use the high end of a labor range. At invoice review, billed hours are always a single exact number the shop chooses.
- **Required deposit** (Quote → Sales Order) = total parts price if priced parts are on the quote; if no parts are listed, or parts are listed but still unpriced (total $0), the default is **N hours of labor at the tech rate** (N and the rate come from Company settings; the starting values are 1 hour at $125). A user may override, and must record who, when, and why.
- **Deposits and payments** are manual: date, amount, method, and an optional note. Deposits count toward the amount paid. **Before an invoice exists, a deposit shows as a credit on the customer.**
- **Amount due** (once invoiced) = invoice total (using billed labor) − deposits − payments. If this is positive, the customer **balance is negative** (they owe that amount). When fully paid, the invoice is marked Paid and the customer balance is **$0 or a positive credit**.
- There is **no bank feed**.

## Promotion rules

1. **Estimate → Quote** requires a customer and at least one part, labor, or service line. Otherwise the user gets a clear message and the stage does not change.
2. **Quote → Sales Order** requires a recorded customer approval (who / when / how) and a collected deposit that meets the required amount, or a recorded override. If the quote has labor or a service, a technician must be assigned and a date/time must be scheduled. The sales order is **assigned to that technician**. The technician also gets a full copy of the sales order (TimeChex will show this later; the CRM is the source of truth). **AOM Shop** is the assignee only when no technician is assigned.
3. **Parts need ordering is a flag, not an assignment.** Each part has an order status: none, needs ordering, ordered, or received. The flag is visible on the CRM and on the technician’s copy (`techFlags.partsNeedOrdering`). Work can start without every part in hand, so the flag is **independent of progress**: a sales order can be In progress (or Needs scheduling, or Ready for invoicing) **and** have parts flagged. The shop does not reassign the sales order to AOM Shop just because parts need to be ordered. There is no automatic $0 “Order parts” labor line.
4. **Sales Order → Invoice** is triggered when a timesheet entry is marked **Job Complete** (or the manual “Mark job complete (from timesheet)” stand-in). A review screen walks the history and shows **quoted vs worked labor hours** and the labor balance, with an editable **hours to bill** (default = worked; quoted if nothing was worked). The invoice total uses billed hours. The billing decision is written to the history log.
5. **Invoice → Archive** when the amount due is $0 or the customer has a credit.

## Timesheets (TimeChex hooks)

Timesheet entries live on the **sales order** as a **log**. Entries added by hand or from a TimeChex backup do not change labor lines. A timesheet file imported with *Import TimeChex timesheet* adds log entries too and feeds the labor balance (see *TimeChex link files* below); it never adds labor lines. Each entry can flag “needs parts” or “extra labor,” and can carry **Job Complete**. When the invoice is created, the shop compares quoted hours with recorded timesheet hours and chooses hours to bill. Entries can be added by hand in the CRM, and TimeChex posts to the same `timesheets[]` list using the document’s `punchId` or `jobNumber`. TimeChex shows the technician a full copy of the sales order including the **parts need ordering** flag (`techFlags`).

### Timesheets page and TimeChex import (updated Nov 30, 2026)

Techs punch in on the **TimeChex phone app**, not on the shop CRM computer. The CRM **Timesheets** page (`show('timesheets')`, also opened from the TimeChex app-switcher button) is the office view of those hours: sectioned by employee (Bill, Dora, Jeremy, Michael), then by day (newest first), then by customer / sales order. Each employee header shows total hours for the selected period, billable job hours, shop / non-billable hours, and break time.

Job time lives on the sales order as `jobs[].timesheets[]` (saved to both `aom_jobs` and `aom_docs`). Shop / non-billable time and breaks that are not tied to a job live in `aom_shop_timesheets` and never become invoice labor. **Import from TimeChex** accepts a TimeChex 1.0 book (`kind: "timechex-book", version: 1, profile, sheets, punches, timestamps, customers, jobs, parts`) or a `timechex-hours` packet (`format` or `kind: "timechex-hours"`, with `lines` / `punches` / `hours`). Entries are matched to a CRM job by SO / WO / job number (`SO-10004`, `J-10004`, or the numeric job number when it is 5+ digits or has a prefix) or by the document’s `punchId`. Unmatched entries are kept in `aom_unmatched_timesheets` so they can be attached to a job by hand. Re-importing the same book is deduped by TimeChex punch / range UUID (stored as `importIds[]` and in `aom_timechex_import_ids`).

Extended timesheet fields (all optional, older entries stay valid):

```
timesheets[] {
  id, date, tech, hours, notes, needParts, extraLabor, jobComplete, source,
  techId, start, end,           // start/end are HH:MM on `date`
  kind,                         // job (default) | shop | break
  shopTask, laborIndex, laborDesc,
  billable,                     // false for shop time and breaks
  parts[] { qty, desc, sku },   // parts logged from TimeChex
  punchUuid, importIds[],       // TimeChex punch / range UUIDs (dedupe)
  createdAt, editedAt,
  editLog[] { at, by, field, from, to }
}
source: mock | manual | migration | timechex | timechex-manual | timechex-import

aom_shop_timesheets[]          // same shape, kind: shop | break, billable: false
aom_unmatched_timesheets[]     // imported entries that did not match a CRM job yet
aom_timechex_import_ids[]      // punch / range UUIDs already imported (never double-count)
```

Hours are saved to the nearest minute (two decimal hours). Editing a note is always allowed. Hours / start / end cannot be changed once the sales order has been invoiced or archived; the billed hours on the invoice review stay in charge.

The TimeChex phone app will later read and write this same `timesheets[]` list using the document’s `punchId` or `jobNumber`. Until that wiring is in place, hours are imported from a book / JSON file on the Timesheets page, and can still be added by hand on a sales order or on a tech’s Hours log. AOM Shop is a job bucket, not a person, and does not get a timesheet section.


### TimeChex link files (added Dec 9, 2026)
Two plain JSON files go between the CRM and the TimeChex phone app (email them; no sync yet).

**Job list, CRM → TimeChex** (`timechex-jobs` v1, `TimeChex-jobs-YYYY-MM-DD.json`, Timesheets page → *Send to TimeChex*):
`{ format:"timechex-jobs", version:1, generatedAt, source:{id, app:"AOM CRM", shop}, jobs:[…], closed:[{so, number, reason}] }`.
- `jobs` = every open Sales Order with labor or service on it (`docStage === "Sales Order"`, not merged, `hasLaborOrService`):
  `{ so (docNum, e.g. "10004"), number (displayJobNumber, "SO-10004"), customer, boat, motor, location (boat location),
  description (labor/service lines, else work groups), status (subState), techs, scheduled, parts:[{qty, desc, sku, status:orderStatus}], requests (open techRequests) }`.
- `closed` = numbers that are Invoice (`invoiced`), Archive (`archived`) or merged. TimeChex also closes any job from this
  `source.id` that is missing from a newer list (e.g. a sales order moved back to Quote).
- `source.id` is made once and kept in `aom_source_id`. The last send is kept in `aom_timechex_sent` (shown on the page).
- One file is a full snapshot. TimeChex ignores a file older than the last one it loaded.

**Timesheet, TimeChex → CRM** (`timechex-timesheet` v1, `TimeChex-timesheet-<worker>-<from>[-to-<to>].json`, Timesheets page → *Import TimeChex timesheet*):
`{ format, version:1, id, generatedAt, app, worker:{name}, from, to, rounding, numberLabel, days:[{date, exactHours, roundedHours}], entries:[…], totals:{exactHours, roundedHours, unlinked} }`.
Each entry: `{ id, date, customer, shop, so, linked, number, work, start, end, running, exactMinutes, exactHours, roundedHours, breakMinutes, status, statusLabel, finished, parts:[{name, qty}], notes:[], requests:[{kind, text}], ranges }`.
`roundedHours` follow the TimeChex rounding setting (per customer per day; balanced mode gives Shop the difference), split across sessions of the same customer that day.
The file format did not change when the labor balance was added (Dec 9, 2026).

Import rules: a preview is shown first. Match is by `so` = `docNum` (non-merged, Sales Order preferred), then by `number`.
- Matched → one entry on `jobs[].timesheets[]` (`id "ts-tcx-…"`, `source:"timechex-timesheet"`, `hours` = rounded, `exactHours`/`exactMinutes` kept,
  `requests`, `jobComplete` = finished). **No labor line is added.** The entry is the worked-time log (who, date, exact and rounded hours) and counts in the labor balance.
  New requests are added to `jobs[].techRequests` (`{kind, text, from, date, resolved:false}`) and to history. Finished → `jobComplete = true` → "Ready for invoicing".
- Shop → `aom_shop_timesheets` only (never billable). No match → `aom_unmatched_timesheets` (attach from the "Not matched" list; attaching only adds the log entry). Still running → skipped.

**Labor balance** (computed, never stored; `TimeChexLink.laborBalance(job)`):
- `quoted` = sum of the sales order's quoted labor lines (`labor[].hours`, not "Order parts", not `fromWorked`). `worked` = sum of `timesheets[].hours` that are billable job entries (TimeChex, hand-added, or Techs page).
- `balance = worked − quoted`. The quote starts the balance below zero; each timesheet adds to it. Shown in plain words, never with a minus sign:
  `1h 30m under quote` (green), `2h over quote` (red), `Right on quote`. Time is written like `4h`, `1h 30m`, `45m`.
  No quoted labor: `Xh worked, no labor quoted`. No labor and no time: nothing is shown.
- Where it shows: the Labor block of the sales order (card with Quoted, Worked so far, Balance, and the worked-time log), a badge on the Work list and board cards (sales orders only), and Invoice review.
- Once invoiced the card shows the snapshot taken at invoicing (`billing.quoted`, `billing.worked`).

**Billing on a sales order** (`jobs[].billing`, additive):
```
billing { adjusted,      // hours to bill differ from the default (worked, or quoted when nothing was worked)
          hours,         // hours to bill
          note,          // "Why different"
          workedAt,      // worked hours when the draft was saved
          final,         // true once the invoice is created; then quoted/worked/billedAt are the snapshot
          quoted, worked, billedAt }
tcxFlags[] { kind:"changed"|"added", entryId, text, pending:{hours, exactHours, exactMinutes, start, end}, at }
labor[] { …, fromWorked:true }   // only when nothing was quoted: one line made at invoicing from the billed worked hours
```
- **Invoice review** has one row ("Labor to bill") with Quoted, Worked, Balance, editable **Hours to bill**, one-tap **Bill worked** and **Bill quoted**, and a **Why different** note shown only when billed ≠ worked.
  Default hours to bill = worked; if nothing was worked yet it starts at quoted (so a sales order with no time does not bill 0).
  Draft hours are saved to `billing` while typing, so a later import knows billing was already adjusted.
- Row choice: with **one** quoted labor line the row is that line. With **several** quoted lines it is one combined row (worked time belongs to the job, not to a line, so splitting it would be a guess).
  `distributeBilled` keeps each line at its quoted hours and puts the difference on the last line (spilling back to earlier lines if it would go below 0), so every invoice line has clean numbers and keeps its own rate.
  With **no** quoted labor the row is "Labor worked (no labor was quoted)": billing hours > 0 adds one labor line at the shop Tech rate (`fromWorked`); 0 adds none.
- Creating the invoice sets `labor[].billedHours` from the distribution (the invoice and totals already use billed hours), writes `billing.final`, and writes "Labor billing decided" to history with quoted, worked, billed, and the reason.
  Moving an invoice back to Sales Order clears `billedHours`, `billing`, and `fromWorked` lines.
- **No double billing:** worked time never becomes its own labor line. The invoice labor is the billed hours, once.
- Re-import: the same file again changes nothing. Changed hours update the same log entry while billing is not adjusted (the balance follows). If billing was already adjusted or the sales order is invoiced,
  the log is **not** overwritten: the change is kept in `tcxFlags` (`pending`), history says "TimeChex hours changed, needs a look", and the sales order shows **Use TimeChex hours** / **Keep log hours**.
  A brand-new entry on such a sales order is added and flagged `added`.
- Older versions (Dec 9, first version) made separate `source:"timechex"` labor lines. They are removed at load ("Labor lines from TimeChex removed" in history); the time stays in the log.

## Moving back a stage

A record can be moved back one stage at a time, as long as it has not been merged into another sales order. Estimates cannot move back. The button and the confirmation dialog always name the target stage: “Move back to Estimate,” “Move back to Quote,” “Move back to Sales Order,” or “Move back to Invoice.” A reason is required and is written to the history. Deposits, payments, and timesheets are never deleted.

- **Quote → Estimate:** The record becomes an estimate. Any recorded approval is cleared, because the quote may change before it is sent again.
- **Sales Order → Quote:** Recorded approval is cleared and must be captured again before the record can become a sales order. Deposits stay on the record and still show as a credit on the customer. The technician and schedule are kept, but marked tentative until the schedule is saved again or the record is promoted to a sales order. The job-complete flag is cleared. Timesheets stay attached.
- **Invoice → Sales Order:** Lines are open for editing again. Payments stay. Hours chosen on the last invoice review are cleared so the next review starts from the quoted hours. The invoice number is kept for reuse. The archive date is cleared.
- **Archive → Invoice:** The file becomes an open invoice again, even if it is marked paid, so a reversed payment or a balance change can be recorded. Payments stay. The archive date is cleared.

Balances are recomputed from the stage and the payments that remain on the record.

## Combining sales orders

A customer may start added work as a **separate quote**. That quote still needs its own approval and deposit, then becomes a sales order, and can be **merged into an existing sales order**. Merge moves lines, deposits, approvals, timesheets, and history into the target, and keeps a pointer (`mergedFrom` / `mergedInto`) so nothing is lost.

## Scheduling (ShopChex hooks)

`assignedTo` (primary tech name), `assignedTechId` (primary tech id), `assignedTechIds` (every assigned tech id), and `schedule.start` are the fields ShopChex should read to place work on the yard and on the calendar. A job can be assigned to more than one person; it should appear for each id in `assignedTechIds`. The CRM is the source of truth for the document; ShopChex displays it and never writes to it.

**ShopChex Phase 1 placement (read-only, no new fields):** for the picked day, jobs that pass the Calendar rule (quote, sales order or invoice with `schedule.start` on that day; not estimates, archived or merged) fill Bay 1, Bay 2, then three work stands, in time order (any-time jobs last). Several jobs on one boat share one boat. Remaining yard spots show active boats whose `location` mentions "shop" or "yard" right now (status: In Progress / Waiting / Ready for pickup / Stored). The boat is found by `boatId`, then by name. Placeholder hull length comes from the boat's `size` in feet (default 20 ft). The floor pad and label edge use the first real tech's color. 3D look fields (hull type, color, etc.) are NOT added yet — waiting on Michael's approval. **Real-site layout (Dec 16):** same read-only rule; In Progress boats at the shop take a free bay/stand, other shop/yard boats go to zone C (customer strip by Route 50). No fields added. **Site corrections (Dec 16, t157u):** building 1 is packed full with no inside workspace, so day jobs fill the 8 outdoor work stands south of the shop, then zone C; In Progress boats at the shop take a free work stand. Still read-only, no fields added.

Technician roster: **AOM Shop**, **Bill**, **Dora**, **Jeremy**, **Michael**.

## Customers, boats, and motors (profiles, added Nov 29, 2026)

**Core rule.** Customers, boats, and motors are independent profiles. A record (estimate → archive) points at them by ID. Profiles can be attached and detached, and every change is dated and kept. **Nothing is deleted** — boats and motors are marked Sold or Retired instead. Code: `profiles.js`, `profiles.css`. Storage: `aom_customers`, `aom_boats`, `aom_motors` (plus `aom_profiles_v` = migration version).

### Customer (`aom_customers`)
```
id, customerNumber (C-10001, C-10002 … in order), name, phone, email, address,
notes, created, log[] {at, event, detail, by}
```
Balance is **calculated**, never stored: invoices count against it (negative = owes AOM), deposits before an invoice show as a credit, $0.00 = settled. Boats and motors are found by `currentCustomerId` on the boat/motor, not stored on the customer.

### Boat (`aom_boats`)
```
id, name, year, brand, model, size, keysCode, location, trailerStatus, hullNumber, notes,
currentCustomerId (or null),
status: Active | Sold | Retired, statusDate, statusNote,
owners[]  {customerId, from, to, reason, endReason}   // dated ownership history ("to" blank = current)
history[] customer ids (older field, kept for compatibility)
log[]     {at, event, detail, by}
```
- **Hull number:** unique (compared ignoring case, spaces, dashes). A boat with no hull or registration number gets `AOM-HULL-#####` and shows a "Temporary hull #" flag. Typing the real number later replaces the temp, logs it, and updates saved copies on records. History stays.
- A boat's motors are **not** stored on the boat; each motor points at its boat.

### Motor (`aom_motors`)
```
id, year, brand, model, hp, type: Outboard | IO | Inboard, prop: RH | LH,
setup: Single | Twin | Triple | Quad | Penta  (Single default; updates from the count of active motors on the boat),
position: Single | Port | Starboard | Center | Port outer | Port inner | Starboard inner | Starboard outer ("" when loose),
sn, family, notes,
currentCustomerId (or null), currentBoatId (or null = loose motor),
status: Active | Sold | Retired, statusDate, statusNote,
owners[]   {customerId, from, to, reason, endReason}
installs[] {boatId, position, from, to, reason, endReason}   // every boat it has been on
hours[]    {date, hours, source (Drop-off | Entered | Repower …), recordId, note}
history[]  customer ids (compatibility), log[]
```
- **Serial number:** unique (same comparison). Blank = `AOM-TEMP-#####` with a "Temporary serial" flag. A duplicate shows the motor on file, its owners, last hours, and its service history, so the shop knows this exact engine was worked on before. The shop uses the motor on file; a second copy is not created.
- A motor on a boat takes the boat's owner. A loose motor keeps its own owner.

### Attach, detach, transfer
- Boat ↔ customer: attach, detach (no owner), **transfer to new owner** (motors go with the boat), mark sold (to a customer = transfer; otherwise status Sold, owner entry closed), retire, put back in service.
- Motor ↔ boat: put on a boat (with position; a taken position is refused), move to another boat, take off a boat (becomes loose). Motor ↔ customer: attach, detach, transfer, sold, retired.
- **Old records stay with the customer who owned the boat at the time.** The boat's and motor's service history follows the profile to the new owner.

### On records (estimate → archive)
```
boatId            // one boat (optional)
motorIds[]        // one or more motors (twins, triples…); motorId = motorIds[0] for older code
intakeHours[]     {motorId, hours}   // hour meter at drop-off; also written to motor.hours[]
unitSnapshot      {takenAt, boat {...}, motors [{id, position, sn, hours, ...}]}
boat, motor, sn   // display text, kept in sync from the profiles
```
- **Snapshot:** when a quote becomes a sales order, a copy of the boat and motor details is saved on the record. The record page and the invoice read the copy from then on, so a later repower, sale, or edit does not change old work. Records that were already sales orders or later when this shipped got a copy from the profiles (`unitSnapshot.backfilled = true`).
- New Estimate picks customer → that customer's active boats → motors on that boat (all checked) plus their loose motors, with an hours box per motor. New boats/motors can be added right there; a matching hull/serial uses the one on file.
- Service history = records whose `boatId` / `motorIds` point at the profile.

## Parts and inventory

Parts live in `aom_parts` (seed version flag `aom_parts_v` = 4). TimeChex and ShopChex should read the same catalog and the same sales-order line flags.

```
id, brand, category, productName, description, qtySize, sku, upc
cost, price                  // shop cost and sell price
qtyOnHand                    // number on the shelf; 0 is allowed
reorderPoint                 // optional; blank means inventory is not auto-tracked
inventoryStatus              // untracked | in stock | low | out | on order | needs ordering
bin                          // optional free-text location (the shop does not use formal bin numbers)
vendorId                     // points at aom_vendors; supplier is kept in sync with the vendor name
supplier, supplierSku        // supplier is the vendor display name
source                       // new | nos | used   (new = ordered from a vendor; nos = new old stock; used = salvaged from a donor motor)
countVerified                // for NOS: false/absent means Count not verified; true once counted
manualUrl, partsUrl          // optional links; left blank until the shop provides them
alts[]                       // alternate part numbers
supersedes[]                 // older numbers this part replaces
supersededBy                 // newer part number to use instead
onOrderQty                   // qty marked ordered on the catalog item itself (not on a sales order)
sampleData                   // true when cost, price, or qty came from the sample seed
stockLog[]  { id, at, type, qty, onHandAfter, reason, recordId, jobNumber, by, note }
                             // type: received | used | adjusted. Never deleted.
```

If status is left on **untracked** (the default) and a reorder point is set, the displayed status is derived: qty 0 → out, qty at or below the reorder point → low, otherwise in stock. If there is no reorder point and qty is 0, the item stays **Not tracked yet**.

**Sales-order stock.** When a quote becomes a sales order, each catalog part line is taken off the shelf immediately: `qtyOnHand` drops by the line qty and can go below zero. A negative on-hand count is shown in red as **Short X** and means the part needs ordering. Receiving a vendor order adds the qty back (for example, −1 becomes 0). Every move is written to `stockLog` (type `deducted` for the sales order, `received` from a vendor, `returned` if a sales order is moved back to a quote or a line is removed or changed). Line flags: `stockDeducted`, `stockDeductedQty`, `stockDeductedPartId`. Merging sales orders does not deduct a second time. AOM Yard and used/salvaged lines with no catalog part do not touch stock. Estimates and quotes do not change stock.

**Needs ordering** (Parts tab, hub count, Inventory tile) comes from two places, grouped by vendor (AOM Yard is excluded):
1. Approved sales orders with `parts[].orderStatus` of `needs-ordering` or `ordered`.
2. Catalog items below zero, or at or below their reorder point.

Parts on open estimates and quotes stay a quieter reference: a collapsible “On estimates & quotes (not approved)” list on the catalog tab. They move into Needs ordering only after the quote becomes a sales order.

**Mark ordered / Mark received** on a sales-order line updates `orderStatus`. Received adds enough quantity to fill a short (or the arrived qty) and writes a `received` stock-log entry (`stockReceived` on the line prevents a double count). Anyone can adjust a count if they type a reason; the change is written to the log, which is never deleted. A catalog part that is on a job or has history cannot be deleted.

**Non-catalog (generic) parts.** A line is “not in the catalog” when it has no `catalogId` and does not match a catalog item by SKU or exact name, **except** used/salvaged lines (`source: used`). Salvaged parts pulled from a donor motor often have no part number (for example, a starter pull cable) and do not need a catalog entry, so they stay off the **New parts to add** list. Optional line fields: `donorNote` (where it came from). A **new** line from a vendor (`source: new`) needs both `vendorId` and a part number (`sku` / `partNo`) before the quote can become a sales order or the line can be marked ordered. Optional line flags: `generic: true`, `stockReceived`, `stockDeducted`, `cost`, `priceSuggested`.

**Vendors** live in `aom_vendors`:

```
id, name, accountNumber, website, phone, email, rep, notes, active, markupPct
```

Seeded names (contact fields left blank): **Mesco**, **Donovan Marine**, **boats.net**, **Amazon**, and **AOM Yard**. AOM Yard is for used and salvaged parts pulled from donor motors on the property. Used/salvaged lines default to AOM Yard. AOM Yard never appears in Needs ordering and does not require a part number. The other vendors are shops the team orders from. `markupPct` is an optional override of the shop default.

**Suggested markup.** The shop standard (`defaultMarkupPct`, starting at 25) lives on the Company page in `aom_company`. `aom_parts_settings` still holds `categoryMarkup` (and a copy of the standard so older builds keep working). `placeholder` is false — 25% is the shop standard, not a placeholder. Entering a cost on a line suggests a price at that percent. The price is always editable. The line shows the margin and a gentle warning if it is priced at or below cost. A vendor or a category can override the 25% standard.

**New old stock** stays in the regular catalog with `source: nos`. The catalog can be filtered by source. NOS items show a **Count not verified** marker until someone counts them (`countVerified: true`).

**Sample seed.** The built-in catalog includes realistic outboard parts (Yamaha, Mercury, Suzuki, Honda, Sierra, LiquiMoly, NGK, and so on) with placeholder stock counts, costs, and prices, clearly marked as sample. These are not the shop's real numbers. A sample sales order `j-mixed` (J-10010) shows a salvaged line with no part number (vendor AOM Yard), a new-old-stock line, and a new line from Mesco, with prices suggested at 25%.

## Calendar

The Calendar page (`calendar.js`) is the shop-wide schedule. It reads the same documents, technician roster, time-off entries, and shop hours as the rest of the CRM — nothing is stored twice.

- **What appears:** quotes, sales orders, and invoices that have `schedule.start` (not estimates or archived records). Shop-only events (closed days, training, and so on) still live in `aom_calendar_events` (`id, title, start, end, note, tech`).
- **Views:** Week (default; Monday–Sunday, with Monday–Saturday as normal shop days and Sunday subtly shaded as a usual day off, still usable). Each day splits jobs into **Any time that day** and **Timed jobs** (sorted by start time), and shows **Tech Time Off** banners such as "Bill — Off after 12:00 PM" or "Bill — Full day off". Month view is a full-month grid with job pills (color-coded by tech) and time-off tags; clicking a day opens Day by Tech, clicking a job opens the job panel. Day by Tech is a single day in columns for each tech (Bill, Dora, Jeremy, Michael, AOM Shop).
- **Filters:** previous / today / next; filter by tech or stage (Sales Orders, Quotes / Tentative, In Progress, Completed); toggles to show or hide quote/tentative jobs and completed jobs.
- **Unscheduled queue:** the same list as the Techs page (`jobsNeedingAssignOrSchedule`) — open sales orders and quotes with labor that still need a date or a real person. Jobs sitting with AOM Shop stay in this list until someone is picked, even if they already have a date.
- **Scheduling from the calendar:** clicking a job opens a side panel to view details, jump to the Work record, or reschedule / reassign (date, any time vs a specific clock time, one or more techs) using the same Time Off / Sunday amber warning as the Techs page (`scheduleConflicts` / `scheduleConflictsAll`). Warnings check every assigned tech and name whoever is off. Clicking an empty day, or **+ Add Time Off**, lets you schedule a job from the queue onto that day or add a `techs[].timeOff` entry. Warnings never hard-block a save.
- **More than one tech:** a job assigned to two or more people (for example Bill and Jeremy) shows in each of their Day by Tech columns, with a small "with Jeremy" / "with Bill" badge. Week and month pills show every assigned tech's color dot. Filtering by any of those techs shows the job. The Techs page lists the job under each assigned person.
- ShopChex (Phase 1, `shopchex.js`) reads the same `assignedTo`, `assignedTechId`, `assignedTechIds` and `schedule` fields as the Calendar. The Calendar header has "Open in ShopChex (3D)" and each job drawer has "Show in ShopChex (3D)". Time off is not drawn in 3D yet.

## Company profile

Shop-wide settings live in `aom_company` (version flag `aom_company_v` = 2). This is the one place other pages read for business info, hours, pricing defaults, document wording, numbering, payment methods, and the tech roster. Every change is appended to `history[]` (`id, at, event, detail, reason, by`). Entries are never deleted.

```
businessName, logo, website, taxId, notes
street, city, state, zip, address          // address is the display line built from the parts
phones[] / emails[]  { label, value, primary }
phone, email                               // always mirror the main phone / email
hoursByDay  { mon..sun: { open, close, closed } }
hours, hoursNote                           // hours is a short summary for invoices
defaultMarkupPct                           // shop standard, starting at 25
laborRates  { tech, bench, sea }           // defaults 125 / 100 / 150
depositRule, depositLaborHours             // parts-or-labor; hours default 1
taxEnabled, taxRate, taxApplies, taxLabel  // on by default: 6% on parts only (not labor or services)
cardFeeEnabled, cardFeePct                 // on by default: 3% fee on card payments only
shopSuppliesFee / environmentalFee         { enabled, type: flat|pct, amount, label }  // both off by default
paymentTerms, paymentTermsDays, invoiceTerms, invoiceFooter
jobPrefix, invoicePrefix, stagePrefixes, nextJobNumber
paymentMethods[]
techs[]  { id, name, active, locked, color, role, phone, email, hourlyRate, availability, timeOff, notes }
                                       // locked is used for AOM Shop; availability is { mon..sun: true|false }; timeOff is dated unavailability (see Technicians); phone, email, hourlyRate, role, and notes stay blank until entered
files[], folders[], links[], history[]
```

Known values today: business name **American Outboard Motors**, city **Cordova**, state **MD**. Street address, ZIP, phone, email, website, tax ID, and shop hours stay blank until they are entered — nothing is invented. A logo can be stored as a data URL. Older records that only had the previous default street line are treated as city and state only.

## Technicians, assignment, and timesheets

The roster is one list, stored in `aom_company.techs` and shown on both the **Techs** page and **Company → Team**. Seeded names, all active: **AOM Shop**, **Bill**, **Dora**, **Jeremy**, **Michael**. Phone and email start blank — nothing is invented. Inactive names are hidden from new assignment dropdowns but stay on past jobs. AOM Shop cannot be turned off; it is the shop / unassigned pool for work that does not yet have a person.

```
id, name, active, locked, color, role, phone, email, hourlyRate, notes
availability  { mon, tue, wed, thu, fri, sat, sun }   // typical days available; default Mon–Sat on, Sunday off
timeOff[]  { id, date, kind, from, to, note }
  // kind: full | partial. date is YYYY-MM-DD.
  // full: the whole day is unavailable (from/to left blank).
  // partial: unavailable from `from` (HH:MM) to `to` (HH:MM). If `to` is blank, they are off after `from` (for example off after 12:00). If `from` is blank and `to` is set, they are off until `to`.
```

`hourlyRate` is an optional override. When it is blank, labor uses the shop Tech rate from Company settings.

Time off never hard-blocks a booking. The CRM shows an amber warning, and still lets you save, when: the date is a Sunday (or another day the tech does not usually work); they have a full-day time-off entry on that date; or they have a partial-day entry that overlaps the job time — including when the job is set for any time that day. ShopChex and the Calendar page should read `techs[].timeOff` and `techs[].availability` the same way.

AOM Shop is the unassigned pool. Sales orders that are still assigned to AOM Shop stay in the Unassigned / Needs scheduling queue until a real person is picked, even if they already have a date.

### Assignment and schedule on a document

- `assignedTo` is the primary technician name (a name from the roster, or blank / AOM Shop when unassigned). `assignedTechId` is that person's id. Both stay in sync with the first real person in `assignedTechIds`.
- `assignedTechIds` is the full list of assigned technician ids. A job can have one, two, or more people. Techs named on `labor[].tech` are included when they are not already on the list. If no real person is assigned, the list is empty or contains only AOM Shop, and the job stays in the Unassigned / Needs scheduling queue.
- `schedule.start` / `schedule.end` are the date and time ShopChex will show. `schedule.window` is `any` (any time that day; `allDay` is true, and `start` is stored as that date at 12:00 so the calendar day is stable) or `timed` (a specific clock time, with an optional `end` or `durationHours`). Older records that used morning / afternoon / all-day blocks are treated as a specific time, except all-day, which is treated as any time that day.
- `schedule.tentative` is true when a sales order is moved back to a quote; the techs and date are kept until someone saves them again.
- A labor line may have its own `labor[].tech`. If that field is blank, the line uses the primary `assignedTo`. Saving the assignment can also fill blank labor-line techs with the primary tech.
- Quote → Sales Order still requires a technician and a scheduled start when the record has labor or a service. A date with `window: any` counts as scheduled. Time-off and Sunday warnings check every assigned tech.

TimeChex will read and write `timesheets[]` on the sales order (`id, date, tech, hours, notes, needParts, extraLabor, jobComplete, source`). Until that app is connected, the Techs page and the sales order can accept a manual entry. Hours logged on the Techs page are this same list.

The Techs page also keeps an editable list of manuals and parts sites in `aom_tech_links`:

```
id, category, label, url
```

Official manufacturer home pages may be seeded when they have been checked. Categories without a known URL are left blank. Do not invent URLs.

## Printable invoice (added Nov 29, 2026)

- Print view: `invoice.html?id=<doc id>` (Letter size, opens in a new tab). For **Invoice** and **Archive** records the layout is unchanged (record page, Invoice document page, invoice review, including `&draft=1&bh=<line>:<hours>,...` unsaved preview). The same URL also prints **Estimates** (`EST-…`) and **Quotes** (`QTE-…`) with the same Letter design, tailored by stage. Estimate and Quote Work pages have **Print / Save PDF** and **Prepare to send** (a copyable email/text summary plus a `mailto:` link when the customer has an email; there is no email-sending backend). Printed estimates and quotes never include a payment remittance stub or a PAID stamp, and they never show past owners’ history.
- **Estimate** print: clear ESTIMATE banner, “Non-binding estimate — final price may vary based on inspection and parts availability,” Estimated Total (or low–high range), and a “Valid for 30 days” date (through today + 30 days, or `validUntil` if set).
- **Quote** print: clear QUOTE banner, valid-until date, Estimated Deposit required to schedule (parts cost, or 1 hour of labor), and a Customer Approval signature & date box: “I authorize American Outboard Motors to perform the work above and agree to the deposit & terms.”
- Optional fields the invoice reads (all optional; nothing breaks if missing):
  - `labor[].tech` — technician for one labor line (defaults to `assignedTo`)
  - `invoiceNotes` — "Notes for the customer" typed in the print view (saved to that record only, with a history entry)
  - `boatId`, `motorIds` / `unitSnapshot` — the invoice prints the saved copy (or the live profile before a sales order). Twins and more print one row per motor (position, model, serial, hours)
  - `engineHours` (on the record) — shown only when present; per-motor hours come from `intakeHours` / the snapshot
- Company profile (`aom_company`) fields the invoice reads: `businessName`, address parts / `address`, main `phone`, main `email`, `website`, hours summary, `hoursNote`, `logo`, `invoiceTerms` (one term per line; blank = standard wording), `invoiceFooter`, `paymentTerms` (label, default "Due on receipt"), `paymentTermsDays` (sets the due date; default = invoice date), and `paymentMethods` (printed on the invoice and used in payment menus). Each contact field is hidden when blank.
- Sales tax is **6% on parts only** (not labor or services), on by default from Company settings. It is included in estimate, quote, sales order, and invoice totals, and in the printed invoice totals box ("Sales tax (6% on parts)").
- Card payments add a **3% fee** on the amount paid (the percent is editable in Company settings). Cash and check have no fee. The printed invoice shows the total, then a line such as "Card payments add a 3% fee: $X (total by card $Y)". When a payment or deposit is recorded with method Card, a separate `kind: fee` line is stored for 3% of that chunk (`parentPaymentId`, `paid: true` because it is charged with the card). Principal payments and fees are tracked separately so the remaining invoice balance stays correct with partial payments.

### Round 2 additions (Nov 29, 2026)
- **Kicker / trolling motors:** `motor.position` can be `Kicker` or `Trolling motor`. These are listed on their own and do NOT count toward Single/Twin/Triple (`mainMotorsOn`, `setupLabel` → e.g. "Twin + kicker"). New Estimate leaves them unchecked by default.
- **Several contacts:** `customer.phones[]`, `customer.emails[]`, `customer.addresses[]`, each `{ label, value, primary }`. `customer.phone/email/address` always mirror the primary one (the invoice reads these).
- **Engine hours:** `motor.hours[]` = `{ date, hours, source, recordId, by, note }`. Latest hours = newest reading. Hours since last service = latest − hours at the last finished record (stage Invoice or later).
- **Records with no unit:** `boatId: ""` and `motorIds: []` is valid (parts or counter work). A boat with zero motors and a loose motor with no boat are valid too. Record pages show one plain line; the invoice leaves out the Boat/Motor box entirely, or titles it "Boat" or "Motor" as fits.
- **Privacy:** past jobs from earlier owners show only inside the CRM. Invoices, estimates, and quotes print only that record's own data.
- Seed version flag `aom_profiles_v` = 2.

## Estimate parts: unknown vendor, notes, parts markup, saved part rows (Dec 10, 2026)
Additive fields only; older records load unchanged.
```
parts[] { …, vendorUnknown: true,   // "Unknown vendor" picked. vendorId stays "". Never added to the vendor list.
          vendorHint,               // optional "Vendor name or where to look", kept on this line only
          priceTyped: true }        // the price was typed in by hand, so a markup change leaves it alone
jobs[].partsMarkupPct               // parts markup % for this record. Missing = shop markup from Company settings.
```
- **Unknown vendor:** the part's Vendor picker has "Unknown vendor" right under "No vendor". Picking it shows an optional "Vendor name or where to look" box. On the parts-to-order list (Parts page → Needs ordering) these lines are grouped first under **Vendor needed**, with "Where to look". Once the record is a **Sales Order**, the line shows **Add this vendor to my vendor list**: it adds the hint name as a new vendor (or picks it if that name is already listed) and sets it on the line. Picking a real vendor in the picker also clears the unknown flag.
- **Notes:** the old "Donor motor / note" box is now **Notes**, hint "Anything to remember: donor motor, customer requests, access, etc." It shows on every part line, not only used/salvaged ones. Same field `donorNote`. It is not printed on the estimate, quote, sales order, or invoice.
- **Parts markup:** a "Parts markup %" box sits at the top of the Parts section on the New Estimate form and on the estimate, quote, and sales order. It starts at the shop markup. Changing it reprices part lines that are priced from cost (price came from cost × markup, or no price yet). A price typed in by hand (`priceTyped`, or a price with no `priceSuggested`) stays. If a vendor or category has its own markup, that one is still used for its lines. It is stored on the record, so it carries from estimate to quote to sales order to invoice.
- **Saved part rows:** each part line has **Done**. After Done it folds into one compact row: name, part #, vendor, qty × price, total, with **Edit** and ×. New lines open in edit mode. Saved records load as compact rows. Done and the record's own save read what is typed even if the box never lost focus. On the New Estimate form the inputs stay in the page when folded (hidden), so Save estimate keeps them.
- **Buttons:** "+ Part" is now **Add part from my list** (a blank line; type or pick a part from the catalog as you type). "+ Generic part" is now **Add a part not on my list** (a blank line marked not in catalog; on a saved record it no longer asks for the name in a pop-up).
- **Miscellaneous:** an **Add miscellaneous** button next to the part buttons adds a line named "Miscellaneous" (`misc: true`, `priceTyped: true`). Its price is always typed by hand and is never changed by the markup. The line shows "Suggested: $X (5% of the bill)" with a **Use suggested** button. Changed Dec 10, 2026 (t124u): the suggestion is now 5% of the whole bill before tax. The base is labor (low end when labor is a range) + services + parts + any shop supplies and environmental fees figured on that, leaving out Miscellaneous lines so it does not count itself. Tax and the card fee are added after everything else, so they are left out. On the New Estimate form the base is read from the typed labor, service and part rows, and the hint updates as they are typed.
- **Scroll:** re-drawing the same record (after a change on a line) keeps the scroll position instead of jumping to the top.

- **Version:** header shows v13 (Dec 10, 2026).

## One Add part button, one-time parts, price wording (Dec 10, 2026, t126u)
- **One "Add part" button** on the New Estimate form, estimates, quotes and sales orders. The old "Add a part not on my list" / "+ Generic part" button is removed, and the generic-part name popup can no longer be reached.
- The part name box searches the saved parts inventory as you type. Picking a suggestion fills the name, part #, vendor, source (if empty), purchase price and customer cost, and links the line to that inventory part (`catalogId`).
- A typed name that exactly matches a saved part counts as that part. A typed name that matches nothing stays a **one-time part** on that document only and is flagged `generic: true` (not in catalog), the same flag the old "not on my list" button set. If the name (and part #) of a linked line is changed so it no longer matches, the link is dropped. No new fields.
- A one-time line shows "One-time part" with an optional **Save to my parts inventory** button. Nothing is added to the inventory unless that button is tapped. The button adds a catalog part (`parts[]`) with the name, part #, vendor, purchase price (`cost`) and customer cost (`price`), qty on hand 0, then links the line (`catalogId`) and sets `savedToInventory: true` so the line shows "Saved in my parts inventory". If the part is already in the inventory, the line is linked to it instead of adding a copy. On the New Estimate form the same button links the unsaved row (`partCatalogId`), and the link is kept when the estimate is saved.
- **Wording on internal screens:** "Cost" is now **Purchase price** (what the shop pays) and "Price" is now **Customer cost** (what the customer is charged). This covers the part editors, folded part rows, parts inventory list and detail, new part form, vendor parts table, margin hints, "customer cost needed" badge, and the markup hint. Only labels changed; data fields are still `cost` and `price`. Customer printouts and PDFs keep "Unit price" and "Amount" and never show the purchase price.
- Header version v14.

## Scope of work box and shorter parts section (Dec 10, 2026, t127u, t128u)
- The work-type checkboxes (Winterize, Repair, Service...) are removed from the New Estimate form and the older unused new-estimate forms. The printed "Scope of work" heading no longer shows the work-type bubbles. Stored `workGroups` data is kept and still shows in the record summary ("Work") and lists.
- The note box on the New Estimate form is now labeled **Scope of work** (same `jobs[].note` field, which prints under "Scope of work"). It starts about 9 lines tall and grows as he types, with no inner scrollbar.
- Saved estimates, quotes and sales orders now have a **Scope of work** box under the parts section, so the scope can be written or changed after saving. It saves when he leaves the box. Before this, the note could only be entered on the New Estimate form.
- Print: the scope keeps its line breaks and prints in full, even when long.
- Estimate part lines no longer show the old "Not in catalog" strip (already replaced by the one-time hint in v14). The "One-time part" hint stays beside "Save to my parts inventory" because it fits on the same line on the phone. The stored not-in-catalog flag (`generic`) is unchanged. Part line spacing is tighter on the phone.
- The "customer cost needed" badge stays on one line.

**ShopChex AOM storage boats:** the 12 fleet models and 4 kit parts shown in the ShopChex storage area are display models only. They are not customer or boat records, add no fields, and are never saved to `aom_*` data. The only saved setting is the view choice `aom_shopchex_storage` ("1"/"0").
