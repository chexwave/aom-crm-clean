/* American Outboard Motors — Company settings (shop-wide) */

const CO_DAYS = [
  ["mon", "Monday"], ["tue", "Tuesday"], ["wed", "Wednesday"],
  ["thu", "Thursday"], ["fri", "Friday"], ["sat", "Saturday"], ["sun", "Sunday"]
];
const CO_PHONE_LABELS = ["Main", "Shop", "Office", "Fax", "Other"];
const CO_EMAIL_LABELS = ["Main", "Office", "Billing", "Parts", "Other"];
const TECH_COLOR_PALETTE = ["#0B1F3A", "#1D4E89", "#C41E3A", "#0B6B3A", "#B45309", "#5B3A8C", "#0E7490", "#9F1239"];
const DEFAULT_TECH_ROSTER = [
  { id: "t-shop", name: "AOM Shop", active: true, locked: true, color: "#0B1F3A", role: "Shop / Unassigned pool" },
  { id: "t-bill", name: "Bill", active: true, color: "#1D4E89", role: "" },
  { id: "t-dora", name: "Dora", active: true, color: "#C41E3A", role: "" },
  { id: "t-jeremy", name: "Jeremy", active: true, color: "#0B6B3A", role: "" },
  { id: "t-michael", name: "Michael", active: true, color: "#B45309", role: "" }
];
const DEFAULT_PAY_METHODS = ["Cash", "Check", "Card", "Transfer", "Other"];
const DEFAULT_STAGE_PREFIXES = {
  Estimate: "EST", Quote: "QTE", "Sales Order": "SO",
  Invoice: "INV", Archive: "ARC"
};
const LONG_STAGE_PREFIXES = {
  Estimate: "Estimate", Quote: "Quote", "Sales Order": "Sales Order",
  Invoice: "Invoice", Archive: "Archive"
};
const OLD_DEFAULT_ADDRESS = "12611 Ocean Gateway, Cordova, MD 21625";
const CO_DEFAULT_FOOTER = "Thank you for your business.";
const CO_DEFAULT_RATES = { tech: 125, bench: 100, sea: 150 };
const CO_LABOR_NEEDED = "Add the shop labor rate";

let coTab = "business";

function defaultHoursByDay() {
  const o = {};
  CO_DAYS.forEach(([k]) => { o[k] = { open: "", close: "", closed: false }; });
  return o;
}

function defaultCompany() {
  return {
    businessName: "American Outboard Motors",
    logo: "",
    website: "",
    taxId: "",
    notes: "",
    street: "",
    city: "Cordova",
    state: "MD",
    zip: "",
    address: "Cordova, MD",
    phones: [],
    emails: [],
    phone: "",
    email: "",
    hoursByDay: defaultHoursByDay(),
    hours: "",
    hoursNote: "",
    defaultMarkupPct: 25,
    laborRates: Object.assign({}, CO_DEFAULT_RATES),
    depositRule: "parts-or-labor",
    depositLaborHours: 1,
    taxEnabled: true,
    taxRate: 6,
    taxApplies: "parts",
    taxLabel: "Sales tax",
    cardFeeEnabled: true,
    cardFeePct: 3,
    shopSuppliesFee: { enabled: false, type: "flat", amount: "", label: "Shop supplies" },
    environmentalFee: { enabled: false, type: "flat", amount: "", label: "Environmental fee" },
    paymentTerms: "Due on receipt",
    paymentTermsDays: 0,
    invoiceTerms: "",
    invoiceFooter: CO_DEFAULT_FOOTER,
    jobPrefix: "J",
    invoicePrefix: "INV",
    stagePrefixes: Object.assign({}, DEFAULT_STAGE_PREFIXES),
    nextJobNumber: "",
    paymentMethods: DEFAULT_PAY_METHODS.slice(),
    techs: DEFAULT_TECH_ROSTER.map(t => Object.assign({}, t)),
    files: [],
    folders: [],
    links: [],
    history: []
  };
}

function coClone(v) { return JSON.parse(JSON.stringify(v)); }

function coSyncPrimary(list, fallback) {
  const rows = Array.isArray(list) ? list.filter(x => x && String(x.value || "").trim()) : [];
  rows.forEach((x, i) => { if (x.primary && !String(x.value || "").trim()) x.primary = false; });
  if (rows.length && !rows.some(x => x.primary)) rows[0].primary = true;
  if (rows.filter(x => x.primary).length > 1) {
    let seen = false;
    rows.forEach(x => { if (x.primary && seen) x.primary = false; else if (x.primary) seen = true; });
  }
  const p = rows.find(x => x.primary);
  return { list: rows, primary: p ? String(p.value).trim() : (fallback || "") };
}

