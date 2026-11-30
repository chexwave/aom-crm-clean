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
labor[]    { hours, desc, rate, source, billedHours }  // hours = quoted; billedHours set at invoice review; source: desk | timesheet | system
services[] { qty, desc, amount }
parts[]    { qty, desc, price, sku, catalogId, orderStatus }  // none | needs-ordering | ordered | received  (needsOrder kept only for older records)
assignedTo                      // technician: "AOM Shop", "Bill", "Dora", "Jeremy", or "Michael"
schedule   { start, end, note } // date/time; this is what ShopChex will show
approvals[] { who, when, how, note }
payments[]  { id, date, amount, method, note, kind }  // kind: deposit | payment | credit
depositOverride { reason, who, when, requiredAmount }
timesheets[] { id, date, tech, hours, notes, needParts, extraLabor, jobComplete, source }
mergedFrom[] { id, jobNumber, at, summary }
mergedInto                      // id of the sales order this record was merged into, if any
invoicedAt, archivedAt, invoiceNumber
history[]  { at, event, detail, by }       // full audit log from first estimate onward
jobComplete                     // true after timesheet Job Complete (or the manual stand-in)
```

Display number is **`{Stage}-{NNNNN}`**, for example `Estimate-10001`, `Sales Order-10001`. The TimeChex punch ID is the food+animal+MMDD value in `punchId` (for example `pizzamonkey1022`), never the display number.

## Money rules

- **Labor value** uses shop rates: Tech $125/hr, Bench $100/hr, Sea Trial $150/hr. Lines default to the tech rate unless a rate is set.
- **Document total** before invoicing = quoted labor + services + parts (parts may still be $0, flagged “price needed”). After invoicing, labor uses **billed hours**, which the shop sets on the invoice review (default = quoted hours).
- **Required deposit** (Quote → Sales Order) = total parts price if priced parts are on the quote; if no parts are listed, or parts are listed but still unpriced (total $0), the default is **1 hour of labor at the tech rate** ($125). A user may override, and must record who, when, and why.
- **Deposits and payments** are manual: date, amount, method, and an optional note. Deposits count toward the amount paid. **Before an invoice exists, a deposit shows as a credit on the customer.**
- **Amount due** (once invoiced) = invoice total (using billed labor) − deposits − payments. If this is positive, the customer **balance is negative** (they owe that amount). When fully paid, the invoice is marked Paid and the customer balance is **$0 or a positive credit**.
- There is **no bank feed**.

## Promotion rules

1. **Estimate → Quote** requires a customer and at least one part, labor, or service line. Otherwise the user gets a clear message and the stage does not change.
2. **Quote → Sales Order** requires a recorded customer approval (who / when / how) and a collected deposit that meets the required amount, or a recorded override. If the quote has labor or a service, a technician must be assigned and a date/time must be scheduled. The sales order is **assigned to that technician**. The technician also gets a full copy of the sales order (TimeChex will show this later; the CRM is the source of truth). **AOM Shop** is the assignee only when no technician is assigned.
3. **Parts need ordering is a flag, not an assignment.** Each part has an order status: none, needs ordering, ordered, or received. The flag is visible on the CRM and on the technician’s copy (`techFlags.partsNeedOrdering`). Work can start without every part in hand, so the flag is **independent of progress**: a sales order can be In progress (or Needs scheduling, or Ready for invoicing) **and** have parts flagged. The shop does not reassign the sales order to AOM Shop just because parts need to be ordered. There is no automatic $0 “Order parts” labor line.
4. **Sales Order → Invoice** is triggered when a timesheet entry is marked **Job Complete** (or the manual “Mark job complete (from timesheet)” stand-in). A review screen walks the history and shows **quoted labor hours vs timesheet-recorded hours**, with an editable **hours to bill** (default = quoted). The invoice total uses billed hours. The billing decision is written to the history log.
5. **Invoice → Archive** when the amount due is $0 or the customer has a credit.

## Timesheets (TimeChex hooks)

Timesheet entries live on the **sales order** as a **separate log**. They do not automatically add or change labor lines. Each entry can flag “needs parts” or “extra labor,” and can carry **Job Complete**. When the invoice is created, the shop compares quoted hours with recorded timesheet hours and chooses hours to bill. Until TimeChex is connected, entries can be added by hand in the CRM. TimeChex should post to the same `timesheets[]` list using the document’s `punchId` or `jobNumber`, and should show the technician a full copy of the sales order including the **parts need ordering** flag (`techFlags`).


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

`assignedTo` and `schedule.start` are the fields ShopChex should read to place work on the yard and on the calendar. The CRM is the source of truth for the document; ShopChex displays it. Technician roster: **AOM Shop**, **Bill**, **Dora**, **Jeremy**, **Michael**.

## Customers, boats, motors, parts

Unchanged collections, still in `aom_customers`, `aom_boats`, `aom_motors`, `aom_parts`. A customer’s **balance** is computed from their invoices and all deposits/payments, not stored as a separate ledger (a later shared file can add one).


## Inventory (parts catalog)

Parts live in `aom_parts`. Each catalog item now also has:

```
qtyOnHand          // number on the shelf; 0 is allowed
reorderPoint       // optional number; blank means inventory is not auto-tracked
inventoryStatus    // untracked | in stock | low | out | on order | needs ordering
```

If status is left on **untracked** (the default) and a reorder point is set, the displayed status is derived: qty 0 → out, qty at or below the reorder point → low, otherwise in stock. If there is no reorder point and qty is 0, the item stays **Not tracked yet** so an empty catalog does not flood the Inventory tile.

**Needs ordering** on the Inventory tile, the hub count, and the top of the Parts page comes only from **approved sales orders** (`parts[].orderStatus` of `needs-ordering` or `ordered`). Parts on open estimates and quotes are a separate, quieter reference: a collapsible “On estimates & quotes (not approved)” list on the Parts page, plus a small count on the Inventory tile. Those parts move into Needs ordering only after the quote is approved and becomes a sales order.

**Non-catalog (generic) parts.** A line is “not in the catalog” when it has no `catalogId` and does not match a catalog item by SKU or exact name. This includes generic names such as “lower unit” or “connecting rod” with no part number. The line is flagged, and the Parts page keeps a **New parts to add** list. From there the shop can add the item to the catalog on the spot, or attach an existing catalog part and part number later. Attaching writes `catalogId` and `sku` onto every open record line that uses that name. A **+ Generic part** button on a document adds a named line without requiring a catalog match. Optional line flags: `generic: true`.

Do not invent stock quantities or catalog prices.

## Calendar

The Calendar page shows `schedule.start` / `schedule.end` from quotes, sales orders, and invoices (not estimates or archived records). Shop-only events (closed days, training, and so on) live in `aom_calendar_events`:

```
id, title, start, end, note, tech
```

Clicking a sales-order event opens that record. ShopChex World will later read the same `assignedTo` and `schedule` fields; it is not connected yet.

## Company profile

Company contact info, a list of links, folder names, and file names are stored in `aom_company`. Known values today: business name **American Outboard Motors** and address **12611 Ocean Gateway, Cordova, MD 21625**. Phone, email, website, and hours stay blank until they are entered. There is no file upload yet — folders and files are a named list only.

## Technicians and manuals

Roster: **AOM Shop**, **Bill**, **Dora**, **Jeremy**, **Michael**. The Tech page assigns and schedules sales orders, looks up `timesheets[]`, and keeps an editable list of manuals and parts sites in `aom_tech_links`:

```
id, category, label, url
```

Official manufacturer home pages may be seeded when they have been checked. Categories without a known URL are left blank. Do not invent URLs.

## Printable invoice (added Nov 29, 2026)

- Print view: `invoice.html?id=<doc id>` (Letter size, opens in a new tab from the invoice record, the archive record, the Invoice document page, and invoice review). `&draft=1&bh=<line>:<hours>,...` shows an unsaved preview from invoice review using the hours typed there; nothing is saved.
- Optional fields the invoice reads (all optional; nothing breaks if missing):
  - `labor[].tech` — technician for one labor line (defaults to `assignedTo`)
  - `invoiceNotes` — "Notes for the customer" typed in the print view (saved to that record only, with a history entry)
  - `boatId`, `motorId` — used to pull year, make, model, length, hull ID, horsepower, and serial number; falls back to matching the boat/motor name
  - `engineHours` (on the record) or `hours` / `engineHours` (on the motor) — shown only when present
- Company profile (`aom_company`) fields the invoice reads: `businessName`, `address`, `phone`, `email`, `website`, `hours` (each hidden when blank), `invoiceTerms` (one term per line; blank = standard wording), `paymentTerms` (label, default "Due on receipt"), `paymentTermsDays` (sets the due date; default = invoice date).
- Sales tax: no tax setting exists yet, so every invoice shows "Sales tax (none applied) $0.00" and totals match the CRM exactly.
