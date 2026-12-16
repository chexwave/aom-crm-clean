/* TimeChex link (AD-16)
   1. "Send to TimeChex": one tap makes one job list file (timechex-jobs v1) with every open sales order
      that has work on it, plus the numbers that are now closed. The office emails it to the techs.
   2. "Import TimeChex timesheet": reads the timesheet file a tech sends back (timechex-timesheet v1),
      shows what it will do first, then adds the hours to the matching sales orders.
   Hours go on the sales order's timesheet log (jobs[].timesheets[]), not as new billable labor lines,
   the same as every other timesheet entry (see DATA-MODEL.md). */
(function () {
  "use strict";

  const SOURCE_KEY = "aom_source_id";
  const SENT_KEY = "aom_timechex_sent";
  const SHEET_IMPORTS_KEY = "aom_timechex_sheet_imports";
  const SHOP_KEY = "aom_shop_timesheets";
  const UNMATCHED_KEY = "aom_unmatched_timesheets";

  let lastSend = null;
  let sheetOpen = false;
  let sheetText = "";
  let sheetError = "";
  let sheetPreview = null;
  let sheetDone = null;

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function readJson(key, fallback) {
    try {
      const v = JSON.parse(localStorage.getItem(key) || "null");
      return v == null ? fallback : v;
    } catch (e) { return fallback; }
  }
  function writeJson(key, v) {
    try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) { /* ignore */ }
  }
  function nowDate() { return new Date(); }
  function localDay(d) {
    const p = n => String(n).padStart(2, "0");
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
  }
  function sourceId() {
    let id = "";
    try { id = localStorage.getItem(SOURCE_KEY) || ""; } catch (e) { /* ignore */ }
    if (!id) {
      id = "aom-crm-" + Math.random().toString(36).slice(2, 10);
      try { localStorage.setItem(SOURCE_KEY, id); } catch (e) { /* ignore */ }
    }
    return id;
  }
  function shopName() {
    try { return (typeof companyData === "function" && companyData().name) || "American Outboard Motors"; } catch (e) { return "American Outboard Motors"; }
  }
  function allJobs() { return (typeof jobs !== "undefined" && Array.isArray(jobs)) ? jobs : []; }
  function soOf(j) { return typeof docNum === "function" ? docNum(j) : String((j.jobNumber || "").match(/\d+/) || ""); }
  function stageOf(j) { return typeof docStage === "function" ? docStage(j) : (j.stage || ""); }
  function numberOf(j) { return typeof displayJobNumber === "function" ? displayJobNumber(j) : (j.jobNumber || j.id); }
  function hasWork(j) {
    if (typeof hasLaborOrService === "function") return hasLaborOrService(j);
    return (j.labor || []).length > 0 || (j.services || []).length > 0;
  }

  /* ---------- 1. job list for TimeChex ---------- */
  function isOpenWork(j) {
    return !!j && !j.mergedInto && stageOf(j) === "Sales Order" && hasWork(j);
  }
  function closedReason(j) {
    if (j.mergedInto) return "merged";
    const st = stageOf(j);
    if (st === "Invoice") return "invoiced";
    if (st === "Archive") return "archived";
    return "";
  }
  function jobDescription(j) {
    const lines = []
      .concat((j.labor || []).map(l => l.desc).filter(d => d && String(d).toLowerCase() !== "order parts"))
      .concat((j.services || []).map(s => s.desc || s.name).filter(Boolean));
    let text = lines.join("; ");
    if (!text) text = (j.workGroups || []).join(", ");
    if (!text) text = j.note || j.notes || "";
    text = String(text).replace(/\s+/g, " ").trim();
    return text.length > 200 ? text.slice(0, 197) + "..." : text;
  }
  function jobLocation(j) {
    const b = (typeof boatById === "function" && j.boatId) ? boatById(j.boatId) : null;
    if (b && b.location) return b.location;
    const snap = j.unitSnapshot && j.unitSnapshot.boat;
    return (snap && snap.location) || "";
  }
  function openRequests(j) {
    return (j.techRequests || []).filter(r => !r.resolved).map(r => ({ kind: r.kind || "work", text: r.text || "" }));
  }
  function officeJob(j) {
    return {
      so: soOf(j),
      number: numberOf(j),
      customer: j.customerName || "",
      boat: j.boat || "",
      motor: j.motor || "",
      location: jobLocation(j),
      description: jobDescription(j),
      status: typeof subState === "function" ? subState(j) : "",
      techs: j.assignedTo ? [j.assignedTo] : [],
      scheduled: (j.schedule && j.schedule.start) || "",
      parts: (j.parts || []).map(p => ({ qty: parseFloat(p.qty) || 1, desc: p.desc || "", sku: p.sku || "", status: p.orderStatus || "none" })).filter(p => p.desc),
      requests: openRequests(j)
    };
  }
  function buildJobsFile(at) {
    const when = at || nowDate();
    const open = allJobs().filter(isOpenWork);
    const openSo = new Set(open.map(soOf));
    const closed = [];
    const seen = new Set();
    allJobs().forEach(j => {
      const reason = closedReason(j);
      const so = soOf(j);
      if (!reason || openSo.has(so) || seen.has(so)) return;
      seen.add(so);
      closed.push({ so, number: numberOf(j), reason });
    });
    open.sort((a, b) => Number(soOf(a)) - Number(soOf(b)));
    closed.sort((a, b) => Number(a.so) - Number(b.so));
    return {
      format: "timechex-jobs",
      version: 1,
      generatedAt: when.toISOString(),
      source: { id: sourceId(), app: "AOM CRM", shop: shopName() },
      jobs: open.map(officeJob),
      closed
    };
  }
  function jobsFilename(at) { return "TimeChex-jobs-" + localDay(at || nowDate()) + ".json"; }
  function download(name, text) {
    const blob = new Blob([text], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
  async function sendToTimeChex() {
    const at = nowDate();
    const file = buildJobsFile(at);
    const name = jobsFilename(at);
    const text = JSON.stringify(file, null, 2);
    let how = "saved";
    if (window.CrmNative && window.CrmNative.isNative()) {
      // Android app: save the file on the phone or share it (email, Drive, TimeChex).
      const r = await window.CrmNative.saveOrShare(name, text, { title: "Send to TimeChex", hint: "Share it to the techs (email or TimeChex), or save it on this phone.", shareTitle: "Jobs for TimeChex", message: "Open this file in TimeChex: Menu, Get jobs from the office." });
      if (!r) { if (typeof toast === "function") toast("Nothing was sent."); return file; }
      how = r;
    } else try {
      const f = typeof File === "function" ? new File([text], name, { type: "application/json" }) : null;
      if (f && navigator.canShare && navigator.canShare({ files: [f] }) && navigator.share) {
        await navigator.share({ files: [f], title: "Jobs for TimeChex", text: "Open this file in TimeChex: Menu, Get jobs from the office." });
        how = "shared";
      } else {
        download(name, text);
      }
    } catch (e) {
      if (e && e.name === "AbortError") { toast("Nothing was sent."); return file; }
      download(name, text);
    }
    lastSend = { at: file.generatedAt, open: file.jobs.length, closed: file.closed.length, name, how };
    writeJson(SENT_KEY, lastSend);
    if (typeof toast === "function") toast("Job list ready: " + file.jobs.length + " open job" + (file.jobs.length === 1 ? "" : "s") + ".");
    if (typeof show === "function" && typeof currentView !== "undefined" && currentView === "timesheets") show("timesheets");
    return file;
  }
  function fmtWhen(iso) {
    const d = new Date(iso);
    if (isNaN(d)) return "";
    return d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }) + " at " + d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  }
  function renderSendNote() {
    const s = lastSend || readJson(SENT_KEY, null);
    if (!s) return `<p class="tcx-send-note muted-copy" data-testid="tcx-send-note">Send to TimeChex makes one file with every open sales order that has work on it. Email it to the techs. They open it in TimeChex.</p>`;
    return `<div class="tcx-send-result" data-testid="tcx-send-result">
      <strong>Job list ${s.how === "shared" ? "shared" : "saved"}: ${s.open} open job${s.open === 1 ? "" : "s"}, ${s.closed} closed</strong>
      <span>${esc(s.name)} · ${esc(fmtWhen(s.at))}. Email it to the techs. In TimeChex: Menu, Get jobs from the office.</span>
    </div>`;
  }

  /* ---------- 2. timesheet back from TimeChex ---------- */
  function parseSheetFile(text) {
    let data;
    try { data = JSON.parse(String(text || "")); } catch (e) { return { error: "That is not a TimeChex timesheet file." }; }
    if (!data || typeof data !== "object") return { error: "That is not a TimeChex timesheet file." };
    if (data.format === "timechex-jobs") return { error: "That is the job list for TimeChex, not a timesheet. Pick the timesheet file the tech sent." };
    if (data.kind === "timechex-book" || data.kind === "timechex-hours") return { error: "That is a TimeChex backup. Use Load TimeChex backup for that one." };
    if (data.format !== "timechex-timesheet") return { error: "That is not a TimeChex timesheet file." };
    if (Number(data.version) > 1) return { error: "This timesheet is from a newer TimeChex. Update the CRM and try again." };
    if (!Array.isArray(data.entries)) return { error: "This timesheet has no jobs in it." };
    return { file: data };
  }
  function findSo(so, number) {
    const list = allJobs().filter(j => !j.mergedInto);
    const clean = String(so || "").replace(/\D/g, "");
    if (clean) {
      const hits = list.filter(j => soOf(j) === clean);
      if (hits.length) return hits.find(j => stageOf(j) === "Sales Order") || hits[0];
    }
    if (number && window.Timesheets && typeof window.Timesheets.matchJob === "function") return window.Timesheets.matchJob({ wo: number });
    return null;
  }
  function entryKey(file, e) { return String((file.worker && file.worker.name) || "") + "|" + String(e.id || (e.date + e.start + e.customer)); }
  function fmtHrs(n) {
    const v = Math.round((parseFloat(n) || 0) * 100) / 100;
    return v + " hr" + (v === 1 ? "" : "s");
  }
  function niceDate(iso) {
    const d = new Date(String(iso || "") + "T12:00:00");
    if (isNaN(d)) return String(iso || "");
    return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }).replace(",", "");
  }
  function hm(min) {
    const m = Math.max(0, Math.round(min || 0));
    return Math.floor(m / 60) + "h " + String(m % 60).padStart(2, "0") + "m";
  }
  function invoicedStage(j) {
    const st = stageOf(j);
    return st === "Invoice" || st === "Archive";
  }
  /* ---------- Labor balance: quoted labor starts it below zero, worked time adds to it ---------- */
  function rnd2(n) { return Math.round((Number(n) || 0) * 100) / 100; }
  function isOrderParts(l) { return !!l && String(l.desc || "").toLowerCase() === "order parts"; }
  /** Labor lines that were quoted (not the old TimeChex lines, not the line made at invoicing for unquoted work). */
  function quotedLines(j) {
    const out = [];
    (j.labor || []).forEach((l, i) => {
      if (!l || isOrderParts(l) || l.source === "timechex" || l.fromWorked) return;
      out.push({ l, i, hours: parseFloat(l.hours) || 0 });
    });
    return out;
  }
  function workedEntries(j) {
    return (j.timesheets || []).filter(t => t && t.billable !== false && (t.kind || "job") === "job" && (parseFloat(t.hours) || 0) > 0);
  }
  function workedHours(j) { return rnd2(workedEntries(j).reduce((s, t) => s + (parseFloat(t.hours) || 0), 0)); }
  /** "4h", "1h 30m", "45m". */
  function hmText(h) {
    const m = Math.round(Math.abs(Number(h) || 0) * 60);
    const hh = Math.floor(m / 60), mm = m % 60;
    if (!hh && !mm) return "0h";
    return (hh ? hh + "h" : "") + (hh && mm ? " " : "") + (mm ? mm + "m" : "");
  }
  function billingLocked(j) {
    return invoicedStage(j) || !!(j.billing && j.billing.adjusted);
  }
  function laborBalance(j, forWorked) {
    const snap = invoicedStage(j) && j.billing && j.billing.final ? j.billing : null;
    const quoted = snap ? snap.quoted : rnd2(quotedLines(j).reduce((s, x) => s + x.hours, 0));
    const worked = forWorked != null ? rnd2(forWorked) : (snap ? snap.worked : workedHours(j));
    const bal = rnd2(worked - quoted);
    let state, text;
    if (quoted > 0.004) {
      if (Math.abs(bal) < 0.004) { state = "even"; text = "Right on quote"; }
      else if (bal < 0) { state = "under"; text = hmText(-bal) + " under quote"; }
      else { state = "over"; text = hmText(bal) + " over quote"; }
    } else if (worked > 0.004) { state = "noquote"; text = hmText(worked) + " worked, no labor quoted"; }
    else { state = "none"; text = "No labor quoted"; }
    return { quoted, worked, balance: bal, state, text };
  }
  /** Share billed hours over the quoted labor lines: each keeps its quoted hours and the difference goes on the last line. */
  function distributeBilled(j, billed) {
    const lines = quotedLines(j);
    const out = {};
    if (!lines.length) return out;
    lines.forEach(x => { out[x.i] = x.hours; });
    let diff = rnd2((Number(billed) || 0) - lines.reduce((s, x) => s + x.hours, 0));
    for (let k = lines.length - 1; k >= 0 && Math.abs(diff) > 0.004; k--) {
      const idx = lines[k].i;
      const v = rnd2(out[idx] + diff);
      if (v >= 0) { out[idx] = v; diff = 0; }
      else { out[idx] = 0; diff = v; }
    }
    return out;
  }
  function entryId(row) { return "ts-tcx-" + row.key.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 60); }
  function moneyText(n) { return typeof money === "function" ? money(n) : "$" + (Number(n) || 0).toFixed(2); }

  function previewSheet(file) {
    const done = readJson(SHEET_IMPORTS_KEY, {});
    const rows = (file.entries || []).map(e => {
      const key = entryKey(file, e);
      const prior = done[key];
      const hours = Number(e.roundedHours) || 0;
      const row = { key, e, hours, job: null, action: "", note: "" };
      if (e.running) { row.action = "running"; row.note = "Still clocked in. Send the timesheet again after clocking out."; return row; }
      if (!(Number(e.exactMinutes) > 0) && !(hours > 0)) { row.action = "skip"; row.note = "No time on it."; return row; }
      if (e.shop) row.action = "shop";
      else {
        row.job = findSo(e.so, e.number);
        row.action = row.job ? "add" : "unmatched";
        if (row.job && !e.linked) row.note = "The number was typed in TimeChex, not picked from the job list.";
        if (!row.job) row.note = e.so ? "No sales order " + e.so + " here." : "No sales order number on it.";
      }
      if (prior) {
        const same = Number(prior.hours) === hours && String(prior.status || "") === String(e.status || "") && Number(prior.exactMinutes) === Number(e.exactMinutes);
        if (same) { row.action = "dupe"; row.note = "Already imported."; }
        else if (row.action === "add" || row.action === "shop") { row.action = row.action === "add" ? "update" : "shop-update"; row.note = "Imported before. The hours changed."; }
      }
      return row;
    });
    // Per sales order: the labor balance before and after this import.
    const order = [];
    const byJob = {};
    rows.forEach(row => {
      if (!row.job || (row.action !== "add" && row.action !== "update")) return;
      const j = row.job;
      let b = byJob[j.id];
      if (!b) { b = byJob[j.id] = { job: j, delta: 0, flagged: [], rows: [] }; order.push(b); }
      const existing = (j.timesheets || []).find(t => t.id === entryId(row));
      const lock = billingLocked(j);
      b.rows.push(row);
      if (existing && row.action === "update" && lock) {
        row.flag = "changed";
        b.flagged.push(row);
      } else {
        b.delta += row.hours - (existing ? (parseFloat(existing.hours) || 0) : 0);
        if (lock && !existing) { row.flag = "added"; b.flagged.push(row); }
      }
    });
    const jobsOut = order.map(b => {
      const before = laborBalance(b.job);
      const after = laborBalance(b.job, invoicedStage(b.job) ? before.worked : before.worked + b.delta);
      return { job: b.job, before, after, flagged: b.flagged, rows: b.rows, locked: billingLocked(b.job) };
    });
    const count = a => rows.filter(r => a.indexOf(r.action) >= 0).length;
    return { file, rows, balances: jobsOut, add: count(["add"]), update: count(["update", "shop-update"]), dupe: count(["dupe"]), unmatched: count(["unmatched"]), shop: count(["shop"]), running: count(["running"]),
      flagged: jobsOut.reduce((s, b) => s + b.flagged.length, 0) };
  }

  function uniqueRequests(list) {
    const out = [];
    (list || []).forEach(r => {
      const text = String(r.text || "").trim();
      if (text && !out.some(o => o.kind === r.kind && o.text === text)) out.push({ kind: r.kind || "work", text });
    });
    return out;
  }
  function recordFor(file, row) {
    const e = row.e;
    const worker = (file.worker && file.worker.name) || "";
    const tech = (typeof techBy === "function" && worker) ? techBy(worker) : null;
    const notes = [e.work].concat(e.notes || []).filter(Boolean).join("\n");
    const reqs = uniqueRequests(e.requests);
    return {
      id: entryId(row),
      date: e.date,
      tech: worker,
      techId: (tech && tech.id) || "",
      hours: row.hours,
      exactHours: Number(e.exactHours) || 0,
      exactMinutes: Number(e.exactMinutes) || 0,
      start: e.start || "",
      end: e.end || "",
      breakMinutes: Number(e.breakMinutes) || 0,
      notes,
      parts: (e.parts || []).map(p => ({ qty: parseFloat(p.qty) || 1, desc: p.name || p.desc || "", sku: "" })).filter(p => p.desc),
      kind: e.shop ? "shop" : "job",
      shopTask: e.shop ? (e.work || "Shop") : "",
      billable: !e.shop,
      needParts: reqs.some(r => r.kind === "parts"),
      extraLabor: reqs.some(r => r.kind === "time" || r.kind === "work"),
      jobComplete: !!e.finished,
      status: e.statusLabel || "",
      requests: reqs,
      source: "timechex-timesheet",
      importIds: [row.key],
      customerName: e.customer || "",
      wo: e.so || "",
      linked: !!e.linked,
      fileId: file.id || "",
      createdAt: new Date().toISOString()
    };
  }

  function applySheet(preview) {
    const p = preview || sheetPreview;
    if (!p) return null;
    const done = readJson(SHEET_IMPORTS_KEY, {});
    const shop = readJson(SHOP_KEY, []);
    const hold = readJson(UNMATCHED_KEY, []);
    const touched = new Set();
    const result = { added: 0, updated: 0, skipped: 0, unmatched: 0, shop: 0, jobs: [], flagged: 0 };
    p.rows.forEach(row => {
      if (row.action === "dupe" || row.action === "running" || row.action === "skip") { result.skipped++; return; }
      const rec = recordFor(p.file, row);
      if (row.action === "shop" || row.action === "shop-update") {
        const i = shop.findIndex(t => t.id === rec.id);
        if (i >= 0) shop[i] = Object.assign({}, shop[i], rec); else shop.push(rec);
        result.shop++;
      } else if (row.action === "unmatched") {
        const i = hold.findIndex(t => t.id === rec.id);
        rec.unmatched = true;
        if (i >= 0) hold[i] = Object.assign({}, hold[i], rec); else hold.push(rec);
        result.unmatched++;
      } else if (row.job) {
        const j = row.job;
        j.timesheets = j.timesheets || [];
        const i = j.timesheets.findIndex(t => t.id === rec.id);
        rec.jobId = j.id;
        const lock = billingLocked(j);
        if (i >= 0 && row.action === "update" && lock) {
          // Billing was already decided: keep the logged hours, remember what TimeChex says now, and ask for a look.
          const cur = j.timesheets[i];
          j.tcxFlags = (j.tcxFlags || []).filter(f => f.entryId !== rec.id);
          j.tcxFlags.push({ kind: "changed", entryId: rec.id, text: (rec.tech || "Worker") + " " + niceDate(rec.date) + ": TimeChex now says " + fmtHrs(rec.hours) + " (exact " + hm(rec.exactMinutes) + "), the log has " + fmtHrs(cur.hours) + ".",
            pending: { hours: rec.hours, exactHours: rec.exactHours, exactMinutes: rec.exactMinutes, start: rec.start, end: rec.end }, at: new Date().toISOString() });
          result.flagged++;
          if (typeof addHistory === "function") addHistory(j, "TimeChex hours changed, needs a look",
            rec.tech + " on " + niceDate(rec.date) + ": TimeChex now says " + fmtHrs(rec.hours) + " (exact " + hm(rec.exactMinutes) + "), but billing was already " + (invoicedStage(j) ? "invoiced" : "changed") + ", so the log was kept at " + fmtHrs(cur.hours) + ". Check hours to bill.", "TimeChex");
          touched.add(j.id);
        } else {
          if (i >= 0) j.timesheets[i] = Object.assign({}, j.timesheets[i], rec); else j.timesheets.push(rec);
          if (row.action === "update") result.updated++; else result.added++;
          if (lock && i < 0) {
            j.tcxFlags = j.tcxFlags || [];
            j.tcxFlags.push({ kind: "added", entryId: rec.id, text: (rec.tech || "Worker") + " " + niceDate(rec.date) + ": " + fmtHrs(rec.hours) + " were added after billing was " + (invoicedStage(j) ? "invoiced" : "changed") + ".", at: new Date().toISOString() });
            result.flagged++;
          }
          const newReqs = rec.requests.filter(r => !(j.techRequests || []).some(o => o.kind === r.kind && o.text === r.text && !o.resolved));
          if (newReqs.length) {
            j.techRequests = (j.techRequests || []).concat(newReqs.map(r => ({ kind: r.kind, text: r.text, from: rec.tech, date: rec.date, resolved: false })));
          }
          if (typeof addHistory === "function") {
            addHistory(j, row.action === "update" ? "Timesheet updated" : "Timesheet imported",
              rec.tech + ", " + fmtHrs(rec.hours) + " on " + niceDate(rec.date) + " (exact " + hm(rec.exactMinutes) + ") from TimeChex." +
              (newReqs.length ? " Requests: " + newReqs.map(r => r.text).join("; ") + "." : ""), "TimeChex");
          }
          if (rec.jobComplete && !j.jobComplete) {
            j.jobComplete = true;
            if (typeof addHistory === "function") addHistory(j, "Job finished", rec.tech + " marked the job finished in TimeChex. Ready for invoicing.", "TimeChex");
          }
          touched.add(j.id);
        }
      }
      done[row.key] = { hours: row.hours, exactMinutes: Number(row.e.exactMinutes) || 0, status: row.e.status || "", at: new Date().toISOString(), file: p.file.id || "" };
    });
    // History note: the new labor balance of each sales order touched.
    (p.balances || []).forEach(b => {
      if (typeof addHistory !== "function") return;
      const now = laborBalance(b.job);
      addHistory(b.job, "Labor balance", "Quoted " + hmText(now.quoted) + ", worked " + hmText(now.worked) + ": " + now.text + ".", "TimeChex");
    });
    writeJson(SHEET_IMPORTS_KEY, done);
    writeJson(SHOP_KEY, shop);
    writeJson(UNMATCHED_KEY, hold);
    result.jobs = Array.from(touched);
    if (typeof save === "function") save();
    return result;
  }

  /* ---------- UI ---------- */
  function openSheetImport() {
    sheetOpen = true;
    sheetError = "";
    sheetPreview = null;
    sheetDone = null;
    sheetText = "";
    show("timesheets");
  }
  function closeSheetImport() {
    sheetOpen = false;
    show("timesheets");
  }
  function loadSheetText(text) {
    sheetText = text || "";
    sheetDone = null;
    const parsed = parseSheetFile(sheetText);
    if (parsed.error) { sheetError = parsed.error; sheetPreview = null; }
    else { sheetError = ""; sheetPreview = previewSheet(parsed.file); }
    sheetOpen = true;
    show("timesheets");
    return sheetPreview;
  }
  function handleSheetFile(ev) {
    const file = ev.target.files && ev.target.files[0];
    ev.target.value = "";
    if (!file) return;
    file.text().then(loadSheetText).catch(() => { sheetError = "Could not read that file."; show("timesheets"); });
  }
  function runApplySheet() {
    const r = applySheet(sheetPreview);
    if (!r) return null;
    sheetDone = r;
    sheetPreview = null;
    if (typeof toast === "function") toast("Timesheet added to " + r.jobs.length + " sales order" + (r.jobs.length === 1 ? "" : "s") + ".");
    show("timesheets");
    return r;
  }
  const ACTION_TEXT = {
    add: "Will add", update: "Will update", dupe: "Already imported", unmatched: "No matching sales order",
    shop: "Shop time", "shop-update": "Shop time (update)", running: "Still clocked in", skip: "Skipped"
  };
  function renderRow(row) {
    const e = row.e;
    const so = row.job ? numberOf(row.job) : (e.so ? "No. " + e.so : "No number");
    const reqs = (e.requests || []).length;
    return `<li class="tcx-row tcx-${esc(row.action)}" data-testid="tcx-row" data-action="${esc(row.action)}">
      <div class="tcx-row-top">
        <strong>${esc(e.shop ? "Shop" : e.customer || "No name")}</strong>
        <span class="tcx-hours">${esc(fmtHrs(row.hours))}</span>
      </div>
      <div class="tcx-row-sub">${esc(niceDate(e.date))} · ${esc(e.shop ? "Shop time" : so)} · exact ${esc(hm(e.exactMinutes))}${!e.shop && e.statusLabel ? " · " + esc(e.statusLabel) : ""}${reqs ? " · " + reqs + " request" + (reqs === 1 ? "" : "s") : ""}</div>
      <div class="tcx-row-act"><span class="tcx-tag">${esc(ACTION_TEXT[row.action] || row.action)}</span>${row.note ? " " + esc(row.note) : ""}</div>
    </li>`;
  }
  function renderPreview(p) {
    const f = p.file;
    const worker = (f.worker && f.worker.name) || "Unknown";
    const groups = ["add", "update", "shop-update", "unmatched", "shop", "dupe", "running", "skip"];
    const ordered = groups.flatMap(a => p.rows.filter(r => r.action === a));
    const parts = [];
    if (p.add) parts.push(p.add + " to add");
    if (p.update) parts.push(p.update + " to update");
    if (p.shop) parts.push(p.shop + " shop");
    if (p.unmatched) parts.push(p.unmatched + " with no matching sales order");
    if (p.dupe) parts.push(p.dupe + " already imported");
    if (p.running) parts.push(p.running + " still clocked in");
    const nothing = !p.add && !p.update && !p.shop && !p.unmatched;
    const balHtml = (p.balances || []).length ? `<div class="tcx-lines" data-testid="tcx-balances">
        <strong>Labor balance after this import</strong>
        <p class="muted-copy">Worked time is added to the sales order. It does not add labor to bill. The quote is the starting point.</p>
        <ul class="tcx-rows">${p.balances.map(b => `<li class="tcx-row" data-testid="tcx-balance-row" data-so="${esc(soOf(b.job))}" data-flag="${b.flagged.length ? "yes" : "no"}">
          <div class="tcx-row-top"><strong>${esc(numberOf(b.job))} · ${esc(b.job.customerName || "")}</strong><span class="tcx-bal tcx-bal-${esc(b.after.state)}">${esc(b.after.text)}</span></div>
          <div class="tcx-row-sub">Quoted ${esc(hmText(b.before.quoted))} · worked ${esc(hmText(b.before.worked))} → ${esc(hmText(b.after.worked))}${b.before.text !== b.after.text ? " · was " + esc(b.before.text.toLowerCase()) : ""}</div>
          ${b.flagged.length ? `<div class="tcx-row-act" data-testid="tcx-flag-note"><span class="tcx-tag tcx-tag-flag">Needs a look</span> Billing was already ${b.locked && invoicedStage(b.job) ? "invoiced" : "changed"}. ${b.flagged.some(r => r.flag === "changed") ? "Changed hours are not written over the log. You can accept them on the sales order." : "New hours are added and flagged on the sales order."}</div>` : ""}
        </li>`).join("")}</ul>
      </div>` : "";
    return `<div class="tcx-preview" data-testid="tcx-preview">
      <p class="tcx-who"><strong>${esc(worker)}</strong> · ${esc(niceDate(f.from))}${f.to && f.to !== f.from ? " to " + esc(niceDate(f.to)) : ""} · ${esc(fmtHrs(f.totals && f.totals.roundedHours))} rounded</p>
      <p class="tcx-counts" data-testid="tcx-counts">${esc(parts.join(", ") || "Nothing in this file.")}</p>
      ${p.unmatched ? `<p class="tcx-warn" data-testid="tcx-unmatched-note">Jobs with no matching sales order go to the "Not matched" list on this page. Attach them to a sales order there.</p>` : ""}
      ${balHtml}
      <ul class="tcx-rows">${ordered.map(renderRow).join("")}</ul>
      <div class="ts-modal-actions">
        <button type="button" class="primary-btn" data-testid="tcx-apply" onclick="runApplySheet()" ${nothing ? "disabled" : ""}>${nothing ? "Nothing new to add" : "Add to sales orders"}</button>
        <button type="button" class="ghost-btn" onclick="closeSheetImport()">Cancel</button>
      </div>
    </div>`;
  }
  function renderDone(r) {
    return `<div class="ts-summary" data-testid="tcx-done">
      <strong>Done</strong>
      <ul>
        <li>${r.added} added, ${r.updated} updated on ${r.jobs.length} sales order${r.jobs.length === 1 ? "" : "s"}</li>
        ${r.shop ? `<li>${r.shop} shop time</li>` : ""}
        ${r.unmatched ? `<li>${r.unmatched} with no matching sales order (see Not matched)</li>` : ""}
        ${r.flagged ? `<li data-testid="tcx-done-flagged">${r.flagged} ${r.flagged === 1 ? "entry needs" : "entries need"} a look because billing was already changed. See the sales order.</li>` : ""}
        ${r.skipped ? `<li>${r.skipped} skipped (already imported or still clocked in)</li>` : ""}
      </ul>
      <div class="ts-modal-actions"><button type="button" class="primary-btn" onclick="closeSheetImport()">Close</button></div>
    </div>`;
  }
  function renderSheetModal() {
    if (!sheetOpen) return "";
    return `
    <div class="ts-modal-back" onclick="closeSheetImport()"></div>
    <div class="ts-modal tcx-modal" data-testid="tcx-import-modal" role="dialog" aria-labelledby="tcx-import-title">
      <h3 id="tcx-import-title">Import TimeChex timesheet</h3>
      ${sheetDone ? renderDone(sheetDone) : sheetPreview ? renderPreview(sheetPreview) : `
        <p class="muted-copy">Pick the timesheet file a tech sent from TimeChex (Summary, File for the office computer). You will see what changes before anything is saved.</p>
        <label class="ts-file">Choose the timesheet file
          <input type="file" accept="application/json,.json" data-testid="tcx-import-file" onchange="handleTimeChexSheetFile(event)">
        </label>
        ${sheetError ? `<p class="ts-error" data-testid="tcx-import-error">${esc(sheetError)}</p>` : ""}
        <div class="ts-modal-actions"><button type="button" class="ghost-btn" onclick="closeSheetImport()">Close</button></div>`}
    </div>`;
  }
  function renderHeadButtons() {
    return `<button type="button" class="primary-btn tcx-send-btn" data-testid="tcx-send-btn" onclick="sendToTimeChex()">Send to TimeChex</button>
      <button type="button" class="primary-btn" data-testid="tcx-import-btn" onclick="openSheetImport()">Import TimeChex timesheet</button>`;
  }

  window.TimeChexLink = {
    buildJobsFile, jobsFilename, sendToTimeChex, isOpenWork,
    parseSheetFile, previewSheet, applySheet, loadSheetText,
    renderHeadButtons, renderSendNote, renderSheetModal,
    laborBalance, quotedLines, workedEntries, workedHours, hmText, distributeBilled, billingLocked, rnd2
  };
  window.sendToTimeChex = sendToTimeChex;
  window.openSheetImport = openSheetImport;
  window.closeSheetImport = closeSheetImport;
  window.runApplySheet = runApplySheet;
  window.handleTimeChexSheetFile = handleSheetFile;
})();