function formatCompanyAddress(c, opts) {
  opts = opts || {};
  const street = String((c && c.street) || "").trim();
  const city = String((c && c.city) || "").trim();
  const state = String((c && c.state) || "").trim();
  const zip = String((c && c.zip) || "").trim();
  const cityLine = [city, [state, zip].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const parts = [];
  if (street) parts.push(street);
  if (cityLine) parts.push(cityLine);
  if (!parts.length && c && c.address && c.address !== OLD_DEFAULT_ADDRESS) {
    return String(c.address).trim();
  }
  return opts.multiline ? parts.join("\n") : parts.join(", ");
}

function companyAddressLine(c) { return formatCompanyAddress(c || companyData()); }
function companyAddressLines(c) {
  const s = formatCompanyAddress(c || companyData(), { multiline: true });
  return s ? s.split("\n") : [];
}
function companyPrimaryPhone(c) {
  c = c || companyData();
  return String((c.phone || (c.phones || []).find(x => x.primary)?.value || (c.phones || [])[0]?.value || "")).trim();
}
function companyPrimaryEmail(c) {
  c = c || companyData();
  return String((c.email || (c.emails || []).find(x => x.primary)?.value || (c.emails || [])[0]?.value || "")).trim();
}

function fmtHour(t) {
  if (!t) return "";
  const m = String(t).match(/^(\d{1,2}):(\d{2})/);
  if (!m) return t;
  let h = parseInt(m[1], 10);
  const min = m[2];
  const ap = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return h + ":" + min + " " + ap;
}

function companyHoursSummary(c) {
  c = c || companyData();
  if (c.hours && String(c.hours).trim()) return String(c.hours).trim();
  const days = c.hoursByDay || {};
  const filled = CO_DAYS.map(([k, label]) => {
    const d = days[k] || {};
    if (d.closed) return { label, short: label.slice(0, 3), text: "Closed" };
    if (d.open && d.close) return { label, short: label.slice(0, 3), text: fmtHour(d.open) + "–" + fmtHour(d.close) };
    return null;
  }).filter(Boolean);
  if (!filled.length) return "";
  const groups = [];
  filled.forEach(row => {
    const last = groups[groups.length - 1];
    if (last && last.text === row.text) last.end = row.short;
    else groups.push({ start: row.short, end: row.short, text: row.text });
  });
  return groups.map(g => (g.start === g.end ? g.start : g.start + "–" + g.end) + " " + g.text).join(", ");
}

function migrateCompany(saved) {
  const c = defaultCompany();
  if (!saved || typeof saved !== "object") return c;
  Object.keys(c).forEach(k => {
    if (saved[k] !== undefined) c[k] = saved[k];
  });
  // Keep lists and other extra keys (older builds stored files/folders/links only).
  ["files", "folders", "links", "history", "phones", "emails", "techs", "paymentMethods"].forEach(k => {
    if (Array.isArray(saved[k])) c[k] = saved[k].map(x => (x && typeof x === "object") ? Object.assign({}, x) : x);
  });
  if (saved.laborRates && typeof saved.laborRates === "object") {
    c.laborRates = Object.assign({}, CO_DEFAULT_RATES, saved.laborRates);
  }
  if (saved.stagePrefixes && typeof saved.stagePrefixes === "object") {
    c.stagePrefixes = Object.assign({}, DEFAULT_STAGE_PREFIXES, saved.stagePrefixes);
  }
  if (saved.shopSuppliesFee && typeof saved.shopSuppliesFee === "object") {
    c.shopSuppliesFee = Object.assign({}, c.shopSuppliesFee, saved.shopSuppliesFee);
  }
  if (saved.environmentalFee && typeof saved.environmentalFee === "object") {
    c.environmentalFee = Object.assign({}, c.environmentalFee, saved.environmentalFee);
  }
  if (saved.hoursByDay && typeof saved.hoursByDay === "object") {
    const hours = defaultHoursByDay();
    CO_DAYS.forEach(([k]) => { if (saved.hoursByDay[k]) hours[k] = Object.assign({}, hours[k], saved.hoursByDay[k]); });
    c.hoursByDay = hours;
  }
  // Older builds used a single address string and defaulted it to a street we should not invent.
  if (!String(saved.street || "").trim()) {
    const addr = String(saved.address || "").trim();
    if (addr === OLD_DEFAULT_ADDRESS) {
      c.street = ""; c.city = c.city || "Cordova"; c.state = c.state || "MD"; c.zip = c.zip || "";
    } else if (addr && addr !== "Cordova, MD") {
      const parts = addr.split(",").map(s => s.trim()).filter(Boolean);
      if (parts.length >= 2 && !c.street) {
        c.street = parts[0];
        const last = parts[parts.length - 1];
        const stz = last.match(/^([A-Za-z]{2})\s*(\d{5}(?:-\d{4})?)?$/);
        if (stz) {
          c.state = stz[1].toUpperCase();
          if (stz[2]) c.zip = stz[2];
          c.city = parts.slice(1, -1).join(", ") || c.city;
        } else if (parts.length === 2 && /Cordova/i.test(parts[0]) && /^MD\b/i.test(parts[1])) {
          c.street = "";
          c.city = "Cordova";
          c.state = "MD";
        } else {
          c.city = parts[1] || c.city;
        }
      }
    }
  }
  if (!Array.isArray(c.phones) || !c.phones.length) {
    if (saved.phone) c.phones = [{ label: "Main", value: String(saved.phone).trim(), primary: true }];
    else c.phones = [];
  }
  if (!Array.isArray(c.emails) || !c.emails.length) {
    if (saved.email) c.emails = [{ label: "Main", value: String(saved.email).trim(), primary: true }];
    else c.emails = [];
  }
  const ph = coSyncPrimary(c.phones, "");
  const em = coSyncPrimary(c.emails, "");
  c.phones = ph.list; c.phone = ph.primary;
  c.emails = em.list; c.email = em.primary;
  c.address = formatCompanyAddress(c);
  // Inherit markup from the Parts setting on first run.
  if (saved.defaultMarkupPct == null) {
    try {
      const s = JSON.parse(localStorage.getItem("aom_parts_settings") || "null");
      if (s && s.defaultMarkupPct != null && s.defaultMarkupPct !== "") c.defaultMarkupPct = s.defaultMarkupPct;
    } catch (e) { /* ignore */ }
  }
  if (!Array.isArray(c.techs) || !c.techs.length) c.techs = DEFAULT_TECH_ROSTER.map(t => Object.assign({}, t));
  // Make sure the five known names stay on the roster (inactive is fine; names are not dropped).
  DEFAULT_TECH_ROSTER.forEach(def => {
    if (!c.techs.some(t => String(t.name).trim() === def.name)) c.techs.push(Object.assign({}, def));
  });
  c.techs.forEach(t => ensureTechProfile(t, c.techs));
  if (!Array.isArray(c.paymentMethods) || !c.paymentMethods.length) c.paymentMethods = DEFAULT_PAY_METHODS.slice();
  if (!Array.isArray(c.history)) c.history = [];
  if (!c.jobPrefix) c.jobPrefix = "J";
  if (!c.invoicePrefix) c.invoicePrefix = "INV";
  if (c.invoiceFooter == null || c.invoiceFooter === "") c.invoiceFooter = c.invoiceFooter === "" ? "" : CO_DEFAULT_FOOTER;
  if (!c.paymentTerms) c.paymentTerms = "Due on receipt";
  upgradeCompanyV2(c, saved);
  if (companyStoredVersion() < 2) persistCompany(c);
  return c;
}

function companyStoredVersion() {
  try { return parseInt(localStorage.getItem("aom_company_v") || "0", 10) || 0; } catch (e) { return 0; }
}
function prefixesLookLegacy(map) {
  if (!map || typeof map !== "object") return true;
  return map.Estimate === "Estimate" || map.Quote === "Quote" || map["Sales Order"] === "Sales Order";
}
function upgradeCompanyV2(c, saved) {
  const ver = companyStoredVersion();
  if (ver >= 2 && saved && saved.cardFeePct != null && saved.taxApplies === "parts" && !prefixesLookLegacy(c.stagePrefixes)) return;
  // First load of the abbreviated-numbers / 6% parts tax / card-fee settings.
  if (ver < 2) {
    if (prefixesLookLegacy(saved && saved.stagePrefixes)) c.stagePrefixes = Object.assign({}, DEFAULT_STAGE_PREFIXES);
    c.taxEnabled = true;
    if (c.taxRate === "" || c.taxRate == null || Number(c.taxRate) === 0) c.taxRate = 6;
    c.taxApplies = "parts";
    if (c.cardFeePct == null || c.cardFeePct === "") c.cardFeePct = 3;
    if (c.cardFeeEnabled == null) c.cardFeeEnabled = true;
  }
  if (c.cardFeePct == null || c.cardFeePct === "") c.cardFeePct = 3;
  if (c.cardFeeEnabled == null) c.cardFeeEnabled = true;
}

function companyData() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem("aom_company") || "{}") || {}; } catch (e) { saved = {}; }
  return migrateCompany(saved);
}

function persistCompany(c) {
  const ph = coSyncPrimary(c.phones, "");
  const em = coSyncPrimary(c.emails, "");
  c.phones = ph.list; c.phone = ph.primary;
  c.emails = em.list; c.email = em.primary;
  c.address = formatCompanyAddress(c);
  try { localStorage.setItem("aom_company", JSON.stringify(c)); } catch (e) { /* ignore */ }
  try { localStorage.setItem("aom_company_v", "2"); } catch (e) { /* ignore */ }
  syncPartsMarkupFromCompany(c);
}

function coLog(c, event, detail, reason, by) {
  if (!Array.isArray(c.history)) c.history = [];
  c.history.unshift({
    id: "ch-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6),
    at: (typeof nowISO === "function") ? nowISO() : new Date().toISOString(),
    event: event || "Settings updated",
    detail: detail || "",
    reason: reason || "",
    by: by || "Shop"
  });
}

function saveCompany(c, event, detail, reason) {
  coLog(c, event, detail, reason);
  persistCompany(c);
}

function syncPartsMarkupFromCompany(c) {
  if (typeof loadPartsSettings !== "function" || typeof savePartsSettings !== "function") return;
  const s = loadPartsSettings();
  const n = parseFloat(c.defaultMarkupPct);
  s.defaultMarkupPct = isNaN(n) ? 25 : n;
  s.placeholder = false;
  savePartsSettings(s);
}

function reasonFrom(form) {
  if (!form) return "";
  const inp = form.querySelector("[name=reason]");
  return inp ? String(inp.value || "").trim() : "";
}

