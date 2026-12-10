/* CRM Timesheets page — employee → day → customer/job, plus TimeChex book import */
(function () {
  "use strict";

  let tsPeriod = "month";
  let tsCursor = new Date();
  let tsCustomFrom = "";
  let tsCustomTo = "";
  let tsFilterTech = "all";
  let tsCollapsed = {};
  let tsImportOpen = false;
  let tsImportText = "";
  let tsImportError = "";
  let tsImportSummary = null;

  const SHOP_KEY = "aom_shop_timesheets";
  const UNMATCHED_KEY = "aom_unmatched_timesheets";
  const IMPORT_IDS_KEY = "aom_timechex_import_ids";
  const SEED_FLAG = "aom_timesheets_v";

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function loadList(key) {
    try {
      const raw = JSON.parse(localStorage.getItem(key) || "[]");
      return Array.isArray(raw) ? raw : [];
    } catch (e) { return []; }
  }
  function saveList(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val || [])); } catch (e) { /* ignore */ }
  }
  function shopTimesheets() {
    if (typeof loadShopTimesheets === "function") return loadShopTimesheets();
    return loadList(SHOP_KEY);
  }
  function saveShopTimesheets(list) { saveList(SHOP_KEY, list); }
  function unmatchedTimesheets() { return loadList(UNMATCHED_KEY); }
  function saveUnmatched(list) { saveList(UNMATCHED_KEY, list); }
  function importedIds() { return new Set(loadList(IMPORT_IDS_KEY).map(String)); }
  function saveImportedIds(set) { saveList(IMPORT_IDS_KEY, Array.from(set)); }

  function pad2(n) { return String(n).padStart(2, "0"); }
  function isoDateOnly(d) {
    if (typeof window.isoDateOnly === "function" && d instanceof Date) {
      try { return window.isoDateOnly(d); } catch (e) { /* fall through */ }
    }
    if (typeof d === "string") return String(d).slice(0, 10);
    const x = d instanceof Date ? d : new Date(d);
    if (isNaN(x)) return "";
    return x.getFullYear() + "-" + pad2(x.getMonth() + 1) + "-" + pad2(x.getDate());
  }
  function parseISODate(iso) {
    const m = String(iso || "").slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return new Date(NaN);
    return new Date(+m[1], +m[2] - 1, +m[3], 12, 0, 0);
  }
  function mondayOf(d) {
    const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const day = x.getDay();
    const diff = day === 0 ? -6 : 1 - day;
    x.setDate(x.getDate() + diff);
    return x;
  }
  function addDays(d, n) {
    const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    x.setDate(x.getDate() + n);
    return x;
  }
  function tsRangeKeys() {
    if (tsPeriod === "all") return { from: "0000-01-01", to: "9999-12-31", label: "All dates" };
    if (tsPeriod === "custom") {
      const from = tsCustomFrom || "0000-01-01";
      const to = tsCustomTo || "9999-12-31";
      return { from, to, label: (tsCustomFrom && tsCustomTo) ? fmtDay(tsCustomFrom) + " – " + fmtDay(tsCustomTo) : "Custom range" };
    }
    if (tsPeriod === "week" || tsPeriod === "lastweek") {
      const base = tsPeriod === "lastweek" ? addDays(new Date(), -7) : tsCursor;
      const start = mondayOf(base);
      const end = addDays(start, 6);
      const from = isoDateOnly(start), to = isoDateOnly(end);
      return { from, to, label: fmtDayShort(from) + " – " + fmtDayShort(to) };
    }
    const c = tsCursor || new Date();
    const from = isoDateOnly(new Date(c.getFullYear(), c.getMonth(), 1));
    const to = isoDateOnly(new Date(c.getFullYear(), c.getMonth() + 1, 0));
    const months = ["January","February","March","April","May","June","July","August","September","October","November","December"];
    return { from, to, label: months[c.getMonth()] + " " + c.getFullYear() };
  }
  function inRange(iso, range) {
    const d = String(iso || "").slice(0, 10);
    return d >= range.from && d <= range.to;
  }
  function fmtDay(iso) {
    const d = parseISODate(iso);
    if (isNaN(d)) return iso || "";
    return d.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", year: "numeric" });
  }
  function fmtDayShort(iso) {
    const d = parseISODate(iso);
    if (isNaN(d)) return iso || "";
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  }
  function fmtClock(hhmm) {
    const m = String(hhmm || "").match(/^(\d{1,2}):(\d{2})/);
    if (!m) return hhmm || "";
    let h = +m[1];
    const min = m[2];
    const ap = h >= 12 ? "PM" : "AM";
    h = h % 12 || 12;
    return h + ":" + min + " " + ap;
  }
  function fmtHours(n) {
    const x = Math.round((parseFloat(n) || 0) * 100) / 100;
    if (Math.abs(x - Math.round(x)) < 1e-9) return String(Math.round(x));
    return x.toFixed(2).replace(/0$/, "");
  }
  function hoursFromRange(start, end) {
    const a = String(start || "").match(/^(\d{1,2}):(\d{2})/);
    const b = String(end || "").match(/^(\d{1,2}):(\d{2})/);
    if (!a || !b) return 0;
    const mins = (+b[1] * 60 + +b[2]) - (+a[1] * 60 + +a[2]);
    if (mins <= 0) return 0;
    return Math.round((mins / 60) * 100) / 100;
  }
  function numHours(row) {
    const h = parseFloat(row && row.hours);
    if (h > 0) return Math.round(h * 100) / 100;
    return hoursFromRange(row && row.start, row && row.end);
  }
  function rosterTechs() {
    const list = (typeof techRecords === "function")
      ? techRecords(false)
      : (typeof companyTechRecords === "function" ? companyTechRecords(false) : []);
    return (list || []).filter(t => t && t.name && t.name !== "AOM Shop" && !t.locked);
  }
  function techNameOf(idOrName) {
    if (typeof window.techNameOf === "function") return window.techNameOf(idOrName);
    const t = (typeof techBy === "function") ? techBy(idOrName) : null;
    return (t && t.name) || idOrName || "";
  }
  function resolveTech(name, id) {
    const byId = id && (typeof techBy === "function") ? techBy(id) : null;
    if (byId) return byId;
    const n = String(name || "").trim();
    if (!n) return null;
    return (typeof techBy === "function") ? techBy(n) : null;
  }
  function jobDisplay(j) {
    if (!j) return "";
    if (typeof displayJobNumber === "function") return displayJobNumber(j);
    if (typeof jobLabel === "function") return jobLabel(j);
    return j.jobNumber || j.id;
  }
  function jobSearchHay(j) {
    return [
      j.id, j.jobNumber, j.invoiceNumber, j.punchId,
      jobDisplay(j),
      (j.numberAliases || []).join(" "),
      j.customerName, j.customerId
    ].map(x => String(x || "").toLowerCase()).join(" ");
  }
  function digitsOf(s) {
    const m = String(s || "").match(/(\d{3,})/g);
    if (!m) return "";
    return m[m.length - 1].replace(/^0+/, "") || "0";
  }
  function matchCrmJob(hint) {
    const jobsList = (typeof jobs !== "undefined" && Array.isArray(jobs)) ? jobs : [];
    const punch = String((hint && (hint.punchId || hint.punch_id || hint.ticket)) || "").trim().toLowerCase();
    const wo = String((hint && (hint.wo || hint.jobNumber || hint.job || hint.number)) || "").trim();
    const customer = String((hint && (hint.customer || hint.customerName || hint.who)) || "").trim().toLowerCase();
    if (punch) {
      const hit = jobsList.find(j => !j.mergedInto && String(j.punchId || "").toLowerCase() === punch);
      if (hit) return hit;
    }
    if (wo) {
      const lower = wo.toLowerCase();
      const exact = jobsList.find(j => !j.mergedInto && (
        String(j.jobNumber || "").toLowerCase() === lower ||
        String(j.invoiceNumber || "").toLowerCase() === lower ||
        String(jobDisplay(j) || "").toLowerCase() === lower ||
        (j.numberAliases || []).some(a => String(a).toLowerCase() === lower) ||
        String(j.id).toLowerCase() === lower
      ));
      if (exact) return exact;
      const woDigits = digitsOf(wo);
      if (woDigits && (woDigits.length >= 5 || /[a-z]/i.test(wo))) {
        const byNum = jobsList.filter(j => !j.mergedInto && digitsOf(j.jobNumber || jobDisplay(j)) === woDigits);
        if (byNum.length === 1) return byNum[0];
        if (byNum.length > 1 && customer) {
          const named = byNum.filter(j => String(j.customerName || "").toLowerCase() === customer);
          if (named.length === 1) return named[0];
        }
      }
    }
    return null;
  }

  function entryKind(row) {
    const k = String((row && row.kind) || "").toLowerCase();
    if (k === "break" || k === "shop") return k;
    if (row && row.billable === false && (row.shopTask || k === "shop")) return "shop";
    if (row && row.billable === false && /break/i.test(row.shopTask || row.notes || "")) return "break";
    return "job";
  }
  function isBillable(row) {
    if (row && row.billable === false) return false;
    const k = entryKind(row);
    return k === "job";
  }
  function normalizeParts(raw) {
    if (!raw) return [];
    if (typeof raw === "string") {
      return raw.split(/[,;]\s*/).map(s => s.trim()).filter(Boolean).map(desc => ({ qty: 1, desc, sku: "" }));
    }
    if (!Array.isArray(raw)) return [];
    return raw.map(p => {
      if (typeof p === "string") return { qty: 1, desc: p, sku: "" };
      return {
        qty: parseFloat(p.qty) || 1,
        desc: String(p.desc || p.name || p.productName || p.description || "").trim(),
        sku: String(p.sku || "").trim()
      };
    }).filter(p => p.desc);
  }

  function collectTimesheetEntries() {
    const out = [];
    (jobs || []).forEach(j => {
      if (j && j.mergedInto) return;
      (j.timesheets || []).forEach(t => out.push(decorateEntry(t, j, false)));
    });
    shopTimesheets().forEach(t => out.push(decorateEntry(t, t.jobId ? (jobs || []).find(j => j.id === t.jobId) : null, true)));
    unmatchedTimesheets().forEach(t => out.push(decorateEntry(Object.assign({}, t, { unmatched: true }), null, true)));
    return out;
  }
  function decorateEntry(t, j, fromShop) {
    const tech = t.tech || (t.techId ? techNameOf(t.techId) : "") || (j && j.assignedTo) || "";
    const kind = entryKind(t);
    return {
      id: t.id,
      date: String(t.date || "").slice(0, 10),
      tech,
      techId: t.techId || "",
      hours: numHours(t),
      start: t.start || "",
      end: t.end || "",
      notes: t.notes || t.note || "",
      parts: normalizeParts(t.parts),
      kind,
      shopTask: t.shopTask || "",
      billable: isBillable(t),
      needParts: !!t.needParts,
      extraLabor: !!t.extraLabor,
      jobComplete: !!t.jobComplete,
      source: t.source || "",
      punchUuid: t.punchUuid || "",
      importIds: Array.isArray(t.importIds) ? t.importIds : (t.punchUuid ? [t.punchUuid] : []),
      jobId: (j && j.id) || t.jobId || "",
      jobNumber: j ? jobDisplay(j) : (t.jobNumber || t.wo || ""),
      customerName: (j && j.customerName) || t.customerName || t.customer || (kind === "shop" || kind === "break" ? "Shop" : "Unmatched"),
      boat: (j && (j.boat || (j.unitSnapshot && j.unitSnapshot.boat && (j.unitSnapshot.boat.name || j.unitSnapshot.boat.model)))) || t.boat || "",
      motor: (j && j.motor) || t.motor || "",
      punchId: (j && j.punchId) || t.punchId || "",
      unmatched: !!t.unmatched,
      fromShop: !!fromShop,
      raw: t
    };
  }

  function totalsFor(rows) {
    let total = 0, billable = 0, shop = 0, brk = 0;
    rows.forEach(r => {
      const h = r.hours || 0;
      total += h;
      if (r.kind === "break") brk += h;
      else if (r.kind === "shop" || !r.billable) shop += h;
      else billable += h;
    });
    const rnd = x => Math.round(x * 100) / 100;
    return { total: rnd(total), billable: rnd(billable), shop: rnd(shop), brk: rnd(brk) };
  }

  /* ---------- Seed sample timesheets ---------- */
  function upsertJobEntry(j, entry) {
    if (!j) return;
    j.timesheets = j.timesheets || [];
    const i = j.timesheets.findIndex(t => t.id === entry.id);
    if (i >= 0) {
      const cur = j.timesheets[i];
      j.timesheets[i] = Object.assign({}, cur, entry, {
        hours: cur.hours != null ? cur.hours : entry.hours,
        notes: cur.notes || entry.notes,
        needParts: cur.needParts || entry.needParts,
        extraLabor: cur.extraLabor || entry.extraLabor,
        jobComplete: cur.jobComplete || entry.jobComplete,
        source: cur.source || entry.source
      });
    } else {
      j.timesheets.push(entry);
    }
  }
  function upsertShopEntry(entry, list) {
    const i = list.findIndex(t => t.id === entry.id);
    if (i >= 0) list[i] = Object.assign({}, list[i], entry);
    else list.push(entry);
  }
  function seedSampleTimesheets(force) {
    let flagged = false;
    try { flagged = localStorage.getItem(SEED_FLAG) === "1"; } catch (e) { /* ignore */ }
    if (!force && flagged) return;
    const byId = id => (jobs || []).find(j => j.id === id);
    const tJeremy = resolveTech("Jeremy") || { id: "t-jeremy", name: "Jeremy" };
    const tBill = resolveTech("Bill") || { id: "t-bill", name: "Bill" };
    const tDora = resolveTech("Dora") || { id: "t-dora", name: "Dora" };
    const tMichael = resolveTech("Michael") || { id: "t-michael", name: "Michael" };
    const entry = (o) => Object.assign({
      needParts: false, extraLabor: false, jobComplete: false, source: "mock",
      kind: "job", billable: true, parts: [], createdAt: (o.date || "") + "T17:00:00"
    }, o);

    const brooks = byId("j-brooks");
    if (brooks) {
      upsertJobEntry(brooks, entry({
        id: "ts-brooks-1", date: "2026-11-18", tech: "Jeremy", techId: tJeremy.id,
        hours: 2, start: "09:00", end: "11:00",
        notes: "Diagnosed lower unit leak."
      }));
      upsertJobEntry(brooks, entry({
        id: "ts-brooks-2", date: "2026-11-19", tech: "Jeremy", techId: tJeremy.id,
        hours: 1.5, start: "13:00", end: "14:30",
        notes: "Started repair. May need a seal kit — flagged extra labor if it is a deeper tear-down.",
        needParts: true, extraLabor: true
      }));
    }
    const ellis = byId("j-ellis");
    if (ellis) {
      upsertJobEntry(ellis, entry({
        id: "ts-ellis-1", date: "2026-11-20", tech: "Dora", techId: tDora.id,
        hours: 4, start: "08:00", end: "12:00",
        notes: "Annual service finished.", jobComplete: true
      }));
    }
    const quinn = byId("j-quinn");
    if (quinn) {
      upsertJobEntry(quinn, entry({
        id: "ts-quinn-1", date: "2026-11-02", tech: "Jeremy", techId: tJeremy.id,
        hours: 5, start: "09:00", end: "15:00",
        notes: "Full service and sea trial complete.", jobComplete: true
      }));
    }
    const prior = byId("j-prior");
    if (prior) {
      upsertJobEntry(prior, entry({
        id: "ts-prior-1", date: "2026-09-04", tech: "Bill", techId: tBill.id,
        hours: 1, start: "09:00", end: "10:00",
        notes: "Oil change done.", jobComplete: true
      }));
    }
    const mixed = byId("j-mixed");
    if (mixed) {
      upsertJobEntry(mixed, entry({
        id: "ts-mixed-jeremy-1130", date: "2026-11-30", tech: "Jeremy", techId: tJeremy.id,
        hours: 2.5, start: "09:00", end: "11:30",
        notes: "Pulled a starter cable off the yard Evinrude and test-fit it on the Whaler.",
        parts: [{ qty: 1, desc: "Starter pull cable", sku: "" }]
      }));
    }
    const carter = byId("j-carter");
    if (carter) {
      upsertJobEntry(carter, entry({
        id: "ts-carter-bill-1124", date: "2026-11-24", tech: "Bill", techId: tBill.id,
        hours: 2, start: "08:00", end: "10:00",
        notes: "Oil change, checked the impeller while it was apart.",
        parts: [{ qty: 1, desc: "Sierra oil filter", sku: "18-7902" }]
      }));
      upsertJobEntry(carter, entry({
        id: "ts-carter-dora-1130", date: "2026-11-30", tech: "Dora", techId: tDora.id,
        hours: 2, start: "09:00", end: "11:00",
        notes: "Finished the oil change walkthrough with the customer."
      }));
    }
    const hale = byId("j-hale");
    if (hale) {
      upsertJobEntry(hale, entry({
        id: "ts-hale-dora-1123a", date: "2026-11-23", tech: "Dora", techId: tDora.id,
        hours: 3.5, start: "08:30", end: "12:00",
        notes: "Diagnosed the trim leak and confirmed the hoses need replacing.",
        needParts: true,
        parts: [{ qty: 2, desc: "Trim Hose 182116", sku: "182116" }]
      }));
      upsertJobEntry(hale, entry({
        id: "ts-hale-dora-1123b", date: "2026-11-23", tech: "Dora", techId: tDora.id,
        hours: 2, start: "13:00", end: "15:00",
        notes: "Replaced one trim hose; still waiting on the second."
      }));
      upsertJobEntry(hale, entry({
        id: "ts-hale-michael-1125", date: "2026-11-25", tech: "Michael", techId: tMichael.id,
        hours: 3, start: "08:00", end: "11:00",
        notes: "Looked over the drive before Dora's trim work."
      }));
    }
    const partsJob = byId("j-parts");
    if (partsJob) {
      upsertJobEntry(partsJob, entry({
        id: "ts-parts-michael-1124", date: "2026-11-24", tech: "Michael", techId: tMichael.id,
        hours: 2, start: "13:00", end: "15:00",
        notes: "Called Mesco about the trim hoses and the water pump kit."
      }));
    }
    const rivera = byId("j-rivera");
    if (rivera) {
      upsertJobEntry(rivera, entry({
        id: "ts-rivera-michael-1130", date: "2026-11-30", tech: "Michael", techId: tMichael.id,
        hours: 3.5, start: "08:00", end: "11:30",
        notes: "Winterize in progress. Added stabilizer and fogged the motor.",
        parts: [{ qty: 1, desc: "Sta-Bil Fuel Stabilizer, 10 oz", sku: "" }]
      }));
      upsertJobEntry(rivera, entry({
        id: "ts-rivera-bill-1130", date: "2026-11-30", tech: "Bill", techId: tBill.id,
        hours: 2.5, start: "09:00", end: "11:30",
        notes: "Helped Michael winterize the Scout."
      }));
    }

    const shop = shopTimesheets();
    const shopEntry = (o) => entry(Object.assign({ kind: "shop", billable: false }, o));
    upsertShopEntry(shopEntry({
      id: "ts-shop-bill-1124", date: "2026-11-24", tech: "Bill", techId: tBill.id,
      hours: 0.75, start: "10:15", end: "11:00", shopTask: "Admin / paperwork",
      notes: "Wrote up the Carter oil change and filed the invoice copy."
    }), shop);
    upsertShopEntry(shopEntry({
      id: "ts-shop-bill-1130", date: "2026-11-30", tech: "Bill", techId: tBill.id,
      hours: 0.5, start: "11:45", end: "12:15", shopTask: "Shop cleanup",
      notes: "Swept the bay after the Rivera winterize."
    }), shop);
    upsertShopEntry(shopEntry({
      id: "ts-shop-michael-1124", date: "2026-11-24", tech: "Michael", techId: tMichael.id,
      hours: 1, start: "10:00", end: "11:00", shopTask: "Parts run",
      notes: "Ran to pick up filters before the afternoon calls."
    }), shop);
    upsertShopEntry(shopEntry({
      id: "ts-shop-michael-1125", date: "2026-11-25", tech: "Michael", techId: tMichael.id,
      hours: 1, start: "11:30", end: "12:30", shopTask: "Shop cleanup",
      notes: "Cleaned up around the Hale Searay."
    }), shop);
    upsertShopEntry(shopEntry({
      id: "ts-break-dora-1123", date: "2026-11-23", tech: "Dora", techId: tDora.id,
      hours: 0.5, start: "12:00", end: "12:30", kind: "break", billable: false, shopTask: "Break",
      notes: "Lunch.", jobId: "j-hale", customerName: "Jordan Hale"
    }), shop);
    upsertShopEntry(shopEntry({
      id: "ts-break-michael-1125", date: "2026-11-25", tech: "Michael", techId: tMichael.id,
      hours: 0.5, start: "11:00", end: "11:30", kind: "break", billable: false, shopTask: "Break",
      notes: "Coffee break.", jobId: "j-hale", customerName: "Jordan Hale"
    }), shop);
    saveShopTimesheets(shop);
    if (typeof save === "function") save();
    try { localStorage.setItem(SEED_FLAG, "1"); } catch (e) { /* ignore */ }
  }

  /* ---------- Import ---------- */
  function asRecord(v) {
    if (v && typeof v === "object" && !Array.isArray(v)) return v;
    return {};
  }
  function str(v) { return v == null ? "" : String(v).trim(); }
  function parseTimeChexPayload(raw) {
    let data = raw;
    if (typeof raw === "string") {
      const trimmed = raw.trim();
      if (!trimmed) return { error: "Paste a TimeChex book or hours file first." };
      try { data = JSON.parse(trimmed); }
      catch (e) { return { error: "That JSON did not parse." }; }
    }
    if (!data || typeof data !== "object") return { error: "That file is not a TimeChex book or hours packet." };
    const obj = Array.isArray(data) ? { lines: data, format: "timechex-hours" } : data;
    const kind = str(obj.kind || obj.format || obj.type);
    if (kind === "timechex-book" || (obj.profile && (Array.isArray(obj.sheets) || Array.isArray(obj.punches)))) {
      if (obj.version != null && Number(obj.version) !== 1) {
        return { error: "This Timesheets page reads TimeChex book version 1." };
      }
      if (!obj.profile || typeof obj.profile !== "object") {
        return { error: "That file is missing the employee." };
      }
      return {
        kind: "book",
        book: {
          kind: "timechex-book",
          version: 1,
          profile: obj.profile,
          sheets: Array.isArray(obj.sheets) ? obj.sheets : [],
          punches: Array.isArray(obj.punches) ? obj.punches : [],
          timestamps: Array.isArray(obj.timestamps) ? obj.timestamps : [],
          customers: Array.isArray(obj.customers) ? obj.customers : [],
          jobs: Array.isArray(obj.jobs) ? obj.jobs : [],
          parts: Array.isArray(obj.parts) ? obj.parts : []
        }
      };
    }
    if (kind === "timechex-hours" || Array.isArray(obj.lines) || Array.isArray(obj.punches) || Array.isArray(obj.hours)) {
      const lines = obj.lines || obj.punches || obj.hours || [];
      if (!Array.isArray(lines)) return { error: "That hours packet needs a lines or punches array." };
      return {
        kind: "hours",
        packet: {
          format: "timechex-hours",
          punchId: str(obj.punchId || obj.punch_id || obj.ticket),
          tech: str(obj.tech || obj.who || (obj.profile && obj.profile.name)),
          date: str(obj.date || obj.iso),
          lines
        }
      };
    }
    return { error: "That file is not a TimeChex book (timechex-book) or a timechex-hours packet." };
  }

  function customersById(book) {
    const map = {};
    (book.customers || []).forEach(c => { if (c && c.id) map[c.id] = c; });
    return map;
  }
  function jobsById(book) {
    const map = {};
    (book.jobs || []).forEach(j => { if (j && j.id) map[j.id] = j; });
    return map;
  }
  function punchesForSheet(book, sheet) {
    return (book.punches || []).filter(p => p && (p.sheetId === sheet.id || (sheet.id && p.sheetId === sheet.id)));
  }
  function rangeKind(type) {
    const t = String(type || "main").toLowerCase();
    if (t === "break") return "break";
    return "job";
  }
  function proposedFromRange(book, sheet, range, tech) {
    const punches = punchesForSheet(book, sheet);
    const inRange = punches.filter(p => {
      if (!range.start || !range.end || !p.time) return true;
      return String(p.time) >= String(range.start) && String(p.time) <= String(range.end);
    });
    const ids = [];
    if (range.id) ids.push(String(range.id));
    inRange.forEach(p => { if (p.id) ids.push(String(p.id)); });
    punches.forEach(p => { if (p.id && !ids.includes(String(p.id))) {/* keep range-scoped ids only */} });
    const customer = str(sheet.who || sheet.customer || (punches[0] && punches[0].customer));
    const wo = str(sheet.wo || sheet.jobNumber || (punches[0] && punches[0].wo));
    const parts = []
      .concat(normalizeParts(sheet.part || sheet.parts))
      .concat(inRange.flatMap(p => normalizeParts(p.parts)));
    const notes = [str(range.note), str(sheet.work), str((inRange.find(p => str(p.notes)) || {}).notes)].filter(Boolean).join(" ").trim();
    const kind = rangeKind(range.type);
    const hours = hoursFromRange(range.start, range.end);
    const punchHint = punches.map(p => p.wo || p.punchId).filter(Boolean)[0];
    const job = matchCrmJob({ wo, customer, punchId: punchHint });
    return {
      ids: ids.filter(Boolean),
      tech,
      date: str(sheet.iso || range.iso || (punches[0] && punches[0].iso)),
      start: range.start || "",
      end: range.end || "",
      hours,
      kind,
      billable: kind === "job",
      shopTask: kind === "break" ? "Break" : "",
      notes,
      parts,
      wo,
      customerName: customer,
      job,
      source: "timechex-import"
    };
  }
  function pairPunches(punches, tech) {
    const groups = {};
    punches.forEach(p => {
      const key = [p.iso || "", p.wo || "", p.customer || "", /break/i.test(p.type || "") ? "break" : "job"].join("|");
      (groups[key] = groups[key] || []).push(p);
    });
    const out = [];
    Object.keys(groups).forEach(key => {
      const list = groups[key].slice().sort((a, b) => String(a.time || "").localeCompare(String(b.time || "")));
      const isBreak = key.endsWith("|break");
      let start = null;
      list.forEach(p => {
        const type = String(p.type || "");
        const isStart = /start/i.test(type);
        const isEnd = /stop|end/i.test(type);
        if (isStart) start = p;
        else if (isEnd && start) {
          out.push({
            ids: [start.id, p.id].filter(Boolean).map(String),
            tech,
            date: str(start.iso || p.iso),
            start: start.time || "",
            end: p.time || "",
            hours: hoursFromRange(start.time, p.time),
            kind: isBreak ? "break" : "job",
            billable: !isBreak,
            shopTask: isBreak ? "Break" : "",
            notes: str(start.notes || p.notes),
            parts: normalizeParts(start.parts).concat(normalizeParts(p.parts)),
            wo: str(start.wo || p.wo),
            customerName: str(start.customer || p.customer),
            job: matchCrmJob({ wo: start.wo || p.wo, customer: start.customer || p.customer, punchId: start.punchId || p.punchId }),
            source: "timechex-import"
          });
          start = null;
        }
      });
    });
    return out;
  }
  function fingerprint(row) {
    return "fp:" + [row.tech, row.date, row.start || "", row.end || "", row.hours, row.wo || "", row.kind, (row.notes || "").slice(0, 40)].join("|");
  }
  function alreadyImported(ids, seen) {
    // Dedupe by the primary id only (range UUID or line id). Punch UUIDs are
    // also recorded so leftover punch-pairing cannot recreate the same interval,
    // but two ranges that share a Start/Stop punch must both still import.
    const primary = (ids && ids.length) ? String(ids[0]) : "";
    return !!(primary && seen.has(primary));
  }
  function rememberIds(ids, seen) {
    (ids || []).forEach(id => { if (id) seen.add(String(id)); });
  }
  function applyProposed(row, seen) {
    const ids = (row.ids && row.ids.length) ? row.ids.concat([fingerprint(row)]) : [fingerprint(row)];
    if (alreadyImported(ids, seen)) return { status: "skipped", row };
    if (!(row.hours > 0)) return { status: "skipped", row, reason: "zero-hours" };
    const rec = {
      id: "ts-imp-" + (ids[0] || uidSafe()).toString().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40),
      date: row.date,
      tech: row.tech,
      techId: (resolveTech(row.tech) || {}).id || "",
      hours: row.hours,
      start: row.start || "",
      end: row.end || "",
      notes: row.notes || "",
      parts: row.parts || [],
      kind: row.kind || "job",
      shopTask: row.shopTask || "",
      billable: row.billable !== false && row.kind !== "break" && row.kind !== "shop",
      needParts: !!(row.parts && row.parts.length) || !!row.needParts,
      extraLabor: !!row.extraLabor,
      jobComplete: !!row.jobComplete,
      source: "timechex-import",
      punchUuid: ids[0] || "",
      importIds: ids,
      customerName: row.customerName || "",
      wo: row.wo || "",
      createdAt: new Date().toISOString()
    };
    rememberIds(ids, seen);
    if (row.job) {
      rec.jobId = row.job.id;
      row.job.timesheets = row.job.timesheets || [];
      row.job.timesheets.push(rec);
      if (typeof addHistory === "function") {
        addHistory(row.job, "Timesheet imported", rec.tech + ", " + rec.hours + " hour" + (rec.hours === 1 ? "" : "s") + " from TimeChex.", "TimeChex");
      }
      return { status: "added", row: rec, job: row.job };
    }
    rec.unmatched = true;
    const hold = unmatchedTimesheets();
    hold.push(rec);
    saveUnmatched(hold);
    return { status: "unmatched", row: rec };
  }
  function uidSafe() {
    return (typeof uid === "function") ? uid() : (Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
  }
  function importTimeChex(raw) {
    const parsed = parseTimeChexPayload(raw);
    if (parsed.error) return { ok: false, error: parsed.error, added: 0, skipped: 0, unmatched: 0, jobsTouched: [] };
    const seen = importedIds();
    const results = [];
    if (parsed.kind === "book") {
      const book = parsed.book;
      const tech = str(book.profile && (book.profile.name || book.profile.who)) || "Unknown";
      const usedSheetIds = new Set();
      (book.sheets || []).forEach(sheet => {
        if (!sheet) return;
        usedSheetIds.add(sheet.id);
        (sheet.ranges || []).forEach(range => {
          results.push(applyProposed(proposedFromRange(book, sheet, range, tech), seen));
        });
      });
      const leftover = (book.punches || []).filter(p => p && !usedSheetIds.has(p.sheetId));
      if (leftover.length) {
        pairPunches(leftover, tech).forEach(row => results.push(applyProposed(row, seen)));
      }
    } else if (parsed.kind === "hours") {
      const pkt = parsed.packet;
      const defaultDate = pkt.date || isoDateOnly(new Date());
      (pkt.lines || []).forEach((line, idx) => {
        const rec = asRecord(line);
        const hours = parseFloat(rec.hours != null ? rec.hours : rec.hrs) || hoursFromRange(rec.start, rec.end);
        const tech = str(rec.tech || rec.who || rec.name || pkt.tech);
        const date = str(rec.date || rec.iso || defaultDate);
        const wo = str(rec.wo || rec.jobNumber || rec.job);
        const punchId = str(rec.punchId || rec.punch_id || rec.ticket || pkt.punchId);
        const customer = str(rec.customer || rec.customerName || rec.who);
        const start = str(rec.start), end = str(rec.end);
        const kind = /break/i.test(str(rec.kind || rec.type || rec.shopTask)) ? "break"
          : /shop/i.test(str(rec.kind || rec.type)) ? "shop" : "job";
        const job = matchCrmJob({ wo, customer, punchId, jobNumber: wo });
        const ids = [rec.id, rec.rangeId, punchId].filter(Boolean).map(String);
        results.push(applyProposed({
          ids,
          tech: tech || pkt.tech,
          date, start, end, hours, kind,
          billable: kind === "job",
          shopTask: kind === "break" ? "Break" : str(rec.shopTask),
          notes: str(rec.desc || rec.note || rec.notes || rec.description),
          parts: normalizeParts(rec.parts),
          wo, customerName: customer, job,
          source: "timechex-import",
          needParts: !!rec.needParts,
          extraLabor: !!rec.extraLabor
        }, seen));
      });
    }
    saveImportedIds(seen);
    const added = results.filter(r => r.status === "added").length;
    const unmatched = results.filter(r => r.status === "unmatched").length;
    const skipped = results.filter(r => r.status === "skipped").length;
    const jobsTouched = [];
    results.forEach(r => {
      if (r.job && jobsTouched.indexOf(r.job.id) < 0) jobsTouched.push(r.job.id);
    });
    if (added || unmatched) {
      if (typeof save === "function") save();
    }
    return {
      ok: true,
      added, skipped, unmatched,
      jobsTouched,
      results
    };
  }

  function attachUnmatchedEntry(entryId, jobId) {
    const hold = unmatchedTimesheets();
    const i = hold.findIndex(t => t.id === entryId);
    if (i < 0) return false;
    const rec = hold[i];
    const j = (jobs || []).find(x => x.id === jobId);
    if (!j) return false;
    hold.splice(i, 1);
    saveUnmatched(hold);
    rec.unmatched = false;
    rec.jobId = j.id;
    j.timesheets = j.timesheets || [];
    j.timesheets.push(rec);
    if (typeof addHistory === "function") {
      addHistory(j, "Timesheet attached", (rec.tech || "") + ", " + rec.hours + " hour" + (rec.hours === 1 ? "" : "s") + " from TimeChex (previously unmatched).", "TimeChex");
    }
    if (typeof save === "function") save();
    if (typeof toast === "function") toast("Attached to " + jobDisplay(j) + ".");
    return true;
  }

  /* ---------- Render ---------- */
  function shiftPeriod(dir) {
    const d = new Date(tsCursor);
    if (tsPeriod === "week") d.setDate(d.getDate() + dir * 7);
    else d.setMonth(d.getMonth() + dir);
    tsCursor = d;
    show("timesheets");
  }
  function setTsPeriod(mode) {
    tsPeriod = mode;
    if (mode === "week" || mode === "month") tsCursor = tsCursor || new Date();
    if (mode === "lastweek") tsCursor = addDays(new Date(), -7);
    tsImportOpen = false;
    show("timesheets");
  }
  function setTsTechFilter(name) {
    tsFilterTech = name || "all";
    show("timesheets");
  }
  function toggleTsEmployee(name) {
    tsCollapsed[name] = !tsCollapsed[name];
    show("timesheets");
  }
  function openTsImport() {
    tsImportOpen = true;
    tsImportError = "";
    show("timesheets");
  }
  function closeTsImport() {
    tsImportOpen = false;
    show("timesheets");
  }
  function runTsImport(text) {
    tsImportText = text || tsImportText;
    const result = importTimeChex(tsImportText);
    if (!result.ok) {
      tsImportError = result.error;
      tsImportSummary = null;
    } else {
      tsImportError = "";
      tsImportSummary = result;
      if (typeof toast === "function") {
        toast("Imported " + result.added + " entr" + (result.added === 1 ? "y" : "ies") +
          (result.skipped ? ", skipped " + result.skipped : "") +
          (result.unmatched ? ", " + result.unmatched + " unmatched" : "") + ".");
      }
    }
    tsImportOpen = true;
    show("timesheets");
    return result;
  }

  function renderTimesheets() {
    const range = tsRangeKeys();
    const techs = rosterTechs();
    const all = collectTimesheetEntries().filter(e => inRange(e.date, range));
    const filtered = tsFilterTech === "all" ? all : all.filter(e => e.tech === tsFilterTech);
    const unmatched = unmatchedTimesheets().filter(e => inRange(e.date, tsRangeKeys()) || !e.date);
    const names = techs.map(t => t.name);
    const extraNames = [];
    filtered.forEach(e => {
      if (e.tech && names.indexOf(e.tech) < 0 && extraNames.indexOf(e.tech) < 0 && e.tech !== "AOM Shop") extraNames.push(e.tech);
    });
    const showNames = (tsFilterTech === "all" ? names.concat(extraNames) : [tsFilterTech]).filter(Boolean);

    const chips = [`<button type="button" class="ts-filter-chip ${tsFilterTech === "all" ? "on" : ""}" data-testid="ts-filter-tech-all" onclick="setTsTechFilter('all')">All employees</button>`]
      .concat(techs.map(t => `<button type="button" class="ts-filter-chip ${tsFilterTech === t.name ? "on" : ""}" data-testid="ts-filter-tech" data-tech="${esc(t.name)}" onclick="setTsTechFilter('${esc(t.name)}')">${typeof techDot === "function" ? techDot(t.name) : ""} ${esc(t.name)}</button>`))
      .join("");

    return `
    <div class="ts-page" data-testid="timesheets-page" data-period="${esc(tsPeriod)}">
      <div class="page-head">
        <div>
          <p class="crumb"><a href="#" onclick="show('home');return false">Back to Hub</a></p>
          <h2>Timesheets</h2>
          <p class="muted-copy">Everyone's hours, sectioned by employee, then by day and customer. Hours come from the TimeChex phone app (imported here) or from entries already on a sales order.</p>
        </div>
        <div class="page-head-actions">
          ${window.TimeChexLink ? window.TimeChexLink.renderHeadButtons() : ""}
          <button type="button" class="ghost-btn" data-testid="ts-import-btn" onclick="openTsImport()">Load TimeChex backup</button>
        </div>
      </div>
      ${window.TimeChexLink ? window.TimeChexLink.renderSendNote() : ""}

      <div class="ts-toolbar">
        <div class="seg" role="tablist" aria-label="Date range">
          <button type="button" class="${tsPeriod === "week" ? "on" : ""}" data-testid="ts-period-week" onclick="setTsPeriod('week')">This week</button>
          <button type="button" class="${tsPeriod === "lastweek" ? "on" : ""}" data-testid="ts-period-lastweek" onclick="setTsPeriod('lastweek')">Last week</button>
          <button type="button" class="${tsPeriod === "month" ? "on" : ""}" data-testid="ts-period-month" onclick="setTsPeriod('month')">This month</button>
          <button type="button" class="${tsPeriod === "all" ? "on" : ""}" data-testid="ts-period-all" onclick="setTsPeriod('all')">All dates</button>
          <button type="button" class="${tsPeriod === "custom" ? "on" : ""}" data-testid="ts-period-custom" onclick="setTsPeriod('custom')">Custom</button>
        </div>
        <div class="ts-period">
          ${tsPeriod === "week" || tsPeriod === "month" ? `
            <button type="button" class="ghost-btn" data-testid="ts-prev" onclick="shiftPeriod(-1)">← Prev</button>
            <button type="button" class="ghost-btn" data-testid="ts-today" onclick="tsCursor=new Date(); show('timesheets')">Today</button>
            <button type="button" class="ghost-btn" data-testid="ts-next" onclick="shiftPeriod(1)">Next →</button>
          ` : ""}
          <strong class="ts-period-label" data-testid="ts-period-label">${esc(range.label)}</strong>
          ${tsPeriod === "custom" ? `
            <label class="ts-custom-dates">From <input type="date" data-testid="ts-from" value="${esc(tsCustomFrom)}" onchange="tsCustomFrom=this.value; show('timesheets')"></label>
            <label class="ts-custom-dates">To <input type="date" data-testid="ts-to" value="${esc(tsCustomTo)}" onchange="tsCustomTo=this.value; show('timesheets')"></label>
          ` : ""}
        </div>
      </div>

      <div class="ts-filters" data-testid="ts-filters">
        <div class="ts-filter-techs">${chips}</div>
      </div>

      ${unmatched.length ? renderUnmatched(unmatched) : ""}
      ${showNames.map(name => renderEmployee(name, filtered.filter(e => e.tech === name), techs.find(t => t.name === name))).join("")}
      ${!showNames.some(n => filtered.some(e => e.tech === n)) ? `<p class="muted-copy ts-empty" data-testid="ts-empty">No timesheet entries in this date range.</p>` : ""}
    </div>
    ${tsImportOpen ? renderImportModal() : ""}
    ${window.TimeChexLink ? window.TimeChexLink.renderSheetModal() : ""}`;
  }

  function renderUnmatched(rows) {
    const jobOpts = (jobs || []).filter(j => !j.mergedInto).map(j =>
      `<option value="${esc(j.id)}">${esc(jobDisplay(j))} — ${esc(j.customerName || "")}</option>`
    ).join("");
    return `
    <section class="ts-unmatched" data-testid="ts-unmatched">
      <h3>Unmatched TimeChex entries</h3>
      <p class="muted-copy">These hours came in from TimeChex but did not match a CRM sales order. Attach them to the right job so they show up on the invoice review.</p>
      ${rows.map(t => `
        <div class="ts-unmatched-row" data-testid="ts-unmatched-row" data-id="${esc(t.id)}">
          <div>
            <strong>${esc(t.tech || "Unknown")}</strong>
            · ${esc(t.date || "")} ${t.start && t.end ? esc(fmtClock(t.start) + "–" + fmtClock(t.end)) : ""}
            · ${fmtHours(t.hours)} hrs
            <div class="ts-job-meta">${esc(t.customerName || t.customer || "No customer")} ${t.wo ? "· WO " + esc(t.wo) : ""} ${t.notes ? "· " + esc(t.notes) : ""}</div>
          </div>
          <select data-testid="ts-attach-job" aria-label="Attach to job">${jobOpts}</select>
          <button type="button" class="ghost-btn" data-testid="ts-attach-btn" onclick="submitAttachUnmatched(event,'${esc(t.id)}')">Attach</button>
        </div>
      `).join("")}
    </section>`;
  }
  function submitAttachUnmatched(ev, id) {
    const row = ev.target.closest(".ts-unmatched-row");
    const sel = row ? row.querySelector("select") : null;
    const jobId = sel && sel.value;
    if (!jobId) {
      if (typeof toast === "function") toast("Pick a sales order first.");
      return;
    }
    attachUnmatchedEntry(id, jobId);
    show("timesheets");
  }

  function renderEmployee(name, rows, rec) {
    const tot = totalsFor(rows);
    const collapsed = !!tsCollapsed[name];
    const colorDot = (typeof techDot === "function") ? techDot(name, "lg") : "";
    const days = {};
    rows.forEach(r => {
      const d = r.date || "unknown";
      (days[d] = days[d] || []).push(r);
    });
    const dayKeys = Object.keys(days).sort().reverse();
    return `
    <section class="ts-employee ${collapsed ? "is-collapsed" : ""}" data-testid="ts-employee" data-tech="${esc(name)}" style="border-left-color:${esc((rec && rec.color) || "var(--navy)")}">
      <button type="button" class="ts-employee-head" data-testid="ts-employee-head" onclick="toggleTsEmployee('${esc(name)}')">
        <span class="ts-employee-who">
          <span class="ts-chevron" aria-hidden="true">${collapsed ? "▸" : "▾"}</span>
          ${colorDot}
          <strong>${esc(name)}</strong>
        </span>
        <div class="ts-emp-stats" data-testid="ts-employee-stats">
          <div><b>${fmtHours(tot.total)}</b><span>Total hours</span></div>
          <div><b>${fmtHours(tot.billable)}</b><span>Job hours</span></div>
          <div><b>${fmtHours(tot.shop)}</b><span>Shop / non-billable</span></div>
          <div><b>${fmtHours(tot.brk)}</b><span>Break</span></div>
        </div>
      </button>
      <div class="ts-employee-body">
        ${dayKeys.length ? dayKeys.map(d => renderDay(d, days[d])).join("") : `<p class="muted-copy ts-empty">No hours for ${esc(name)} in this range.</p>`}
      </div>
    </section>`;
  }

  function renderDay(iso, rows) {
    const tot = totalsFor(rows);
    const groups = [];
    const map = {};
    rows.forEach(r => {
      const key = r.jobId ? "job:" + r.jobId : (r.unmatched ? "unmatched:" + (r.customerName || r.id) : (r.kind === "shop" || (!r.jobId && r.kind === "break") ? "shop" : "cust:" + (r.customerName || "shop")));
      if (!map[key]) {
        map[key] = { key, rows: [], jobId: r.jobId, customerName: r.customerName, boat: r.boat, motor: r.motor, jobNumber: r.jobNumber, unmatched: r.unmatched, shop: !r.jobId && (r.kind === "shop" || r.kind === "break") };
        groups.push(map[key]);
      }
      if (r.boat) map[key].boat = map[key].boat || r.boat;
      if (r.motor) map[key].motor = map[key].motor || r.motor;
      if (r.customerName && map[key].customerName === "Shop" && r.kind === "job") map[key].customerName = r.customerName;
      map[key].rows.push(r);
    });
    groups.sort((a, b) => {
      if (a.shop !== b.shop) return a.shop ? 1 : -1;
      return String(a.customerName || "").localeCompare(String(b.customerName || ""));
    });
    return `
    <div class="ts-day" data-testid="ts-day" data-date="${esc(iso)}">
      <div class="ts-day-head">
        <h3>${esc(fmtDay(iso))}</h3>
        <span class="ts-day-total" data-testid="ts-day-total">${fmtHours(tot.total)} hrs</span>
      </div>
      ${groups.map(renderJobGroup).join("")}
    </div>`;
  }

  function renderJobGroup(g) {
    const tot = totalsFor(g.rows);
    const title = g.shop && !g.jobId ? "Shop / non-billable" : (g.customerName || "Job");
    const unit = [g.boat, g.motor].filter(Boolean).join(" · ");
    const open = g.jobId
      ? `<button type="button" class="ts-open" data-testid="ts-open-job" onclick="event.stopPropagation(); openTimesheetJob('${esc(g.jobId)}')">Open in Work</button>`
      : (g.unmatched ? `<span class="ts-flag">Unmatched</span>` : "");
    return `
    <div class="ts-job" data-testid="ts-job" data-job="${esc(g.jobId || "")}" data-customer="${esc(g.customerName || "")}">
      <div class="ts-job-head">
        <div>
          <strong>${esc(title)}</strong>
          <div class="ts-job-meta">${[g.jobNumber, unit].filter(Boolean).map(esc).join(" · ")}</div>
        </div>
        <div>${open} <span class="ts-job-hours">${fmtHours(tot.total)} hrs</span></div>
      </div>
      ${g.rows.slice().sort((a, b) => String(a.start || "").localeCompare(String(b.start || ""))).map(renderEntry).join("")}
    </div>`;
  }

  function renderEntry(r) {
    const when = (r.start && r.end) ? (fmtClock(r.start) + "–" + fmtClock(r.end)) : "Time not recorded";
    const flags = [];
    if (r.kind === "break") flags.push(`<span class="ts-flag break">Break</span>`);
    if (r.kind === "shop") flags.push(`<span class="ts-flag shop">${esc(r.shopTask || "Shop time")}</span>`);
    if (r.needParts) flags.push(`<span class="ts-flag parts">Needs parts</span>`);
    if (r.extraLabor) flags.push(`<span class="ts-flag">Extra labor</span>`);
    if (r.jobComplete) flags.push(`<span class="ts-flag ok">Job complete</span>`);
    if (r.source === "timechex-import" || r.source === "timechex" || r.source === "timechex-manual") flags.push(`<span class="ts-flag">TimeChex</span>`);
    const parts = (r.parts || []).length
      ? `<ul class="ts-parts">${r.parts.map(p => `<li>${esc((p.qty && p.qty !== 1 ? p.qty + " × " : "") + p.desc + (p.sku ? " (" + p.sku + ")" : ""))}</li>`).join("")}</ul>`
      : "";
    return `
    <div class="ts-entry" data-testid="ts-entry" data-id="${esc(r.id || "")}">
      <div class="ts-when">${esc(when)}</div>
      <div class="ts-hrs">${fmtHours(r.hours)} hrs</div>
      <div class="ts-notes">
        ${esc(r.notes || r.shopTask || "") || '<span class="ts-job-meta">No notes</span>'}
        ${flags.length ? `<div class="ts-flags">${flags.join("")}</div>` : ""}
        ${parts}
      </div>
    </div>`;
  }

  function openTimesheetJob(id) {
    if (typeof openWorkDoc === "function") openWorkDoc(id);
    else show("job", id);
  }

  function renderImportModal() {
    const s = tsImportSummary;
    const summary = s ? `
      <div class="ts-summary" data-testid="ts-import-summary">
        <strong>Import complete</strong>
        <ul>
          <li data-testid="ts-import-added">${s.added} new entr${s.added === 1 ? "y" : "ies"} added</li>
          <li data-testid="ts-import-skipped">${s.skipped} skipped (already imported or zero hours)</li>
          <li data-testid="ts-import-unmatched">${s.unmatched} unmatched — attach ${s.unmatched === 1 ? "it" : "them"} to a CRM job below</li>
          <li>${(s.jobsTouched || []).length} sales order${(s.jobsTouched || []).length === 1 ? "" : "s"} updated</li>
        </ul>
      </div>` : "";
    return `
    <div class="ts-modal-back" data-testid="ts-import-backdrop" onclick="closeTsImport()"></div>
    <div class="ts-modal" data-testid="ts-import-modal" role="dialog" aria-labelledby="ts-import-title">
      <h3 id="ts-import-title">Load TimeChex backup</h3>
      <p class="muted-copy">Paste or choose a TimeChex 1.0 book (<code>kind: "timechex-book"</code>) or a <code>timechex-hours</code> packet. Re-importing the same punches will not double the hours.</p>
      <label class="ts-file">Choose a JSON file
        <input type="file" accept="application/json,.json" data-testid="ts-import-file" onchange="handleTsImportFile(event)">
      </label>
      <textarea data-testid="ts-import-text" placeholder='{ "kind": "timechex-book", "version": 1, ... }' oninput="tsImportText=this.value">${esc(tsImportText)}</textarea>
      ${tsImportError ? `<p class="ts-error" data-testid="ts-import-error">${esc(tsImportError)}</p>` : ""}
      ${summary}
      <div class="ts-modal-actions">
        <button type="button" class="primary-btn" data-testid="ts-import-run" onclick="runTsImport(document.querySelector('[data-testid=ts-import-text]').value)">Import</button>
        <button type="button" class="ghost-btn" data-testid="ts-import-close" onclick="closeTsImport()">Close</button>
      </div>
    </div>`;
  }
  function handleTsImportFile(ev) {
    const file = ev.target.files && ev.target.files[0];
    ev.target.value = "";
    if (!file) return;
    file.text().then(text => {
      tsImportText = text;
      tsImportError = "";
      tsImportSummary = null;
      show("timesheets");
    }).catch(() => {
      tsImportError = "Could not read that file.";
      show("timesheets");
    });
  }

  /* ---------- Routing, links, seed hook ---------- */
  const _showTs = typeof show === "function" ? show : function () {};
  show = function (view, id) {
    if (view === "timesheets" || view === "timechex" || view === "timesheet") {
      currentView = "timesheets";
      if (typeof setActiveNav === "function") setActiveNav("timesheets");
      const app = document.getElementById("app");
      if (app) app.innerHTML = renderTimesheets();
      window.scrollTo(0, 0);
      const main = document.querySelector("main");
      if (main) main.scrollTop = 0;
      return;
    }
    return _showTs(view, id);
  };

  if (typeof hubComing === "function") {
    const _hubComingTs = hubComing;
    hubComing = function (name) {
      if (name === "TimeChex") { show("timesheets"); return; }
      return _hubComingTs(name);
    };
  }

  const _resetSeedTs = typeof resetSeed === "function" ? resetSeed : null;
  resetSeed = function (force) {
    try { localStorage.removeItem(SEED_FLAG); } catch (e) { /* ignore */ }
    try { localStorage.removeItem(SHOP_KEY); } catch (e) { /* ignore */ }
    try { localStorage.removeItem(UNMATCHED_KEY); } catch (e) { /* ignore */ }
    try { localStorage.removeItem(IMPORT_IDS_KEY); } catch (e) { /* ignore */ }
    const r = _resetSeedTs ? _resetSeedTs(force) : undefined;
    try { seedSampleTimesheets(true); } catch (e) { /* ignore */ }
    return r;
  };

  try { seedSampleTimesheets(false); } catch (e) { /* ignore */ }

  window.Timesheets = {
    render: renderTimesheets,
    collect: collectTimesheetEntries,
    parse: parseTimeChexPayload,
    importBook: importTimeChex,
    seed: seedSampleTimesheets,
    attach: attachUnmatchedEntry,
    range: tsRangeKeys,
    matchJob: matchCrmJob
  };
  window.setTsPeriod = setTsPeriod;
  window.setTsTechFilter = setTsTechFilter;
  window.toggleTsEmployee = toggleTsEmployee;
  window.shiftPeriod = shiftPeriod;
  window.openTsImport = openTsImport;
  window.closeTsImport = closeTsImport;
  window.runTsImport = runTsImport;
  window.handleTsImportFile = handleTsImportFile;
  window.submitAttachUnmatched = submitAttachUnmatched;
  window.openTimesheetJob = openTimesheetJob;
  window.renderTimesheets = renderTimesheets;
  function bindTs(name, getter, setter) {
    Object.defineProperty(window, name, { configurable: true, get: getter, set: setter });
  }
  bindTs("tsPeriod", function () { return tsPeriod; }, function (v) { tsPeriod = v; });
  bindTs("tsCursor", function () { return tsCursor; }, function (v) { tsCursor = v; });
  bindTs("tsCustomFrom", function () { return tsCustomFrom; }, function (v) { tsCustomFrom = v; });
  bindTs("tsCustomTo", function () { return tsCustomTo; }, function (v) { tsCustomTo = v; });
  bindTs("tsFilterTech", function () { return tsFilterTech; }, function (v) { tsFilterTech = v; });
  bindTs("tsCollapsed", function () { return tsCollapsed; }, function (v) { tsCollapsed = v; });
  bindTs("tsImportOpen", function () { return tsImportOpen; }, function (v) { tsImportOpen = v; });
  bindTs("tsImportText", function () { return tsImportText; }, function (v) { tsImportText = v; });
  bindTs("tsImportError", function () { return tsImportError; }, function (v) { tsImportError = v; });
  bindTs("tsImportSummary", function () { return tsImportSummary; }, function (v) { tsImportSummary = v; });
})();