/* ---------- Labor balance on the sales order, invoice review, and billing ---------- */
(function () {
  "use strict";
  const L = window.TimeChexLink;
  if (!L) return;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  const rnd2 = L.rnd2, hmText = L.hmText;
  function stage(j) { return typeof docStage === "function" ? docStage(j) : (j && j.stage) || ""; }
  function minText(min) {
    const m = Math.round(Number(min) || 0);
    return hmText(m / 60);
  }
  function niceDay(iso) {
    const d = new Date(String(iso || "") + "T12:00:00");
    return isNaN(d) ? String(iso || "") : d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  }
  function find(id) { return jobs.find(x => x.id === id); }
  function defaultBilled(j) {
    const b = L.laborBalance(j);
    return b.worked > 0.004 ? b.worked : b.quoted;
  }
  function toneOf(state) { return state === "under" ? "under" : state === "over" ? "over" : state === "even" ? "even" : "plain"; }

  /* Old TimeChex labor lines (from the first version of the link) are gone: the time stays in the log. */
  function migrate() {
    if (typeof jobs === "undefined" || !Array.isArray(jobs)) return;
    let changed = false;
    jobs.forEach(j => {
      if (!j || !Array.isArray(j.labor)) return;
      const old = j.labor.filter(l => l && l.source === "timechex");
      if (!old.length) return;
      j.labor = j.labor.filter(l => !(l && l.source === "timechex"));
      if (typeof addHistory === "function") addHistory(j, "Labor lines from TimeChex removed", old.length + " separate labor line" + (old.length === 1 ? "" : "s") + " from TimeChex were taken off. The time is in the worked log and counts in the labor balance instead.", "TimeChex");
      changed = true;
    });
    if (changed && typeof save === "function") save();
  }
  migrate();

  /* ---- Sales order card ---- */
  window.tcxBalanceVisible = function (j) {
    const st = stage(j);
    if (st !== "Sales Order" && st !== "Invoice" && st !== "Archive") return false;
    const b = L.laborBalance(j);
    return b.state !== "none";
  };
  window.tcxBalanceBadge = function (j) {
    if (stage(j) !== "Sales Order" || !window.tcxBalanceVisible(j)) return "";
    const b = L.laborBalance(j);
    return `<span class="bal-pill bal-${toneOf(b.state)}" data-testid="balance-badge" data-state="${b.state}">${esc(b.text)}</span>`;
  };
  function logRows(j) {
    return L.workedEntries(j).slice().sort((a, b) => String(a.date).localeCompare(String(b.date))).map(t => {
      const exact = t.exactMinutes ? minText(t.exactMinutes) : "";
      const rounded = hmText(parseFloat(t.hours) || 0);
      return `<li data-testid="worked-entry"><span>${esc(t.tech || "Worker")} · ${esc(niceDay(t.date))}</span><span>${exact && exact !== rounded ? esc(exact) + " → " : ""}<strong>${esc(rounded)}</strong></span></li>`;
    }).join("");
  }
  function flagsHtml(j) {
    const fl = j.tcxFlags || [];
    if (!fl.length) return "";
    return `<div class="tcx-flags" data-testid="tcx-flags">${fl.map((f, i) => `<div class="tcx-flag" data-testid="tcx-flag" data-kind="${esc(f.kind)}">
      <div><span class="tcx-tag tcx-tag-flag">Needs a look</span> ${esc(f.text)}</div>
      <div class="tcx-flag-btns">${f.kind === "changed" ? `<button type="button" class="btn secondary" data-testid="tcx-flag-accept" onclick="tcxResolveFlag('${j.id}',${i},true)">Use TimeChex hours</button>` : ""}
      <button type="button" class="btn secondary" data-testid="tcx-flag-dismiss" onclick="tcxResolveFlag('${j.id}',${i},false)">${f.kind === "changed" ? "Keep log hours" : "OK"}</button></div>
    </div>`).join("")}</div>`;
  }
  window.tcxResolveFlag = function (id, i, accept) {
    const j = find(id);
    if (!j || !j.tcxFlags || !j.tcxFlags[i]) return;
    const f = j.tcxFlags[i];
    if (accept && f.pending) {
      const t = (j.timesheets || []).find(x => x.id === f.entryId);
      if (t) {
        const was = t.hours;
        Object.assign(t, f.pending);
        if (typeof addHistory === "function") addHistory(j, "TimeChex hours accepted", (t.tech || "Worker") + " " + niceDay(t.date) + ": log changed from " + hmText(was) + " to " + hmText(t.hours) + ". Check hours to bill.", "TimeChex");
      }
    } else if (typeof addHistory === "function") {
      addHistory(j, "TimeChex flag cleared", f.text + " Kept as it was.", "AOM");
    }
    j.tcxFlags.splice(i, 1);
    if (!j.tcxFlags.length) delete j.tcxFlags;
    if (typeof save === "function") save();
    show(stage(j) === "Archive" ? "archive-doc" : "job", id);
  };
  window.tcxBalanceCard = function (j) {
    if (!window.tcxBalanceVisible(j)) return "";
    const b = L.laborBalance(j);
    const log = logRows(j);
    const word = b.state === "under" ? hmText(-b.balance) + " under" : b.state === "over" ? hmText(b.balance) + " over" : b.state === "even" ? "On quote" : "—";
    const snap = stage(j) !== "Sales Order" && j.billing && j.billing.final;
    return `<div class="tcx-balance bal-${toneOf(b.state)}" data-testid="labor-balance" data-state="${b.state}">
      <div class="tcx-bal-head"><strong>Labor balance</strong><span class="tcx-bal-text" data-testid="labor-balance-text">${esc(b.text)}</span></div>
      <div class="tcx-bal-grid">
        <div><span>Quoted</span><b data-testid="bal-quoted">${esc(hmText(b.quoted))}</b></div>
        <div><span>Worked${snap ? " (at invoicing)" : " so far"}</span><b data-testid="bal-worked">${esc(hmText(b.worked))}</b></div>
        <div><span>Balance</span><b data-testid="bal-balance">${esc(word)}</b></div>
      </div>
      <p class="muted-copy tcx-bal-note">${b.state === "noquote" ? "No labor was quoted on this sales order. The hours worked are listed below." : "The quote starts the balance below zero. Each timesheet adds worked time to it."}</p>
      ${log ? `<div class="tcx-worklog" data-testid="worked-log"><strong>Worked time</strong><ul>${log}</ul></div>` : `<p class="muted-copy" data-testid="worked-log-empty">No worked time yet.</p>`}
      ${flagsHtml(j)}
    </div>`;
  };

  /* ---- Invoice review ---- */
  function reviewModel(j) {
    const lines = L.quotedLines(j);
    const b = L.laborBalance(j);
    const def = defaultBilled(j);
    const billing = j.billing || null;
    const billed = billing && billing.hours != null ? billing.hours : def;
    return { lines, b, def, billed, note: (billing && billing.note) || "", mode: lines.length === 0 ? "none" : lines.length === 1 ? "line" : "combined" };
  }
  function amountFor(j, m, billed) {
    if (m.mode === "none") return rnd2((Number(billed) || 0) * shopRates().tech);
    const d = L.distributeBilled(j, billed);
    return rnd2(m.lines.reduce((s, x) => s + (d[x.i] || 0) * laborRate(x.l), 0));
  }
  function rowTitle(m) {
    if (m.mode === "none") return "Labor worked (no labor was quoted)";
    if (m.mode === "line") return m.lines[0].l.desc || "Labor";
    return "Labor (" + m.lines.length + " quoted lines combined)";
  }
  function whyHidden(m, billed) { return Math.abs(billed - m.b.worked) < 0.004 || (m.b.worked < 0.004 && Math.abs(billed - m.b.quoted) < 0.004); }

  const _oldTable = laborBillingTable;
  window.laborBillingTable = function (j, editable) {
    const final = j.billing && j.billing.final ? j.billing : null;
    if (!editable && !final) return _oldTable(j, editable);
    const m = reviewModel(j);
    const q = final ? final.quoted : m.b.quoted;
    const w = final ? final.worked : m.b.worked;
    const billed = final ? final.hours : m.billed;
    const amt = final ? rnd2(j.labor.filter(l => l.billedHours != null && !/order parts/i.test(l.desc || "")).reduce((s, l) => s + billedHoursOf(l) * laborRate(l), 0)) : amountFor(j, m, billed);
    const differs = !whyHidden({ b: { worked: w, quoted: q } }, billed);
    const names = m.lines.map(x => (x.l.desc || "Labor") + " " + hmText(x.hours)).join(", ");
    const explain = m.mode === "combined"
      ? "There are " + m.lines.length + " quoted labor lines (" + names + "). Time is worked on the job, not on a line, so splitting it would be a guess. This is one row. If you bill more or less than quoted, the difference goes on the last line, and each line keeps its own rate."
      : m.mode === "none" ? "No labor was quoted. Billing the worked hours adds one labor line to the invoice at the shop labor rate. Billing 0 adds none."
      : "One quoted labor line. Worked time is compared to it.";
    return `
    <h3 class="hub-subhead">Labor to bill</h3>
    <div class="tcx-bill" id="billing-table" data-testid="labor-bill" data-mode="${final ? "final" : m.mode}">
      <div class="tcx-bill-title"><strong>${esc(rowTitle(m))}</strong></div>
      ${editable ? `<p class="muted-copy tcx-bill-explain" data-testid="bill-explain">${esc(explain)}</p>` : ""}
      <div class="tcx-bal-grid tcx-bill-stats">
        <div><span>Quoted</span><b data-testid="bill-quoted">${esc(hmText(q))}</b></div>
        <div><span>Worked</span><b data-testid="bill-worked">${esc(hmText(w))}</b></div>
        <div><span>Balance</span><b class="bal-text bal-${toneOf(L.laborBalance(j, w).state)}" data-testid="bill-balance">${esc(L.laborBalance(j, w).text)}</b></div>
      </div>
      ${editable ? `
      <label class="tcx-bill-label" for="billed-all">Hours to bill</label>
      <div class="tcx-bill-input">
        <input id="billed-all" name="billedHours" data-i="all" data-testid="billed-hours" type="number" step="0.25" min="0" inputmode="decimal" value="${billed}" oninput="tcxBillInput('${j.id}')">
        <button type="button" class="btn secondary" data-testid="bill-worked-btn" onclick="tcxBillSet('${j.id}','worked')">Bill worked</button>
        <button type="button" class="btn secondary" data-testid="bill-quoted-btn" onclick="tcxBillSet('${j.id}','quoted')">Bill quoted</button>
      </div>
      <p class="muted-copy" data-testid="bill-start-note">${m.b.worked > 0.004 ? "Starts at the worked hours." : "Nothing has been worked yet, so this starts at the quoted hours."}</p>
      <div id="tcx-why-wrap" class="tcx-why" ${differs ? "" : "hidden"}>
        <label for="billing-note">Why different</label>
        <textarea id="billing-note" name="billingNote" data-testid="billing-note" rows="2" placeholder="Why are you billing a different amount than worked?" oninput="tcxBillInput('${j.id}')">${esc(m.note)}</textarea>
      </div>` : `
      <div class="tcx-bill-final"><span>Billed</span><b data-testid="bill-billed">${esc(hmText(billed))}</b></div>
      ${final && final.note ? `<p class="muted-copy" data-testid="bill-why">Why different: ${esc(final.note)}</p>` : ""}`}
      <div class="tcx-bill-total"><span>Labor amount</span><b id="bill-amt-all" data-testid="bill-amount">${money(amt)}</b></div>
      <div class="tcx-bill-total tcx-bill-hours"><span>Hours billed</span><b id="billing-preview-hours" data-testid="billed-total">${esc(hmText(billed))}</b></div>
      ${editable ? flagsHtml(j) : ""}
    </div>`;
  };

  function readForm() {
    const inp = document.querySelector('#invoice-review-form input[name="billedHours"]');
    const note = document.querySelector('#invoice-review-form [name="billingNote"]');
    return { hours: inp ? (parseFloat(inp.value) || 0) : null, note: note ? note.value.trim() : "" };
  }
  function saveDraft(j) {
    const f = readForm();
    if (f.hours == null) return f;
    const m = reviewModel(j);
    const base = m.def;
    if (Math.abs(f.hours - base) > 0.004) {
      j.billing = Object.assign({}, j.billing || {}, { adjusted: true, hours: rnd2(f.hours), note: f.note, workedAt: m.b.worked, draftAt: new Date().toISOString() });
    } else if (j.billing && !j.billing.final) {
      delete j.billing;
    }
    if (typeof save === "function") save();
    return f;
  }
  window.tcxBillInput = function (id) {
    const j = find(id);
    if (!j) return;
    const f = saveDraft(j);
    window.updateBillingPreview(id);
    const m = reviewModel(j);
    const wrap = document.getElementById("tcx-why-wrap");
    if (wrap) wrap.hidden = whyHidden(m, f.hours == null ? m.billed : f.hours);
  };
  window.tcxBillSet = function (id, which) {
    const j = find(id);
    if (!j) return;
    const m = reviewModel(j);
    const v = which === "worked" ? (m.b.worked > 0.004 ? m.b.worked : m.b.quoted) : m.b.quoted;
    const inp = document.querySelector('#invoice-review-form input[name="billedHours"]');
    if (inp) inp.value = v;
    window.tcxBillInput(id);
  };
  window.updateBillingPreview = function (id) {
    const j = find(id);
    if (!j) return;
    const m = reviewModel(j);
    const f = readForm();
    const billed = f.hours == null ? m.billed : f.hours;
    const dist = L.distributeBilled(j, billed);
    let labor = 0;
    (j.labor || []).forEach((l, i) => {
      if (isOrderPartsLine(l)) return;
      if (l.fromWorked) return;
      if (l.source === "timechex") return;
      labor += (dist[i] != null ? dist[i] : quotedHours(l)) * laborRate(l);
    });
    if (m.mode === "none") labor += billed * shopRates().tech;
    const subtotal = labor + serviceTotalOf(j) + partsTotal(j);
    const addons = (typeof companyDocumentAddons === "function") ? companyDocumentAddons(j, subtotal) : { total: 0 };
    const total = Math.round((subtotal + (addons.total || 0)) * 100) / 100;
    const due = Math.round((total - moneyCollected(j)) * 100) / 100;
    const el = document.getElementById("billing-preview-total");
    if (el) el.innerHTML = "<strong>Invoice total " + money(total) + "</strong> · Deposits and payments " + money(moneyCollected(j)) + " · Amount that will be owed " + money(Math.max(0, due));
    const amt = document.getElementById("bill-amt-all");
    if (amt) amt.textContent = money(amountFor(j, m, billed));
    const hrs = document.getElementById("billing-preview-hours");
    if (hrs) hrs.textContent = hmText(billed);
  };

  /* The draft preview of the invoice reads one hours number per quoted line. */
  window.invReviewBilledFromForm = function () {
    const form = document.getElementById("invoice-review-form");
    const id = form && form.getAttribute("data-job");
    const j = id ? find(id) : null;
    if (!j) return {};
    const f = readForm();
    if (f.hours == null) return {};
    const d = L.distributeBilled(j, f.hours);
    const map = {};
    Object.keys(d).forEach(k => { map[k] = d[k]; });
    return map;
  };

  /* ---- Creating the invoice ---- */
  let pendingBilling = null;
  const _apply = applyLaborBilling;
  window.applyLaborBilling = function (j, billedMap) {
    if (!pendingBilling) return _apply(j, billedMap);
    const pb = pendingBilling;
    pendingBilling = null;
    const m = reviewModel(j);
    const b = L.laborBalance(j);
    // No labor was quoted: billing worked hours adds one labor line to the invoice.
    if (m.mode === "none" && pb.hours > 0) {
      j.labor = j.labor || [];
      j.labor.push({ desc: "Labor worked (no labor was quoted)", hours: pb.hours, rate: shopRates().tech, tech: "", fromWorked: true, source: "worked" });
    }
    const dist = L.distributeBilled(j, pb.hours);
    (j.labor || []).forEach((l, i) => {
      if (isOrderPartsLine(l)) { l.billedHours = 0; return; }
      if (l.fromWorked) { l.billedHours = pb.hours; return; }
      l.billedHours = dist[i] != null ? dist[i] : quotedHours(l);
    });
    const differs = !whyHidden({ b }, pb.hours);
    j.billing = { final: true, adjusted: differs, hours: pb.hours, note: differs ? pb.note : "", quoted: b.quoted, worked: b.worked, billedAt: new Date().toISOString() };
    addHistory(j, "Labor billing decided",
      "Quoted " + hmText(b.quoted) + ", worked " + hmText(b.worked) + " (" + b.text + "). Billed " + hmText(pb.hours) +
      (differs ? ". Why different: " + (pb.note || "no reason given") : ", the same as worked") + ".");
  };
  window.createInvoiceFromReviewFromForm = function (e, id) {
    e.preventDefault();
    const j = find(id);
    if (!j) return;
    const f = readForm();
    pendingBilling = { hours: rnd2(f.hours == null ? defaultBilled(j) : f.hours), note: f.note };
    createInvoiceFromReview(id, {});
    pendingBilling = null;
  };
  // Review form needs the job id for the draft preview.
  const _renderReview = renderInvoiceReview;
  window.renderInvoiceReview = function (id) {
    return _renderReview(id).replace('<form id="invoice-review-form"', '<form id="invoice-review-form" data-job="' + esc(id) + '"');
  };
  window.TimeChexLink.migrate = migrate;
})();