/* ---------- Public helpers other pages read ---------- */
function companyRates() {
  const r = (companyData().laborRates) || {};
  return {
    tech: parseFloat(r.tech) || CO_DEFAULT_RATES.tech,
    bench: parseFloat(r.bench) || CO_DEFAULT_RATES.bench,
    sea: parseFloat(r.sea) || CO_DEFAULT_RATES.sea
  };
}
function companyLaborRateMissing() {
  const raw = companyData().laborRates;
  return !raw || raw.tech === "" || raw.tech == null;
}
function companyTechs(includeInactive) {
  const list = (companyData().techs || []).filter(t => t && t.name && (includeInactive || t.active !== false));
  const names = list.map(t => String(t.name).trim()).filter(Boolean);
  return names.length ? names : (typeof TECHS !== "undefined" ? TECHS.slice() : DEFAULT_TECH_ROSTER.map(t => t.name));
}
function companyTechsForSelect(current) {
  const list = companyTechs(false);
  if (current && !list.includes(current)) list.push(current);
  return list;
}
function defaultTechAvailability() {
  return { mon: true, tue: true, wed: true, thu: true, fri: true, sat: true, sun: false };
}
function nextTechColor(existing) {
  const used = (existing || []).map(t => String(t.color || "").toLowerCase());
  const pal = TECH_COLOR_PALETTE.find(c => !used.includes(c.toLowerCase()));
  return pal || TECH_COLOR_PALETTE[(existing || []).length % TECH_COLOR_PALETTE.length];
}
function ensureTechProfile(t, all) {
  if (!t || typeof t !== "object") return t;
  const def = DEFAULT_TECH_ROSTER.find(d => d.name === t.name) || {};
  if (!t.id) t.id = def.id || ("t-" + String(t.name || "tech").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + "-" + Date.now().toString(36).slice(-4));
  if (!t.color) t.color = def.color || nextTechColor(all || []);
  if (t.role == null) t.role = def.role || (t.name === "AOM Shop" ? "Shop / Unassigned pool" : "");
  if (t.phone == null) t.phone = "";
  if (t.email == null) t.email = "";
  if (t.hourlyRate == null || t.hourlyRate === undefined) t.hourlyRate = "";
  if (t.notes == null) t.notes = "";
  if (!t.availability || typeof t.availability !== "object") t.availability = defaultTechAvailability();
  (typeof CO_DAYS !== "undefined" ? CO_DAYS : [["mon"],["tue"],["wed"],["thu"],["fri"],["sat"],["sun"]]).forEach(([k]) => {
    if (t.availability[k] == null) t.availability[k] = k !== "sun";
  });
  if (!Array.isArray(t.timeOff)) t.timeOff = [];
  if (t.name === "AOM Shop") t.locked = true;
  if (t.active == null) t.active = true;
  return t;
}
function companyTechRecords(includeInactive) {
  const list = (companyData().techs || []).filter(t => t && t.name && (includeInactive || t.active !== false));
  list.forEach(t => ensureTechProfile(t, list));
  return list;
}
function findCompanyTech(idOrName) {
  if (!idOrName) return null;
  const key = String(idOrName).trim().toLowerCase();
  return companyTechRecords(true).find(t => t.id === idOrName || String(t.name).toLowerCase() === key) || null;
}
function companyTechColor(idOrName) {
  const t = findCompanyTech(idOrName);
  return (t && t.color) || "#0B1F3A";
}
function companyPayMethods() {
  const list = (companyData().paymentMethods || []).map(x => String(x).trim()).filter(Boolean);
  return list.length ? list : DEFAULT_PAY_METHODS.slice();
}
function companyStagePrefix(stage) {
  const map = companyData().stagePrefixes || DEFAULT_STAGE_PREFIXES;
  return map[stage] || stage || "Estimate";
}
function companyInvoicePrefix() { return String(companyData().invoicePrefix || "INV").trim() || "INV"; }
function companyJobPrefix() { return String(companyData().jobPrefix || "J").trim() || "J"; }
function companyNextJobNumber() {
  const n = parseInt(companyData().nextJobNumber, 10);
  return isNaN(n) || n <= 0 ? 0 : n;
}
function companyMarkupPct() {
  const n = parseFloat(companyData().defaultMarkupPct);
  return isNaN(n) ? 25 : n;
}
function companyFeeAmount(fee, base) {
  if (!fee || !fee.enabled) return 0;
  const amt = parseFloat(fee.amount);
  if (isNaN(amt) || amt === 0) return 0;
  if (fee.type === "pct") return Math.round(base * amt) / 100;
  return Math.round(amt * 100) / 100;
}
function companyDocumentAddons(j, subtotal) {
  const c = companyData();
  const base = subtotal != null ? subtotal : (typeof jobSubtotal === "function" ? jobSubtotal(j) : ((typeof laborTotalOf === "function" ? laborTotalOf(j) : 0) + (typeof serviceTotalOf === "function" ? serviceTotalOf(j) : 0) + (typeof partsTotal === "function" ? partsTotal(j) : 0)));
  const supplies = companyFeeAmount(c.shopSuppliesFee, base);
  const environmental = companyFeeAmount(c.environmentalFee, base);
  const preTax = base + supplies + environmental;
  let tax = 0;
  const rate = parseFloat(c.taxRate);
  if (c.taxEnabled && !isNaN(rate) && rate > 0) {
    const taxable = c.taxApplies === "parts" ? (typeof partsTotal === "function" ? partsTotal(j) : 0) : preTax;
    tax = Math.round(taxable * rate) / 100;
  }
  return {
    supplies, environmental, tax,
    taxRate: c.taxEnabled ? (isNaN(rate) ? 0 : rate) : 0,
    taxEnabled: !!c.taxEnabled,
    taxLabel: c.taxLabel || "Sales tax",
    taxAppliesNote: (c.taxApplies === "parts") ? " on parts" : "",
    suppliesLabel: (c.shopSuppliesFee && c.shopSuppliesFee.label) || "Shop supplies",
    envLabel: (c.environmentalFee && c.environmentalFee.label) || "Environmental fee",
    suppliesOn: !!(c.shopSuppliesFee && c.shopSuppliesFee.enabled),
    envOn: !!(c.environmentalFee && c.environmentalFee.enabled),
    total: Math.round((supplies + environmental + tax) * 100) / 100
  };
}

/* ---------- UI helpers ---------- */
function coReasonRow() {
  return `<div class="co-reason">
    <div><label>Reason for this change (optional)</label><input name="reason" placeholder="Short note, if you want one"></div>
    <button class="btn" type="submit">Save</button>
  </div>`;
}
function coContactRow(kind, x, i, labels) {
  const labs = [...new Set([...(labels || []), x.label || labels[0]])];
  return `<div class="prof-contact-row" data-kind="${esc(kind)}">
    <select name="${kind}_label">${labs.map(l => `<option${l === (x.label || labels[0]) ? " selected" : ""}>${esc(l)}</option>`).join("")}</select>
    <input name="${kind}_value" value="${esc(x.value || "")}" placeholder="${kind === "phone" ? "Add a phone number" : "Add an email address"}">
    <label class="prof-main-pick"><input type="radio" name="${kind}_primary" value="${i}" ${x.primary ? "checked" : ""}> Main</label>
    <button type="button" class="btn secondary" title="Remove" onclick="this.parentElement.remove()">×</button>
  </div>`;
}
function addCoContactRow(kind) {
  const box = document.getElementById("co-cr-" + kind); if (!box) return;
  const labels = kind === "phone" ? CO_PHONE_LABELS : CO_EMAIL_LABELS;
  const i = box.querySelectorAll(".prof-contact-row").length;
  box.insertAdjacentHTML("beforeend", coContactRow(kind, { label: labels[i ? 1 : 0], value: "", primary: !i }, i, labels));
}
function readCoContacts(form, kind) {
  return [...form.querySelectorAll("#co-cr-" + kind + " .prof-contact-row")].map(r => ({
    label: r.querySelector("select").value,
    value: r.querySelector("input[name=" + kind + "_value]").value.trim(),
    primary: r.querySelector("input[type=radio]").checked
  })).filter(x => x.value);
}

function setCoTab(k) { coTab = k; show("company"); }

