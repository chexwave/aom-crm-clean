# Customers, Boats, and Motors — plan and status

**Status (Nov 29, 2026): built (v1).** Michael's profile plan is the base. Extras from the first draft were folded in. The full field list is in DATA-MODEL.md.

## Michael's plan (the base)
- One job object changes status and prefix. Customer, Boat, and Motor are independent profiles that can be attached or removed while keeping history. Jobs point at them by ID.
- Customer: name, phone, email, address, notes. Customer numbers go in order. A Customers page to view and edit them without opening a job. A customer's boats and motors show on their profile.
- Boat: name, year, brand, model, size, keys/code, location, trailer status, hull number, notes. Attaches to and detaches from a customer. Ownership and job history follow the boat.
- Motor: year, brand, model, HP, type (Outboard / IO / Inboard), prop rotation (LH / RH), engine setup (Single / Twin / Triple / Quad / Penta, Single by default), SN, family, notes. Attaches to and detaches from a customer and a boat. History follows the motor.
- Duplicate SN: shows the motor's past history. A blank SN gets AOM-TEMP-##### with a temp flag.
- Duplicate hull number: same as SN. A blank hull number gets AOM-HULL-##### with a temp flag. Entering the real number later replaces the temp and keeps the history.

## Extras added
- Owner and install history with dates (owners[] and installs[]).
- Engine hours readings, asked for at drop-off on New Estimate and added on the motor page. A warning shows if the hours went down.
- Sold and Retired replace Delete. They are hidden from pickers and never erased. "Put back in service" undoes it.
- A record holds one boat and several motors (motorIds[]).
- A copy of the boat and motor details is saved on the record when it becomes a sales order. The invoice prints that copy.
- New Estimate pickers go customer → boat → motors, with new boat and new motor fields right there.
- The two Customers list builders are merged into one (profiles.js).
- Bug fixed: Detach used to jump to the first owner. Detach is now a dated action that leaves the boat or motor on file with no owner.

## Pages
- **Customers**: tabs for Customers, Boats, and Motors. Search finds name, phone, email, boat, hull #, or serial #. Filters are Owes money, Has credit, Open work, and Needs real numbers. The boats tab adds No owner, Sold or retired, and Temporary hull #. The motors tab adds Loose, Sold or retired, and Temporary serial.
- **Customer profile**: contact (editable), a balance card with a breakdown, then tabs for Boats and motors (a card per boat with its motors, loose motors, and past boats and motors), Work, Payments, and Notes and history.
- **Boat page**: details form, owner card (transfer, detach/attach, sold, retire), motors with positions (add new, put an existing motor on, take off), motors that used to be on it, service history for every owner, ownership history, and activity.
- **Motor page**: details form, where it is (boat, position, owner, plus move/take off/transfer/detach/sold/retire), engine hours log, service history, boats it has been on, ownership history, and activity.
- **Record page**: boat and motor rows (each motor with position, SN, and hours), a note once the details are saved, and "Change boat or motors" on estimates and quotes.

## Judgment calls (worth confirming)
1. Engine setup updates itself from the number of active motors on the boat (2 = Twin). A kicker would count too.
2. A motor on a boat always belongs to the boat's owner. Moving a motor onto someone else's boat changes its owner, and that is logged.
3. Duplicate serial or hull numbers are blocked. The shop uses the profile already on file ("Use this motor for …"), and there is no "save anyway."
4. At New Estimate, a serial that matches a motor owned by someone else is linked and flagged on the record. It is not transferred automatically.
5. Sample records that were already past the quote stage got their saved copy from today's profile data.
6. Hours readings that go down are allowed after a confirm, with a note.

## Not done yet
- Multiple phones, emails, or addresses per customer (Michael's plan is one of each).
- Customer types (marina or dealer pricing), and yard spots for ShopChex.
- Merging two customer profiles that turn out to be the same person.

## Round 2 status (Nov 29, 2026) — built
- Engine hours section on each motor page: latest hours (big), since last service, last service, readings log (date, hours, change, source/job, entered by, note), + Add reading. Latest hours also on customer and boat pages.
- Customer only, boat with no motors, and loose motor only all work in New Estimate, on the record page, and on the invoice (no empty boxes). Tested.
- Kicker/trolling motor listed separately, not counted in Twin.
- Several phones, emails, addresses per customer, with one marked Main.
- Judgment calls: kicker unchecked by default on New Estimate; one-boat customers still get that boat pre-picked (click "No boat" for counter sales); old box data from round 1 seed is re-seeded once (v2).
