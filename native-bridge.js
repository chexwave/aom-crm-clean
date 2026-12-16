/* AOM CRM: backup / restore, and the Android app bridge (Dec 12, 2026, t144u).
   In a normal browser (GitHub Pages, a computer) nothing changes: downloads, window.print() and file pickers work as before.
   Inside the Android app (Capacitor), the native "CrmNative" plugin is used for:
     - print: Android print screen (pick "Save as PDF" to make a PDF)
     - saveFile / shareFile: save a JSON file to the phone, or share it (email, Drive, TimeChex)
     - "fileOpened" event: a .json file opened from email / Files / Share into the app
   Loaded last on index.html and invoice.html. */
(function () {
  "use strict";
  const BACKUP_FORMAT = "aom-crm-backup";
  const BACKUP_VERSION = 1;
  const KEY_PREFIX = "aom_";
  const PLUGIN = "CrmNative";

  /* ---------- native detection ---------- */
  function isNative() {
    const C = window.Capacitor;
    try { return !!(C && typeof C.isNativePlatform === "function" && C.isNativePlatform() && typeof C.nativePromise === "function"); }
    catch (e) { return false; }
  }
  function callNative(method, options) {
    return window.Capacitor.nativePromise(PLUGIN, method, options || {});
  }
  function say(msg) {
    if (typeof toast === "function") toast(msg); else alert(msg);
  }
  function esc2(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  function today() {
    const d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }

  /* ---------- small sheet (choice / confirm) ---------- */
  function closeSheet() {
    const el = document.getElementById("crmSheet");
    if (el) el.remove();
  }
  // buttons: [{ label, value, primary, danger, testid }]; resolves with the value, or null for Cancel.
  function sheet(title, bodyHtml, buttons, testid, cancelLabel) {
    closeSheet();
    return new Promise(resolve => {
      const wrap = document.createElement("div");
      wrap.id = "crmSheet";
      wrap.className = "crm-sheet-backdrop";
      wrap.setAttribute("data-testid", testid || "crm-sheet");
      wrap.innerHTML = `<div class="crm-sheet" role="dialog" aria-modal="true" aria-labelledby="crmSheetTitle">
        <h3 id="crmSheetTitle">${esc2(title)}</h3>
        <div class="crm-sheet-body">${bodyHtml}</div>
        <div class="crm-sheet-actions">
          ${buttons.map((b, i) => `<button type="button" class="${b.primary ? "btn" : "ghost-btn"}${b.danger ? " crm-danger" : ""}" data-i="${i}" ${b.testid ? `data-testid="${esc2(b.testid)}"` : ""}>${esc2(b.label)}</button>`).join("")}
          <button type="button" class="ghost-btn" data-i="cancel" data-testid="crm-sheet-cancel">${esc2(cancelLabel || "Cancel")}</button>
        </div>
      </div>`;
      wrap.addEventListener("click", ev => {
        const btn = ev.target.closest("button[data-i]");
        if (!btn && ev.target !== wrap) return;
        const i = btn ? btn.getAttribute("data-i") : "cancel";
        closeSheet();
        resolve(i === "cancel" ? null : buttons[Number(i)].value);
      });
      document.body.appendChild(wrap);
      const first = wrap.querySelector("button[data-i]");
      if (first) first.focus();
    });
  }

  /* ---------- save / share a file ---------- */
  function browserDownload(name, text, mime) {
    const blob = new Blob([text], { type: mime || "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
  // Returns "saved", "shared", or null (cancelled).
  async function saveOrShare(name, text, opts) {
    opts = opts || {};
    const mime = opts.mimeType || "application/json";
    if (!isNative()) { browserDownload(name, text, mime); return "saved"; }
    const pick = await sheet(opts.title || "Save or share", `<p>${esc2(name)}</p><p class="muted-copy">${esc2(opts.hint || "Save it on this phone, or share it (email, Drive, TimeChex).")}</p>`, [
      { label: "Save to phone", value: "save", primary: true, testid: "crm-save-file" },
      { label: "Share", value: "share", testid: "crm-share-file" }
    ], "crm-save-sheet");
    if (!pick) return null;
    try {
      if (pick === "save") {
        const r = await callNative("saveFile", { name, text, mimeType: mime });
        return r && r.saved ? "saved" : null;
      }
      await callNative("shareFile", { name, text, mimeType: mime, title: opts.shareTitle || name, message: opts.message || "" });
      return "shared";
    } catch (e) {
      say("Could not " + (pick === "save" ? "save" : "share") + " the file. " + ((e && e.message) || ""));
      return null;
    }
  }

  /* ---------- print / PDF ---------- */
  function crmPrint() {
    if (!isNative()) { window.print(); return; }
    callNative("print", { name: document.title || "AOM CRM" }).catch(e => say("Could not open printing. " + ((e && e.message) || "")));
  }

  /* ---------- backup ---------- */
  function storageKeys() {
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.indexOf(KEY_PREFIX) === 0) keys.push(k);
    }
    return keys.sort();
  }
  function buildBackup() {
    if (typeof save === "function") { try { save(); } catch (e) { /* keep going */ } }
    const storage = {};
    storageKeys().forEach(k => { storage[k] = localStorage.getItem(k); });
    const count = k => { try { const v = JSON.parse(storage[k] || "[]"); return Array.isArray(v) ? v.length : 0; } catch (e) { return 0; } };
    return {
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      app: "AOM CRM",
      exportedAt: new Date().toISOString(),
      summary: { records: count("aom_docs") || count("aom_jobs"), customers: count("aom_customers"), boats: count("aom_boats"), motors: count("aom_motors"), parts: count("aom_parts") },
      storage
    };
  }
  function backupFilename() { return "AOM-CRM-backup-" + today() + ".json"; }
  async function exportBackup() {
    const text = JSON.stringify(buildBackup(), null, 2);
    const how = await saveOrShare(backupFilename(), text, { title: "Export backup", hint: "Keep this file somewhere safe. Restore backup puts it back.", shareTitle: "AOM CRM backup" });
    if (how) say("Backup " + how + ".");
    return how;
  }

  /* ---------- restore ---------- */
  function isArrayJson(s) {
    try { return Array.isArray(JSON.parse(s)); } catch (e) { return false; }
  }
  // Returns { storage, summary, exportedAt } or { error }.
  function parseBackup(text) {
    let data;
    try { data = JSON.parse(String(text || "")); } catch (e) { return { error: "That file is not a CRM backup (it is not valid JSON)." }; }
    if (!data || typeof data !== "object" || Array.isArray(data)) return { error: "That file is not a CRM backup." };
    if (data.format === "timechex-jobs") return { error: "That is the job list for TimeChex, not a CRM backup." };
    if (data.format === "timechex-timesheet") return { error: "That is a TimeChex timesheet, not a CRM backup. Use Timesheets, Import from TimeChex." };
    if (data.kind === "timechex-book" || data.kind === "timechex-hours") return { error: "That is a TimeChex backup, not a CRM backup." };
    let storage = null;
    if (data.format === BACKUP_FORMAT) {
      if (Number(data.version) > BACKUP_VERSION) return { error: "This backup is from a newer CRM. Update the app and try again." };
      if (!data.storage || typeof data.storage !== "object" || Array.isArray(data.storage)) return { error: "This backup has no CRM data in it." };
      storage = {};
      for (const k of Object.keys(data.storage)) {
        const v = data.storage[k];
        if (k.indexOf(KEY_PREFIX) !== 0) continue;
        if (typeof v !== "string") return { error: "This backup is damaged (" + k + ")." };
        storage[k] = v;
      }
    } else if (Array.isArray(data.jobs) && Array.isArray(data.customers)) {
      // Older "Export all data" file (aom-crm-export.json).
      storage = {
        aom_jobs: JSON.stringify(data.jobs),
        aom_docs: JSON.stringify(Array.isArray(data.docs) ? data.docs : data.jobs),
        aom_customers: JSON.stringify(data.customers),
        aom_boats: JSON.stringify(Array.isArray(data.boats) ? data.boats : []),
        aom_motors: JSON.stringify(Array.isArray(data.motors) ? data.motors : []),
        aom_parts: JSON.stringify(Array.isArray(data.parts) ? data.parts : [])
      };
      if (data.company && typeof data.company === "object") storage.aom_company = JSON.stringify(data.company);
      if (Array.isArray(data.techLinks)) storage.aom_tech_links = JSON.stringify(data.techLinks);
      if (Array.isArray(data.calendarEvents)) storage.aom_calendar_events = JSON.stringify(data.calendarEvents);
    } else {
      return { error: "That file is not a CRM backup." };
    }
    const recKey = storage.aom_docs != null ? "aom_docs" : "aom_jobs";
    if (storage[recKey] == null || !isArrayJson(storage[recKey])) return { error: "This backup has no records list in it." };
    for (const k of ["aom_jobs", "aom_customers", "aom_boats", "aom_motors", "aom_parts"]) {
      if (storage[k] != null && !isArrayJson(storage[k])) return { error: "This backup is damaged (" + k + ")." };
    }
    const n = k => { try { const v = JSON.parse(storage[k] || "[]"); return Array.isArray(v) ? v.length : 0; } catch (e) { return 0; } };
    return {
      storage,
      exportedAt: data.exportedAt || "",
      summary: { records: n(recKey), customers: n("aom_customers"), boats: n("aom_boats"), motors: n("aom_motors"), parts: n("aom_parts") }
    };
  }
  function applyBackup(storage) {
    storageKeys().forEach(k => localStorage.removeItem(k));
    Object.keys(storage).forEach(k => localStorage.setItem(k, storage[k]));
    try { sessionStorage.removeItem("aom_newpart_prefill"); } catch (e) { /* ignore */ }
  }
  async function restoreFromText(text, opts) {
    opts = opts || {};
    const parsed = parseBackup(text);
    if (parsed.error) {
      await sheet("Can't restore that file", `<p data-testid="restore-error">${esc2(parsed.error)}</p><p class="muted-copy">Nothing was changed.</p>`, [], "restore-error-sheet", "OK");
      return false;
    }
    const s = parsed.summary;
    const when = parsed.exportedAt ? new Date(parsed.exportedAt) : null;
    const whenText = when && !isNaN(when) ? when.toLocaleString(undefined, { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }) : "an unknown date";
    const ok = await sheet("Restore backup?", `
      <p><strong>This replaces all CRM data on this ${isNative() ? "phone" : "computer"}</strong> with the backup from ${esc2(whenText)}.</p>
      <p data-testid="restore-summary">${s.records} records · ${s.customers} customers · ${s.boats} boats · ${s.motors} motors · ${s.parts} parts</p>
      <p class="muted-copy">What is here now will be gone. If you want to keep it, Cancel and use Export backup first.</p>`,
      [{ label: "Replace my CRM data", value: "yes", primary: true, danger: true, testid: "restore-confirm" }], "restore-sheet");
    if (ok !== "yes") { say("Nothing was changed."); return false; }
    applyBackup(parsed.storage);
    if (!opts.noReload) location.reload();
    return true;
  }
  function restoreBackup() {
    const inp = document.createElement("input");
    inp.type = "file";
    inp.accept = "application/json,.json";
    inp.style.display = "none";
    inp.setAttribute("data-testid", "restore-file");
    inp.addEventListener("change", () => {
      const f = inp.files && inp.files[0];
      inp.remove();
      if (!f) return;
      f.text().then(t => restoreFromText(t)).catch(() => say("Could not read that file."));
    });
    document.body.appendChild(inp);
    inp.click();
  }

  /* ---------- a .json file opened into the Android app ---------- */
  function routeIncomingText(text) {
    let data = null;
    try { data = JSON.parse(String(text || "")); } catch (e) { /* handled below */ }
    if (data && data.format === "timechex-timesheet" && window.TimeChexLink && typeof window.TimeChexLink.loadSheetText === "function") {
      window.TimeChexLink.loadSheetText(text);
      return "timesheet";
    }
    if (data && data.format === "timechex-jobs") { say("That is the job list for TimeChex. Open it in TimeChex."); return "jobs"; }
    restoreFromText(text);
    return "backup";
  }
  function listenForFiles() {
    if (!isNative() || !document.getElementById("app")) return; // the main CRM page only
    try {
      window.Capacitor.addListener(PLUGIN, "fileOpened", data => {
        if (!data) return;
        if (data.error) { say(data.error); return; }
        if (typeof data.text === "string") routeIncomingText(data.text);
      });
    } catch (e) { /* no plugin: nothing to listen for */ }
  }

  /* ---------- wire up ---------- */
  window.CrmNative = { isNative, saveOrShare, print: crmPrint, buildBackup, parseBackup, restoreFromText, routeIncomingText };
  window.crmPrint = crmPrint;
  window.exportData = exportBackup;
  window.exportBackup = exportBackup;
  window.restoreBackup = restoreBackup;
  if (isNative()) {
    document.documentElement.classList.add("is-native-app");
    // One window inside the app: open pages (like the printout) in place.
    const _open = window.open;
    window.open = function (url, target, features) {
      if (url && !/^[a-z]+:/i.test(String(url))) { location.href = url; return window; }
      return _open.call(window, url, target, features);
    };
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", listenForFiles);
  else listenForFiles();
})();