function renderCompany() {
  const c = companyData();
  const missing = [];
  if (!companyPrimaryPhone(c)) missing.push("phone");
  if (!companyPrimaryEmail(c)) missing.push("email");
  if (!companyHoursSummary(c)) missing.push("hours");
  if (!String(c.street || "").trim()) missing.push("street address");
  if (coTab === "documents") coTab = "pricing";
  const tabs = [
    ["business", "Business"],
    ["hours", "Hours"],
    ["pricing", "Pricing & documents"],
    ["team", "Team"],
    ["log", "Change log"]
  ].map(([k, lab]) => `<button type="button" class="work-tab${coTab === k ? " on" : ""}" onclick="setCoTab('${k}')">${lab}</button>`).join("");
  const logo = c.logo
    ? `<div class="co-logo-slot has-logo"><img src="${esc(c.logo)}" alt="Shop logo"><input type="file" accept="image/*" onchange="saveCompanyLogo(event)" title="Replace logo"></div>`
    : `<div class="co-logo-slot" data-testid="logo-slot"><span class="co-logo-add">Logo coming soon</span><input type="file" accept="image/*" onchange="saveCompanyLogo(event)" title="Add a shop logo later"></div>`;
  let body = "";
  if (coTab === "hours") body = renderCompanyHours(c);
  else if (coTab === "pricing" || coTab === "documents") body = renderCompanyPricingAndDocs(c);
  else if (coTab === "team") body = renderCompanyTeam(c);
  else if (coTab === "log") body = renderCompanyLog(c);
  else body = renderCompanyBusiness(c, missing);

  return `
  <div class="work-page prof-page co-page" data-testid="company-page" data-tab="${esc(coTab)}">
    <div class="job-head">
      <div>
        <p class="crumb"><a href="#" onclick="show('home');return false">Back to Hub</a></p>
        <h2>Company</h2>
        <div class="meta">Shop-wide settings used on invoices, parts pricing, deposits, and tech lists. Leave a field blank if you do not have it yet — nothing is filled in for you.</div>
      </div>
      <div class="co-logo-tools">
        ${logo}
        ${c.logo ? `<button type="button" class="btn secondary" onclick="removeCompanyLogo()">Remove logo</button>` : ""}
      </div>
    </div>
    ${missing.length && coTab === "business" ? `<div class="co-banner" data-testid="company-missing"><strong>Add these so they can appear on invoices:</strong> ${esc(missing.join(", "))}.</div>` : ""}
    <nav class="work-tabs" aria-label="Company sections">${tabs}</nav>
    ${body}
  </div>`;
}

function renderCompanyBusiness(c, missing) {
  const phoneRows = (c.phones && c.phones.length) ? c.phones : [];
  const emailRows = (c.emails && c.emails.length) ? c.emails : [];
  const links = Array.isArray(c.links) ? c.links : [];
  const folders = Array.isArray(c.folders) ? c.folders : [];
  const files = Array.isArray(c.files) ? c.files : [];
  return `
  <form class="company-form" data-testid="company-business" onsubmit="saveCompanyBusiness(event)">
    <div class="co-grid">
      <section class="section">
        <h2>Business info</h2>
        <div class="form-grid">
          <div style="grid-column:1/-1"><label>Business name</label><input name="businessName" value="${esc(c.businessName)}" required></div>
          <div style="grid-column:1/-1"><label>Street address</label><input name="street" value="${esc(c.street || "")}" placeholder="Add a street address"></div>
          <div><label>City</label><input name="city" value="${esc(c.city || "")}" placeholder="Add a city"></div>
          <div><label>State</label><input name="state" value="${esc(c.state || "")}" placeholder="MD" maxlength="2"></div>
          <div><label>ZIP</label><input name="zip" value="${esc(c.zip || "")}" placeholder="Add a ZIP"></div>
          <div style="grid-column:1/-1"><label>Website</label><input name="website" value="${esc(c.website || "")}" placeholder="Add a website"></div>
          <div><label>Tax ID (optional)</label><input name="taxId" value="${esc(c.taxId || "")}" placeholder="Add a tax ID if you want it on file"></div>
          <div style="grid-column:1/-1"><label>Notes</label><textarea name="notes" rows="3" placeholder="Anything else about the shop">${esc(c.notes || "")}</textarea></div>
        </div>
      </section>
      <section class="section">
        <h2>Phones and emails</h2>
        <p class="muted-copy">You can add more than one. Mark one as Main — invoices use the main number and email when they are filled in.</p>
        <div class="prof-contact-edit">
          <div class="prof-contact-title">Phones ${!phoneRows.length ? `<span class="co-missing">— Add a phone number</span>` : ""}</div>
          <div id="co-cr-phone">${phoneRows.map((x, i) => coContactRow("phone", x, i, CO_PHONE_LABELS)).join("")}</div>
          <button type="button" class="text-link" onclick="addCoContactRow('phone')">+ Add a phone</button>
        </div>
        <div class="prof-contact-edit">
          <div class="prof-contact-title">Emails ${!emailRows.length ? `<span class="co-missing">— Add an email address</span>` : ""}</div>
          <div id="co-cr-email">${emailRows.map((x, i) => coContactRow("email", x, i, CO_EMAIL_LABELS)).join("")}</div>
          <button type="button" class="text-link" onclick="addCoContactRow('email')">+ Add an email</button>
        </div>
      </section>
    </div>
    ${coReasonRow()}
  </form>

  <div class="co-grid" style="margin-top:0.85rem">
    <section class="section">
      <h3>Links</h3>
      <p class="muted-copy">Public or shop links you want on the company page. Add a real URL when you have one.</p>
      ${links.length ? `<ul class="plain-list">${links.map((l, i) => `<li>${l.url ? `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label || l.url)}</a>` : esc(l.label || "Untitled")} ${l.note ? `<span class="muted-copy"> — ${esc(l.note)}</span>` : ""} <button type="button" class="ghost-btn" onclick="removeCompanyLink(${i})">Remove</button></li>`).join("")}</ul>` : `<p class="muted-copy">No company links yet.</p>`}
      <form class="inline-add" onsubmit="addCompanyLink(event)">
        <input name="label" placeholder="Label" required>
        <input name="url" placeholder="https://… (optional)">
        <button type="submit" class="ghost-btn">Add link</button>
      </form>
    </section>
    <section class="section">
      <h3>Folders</h3>
      <p class="muted-copy">A named list of folders for now. File storage is not connected yet.</p>
      ${folders.length ? `<ul class="plain-list">${folders.map((f, i) => `<li>${esc(f.name)}${f.note ? `<span class="muted-copy"> — ${esc(f.note)}</span>` : ""} <button type="button" class="ghost-btn" onclick="removeCompanyFolder(${i})">Remove</button></li>`).join("")}</ul>` : `<p class="muted-copy">No folders listed yet.</p>`}
      <form class="inline-add" onsubmit="addCompanyFolder(event)">
        <input name="name" placeholder="Folder name" required>
        <input name="note" placeholder="Note (optional)">
        <button type="submit" class="ghost-btn">Add folder</button>
      </form>
    </section>
  </div>
  <section class="section" style="margin-top:0.85rem">
    <h3>Files</h3>
    <p class="muted-copy">No files have been uploaded yet. You can keep a list of file names here until upload is added.</p>
    ${files.length ? `<ul class="plain-list">${files.map((f, i) => `<li>${esc(f.name)}${f.note ? `<span class="muted-copy"> — ${esc(f.note)}</span>` : ""} <button type="button" class="ghost-btn" onclick="removeCompanyFile(${i})">Remove</button></li>`).join("")}</ul>` : ""}
    <form class="inline-add" onsubmit="addCompanyFile(event)">
      <input name="name" placeholder="File name" required>
      <input name="note" placeholder="Note (optional)">
      <button type="submit" class="ghost-btn">Add file name</button>
    </form>
  </section>
  <section class="section admin-card" style="margin-top:0.85rem">
    <h3>Admin utilities</h3>
    <p class="muted-copy">Tools for this computer copy of the CRM. Reset seed restores the sample shop data (company settings are kept). Export backup saves all CRM data to one file. Restore backup puts a backup file back (it replaces what is here).</p>
    <div class="admin-actions">
      <button type="button" class="ghost-btn" data-testid="export-backup" onclick="exportBackup()">Export backup</button>
      <button type="button" class="ghost-btn" data-testid="restore-backup" onclick="restoreBackup()">Restore backup</button>
      <button type="button" class="ghost-btn" onclick="resetSeed()">Reset to sample data</button>
      <button type="button" class="ghost-btn" onclick="show('board')">Open work list</button>
      <button type="button" class="ghost-btn" onclick="show('parts')">Open parts</button>
      <button type="button" class="ghost-btn" onclick="show('tech')">Open techs</button>
    </div>
  </section>`;
}

function renderCompanyHours(c) {
  const days = c.hoursByDay || defaultHoursByDay();
  const rows = CO_DAYS.map(([k, label]) => {
    const d = days[k] || { open: "", close: "", closed: false };
    return `<tr class="${d.closed ? "is-closed" : ""}">
      <td>${esc(label)}</td>
      <td><label class="co-closed-lab"><input type="checkbox" name="${k}_closed" ${d.closed ? "checked" : ""} onchange="coToggleClosed(this)"> Closed</label></td>
      <td><input type="time" name="${k}_open" value="${esc(d.open || "")}" ${d.closed ? "disabled" : ""}></td>
      <td><input type="time" name="${k}_close" value="${esc(d.close || "")}" ${d.closed ? "disabled" : ""}></td>
    </tr>`;
  }).join("");
  const summary = companyHoursSummary(c);
  return `
  <form class="section company-form" data-testid="company-hours" onsubmit="saveCompanyHours(event)">
    <h2>Shop hours</h2>
    <p class="muted-copy">Leave a day blank until you know the hours — nothing is filled in for you. Mark a day Closed when the shop is not open. A holiday or closure note can be shown on invoices with the hours.</p>
    ${summary ? `<p class="meta">On invoices this will read: <strong>${esc(summary)}</strong></p>` : `<p class="co-missing">Add shop hours so they can appear on invoices.</p>`}
    <table class="co-hours">
      <thead><tr><th>Day</th><th></th><th>Opens</th><th>Closes</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <div class="form-grid" style="margin-top:0.8rem">
      <div style="grid-column:1/-1"><label>Holiday or closure note</label><textarea name="hoursNote" rows="2" placeholder="e.g. Closed July 4, or any short notice for customers">${esc(c.hoursNote || "")}</textarea></div>
    </div>
    ${coReasonRow()}
  </form>`;
}

function renderCompanyPricing(c) {
  const rates = Object.assign({}, CO_DEFAULT_RATES, c.laborRates || {});
  const laborBlank = c.laborRates && (c.laborRates.tech === "" || c.laborRates.tech == null);
  const markup = c.defaultMarkupPct == null || c.defaultMarkupPct === "" ? 25 : c.defaultMarkupPct;
  const hours = c.depositLaborHours == null || c.depositLaborHours === "" ? 1 : c.depositLaborHours;
  const taxOn = !!c.taxEnabled;
  const sup = c.shopSuppliesFee || { enabled: false, type: "flat", amount: "", label: "Shop supplies" };
  const env = c.environmentalFee || { enabled: false, type: "flat", amount: "", label: "Environmental fee" };
  return `
  <form class="company-form" data-testid="company-pricing" onsubmit="saveCompanyPricing(event)">
    <div class="co-grid">
      <section class="section">
        <h2>Parts markup</h2>
        <p class="muted-copy">The shop standard is used whenever a purchase price is entered, to suggest a customer cost. You can always change the customer cost on a line. A vendor or a category can still use a different percent on the Parts page.</p>
        <div class="form-grid">
          <div><label>Standard markup %</label><input name="defaultMarkupPct" type="number" min="0" step="1" value="${esc(String(markup))}" required></div>
        </div>
      </section>
      <section class="section">
        <h2>Labor rates ${laborBlank ? `<span class="co-flag">${esc(CO_LABOR_NEEDED)}</span>` : ""}</h2>
        <p class="muted-copy">These are the shop rates already used on labor lines and the default deposit. Change them here and every new line will use the new Tech rate unless a line has its own rate.</p>
        <div class="form-grid">
          <div><label>Tech $/hr</label><input name="rateTech" type="number" min="0" step="0.01" value="${esc(String(rates.tech))}" placeholder="Add the shop labor rate"></div>
          <div><label>Bench $/hr</label><input name="rateBench" type="number" min="0" step="0.01" value="${esc(String(rates.bench))}"></div>
          <div><label>Sea trial $/hr</label><input name="rateSea" type="number" min="0" step="0.01" value="${esc(String(rates.sea))}"></div>
        </div>
      </section>
    </div>
    <div class="co-grid" style="margin-top:0.85rem">
      <section class="section">
        <h2>Default deposit</h2>
        <p class="muted-copy">When a quote becomes a sales order, the default deposit is the parts total on the sales order. If there are no priced parts, it is this many hours of labor at the Tech rate. Someone can still override it if they record who, when, and why.</p>
        <div class="form-grid">
          <div><label>Hours of labor when there are no priced parts</label><input name="depositLaborHours" type="number" min="0" step="0.25" value="${esc(String(hours))}" required></div>
        </div>
      </section>
      <section class="section">
        <h2>Sales tax</h2>
        <p class="muted-copy">The shop standard is <strong>6% on parts only</strong>. Labor and services are not taxed. This is added on estimates, quotes, sales orders, and invoices.</p>
        <div class="form-grid">
          <div><label class="co-on" style="padding-top:1.4rem"><input type="checkbox" name="taxEnabled" ${taxOn ? "checked" : ""}> Charge sales tax</label></div>
          <div><label>Tax rate %</label><input name="taxRate" type="number" min="0" step="0.01" value="${esc(String(c.taxRate ?? 6))}" placeholder="6"></div>
          <div><label>Apply tax to</label>
            <select name="taxApplies">
              <option value="parts"${c.taxApplies !== "all" ? " selected" : ""}>Parts only</option>
              <option value="all"${c.taxApplies === "all" ? " selected" : ""}>All charges (parts, labor, and services)</option>
            </select>
          </div>
        </div>
      </section>
    </div>
    <section class="section" style="margin-top:0.85rem">
      <h2>Card payment fee</h2>
      <p class="muted-copy">Card payments add a fee on the amount paid. Cash and check do not. The invoice shows the total, then a line like “Card payments add a 3% fee: $X (total by card $Y).” When a card payment is recorded, the fee for that chunk is stored as its own line so partial payments stay correct.</p>
      <div class="form-grid">
        <div><label class="co-on" style="padding-top:1.4rem"><input type="checkbox" name="cardFeeEnabled" ${c.cardFeeEnabled !== false ? "checked" : ""}> Add a fee on card payments</label></div>
        <div><label>Card fee %</label><input name="cardFeePct" type="number" min="0" step="0.01" value="${esc(String(c.cardFeePct ?? 3))}"></div>
      </div>
    </section>
    <section class="section" style="margin-top:0.85rem">
      <h2>Shop supplies and environmental fees</h2>
      <p class="muted-copy">Both are off for now. If you turn one on, it is added on invoices and to the balance. You can use a flat dollar amount or a percent of the subtotal.</p>
      <div class="co-fee-row">
        <label class="co-on"><input type="checkbox" name="suppliesOn" ${sup.enabled ? "checked" : ""}> On</label>
        <div><label>Shop supplies label</label><input name="suppliesLabel" value="${esc(sup.label || "Shop supplies")}"></div>
        <div><label>Type</label><select name="suppliesType"><option value="flat"${sup.type !== "pct" ? " selected" : ""}>Flat $</option><option value="pct"${sup.type === "pct" ? " selected" : ""}>Percent</option></select></div>
        <div><label>Amount</label><input name="suppliesAmt" type="number" min="0" step="0.01" value="${esc(String(sup.amount ?? ""))}" placeholder="0"></div>
      </div>
      <div class="co-fee-row" style="margin-top:0.45rem">
        <label class="co-on"><input type="checkbox" name="envOn" ${env.enabled ? "checked" : ""}> On</label>
        <div><label>Environmental fee label</label><input name="envLabel" value="${esc(env.label || "Environmental fee")}"></div>
        <div><label>Type</label><select name="envType"><option value="flat"${env.type !== "pct" ? " selected" : ""}>Flat $</option><option value="pct"${env.type === "pct" ? " selected" : ""}>Percent</option></select></div>
        <div><label>Amount</label><input name="envAmt" type="number" min="0" step="0.01" value="${esc(String(env.amount ?? ""))}" placeholder="0"></div>
      </div>
    </section>
    ${coReasonRow()}
  </form>`;
}

function renderCompanyPricingAndDocs(c) {
  return `<div class="co-pricing-docs" data-testid="company-pricing-docs">
    <div>${renderCompanyPricing(c)}</div>
    <div>${renderCompanyDocuments(c)}</div>
  </div>`;
}

function renderCompanyDocuments(c) {
  const prefixes = Object.assign({}, DEFAULT_STAGE_PREFIXES, c.stagePrefixes || {});
  const methods = new Set(c.paymentMethods || []);
  const extra = (c.paymentMethods || []).filter(m => !DEFAULT_PAY_METHODS.includes(m));
  const used = (typeof jobs !== "undefined" ? jobs : []).map(j => {
    const m = String((j && j.jobNumber) || "").match(/(\d+)/);
    return m ? parseInt(m[1], 10) : 0;
  }).filter(n => n > 0);
  const computed = used.length ? Math.max(...used) + 1 : 10001;
  const floor = companyNextJobNumber();
  const nextUsed = Math.max(computed, floor || 0);
  const termsText = (c.invoiceTerms != null && String(c.invoiceTerms).trim()) ? c.invoiceTerms : (typeof INV_DEFAULT_TERMS === "string" ? INV_DEFAULT_TERMS : "");
  return `
  <form class="company-form" data-testid="company-documents" onsubmit="saveCompanyDocuments(event)">
    <div class="co-grid">
      <section class="section">
        <h2>Invoice terms</h2>
        <div class="form-grid">
          <div><label>Payment terms label</label><input name="paymentTerms" value="${esc(c.paymentTerms || "Due on receipt")}"></div>
          <div><label>Days until due</label><input name="paymentTermsDays" type="number" min="0" step="1" value="${esc(String(c.paymentTermsDays || 0))}"><span class="field-hint">0 means the due date is the invoice date (Due on receipt).</span></div>
          <div style="grid-column:1/-1"><label>Terms and conditions</label><textarea name="invoiceTerms" rows="7">${esc(termsText)}</textarea><span class="field-hint">This wording prints on every invoice. You can also edit it on a single invoice in the print view.</span></div>
          <div style="grid-column:1/-1"><label>Invoice footer</label><input name="invoiceFooter" value="${esc(c.invoiceFooter == null ? CO_DEFAULT_FOOTER : c.invoiceFooter)}" placeholder="Thank you for your business."></div>
        </div>
      </section>
      <section class="section">
        <h2>Numbering</h2>
        <p class="muted-copy">Each record keeps one stable job number (J-10001). The label in front is abbreviated: EST, QTE, SO, INV, or ARC. Older long names like Estimate-10001 are kept as aliases so search still finds them.</p>
        <div class="co-num-grid">
          <div><label>Job prefix</label><input name="jobPrefix" value="${esc(c.jobPrefix || "J")}"></div>
          <div><label>Invoice prefix</label><input name="invoicePrefix" value="${esc(c.invoicePrefix || "INV")}"></div>
          <div><label>Next job number</label><input name="nextJobNumber" type="number" min="1" step="1" value="${esc(String(floor || nextUsed))}"><span class="field-hint">Next one used: ${esc(companyJobPrefix())}-${nextUsed}</span></div>
          <div><label>Estimate</label><input name="pxEstimate" value="${esc(prefixes.Estimate)}"></div>
          <div><label>Quote</label><input name="pxQuote" value="${esc(prefixes.Quote)}"></div>
          <div><label>Sales Order</label><input name="pxSalesOrder" value="${esc(prefixes["Sales Order"])}"></div>
          <div><label>Invoice display</label><input name="pxInvoice" value="${esc(prefixes.Invoice)}"></div>
          <div><label>Archive</label><input name="pxArchive" value="${esc(prefixes.Archive)}"></div>
        </div>
      </section>
    </div>
    <section class="section" style="margin-top:0.85rem">
      <h2>Accepted payment methods</h2>
      <p class="muted-copy">These appear on invoices and in the payment menus in the CRM.</p>
      <div class="co-methods">
        ${DEFAULT_PAY_METHODS.map(m => `<label><input type="checkbox" name="payMethod" value="${esc(m)}" ${methods.has(m) ? "checked" : ""}> ${esc(m)}</label>`).join("")}
        ${extra.map(m => `<label><input type="checkbox" name="payMethod" value="${esc(m)}" checked> ${esc(m)}</label>`).join("")}
      </div>
      <div class="inline-add" style="margin-top:0">
        <input name="newMethod" placeholder="Add another method">
        <span class="field-hint">Type a name and save to add it to the list.</span>
      </div>
    </section>
    ${coReasonRow()}
  </form>`;
}

function renderCompanyTeam(c) {
  const rows = (c.techs || []).map(t => {
    ensureTechProfile(t, c.techs);
    const locked = t.locked || t.name === "AOM Shop";
    return `<tr data-testid="tech-row">
      <td><span class="tech-dot" style="background:${esc(t.color || "#0B1F3A")}"></span> <strong class="prof-name">${esc(t.name)}</strong>${locked ? ` <span class="meta">Always on the list</span>` : ""}</td>
      <td>${esc(t.role || "—")}</td>
      <td>${t.active !== false ? `<span class="co-badge">Active</span>` : `<span class="co-badge off">Inactive</span>`}</td>
      <td>
        <button type="button" class="btn secondary" onclick="show('tech','${esc(t.id)}')">Open</button>
        ${locked ? `<span class="meta">Cannot be turned off</span>` : `<button type="button" class="btn secondary" onclick="toggleCompanyTech('${esc(t.id)}')">${t.active !== false ? "Mark inactive" : "Mark active"}</button>`}
      </td>
    </tr>`;
  }).join("");
  return `
  <div data-testid="company-team">
    <section class="section">
      <h2>Team</h2>
      <p class="muted-copy">This is the same list as the Techs page — there is one roster. Mark someone inactive to hide them from new assignments; past jobs keep the name. Open a person to edit their role, schedule, and notes.</p>
      <div class="work-table-wrap">
        <table class="data-table work-table co-techs">
          <thead><tr><th>Name</th><th>Role</th><th>Status</th><th></th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      <form class="inline-add" onsubmit="addCompanyTech(event)" style="margin-top:0.75rem">
        <input name="name" placeholder="Add a technician" required>
        <input name="reason" placeholder="Reason (optional)">
        <button type="submit" class="btn">Add</button>
      </form>
      <p class="muted-copy" style="margin-top:0.6rem"><button type="button" class="ghost-btn" onclick="show('tech')">Open the Techs page</button></p>
    </section>
  </div>`;
}

function renderCompanyLog(c) {
  const rows = (c.history || []).map(h => `<tr>
    <td>${typeof fmtWhen === "function" ? esc(fmtWhen(h.at)) : esc(String(h.at || "").slice(0, 16).replace("T", " "))}</td>
    <td><strong>${esc(h.event || "")}</strong><div class="meta">${esc(h.detail || "")}</div></td>
    <td>${h.reason ? esc(h.reason) : `<span class="meta">—</span>`}</td>
    <td>${esc(h.by || "Shop")}</td>
  </tr>`).join("");
  return `
  <section class="section" data-testid="company-log">
    <h2>Change log</h2>
    <p class="muted-copy">Every settings change is kept here. Nothing in this list is deleted.</p>
    <div class="work-table-wrap co-log">
      <table class="data-table work-table">
        <thead><tr><th>When</th><th>Change</th><th>Reason</th><th>By</th></tr></thead>
        <tbody>${rows || `<tr><td colspan="4">No changes recorded yet.</td></tr>`}</tbody>
      </table>
    </div>
  </section>`;
}

function coToggleClosed(el) {
  const tr = el.closest("tr");
  if (!tr) return;
  tr.classList.toggle("is-closed", el.checked);
  tr.querySelectorAll("input[type=time]").forEach(inp => { inp.disabled = el.checked; });
}

function saveCompanyLogo(ev) {
  const file = ev.target.files && ev.target.files[0];
  ev.target.value = "";
  if (!file) return;
  if (file.size > 750000) {
    if (typeof toast === "function") toast("That image is too large. Please use a file under 750 KB.");
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    const c = companyData();
    c.logo = String(reader.result || "");
    saveCompany(c, "Logo updated", file.name || "Shop logo added", "");
    if (typeof toast === "function") toast("Logo saved.");
    show("company");
  };
  reader.readAsDataURL(file);
}
function removeCompanyLogo() {
  const c = companyData();
  if (!c.logo) return;
  c.logo = "";
  saveCompany(c, "Logo removed", "The shop logo was taken off the company page.", "");
  show("company");
}

function saveCompanyBusiness(ev) {
  ev.preventDefault();
  const form = ev.target;
  const fd = new FormData(form);
  const c = companyData();
  const before = JSON.stringify({
    businessName: c.businessName, street: c.street, city: c.city, state: c.state, zip: c.zip,
    website: c.website, taxId: c.taxId, notes: c.notes, phones: c.phones, emails: c.emails
  });
  c.businessName = String(fd.get("businessName") || "").trim() || "American Outboard Motors";
  c.street = String(fd.get("street") || "").trim();
  c.city = String(fd.get("city") || "").trim();
  c.state = String(fd.get("state") || "").trim().toUpperCase();
  c.zip = String(fd.get("zip") || "").trim();
  c.website = String(fd.get("website") || "").trim();
  c.taxId = String(fd.get("taxId") || "").trim();
  c.notes = String(fd.get("notes") || "").trim();
  c.phones = readCoContacts(form, "phone");
  c.emails = readCoContacts(form, "email");
  const after = JSON.stringify({
    businessName: c.businessName, street: c.street, city: c.city, state: c.state, zip: c.zip,
    website: c.website, taxId: c.taxId, notes: c.notes, phones: c.phones, emails: c.emails
  });
  if (before === after) { if (typeof toast === "function") toast("No changes to save."); return; }
  const bits = [];
  if (c.phone) bits.push("main phone " + c.phone); else bits.push("no phone yet");
  if (c.email) bits.push("main email " + c.email); else bits.push("no email yet");
  bits.push(formatCompanyAddress(c) || "no street address yet");
  saveCompany(c, "Business info updated", bits.join(" · "), reasonFrom(form));
  if (typeof toast === "function") toast("Company info saved.");
  show("company");
}

function saveCompanyHours(ev) {
  ev.preventDefault();
  const fd = new FormData(ev.target);
  const c = companyData();
  const hours = defaultHoursByDay();
  CO_DAYS.forEach(([k]) => {
    hours[k] = {
      closed: fd.get(k + "_closed") === "on",
      open: String(fd.get(k + "_open") || "").trim(),
      close: String(fd.get(k + "_close") || "").trim()
    };
    if (hours[k].closed) { /* keep times for if they reopen, but ignore when closed */ }
  });
  c.hoursByDay = hours;
  c.hoursNote = String(fd.get("hoursNote") || "").trim();
  c.hours = companyHoursSummary(c);
  saveCompany(c, "Shop hours updated", c.hours || "Hours still blank", reasonFrom(ev.target));
  if (typeof toast === "function") toast("Shop hours saved.");
  show("company");
}

function saveCompanyPricing(ev) {
  ev.preventDefault();
  const fd = new FormData(ev.target);
  const c = companyData();
  const markup = parseFloat(fd.get("defaultMarkupPct"));
  c.defaultMarkupPct = isNaN(markup) ? 25 : markup;
  c.laborRates = {
    tech: fd.get("rateTech") === "" ? "" : (parseFloat(fd.get("rateTech")) || 0),
    bench: fd.get("rateBench") === "" ? "" : (parseFloat(fd.get("rateBench")) || 0),
    sea: fd.get("rateSea") === "" ? "" : (parseFloat(fd.get("rateSea")) || 0)
  };
  const hrs = parseFloat(fd.get("depositLaborHours"));
  c.depositLaborHours = isNaN(hrs) ? 1 : hrs;
  c.depositRule = "parts-or-labor";
  c.taxEnabled = fd.get("taxEnabled") === "on";
  c.taxRate = String(fd.get("taxRate") || "").trim() || "6";
  c.taxApplies = String(fd.get("taxApplies") || "parts") || "parts";
  c.cardFeeEnabled = fd.get("cardFeeEnabled") === "on";
  c.cardFeePct = String(fd.get("cardFeePct") || "").trim() || "3";
  c.shopSuppliesFee = {
    enabled: fd.get("suppliesOn") === "on",
    type: String(fd.get("suppliesType") || "flat"),
    amount: String(fd.get("suppliesAmt") || "").trim(),
    label: String(fd.get("suppliesLabel") || "Shop supplies").trim() || "Shop supplies"
  };
  c.environmentalFee = {
    enabled: fd.get("envOn") === "on",
    type: String(fd.get("envType") || "flat"),
    amount: String(fd.get("envAmt") || "").trim(),
    label: String(fd.get("envLabel") || "Environmental fee").trim() || "Environmental fee"
  };
  const detail = `Markup ${c.defaultMarkupPct}% · Tech $${c.laborRates.tech || "—"}/hr · tax ${c.taxEnabled ? (c.taxRate || "0") + "% " + (c.taxApplies === "parts" ? "on parts" : "on all") : "off"} · card fee ${c.cardFeeEnabled !== false ? (c.cardFeePct || "3") + "%" : "off"}`;
  saveCompany(c, "Pricing updated", detail, reasonFrom(ev.target));
  if (typeof toast === "function") toast("Pricing saved.");
  show("company");
}

function saveCompanyDocuments(ev) {
  ev.preventDefault();
  const form = ev.target;
  const fd = new FormData(form);
  const c = companyData();
  c.paymentTerms = String(fd.get("paymentTerms") || "").trim() || "Due on receipt";
  c.paymentTermsDays = parseInt(fd.get("paymentTermsDays"), 10) || 0;
  const terms = String(fd.get("invoiceTerms") || "");
  c.invoiceTerms = (typeof INV_DEFAULT_TERMS === "string" && terms.trim() === INV_DEFAULT_TERMS.trim()) ? "" : terms;
  c.invoiceFooter = String(fd.get("invoiceFooter") || "");
  c.jobPrefix = String(fd.get("jobPrefix") || "J").trim() || "J";
  c.invoicePrefix = String(fd.get("invoicePrefix") || "INV").trim() || "INV";
  c.nextJobNumber = String(fd.get("nextJobNumber") || "").trim();
  c.stagePrefixes = {
    Estimate: String(fd.get("pxEstimate") || "Estimate").trim() || "Estimate",
    Quote: String(fd.get("pxQuote") || "Quote").trim() || "Quote",
    "Sales Order": String(fd.get("pxSalesOrder") || "Sales Order").trim() || "Sales Order",
    Invoice: String(fd.get("pxInvoice") || "Invoice").trim() || "Invoice",
    Archive: String(fd.get("pxArchive") || "Archive").trim() || "Archive"
  };
  const methods = [...form.querySelectorAll("input[name=payMethod]:checked")].map(el => el.value);
  const extra = String(fd.get("newMethod") || "").trim();
  if (extra && !methods.includes(extra)) methods.push(extra);
  c.paymentMethods = methods.length ? methods : DEFAULT_PAY_METHODS.slice();
  saveCompany(c, "Document settings updated", `Terms: ${c.paymentTerms}. Methods: ${c.paymentMethods.join(", ")}.`, reasonFrom(form));
  if (typeof toast === "function") toast("Document settings saved.");
  show("company");
}

function toggleCompanyTech(id) {
  const c = companyData();
  const t = (c.techs || []).find(x => x.id === id);
  if (!t || t.locked || t.name === "AOM Shop") return;
  t.active = t.active === false;
  saveCompany(c, t.active ? "Technician marked active" : "Technician marked inactive", t.name, "");
  show("company");
}
function addCompanyTech(ev) {
  ev.preventDefault();
  const fd = new FormData(ev.target);
  const name = String(fd.get("name") || "").trim();
  if (!name) return;
  const c = companyData();
  if ((c.techs || []).some(t => String(t.name).toLowerCase() === name.toLowerCase())) {
    if (typeof toast === "function") toast(name + " is already on the list.");
    return;
  }
  c.techs = c.techs || [];
  const rec = ensureTechProfile({ id: "t-" + Date.now().toString(36), name, active: true }, c.techs);
  c.techs.push(rec);
  saveCompany(c, "Technician added", name, String(fd.get("reason") || "").trim());
  if (typeof toast === "function") toast(name + " added.");
  show("company");
}

function addCompanyLink(ev) {
  ev.preventDefault();
  const fd = new FormData(ev.target);
  const c = companyData();
  c.links = c.links || [];
  const label = String(fd.get("label") || "").trim();
  c.links.push({ label, url: String(fd.get("url") || "").trim(), note: "" });
  saveCompany(c, "Company link added", label, "");
  show("company");
}
function removeCompanyLink(i) {
  const c = companyData();
  const item = (c.links || [])[i];
  c.links.splice(i, 1);
  saveCompany(c, "Company link removed", (item && (item.label || item.url)) || "", "");
  show("company");
}
function addCompanyFolder(ev) {
  ev.preventDefault();
  const fd = new FormData(ev.target);
  const c = companyData();
  c.folders = c.folders || [];
  const name = String(fd.get("name") || "").trim();
  c.folders.push({ name, note: String(fd.get("note") || "").trim() });
  saveCompany(c, "Folder name added", name, "");
  show("company");
}
function removeCompanyFolder(i) {
  const c = companyData();
  const item = (c.folders || [])[i];
  c.folders.splice(i, 1);
  saveCompany(c, "Folder name removed", (item && item.name) || "", "");
  show("company");
}
function addCompanyFile(ev) {
  ev.preventDefault();
  const fd = new FormData(ev.target);
  const c = companyData();
  c.files = c.files || [];
  const name = String(fd.get("name") || "").trim();
  c.files.push({ name, note: String(fd.get("note") || "").trim() });
  saveCompany(c, "File name added", name, "");
  show("company");
}
function removeCompanyFile(i) {
  const c = companyData();
  const item = (c.files || [])[i];
  c.files.splice(i, 1);
  saveCompany(c, "File name removed", (item && item.name) || "", "");
  show("company");
}

/* Keep the older single-field save path from wiping the new record. */
function saveCompanyForm(ev) {
  if (ev && ev.preventDefault) ev.preventDefault();
  saveCompanyBusiness(ev);
}

/* ---------- Wire helpers used by other pages ---------- */
function shopRates() { return companyRates(); }
function shopTechs(includeInactive) { return companyTechs(!!includeInactive); }
function shopTechsForSelect(current) { return companyTechsForSelect(current); }
function shopTechRecords(includeInactive) { return companyTechRecords(!!includeInactive); }
function shopTechByIdOrName(idOrName) { return findCompanyTech(idOrName); }
function shopTechColor(idOrName) { return companyTechColor(idOrName); }
function shopPayMethods() { return companyPayMethods(); }
function shopStagePrefix(stage) { return companyStagePrefix(stage); }
function shopInvoicePrefix() { return companyInvoicePrefix(); }
function shopJobPrefix() { return companyJobPrefix(); }

const _shopMarkupPctCo = typeof shopMarkupPct === "function" ? shopMarkupPct : null;
shopMarkupPct = function() { return companyMarkupPct(); };

const _saveShopMarkupCo = typeof saveShopMarkup === "function" ? saveShopMarkup : null;
saveShopMarkup = function(e) {
  if (e && e.preventDefault) e.preventDefault();
  const c = companyData();
  const n = parseFloat(new FormData(e.target).get("defaultMarkupPct"));
  c.defaultMarkupPct = isNaN(n) ? 25 : n;
  saveCompany(c, "Pricing updated", "Markup set to " + c.defaultMarkupPct + "% from the Parts page.", "");
  if (typeof toast === "function") toast("Shop markup saved.");
  if (typeof invListTab !== "undefined") invListTab = "vendors";
  show("parts");
};

const _nextJobNumberCo = typeof nextJobNumber === "function" ? nextJobNumber : null;
nextJobNumber = function() {
  const prefix = companyJobPrefix();
  const list = (typeof jobs !== "undefined" && Array.isArray(jobs)) ? jobs : [];
  const nums = list.map(j => {
    const m = String((j && j.jobNumber) || "").match(/(\d+)/);
    return m ? parseInt(m[1], 10) : 0;
  }).filter(n => n > 0);
  const computed = nums.length ? Math.max(...nums) + 1 : 10001;
  const next = Math.max(computed, companyNextJobNumber() || 0);
  return prefix + "-" + next;
};

function applyPrintFooterStyle(c) {
  c = c || companyData();
  const line = [c.businessName || "American Outboard Motors", companyAddressLine(c)].filter(Boolean).join(" · ");
  let el = document.getElementById("co-print-footer");
  if (!el) {
    el = document.createElement("style");
    el.id = "co-print-footer";
    document.head.appendChild(el);
  }
  el.textContent = `@page { @bottom-left { content: "${String(line).replace(/\\/g, "\\\\").replace(/"/g, "\\\"")}"; } }`;
}


function trueUpPaidDocsForTax(j) {
  if (!j || docStage(j) !== "Archive") return false;
  const due = amountDue(j);
  if (due <= 0.005) return false;
  const preTax = (typeof jobSubtotal === "function") ? jobSubtotal(j) : 0;
  if (moneyCollected(j) + 0.005 < preTax) return false;
  const gap = Math.round((jobAmount(j) - moneyCollected(j)) * 100) / 100;
  if (gap <= 0.005) return false;
  const pays = principalPayments(j);
  const last = pays[pays.length - 1];
  if (!last) return false;
  last.amount = Math.round(((parseFloat(last.amount) || 0) + gap) * 100) / 100;
  if (last.cardFeeId) {
    const oldFee = (j.payments || []).find(p => p.id === last.cardFeeId);
    if (oldFee) j.payments = j.payments.filter(p => p.id !== last.cardFeeId);
    last.cardFeeId = "";
    last.cardFeeAmount = 0;
  }
  return true;
}
function migrateCompanyDocs() {
  if (typeof jobs === "undefined" || !Array.isArray(jobs)) return;
  let dirty = false;
  jobs.forEach(j => {
    if (trueUpPaidDocsForTax(j)) dirty = true;
    (j.payments || []).forEach(p => {
      if (isCardMethod(p.method) && !isFeeLine(p) && applyCardFeeToPayment(j, p)) dirty = true;
    });
    if (typeof ensureNumberAliases === "function" && ensureNumberAliases(j)) dirty = true;
  });
  if (dirty && typeof save === "function") save();
}

const _resetSeedCo2 = typeof resetSeed === "function" ? resetSeed : null;
resetSeed = function(force) {
  const r = _resetSeedCo2 ? _resetSeedCo2(force) : undefined;
  try { migrateCompanyDocs(); } catch (e) { /* ignore */ }
  return r;
};
try { migrateCompanyDocs(); } catch (e) { /* ignore */ }

try { applyPrintFooterStyle(); } catch (e) { /* ignore */ }
if (document.body && document.body.dataset && document.body.dataset.view === "print" && typeof window.invRerender === "function") {
  try { window.invRerender(); } catch (e) { /* ignore */ }
}
