/* American Outboard Motors — document pipeline (Estimate → Archive) */
const STAGES = ["Estimate", "Quote", "Sales Order", "Invoice", "Archive"];
const TECHS = ["AOM Shop", "Bill", "Dora", "Jeremy", "Michael"];
const APPROVAL_HOW = ["Phone", "In person", "Email", "Text", "Other"];
const PAY_METHODS = ["Cash", "Check", "Card", "Transfer", "Other"];

function shopRates() {
  if (typeof companyRates === "function") return companyRates();
  return (typeof RATES !== "undefined") ? RATES : { tech: 125, bench: 100, sea: 150 };
}
function shopTechs(includeInactive) {
  if (typeof companyTechs === "function") return companyTechs(!!includeInactive);
  return TECHS.slice();
}
function shopTechsForSelect(current) {
  if (typeof companyTechsForSelect === "function") return companyTechsForSelect(current);
  const list = shopTechs(false);
  if (current && !list.includes(current)) list.push(current);
  return list;
}
function shopPayMethods() {
  if (typeof companyPayMethods === "function") return companyPayMethods();
  return PAY_METHODS.slice();
}
function shopStagePrefix(stage) {
  if (typeof companyStagePrefix === "function") return companyStagePrefix(stage);
  return stage;
}
function shopInvoicePrefix() {
  if (typeof companyInvoicePrefix === "function") return companyInvoicePrefix();
  return "INV";
}
function companyCardFeePct() {
  if (typeof companyData === "function") {
    const c = companyData();
    if (c.cardFeeEnabled === false) return 0;
    const n = parseFloat(c.cardFeePct);
    if (!isNaN(n) && n >= 0) return n;
  }
  return 3;
}
function isCardMethod(method) {
  const m = String(method || "").trim().toLowerCase();
  return m === "card" || m === "credit card" || m.indexOf("credit card") >= 0;
}
function isFeeLine(p) { return !!(p && p.kind === "fee"); }
function cardFeeOn(amount) {
  const a = parseFloat(amount) || 0;
  if (a <= 0) return 0;
  return Math.round(a * companyCardFeePct()) / 100;
}
function principalPayments(j) {
  return (j.payments || []).filter(p => !isFeeLine(p));
}
function cardFeesOf(j) {
  return (j.payments || []).filter(isFeeLine);
}
function cardFeesUnpaid(j) {
  return cardFeesOf(j).filter(p => p.paid === false).reduce((s, p) => s + (parseFloat(p.amount) || 0), 0);
}
function applyCardFeeToPayment(j, rec) {
  if (!j || !rec || !isCardMethod(rec.method) || isFeeLine(rec)) return null;
  if (rec.cardFeeId && (j.payments || []).some(p => p.id === rec.cardFeeId)) return (j.payments || []).find(p => p.id === rec.cardFeeId);
  const feeAmt = cardFeeOn(rec.amount);
  if (feeAmt <= 0) return null;
  const fee = {
    id: (typeof uid === "function" ? uid() : ("fee-" + Date.now())),
    date: rec.date,
    amount: feeAmt,
    method: rec.method,
    kind: "fee",
    paid: true,
    parentPaymentId: rec.id,
    note: companyCardFeePct() + "% card fee on " + money(rec.amount)
  };
  rec.cardFeeId = fee.id;
  rec.cardFeeAmount = feeAmt;
  j.payments = j.payments || [];
  j.payments.push(fee);
  return fee;
}
function LEGACY_STAGE_PREFIXES() {
  return { Estimate: "Estimate", Quote: "Quote", "Sales Order": "Sales Order", Invoice: "Invoice", Archive: "Archive" };
}
function docNumberAliases(j) {
  const num = docNum(j);
  const list = new Set(Array.isArray(j.numberAliases) ? j.numberAliases : []);
  const long = LEGACY_STAGE_PREFIXES();
  Object.keys(long).forEach(st => list.add(long[st] + "-" + num));
  list.add("Service Order-" + num);
  if (j.jobNumber) list.add(j.jobNumber);
  if (j.invoiceNumber) list.add(j.invoiceNumber);
  list.add(displayJobNumber(j));
  if (typeof shopStagePrefix === "function") {
    STAGES.forEach(st => list.add(shopStagePrefix(st) + "-" + num));
  }
  return [...list].filter(Boolean);
}
function ensureNumberAliases(j) {
  if (!j) return false;
  const next = docNumberAliases(j);
  const prev = Array.isArray(j.numberAliases) ? j.numberAliases : [];
  const same = next.length === prev.length && next.every(a => prev.includes(a));
  if (!same) { j.numberAliases = next; return true; }
  return false;
}
function paymentsInDisplayOrder(list) {
  const rows = (list || []).slice();
  const fees = rows.filter(isFeeLine);
  const principals = rows.filter(p => !isFeeLine(p));
  const used = new Set();
  const out = [];
  principals.forEach(p => {
    out.push(p);
    const fee = fees.find(f => f.id === p.cardFeeId || f.parentPaymentId === p.id);
    if (fee && !used.has(fee.id)) { out.push(fee); used.add(fee.id); }
  });
  fees.forEach(f => { if (!used.has(f.id)) out.push(f); });
  return out;
}
function paymentHistoryLine(p) {
  const fee = isFeeLine(p);
  const kind = fee ? "card fee" : (p.kind || "payment");
  return `<div class="hist-item${fee ? " hist-item-fee" : ""}"${fee ? " data-testid=\"card-fee-line\"" : ""}>${esc(fmtDate(p.date))} · ${esc(kind)} · ${money(p.amount)} · ${esc(p.method || "")}${p.note ? " · " + esc(p.note) : ""}</div>`;
}
function refreshCardFeeHint(form) {
  if (!form) return;
  let el = form.querySelector("[data-testid=card-fee-hint]");
  if (!el) {
    el = document.createElement("p");
    el.className = "muted-copy card-fee-hint";
    el.setAttribute("data-testid", "card-fee-hint");
    const btn = form.querySelector("button[type=submit]");
    form.insertBefore(el, btn || null);
  }
  const amount = parseFloat((form.querySelector("[name=amount]") || {}).value) || 0;
  const method = (form.querySelector("[name=method]") || {}).value || "";
  if (!isCardMethod(method) || companyCardFeePct() <= 0) { el.hidden = true; el.textContent = ""; return; }
  el.hidden = false;
  const fee = cardFeeOn(amount);
  if (amount > 0 && fee > 0) el.textContent = "Card payments add a " + companyCardFeePct() + "% fee: " + money(fee) + " (charge " + money(Math.round((amount + fee) * 100) / 100) + "). Cash and check have no fee.";
  else el.textContent = "Card payments add a " + companyCardFeePct() + "% fee. Cash and check have no fee.";
}

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;" }[c]));
}
function nowISO() { return new Date().toISOString(); }
function todayISO() { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
function fmtWhen(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (isNaN(d)) return String(iso).slice(0, 16).replace("T", " ");
  return d.toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
}
function fmtDate(iso) {
  if (!iso) return "—";
  const d = new Date(iso.length <= 10 ? iso + "T12:00:00" : iso);
  if (isNaN(d)) return String(iso).slice(0, 10);
  return d.toLocaleDateString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", year: "numeric" });
}
function docNum(j) {
  const m = String((j && j.jobNumber) || "J-00000").match(/(\d+)/);
  return m ? m[1] : "00000";
}
function docStage(j) {
  if (j && STAGES.includes(j.stage)) return j.stage;
  if (j && j.mergedInto) return "Archive";
  return "Estimate";
}
function displayPrefix(statusOrJob) {
  if (statusOrJob && typeof statusOrJob === "object") return docStage(statusOrJob);
  const s = statusOrJob || "";
  if (STAGES.includes(s)) return s;
  if (s.includes("Estimate") || s.includes("Needs Approval")) return "Estimate";
  if (s.includes("Quote")) return "Quote";
  if (s.includes("Sales Order") || s.includes("Service Order") || s.includes("Needs Scheduled") || s.includes("Needs Parts") || s.includes("Active")) return "Sales Order";
  if (s.includes("Invoice") || s.includes("Needs Invoiced") || s.includes("Waiting Payment") || s.includes("Picked Up")) return "Invoice";
  if (s.includes("Archive") || s.includes("Archived")) return "Archive";
  return "Estimate";
}
function displayJobNumber(j) {
  return shopStagePrefix(docStage(j)) + "-" + docNum(j);
}
function jobLabel(j) { return displayJobNumber(j); }

function laborRate(l) {
  if (l && l.rate != null && l.rate !== "" && !isNaN(parseFloat(l.rate))) return parseFloat(l.rate);
  return shopRates().tech;
}
function quotedHours(l) { return parseFloat(l && l.hours) || 0; }
function quotedHoursMax(l) {
  const lo = quotedHours(l);
  const hi = parseFloat(l && l.hoursMax);
  if (l && l.hoursMax != null && l.hoursMax !== "" && !isNaN(hi) && hi > lo + 1e-9) return hi;
  return lo;
}
function laborHasRange(l) { return quotedHoursMax(l) > quotedHours(l) + 1e-9; }
function jobHasLaborRange(j) { return !!(j && (j.labor || []).some(laborHasRange)); }
function showLaborRangeTotals(j) {
  if (!j || usesBilledHours(j)) return false;
  const st = docStage(j);
  if (st === "Invoice" || st === "Archive") return false;
  return jobHasLaborRange(j);
}
function formatHours(n) {
  const v = Math.round((Number(n) || 0) * 100) / 100;
  if (v % 1 === 0) return String(v);
  return v.toLocaleString("en-US", { minimumFractionDigits: (Math.round(v * 10) % 10 === 0 ? 1 : 2), maximumFractionDigits: 2 });
}
function hoursRangeText(l) {
  if (laborHasRange(l)) return formatHours(quotedHours(l)) + "–" + formatHours(quotedHoursMax(l)) + " hrs";
  return formatHours(quotedHours(l)) + " hrs";
}
function normalizeLaborHours(l) {
  if (!l) return l;
  const lo = parseFloat(l.hours);
  l.hours = isNaN(lo) ? 0 : lo;
  const hi = parseFloat(l.hoursMax);
  if (l.hoursMax === "" || l.hoursMax == null || isNaN(hi) || hi <= l.hours + 1e-9) delete l.hoursMax;
  else l.hoursMax = hi;
  return l;
}
function billedHoursOf(l) {
  if (l && l.billedHours != null && l.billedHours !== "") return Math.max(0, parseFloat(l.billedHours) || 0);
  return quotedHours(l);
}
function usesBilledHours(j) {
  return !!j && (docStage(j) === "Invoice" || docStage(j) === "Archive") && (j.labor || []).some(l => l.billedHours != null && l.billedHours !== "");
}
function laborHoursForTotal(l, j) {
  return usesBilledHours(j) ? billedHoursOf(l) : quotedHours(l);
}
function laborAmount(l, j) { return laborHoursForTotal(l, j) * laborRate(l); }
function laborAmountMax(l, j) {
  if (j && usesBilledHours(j)) return laborAmount(l, j);
  return quotedHoursMax(l) * laborRate(l);
}
function serviceAmount(l) { return (parseFloat(l && l.qty) || 1) * (parseFloat(l && l.amount) || 0); }
function partAmount(l) { return (parseFloat(l && l.qty) || 0) * (parseFloat(l && l.price) || 0); }
function partsTotal(j) { return (j.parts || []).reduce((s, l) => s + partAmount(l), 0); }
function laborTotalOf(j) { return (j.labor || []).reduce((s, l) => s + laborAmount(l, j), 0); }
function laborTotalOfMax(j) { return (j.labor || []).reduce((s, l) => s + laborAmountMax(l, j), 0); }
function serviceTotalOf(j) { return (j.services || []).reduce((s, l) => s + serviceAmount(l), 0); }
function jobSubtotal(j) { return laborTotalOf(j) + serviceTotalOf(j) + partsTotal(j); }
function jobSubtotalMax(j) { return laborTotalOfMax(j) + serviceTotalOf(j) + partsTotal(j); }
function jobAmount(j) {
  const base = jobSubtotal(j);
  if (typeof companyDocumentAddons === "function") {
    return Math.round((base + companyDocumentAddons(j, base).total) * 100) / 100;
  }
  return base;
}
function jobAmountMax(j) {
  if (!showLaborRangeTotals(j)) return jobAmount(j);
  const base = jobSubtotalMax(j);
  if (typeof companyDocumentAddons === "function") {
    return Math.round((base + companyDocumentAddons(j, base).total) * 100) / 100;
  }
  return base;
}
function moneyRange(lo, hi) {
  const a = Math.round((parseFloat(lo) || 0) * 100) / 100;
  const b = Math.round((parseFloat(hi) || 0) * 100) / 100;
  if (Math.abs(b - a) < 0.005) return money(a);
  return money(a) + " – " + money(b);
}
function documentTotalText(j) {
  return showLaborRangeTotals(j) ? moneyRange(jobAmount(j), jobAmountMax(j)) : money(jobAmount(j));
}
function laborTotalText(j) {
  return showLaborRangeTotals(j) ? moneyRange(laborTotalOf(j), laborTotalOfMax(j)) : money(laborTotalOf(j));
}
function lineLaborAmountText(l, j) {
  if (showLaborRangeTotals(j) && laborHasRange(l)) return moneyRange(laborAmount(l, j), laborAmountMax(l, j));
  return money(laborAmount(l, j));
}
function timesheetHours(j) { return (j.timesheets || []).reduce((s, t) => s + (parseFloat(t.hours) || 0), 0); }
function isOrderPartsLine(l) { return (l && (l.desc || "").toLowerCase()) === "order parts"; }
function partOrderStatus(p) {
  if (p && p.orderStatus) return p.orderStatus;
  if (p && p.needsOrder) return "needs-ordering";
  return "none";
}
function partsNeedOrdering(j) {
  return (j.parts || []).some(p => partOrderStatus(p) === "needs-ordering");
}
function partsNeedOrder(j) { return partsNeedOrdering(j); } // alias for older calls
function techFlags(j) {
  // Flags copied onto the technician's TimeChex view of this sales order.
  return { partsNeedOrdering: partsNeedOrdering(j) };
}
function hasLine(j) {
  return (j.labor || []).length > 0 || (j.services || []).length > 0 || (j.parts || []).length > 0;
}
function hasLaborOrService(j) {
  return (j.labor || []).some(l => (l.desc || "").toLowerCase() !== "order parts") || (j.services || []).length > 0;
}

function depositLaborHours() {
  if (typeof companyData === "function") {
    const n = parseFloat(companyData().depositLaborHours);
    if (!isNaN(n) && n >= 0) return n;
  }
  return 1;
}
function requiredDeposit(j) {
  if (j.depositOverride && j.depositOverride.requiredAmount != null && j.depositOverride.requiredAmount !== "") {
    return Math.max(0, parseFloat(j.depositOverride.requiredAmount) || 0);
  }
  const p = partsTotal(j);
  if ((j.parts || []).length > 0 && p > 0) return p;
  return shopRates().tech * depositLaborHours();
}
function requiredDepositExplained(j) {
  if (j.depositOverride && j.depositOverride.requiredAmount != null && j.depositOverride.requiredAmount !== "") {
    return "Override: " + money(requiredDeposit(j)) + (j.depositOverride.reason ? " — " + j.depositOverride.reason : "");
  }
  const p = partsTotal(j);
  const hrs = depositLaborHours();
  const hrsLabel = hrs === 1 ? "1 hour" : (hrs + " hours");
  if ((j.parts || []).length > 0 && p > 0) return "Equal to the parts total (" + money(p) + ")";
  if ((j.parts || []).length > 0 && p === 0) return "Parts are listed but still have no price, so the default is " + hrsLabel + " of labor at the tech rate (" + money(shopRates().tech * hrs) + ")";
  return "No parts on this quote, so the default is " + hrsLabel + " of labor at the tech rate (" + money(shopRates().tech * hrs) + ")";
}
function paymentsOf(j, kind) {
  return (j.payments || []).filter(p => !kind || p.kind === kind);
}
function moneyCollected(j) {
  return principalPayments(j).reduce((s, p) => s + (parseFloat(p.amount) || 0), 0);
}
function depositsCollected(j) { return paymentsOf(j, "deposit").reduce((s, p) => s + (parseFloat(p.amount) || 0), 0); }
function amountDue(j) { return Math.round((jobAmount(j) + cardFeesUnpaid(j) - moneyCollected(j)) * 100) / 100; }
function depositSatisfied(j) { return depositsCollected(j) + 1e-9 >= requiredDeposit(j) || !!(j.depositOverride && j.depositOverride.reason); }

function canBecomeQuote(j) {
  const missing = [];
  if (!j.customerId || !j.customerName) missing.push("a customer");
  if (!hasLine(j)) missing.push("at least one part, labor, or service line");
  if (missing.length) return { ok: false, message: "To turn this estimate into a quote, attach " + missing.join(" and ") + "." };
  return { ok: true, message: "" };
}
function scheduleReady(j) {
  return !!(j.assignedTo && j.schedule && j.schedule.start);
}
function canBecomeSalesOrder(j) {
  const missing = [];
  if (!(j.approvals || []).length) missing.push("customer approval (who, when, and how)");
  if (!depositSatisfied(j)) missing.push("a deposit of " + money(requiredDeposit(j)) + " (or a recorded override with a reason)");
  if (hasLaborOrService(j) && !j.assignedTo) missing.push("a technician assignment");
  if (hasLaborOrService(j) && !(j.schedule && j.schedule.start)) missing.push("a scheduled date and time");
  if (missing.length) return { ok: false, message: "To turn this quote into a sales order, add " + missing.join("; ") + "." };
  return { ok: true, message: "" };
}

function subState(j) {
  if (j.mergedInto) return "Merged";
  const stage = docStage(j);
  if (stage === "Estimate") return canBecomeQuote(j).ok ? "Ready to quote" : "Draft";
  if (stage === "Quote") {
    if (!(j.approvals || []).length) return "Waiting approval";
    if (!depositSatisfied(j)) return "Waiting deposit";
    return "Ready for sales order";
  }
  if (stage === "Sales Order") {
    if (j.jobComplete || (j.timesheets || []).some(t => t.jobComplete)) return "Ready for invoicing";
    if (hasLaborOrService(j) && !scheduleReady(j)) return "Needs scheduling";
    return "In progress";
  }
  if (stage === "Invoice") {
    const due = amountDue(j);
    if (due <= 0.005) return "Paid";
    if (moneyCollected(j) > 0) return "Partially paid";
    return "Awaiting payment";
  }
  if (stage === "Archive") return j.mergedInto ? "Merged" : "Paid and archived";
  return "";
}

function customerBalance(custId) {
  let bal = 0;
  jobs.filter(j => j.customerId === custId && !j.mergedInto).forEach(j => {
    const stage = docStage(j);
    if (stage === "Invoice" || stage === "Archive") bal += moneyCollected(j) - jobAmount(j);
    else bal += moneyCollected(j);
  });
  return Math.round(bal * 100) / 100;
}
function formatBalance(n) {
  if (Math.abs(n) < 0.005) return { text: money(0), cls: "balance-zero", hint: "Settled" };
  if (n < 0) return { text: "−" + money(-n), cls: "balance-owed", hint: "Amount owed" };
  return { text: money(n), cls: "balance-credit", hint: "Credit on file" };
}

function addHistory(j, event, detail, by) {
  if (!j.history) j.history = [];
  j.history.push({ at: nowISO(), event: event, detail: detail || "", by: by || "Shop" });
}

function ensureDocShape(j) {
  if (!j) return j;
  j.labor = j.labor || [];
  j.services = j.services || [];
  j.parts = j.parts || [];
  j.approvals = j.approvals || [];
  j.payments = j.payments || [];
  j.timesheets = j.timesheets || [];
  j.history = j.history || [];
  j.mergedFrom = j.mergedFrom || [];
  j.workGroups = j.workGroups || [];
  j.numberAliases = j.numberAliases || [];
  if (!j.schedule) j.schedule = { start: "", end: "", note: "" };
  if (!j.stage) j.stage = migrateLegacyStage(j);
  if (j.jobComplete == null) j.jobComplete = (j.timesheets || []).some(t => t.jobComplete);
  ensureNumberAliases(j);
  return j;
}

function migrateLegacyStage(j) {
  const s = j.status || "";
  if (STAGES.includes(s)) return s;
  if (s.includes("Archived") || s.includes("Archive")) return "Archive";
  if (s.includes("Waiting Payment") || s.includes("Picked Up") || s.includes("Invoice")) return "Invoice";
  if (s.includes("Needs Invoiced")) return "Sales Order";
  if (s.includes("Needs Approval") || s.includes("Estimate")) return "Estimate";
  if (s.includes("Quote") && !s.includes("Sales")) return "Quote";
  if (s.includes("Needs Parts") || s.includes("Needs Scheduled") || s.includes("Active") || s.includes("Service Order") || s.includes("Sales Order")) return "Sales Order";
  return "Estimate";
}

function migrateLegacyExtras(j) {
  const s = j.status || "";
  if (s.includes("Needs Invoiced") && !j.jobComplete) {
    j.jobComplete = true;
    if (!(j.timesheets || []).some(t => t.jobComplete)) {
      j.timesheets.push({
        id: "ts-mig-" + j.id, date: j.received || todayISO(), tech: j.assignedTo || "Dora",
        hours: jobLaborHours(j) || 1, notes: "Migrated: job was marked needs invoiced",
        needParts: false, extraLabor: false, jobComplete: true, source: "migration"
      });
    }
  }
  if (s.startsWith("Active")) {
    const m = s.match(/Active\s*[-–]\s*(.+)/);
    if (m && !j.assignedTo) j.assignedTo = m[1].replace(/\s+\d.*/, "").trim() || m[1].trim();
    if (!j.schedule || !j.schedule.start) j.schedule = { start: (j.received || todayISO()) + "T09:00", end: "", note: s };
  }
  if (s.includes("Needs Parts")) {
    (j.parts || []).forEach(p => {
      if (!p.orderStatus) p.orderStatus = "needs-ordering";
    });
    // Parts flag only — do not reassign the sales order to AOM Shop.
  }
  if ((s.includes("Waiting Payment") || s.includes("Picked Up") || s.includes("Archived")) && !j.invoicedAt) {
    j.invoicedAt = j.received || nowISO();
    j.invoiceNumber = j.invoiceNumber || (shopInvoicePrefix() + "-" + docNum(j));
  }
  if (s.includes("Archived") && !j.archivedAt) j.archivedAt = j.received || nowISO();
  if (!j.history.length) addHistory(j, "Migrated from earlier CRM", "Previous status: " + (s || "none"));
}

function migrateAllDocs() {
  let dirty = false;
  const docsRaw = localStorage.getItem("aom_docs");
  if (docsRaw) {
    try {
      const docs = JSON.parse(docsRaw);
      if (Array.isArray(docs) && docs.length && docs.some(d => d.stage) && docs.length >= jobs.length) {
        jobs = docs;
        dirty = true;
      }
    } catch (e) { /* keep aom_jobs */ }
  }
  jobs.forEach(j => {
    const hadStage = !!j.stage;
    ensureDocShape(j);
    if (!hadStage) { migrateLegacyExtras(j); dirty = true; }
  });
  if (dirty) save();
}

const _save = save;
save = function() {
  jobs.forEach(j => { if (j) ensureDocShape(j); });
  _save();
  try { localStorage.setItem("aom_docs", JSON.stringify(jobs)); } catch (e) { /* ignore */ }
};

const _resetSeed = resetSeed;
resetSeed = function(force) {
  if (!force && !confirm("Clear everything and reload example estimates, quotes, sales orders, customers, boats, and motors?")) return;
  try {
    localStorage.removeItem("aom_jobs");
    localStorage.removeItem("aom_docs");
    localStorage.removeItem("aom_customers");
    localStorage.removeItem("aom_boats");
    localStorage.removeItem("aom_motors");
    localStorage.removeItem("aom_parts");
  } catch (e) { /* ignore */ }
  jobs = []; customers = []; boats = []; motors = []; parts = [];
  seedExamples();
  migrateAllDocs();
  enrichSeedIfNeeded(true);
  normalizeTechs();
  save();
  show("home");
};

function enrichSeedIfNeeded(force) {
  const byId = id => jobs.find(j => j.id === id);
  const rivera = byId("j-rivera");
  const hale = byId("j-hale");
  const carter = byId("j-carter");
  const brooks = byId("j-brooks");
  const ellis = byId("j-ellis");
  const quinn = byId("j-quinn");
  if (!rivera) return;
  if (!force && rivera.stage === "Estimate" && rivera.history && rivera.history.length && byId("j-prior")) return;

  if (rivera) {
    rivera.stage = "Estimate";
    (rivera.labor || []).forEach(l => {
      if ((l.desc || "") === "Winterize Labor" && (l.hoursMax == null || l.hoursMax === "")) l.hoursMax = 4;
    });
    rivera.history = [{ at: "2026-10-12T12:00:00Z", event: "Estimate created", detail: "Winterize and electronics work started as an estimate.", by: "Shop" }];
  }
  if (hale) {
    hale.stage = "Quote";
    (hale.labor || []).forEach(l => {
      if ((l.desc || "").toLowerCase() === "water pump" && (l.hoursMax == null || l.hoursMax === "")) l.hoursMax = 4;
    });
    hale.parts.forEach((p, i) => { if (i < 3) p.orderStatus = "needs-ordering"; });
    hale.history = [
      { at: "2026-10-22T12:00:00Z", event: "Estimate created", detail: "Repair and winterize estimate opened.", by: "Shop" },
      { at: "2026-10-23T14:00:00Z", event: "Promoted to Quote", detail: "Customer and lines attached.", by: "Shop" }
    ];
  }
  if (carter) {
    carter.stage = "Sales Order";
    carter.approvals = [{ who: "Sam Carter", when: "2026-11-15T15:30:00Z", how: "Phone", note: "Approved the oil change." }];
    carter.payments = [{ id: "pay-carter-dep", date: "2026-11-15", amount: 125, method: "Cash", note: "Deposit equal to 1 hour of labor (no parts on the quote).", kind: "deposit" }];
    carter.history = [
      { at: "2026-11-14T10:00:00Z", event: "Estimate created", detail: "Oil change.", by: "Shop" },
      { at: "2026-11-14T16:00:00Z", event: "Promoted to Quote", detail: "", by: "Shop" },
      { at: "2026-11-15T15:30:00Z", event: "Customer approval", detail: "Sam Carter, by phone.", by: "Shop" },
      { at: "2026-11-15T15:40:00Z", event: "Deposit collected", detail: "$125.00 cash.", by: "Shop" },
      { at: "2026-11-15T15:45:00Z", event: "Promoted to Sales Order", detail: "Waiting to be scheduled.", by: "Shop" }
    ];
  }
  if (brooks) {
    brooks.stage = "Sales Order";
    brooks.assignedTo = "Jeremy";
    if (!(brooks.parts || []).some(p => (p.desc || "").includes("seal kit"))) {
      brooks.parts = brooks.parts || [];
      brooks.parts.push({ qty: 1, desc: "Lower unit seal kit", price: 0, orderStatus: "needs-ordering" });
    }
    brooks.schedule = { start: "2026-11-18T09:00", end: "2026-11-18T13:00", note: "Lower unit diagnosis" };
    brooks.approvals = [{ who: "Taylor Brooks", when: "2026-11-11T18:00:00Z", how: "In person", note: "Approved lower unit work." }];
    brooks.payments = [{ id: "pay-brooks-dep", date: "2026-11-11", amount: 125, method: "Card", note: "Deposit: 1 hour of labor (no parts listed yet).", kind: "deposit" }];
    brooks.timesheets = [
      { id: "ts-brooks-1", date: "2026-11-18", tech: "Jeremy", hours: 2, notes: "Diagnosed lower unit leak.", needParts: false, extraLabor: false, jobComplete: false, source: "mock" },
      { id: "ts-brooks-2", date: "2026-11-19", tech: "Jeremy", hours: 1.5, notes: "Started repair. May need a seal kit — flagged extra labor if it is a deeper tear-down.", needParts: true, extraLabor: true, jobComplete: false, source: "mock" }
    ];
    brooks.history = [
      { at: "2026-11-10T09:00:00Z", event: "Estimate created", detail: "Lower unit diagnosis and repair.", by: "Shop" },
      { at: "2026-11-10T15:00:00Z", event: "Promoted to Quote", detail: "", by: "Shop" },
      { at: "2026-11-11T18:00:00Z", event: "Customer approval", detail: "Taylor Brooks, in person.", by: "Shop" },
      { at: "2026-11-11T18:10:00Z", event: "Deposit collected", detail: "$125.00 card.", by: "Shop" },
      { at: "2026-11-11T18:15:00Z", event: "Promoted to Sales Order", detail: "Assigned to Jeremy and scheduled.", by: "Shop" },
      { at: "2026-11-18T17:00:00Z", event: "Timesheet added", detail: "Jeremy, 2 hours.", by: "TimeChex (mock)" },
      { at: "2026-11-19T17:00:00Z", event: "Timesheet added", detail: "Jeremy, 1.5 hours. Flagged needed parts and extra labor.", by: "TimeChex (mock)" },
      { at: "2026-11-19T17:05:00Z", event: "Parts need ordering", detail: "Lower unit seal kit flagged. The flag also shows on Jeremy's copy of this sales order. Work can continue while the part is on order.", by: "Shop" }
    ];
  }
  if (ellis) {
    ellis.stage = "Sales Order";
    ellis.assignedTo = "Dora";
    ellis.schedule = { start: "2026-11-20T08:00", end: "2026-11-20T12:00", note: "Annual service" };
    ellis.jobComplete = true;
    ellis.approvals = [{ who: "Morgan Ellis", when: "2026-11-06T12:00:00Z", how: "Email", note: "Approved annual service." }];
    ellis.payments = [{ id: "pay-ellis-dep", date: "2026-11-06", amount: 125, method: "Check", note: "Deposit: 1 hour of labor (no parts listed).", kind: "deposit" }];
    ellis.timesheets = [{
      id: "ts-ellis-1", date: "2026-11-20", tech: "Dora", hours: 4, notes: "Annual service finished.",
      needParts: false, extraLabor: false, jobComplete: true, source: "mock"
    }];
    ellis.history = [
      { at: "2026-11-05T14:00:00Z", event: "Estimate created", detail: "Annual service.", by: "Shop" },
      { at: "2026-11-05T16:00:00Z", event: "Promoted to Quote", detail: "", by: "Shop" },
      { at: "2026-11-06T12:00:00Z", event: "Customer approval", detail: "Morgan Ellis, by email.", by: "Shop" },
      { at: "2026-11-06T12:10:00Z", event: "Deposit collected", detail: "$125.00 check.", by: "Shop" },
      { at: "2026-11-06T12:15:00Z", event: "Promoted to Sales Order", detail: "Assigned to Dora and scheduled.", by: "Shop" },
      { at: "2026-11-20T16:00:00Z", event: "Timesheet added", detail: "Dora, 4 hours. Job Complete.", by: "TimeChex (mock)" },
      { at: "2026-11-20T16:01:00Z", event: "Ready for invoicing", detail: "Job Complete on the timesheet.", by: "TimeChex (mock)" }
    ];
  }
  if (quinn) {
    quinn.stage = "Invoice";
    quinn.assignedTo = "Jeremy";
    quinn.schedule = { start: "2026-11-02T09:00", end: "2026-11-02T15:00", note: "Full service and sea trial" };
    quinn.jobComplete = true;
    quinn.invoicedAt = "2026-11-08T15:00:00Z";
    quinn.invoiceNumber = "INV-10006";
    quinn.approvals = [{ who: "Riley Quinn", when: "2026-10-29T13:00:00Z", how: "Phone", note: "Approved full service." }];
    quinn.payments = [
      { id: "pay-quinn-dep", date: "2026-10-29", amount: 125, method: "Card", note: "Deposit: 1 hour of labor (no parts listed).", kind: "deposit" },
      { id: "pay-quinn-1", date: "2026-11-20", amount: 200, method: "Check", note: "Partial payment.", kind: "payment" }
    ];
    quinn.timesheets = [{
      id: "ts-quinn-1", date: "2026-11-02", tech: "Jeremy", hours: 5, notes: "Full service and sea trial complete.",
      needParts: false, extraLabor: false, jobComplete: true, source: "mock"
    }];
    quinn.history = [
      { at: "2026-10-28T11:00:00Z", event: "Estimate created", detail: "Full service and sea trial.", by: "Shop" },
      { at: "2026-10-28T16:00:00Z", event: "Promoted to Quote", detail: "", by: "Shop" },
      { at: "2026-10-29T13:00:00Z", event: "Customer approval", detail: "Riley Quinn, by phone.", by: "Shop" },
      { at: "2026-10-29T13:10:00Z", event: "Deposit collected", detail: "$125.00 card.", by: "Shop" },
      { at: "2026-10-29T13:15:00Z", event: "Promoted to Sales Order", detail: "Assigned to Jeremy and scheduled.", by: "Shop" },
      { at: "2026-11-02T17:00:00Z", event: "Timesheet added", detail: "Jeremy, 5 hours. Job Complete.", by: "TimeChex (mock)" },
      { at: "2026-11-08T15:00:00Z", event: "Invoice created", detail: "Invoice INV-10006. Amount due after deposit: $500.00.", by: "Shop" },
      { at: "2026-11-20T12:00:00Z", event: "Payment recorded", detail: "$200.00 check. Remaining balance $300.00.", by: "Shop" }
    ];
  }
  if (!byId("j-prior")) {
    jobs.push({
      id: "j-prior", punchId: "pretzelpenguin0902", jobNumber: "J-10007",
      customerId: "c-carter", customerName: "Sam Carter", customerNumber: "C-10003",
      boat: "Pathfinder 2300", motor: "Yamaha 300", year: "", sn: "", family: "",
      received: "2026-09-02", stage: "Archive", workGroups: ["Oil Change"],
      labor: [{ hours: 1, desc: "Oil change", rate: 125, source: "desk" }],
      services: [], parts: [], assignedTo: "Bill",
      schedule: { start: "2026-09-04T09:00", end: "2026-09-04T10:30", note: "" },
      approvals: [{ who: "Sam Carter", when: "2026-09-02T14:00:00Z", how: "Text", note: "Approved." }],
      payments: [{ id: "pay-prior-dep", date: "2026-09-02", amount: 125, method: "Cash", note: "Deposit equaled the full total.", kind: "deposit" }],
      timesheets: [{ id: "ts-prior-1", date: "2026-09-04", tech: "Bill", hours: 1, notes: "Oil change done.", needParts: false, extraLabor: false, jobComplete: true, source: "mock" }],
      mergedFrom: [], jobComplete: true,
      invoicedAt: "2026-09-04T16:00:00Z", invoiceNumber: "INV-10007", archivedAt: "2026-09-04T16:05:00Z",
      created: "2026-09-02T12:00:00Z",
      history: [
        { at: "2026-09-02T12:00:00Z", event: "Estimate created", detail: "Oil change.", by: "Shop" },
        { at: "2026-09-02T13:00:00Z", event: "Promoted to Quote", detail: "", by: "Shop" },
        { at: "2026-09-02T14:00:00Z", event: "Customer approval", detail: "Sam Carter, by text.", by: "Shop" },
        { at: "2026-09-02T14:05:00Z", event: "Deposit collected", detail: "$125.00 cash. Covered the full amount.", by: "Shop" },
        { at: "2026-09-02T14:10:00Z", event: "Promoted to Sales Order", detail: "", by: "Shop" },
        { at: "2026-09-04T16:00:00Z", event: "Invoice created", detail: "INV-10007. Deposit covered the total; balance $0.00.", by: "Shop" },
        { at: "2026-09-04T16:05:00Z", event: "Archived", detail: "Paid in full and filed.", by: "Shop" }
      ]
    });
  }
  if (!byId("j-parts")) {
    jobs.push({
      id: "j-parts", punchId: "bagelfox1108", jobNumber: "J-10008",
      customerId: "c-hale", customerName: "Jordan Hale", customerNumber: "C-10002",
      boat: "Searay", motor: "Mercruiser 4.3L", year: "July 2008", sn: "1A330575", family: "8M9XM04.32VC",
      received: "2026-11-08", stage: "Sales Order", workGroups: ["Repair"],
      labor: [],
      services: [],
      parts: [
        { qty: 2, desc: "Trim Hose 182116", price: 0, orderStatus: "needs-ordering" },
        { qty: 1, desc: "Water pump kit", price: 0, orderStatus: "needs-ordering" }
      ],
      assignedTo: "AOM Shop",
      schedule: { start: "", end: "", note: "" },
      approvals: [{ who: "Jordan Hale", when: "2026-11-08T11:00:00Z", how: "Phone", note: "Approved ordering the trim hoses and water pump kit." }],
      payments: [],
      depositOverride: { reason: "Parts still need prices; customer asked us to order and will deposit when prices are confirmed.", who: "Shop", when: "2026-11-08T11:05:00Z", requiredAmount: 0 },
      timesheets: [], mergedFrom: [], jobComplete: false, created: "2026-11-08T10:00:00Z",
      history: [
        { at: "2026-11-08T10:00:00Z", event: "Estimate created", detail: "Parts to order for the Searay.", by: "Shop" },
        { at: "2026-11-08T10:30:00Z", event: "Promoted to Quote", detail: "", by: "Shop" },
        { at: "2026-11-08T11:00:00Z", event: "Customer approval", detail: "Jordan Hale, by phone.", by: "Shop" },
        { at: "2026-11-08T11:05:00Z", event: "Deposit override", detail: "Required deposit set to $0.00. Parts still need prices; customer will deposit when prices are confirmed.", by: "Shop" },
        { at: "2026-11-08T11:10:00Z", event: "Promoted to Sales Order", detail: "No technician assigned, so this sales order sits with AOM Shop. Parts need ordering is flagged on the shop record (and would show on a technician copy if one is assigned).", by: "Shop" }
      ]
    });
  }
  jobs.forEach(ensureDocShape);
}

function flash(msg, kind) {
  const el = document.getElementById("flash-msg");
  if (el) {
    el.className = "flash-msg " + (kind || "warn");
    el.textContent = msg;
    el.hidden = false;
    el.scrollIntoView({ block: "nearest" });
    return;
  }
  alert(msg);
}

function promoteToQuote(id) {
  const j = jobs.find(x => x.id === id);
  if (!j) return;
  const check = canBecomeQuote(j);
  if (!check.ok) { flash(check.message, "warn"); return; }
  j.stage = "Quote";
  addHistory(j, "Promoted to Quote", "Customer and at least one line attached.");
  save();
  show("job", id);
}

function submitApproval(e, id) {
  e.preventDefault();
  const j = jobs.find(x => x.id === id);
  if (!j) return;
  const f = new FormData(e.target);
  const who = (f.get("who") || "").trim();
  const when = f.get("when") || nowISO();
  const how = f.get("how") || "Other";
  const note = (f.get("note") || "").trim();
  if (!who) { flash("Record who approved this quote.", "warn"); return; }
  j.approvals.push({ who, when, how, note });
  addHistory(j, "Customer approval", who + ", " + how.toLowerCase() + (note ? ". " + note : "."));
  save();
  show("job", id);
}

function submitDeposit(e, id) {
  e.preventDefault();
  const j = jobs.find(x => x.id === id);
  if (!j) return;
  const f = new FormData(e.target);
  const amount = parseFloat(f.get("amount"));
  if (!amount || amount <= 0) { flash("Enter the deposit amount received.", "warn"); return; }
  const rec = { id: uid(), date: f.get("date") || todayISO(), amount, method: f.get("method") || "Other", note: (f.get("note") || "").trim(), kind: "deposit" };
  j.payments.push(rec);
  const fee = applyCardFeeToPayment(j, rec);
  addHistory(j, "Deposit collected", money(amount) + " " + rec.method.toLowerCase() + (rec.note ? ". " + rec.note : ".") + (fee ? " Card fee " + money(fee.amount) + " recorded." : ""));
  save();
  show("job", id);
}

function submitOverride(e, id) {
  e.preventDefault();
  const j = jobs.find(x => x.id === id);
  if (!j) return;
  const f = new FormData(e.target);
  const reason = (f.get("reason") || "").trim();
  if (!reason) { flash("Record a reason for overriding the deposit requirement.", "warn"); return; }
  const requiredAmount = f.get("requiredAmount") === "" ? 0 : parseFloat(f.get("requiredAmount"));
  j.depositOverride = { reason, who: (f.get("who") || "Shop").trim() || "Shop", when: nowISO(), requiredAmount: isNaN(requiredAmount) ? 0 : requiredAmount };
  addHistory(j, "Deposit override", "Required deposit set to " + money(j.depositOverride.requiredAmount) + ". " + reason);
  save();
  show("job", id);
}

function submitSchedule(e, id) {
  e.preventDefault();
  const j = jobs.find(x => x.id === id);
  if (!j) return;
  const f = new FormData(e.target);
  j.assignedTo = (f.get("assignedTo") || "").trim();
  j.schedule = { start: f.get("start") || "", end: f.get("end") || "", note: (f.get("note") || "").trim() };
  addHistory(j, "Schedule updated", (j.assignedTo || "Unassigned") + (j.schedule.start ? ", " + fmtWhen(j.schedule.start) : "") + (j.schedule.note ? ". " + j.schedule.note : ""));
  save();
  show("job", id);
}

function promoteToSalesOrder(id) {
  const j = jobs.find(x => x.id === id);
  if (!j) return;
  const check = canBecomeSalesOrder(j);
  if (!check.ok) { flash(check.message, "warn"); return; }
  if (!j.assignedTo) j.assignedTo = "AOM Shop";
  let detail = "Assigned to " + j.assignedTo + ".";
  if (j.assignedTo !== "AOM Shop") {
    detail += " A full copy of this sales order is also available in TimeChex to " + j.assignedTo + ".";
  } else {
    detail += " AOM Shop is the assignee only because no technician was assigned.";
  }
  if (partsNeedOrdering(j)) {
    detail += " Parts need ordering is flagged on the CRM record and on the technician's copy. Work can start without every part in hand.";
  }
  addHistory(j, "Promoted to Sales Order", detail);
  j.stage = "Sales Order";
  save();
  show("job", id);
}

function setPartOrderStatus(id, index, status) {
  const j = jobs.find(x => x.id === id);
  if (!j || !j.parts[index]) return;
  const prev = partOrderStatus(j.parts[index]);
  j.parts[index].orderStatus = status || "none";
  j.parts[index].needsOrder = status === "needs-ordering";
  const label = { "needs-ordering": "needs ordering", "ordered": "ordered", "received": "received", "none": "no order needed" }[status] || status;
  addHistory(j, "Parts flag updated", (j.parts[index].desc || "Part") + " set to " + label + " (was " + (prev === "none" ? "no flag" : prev.replace("-", " ")) + "). This flag is visible on the CRM and on the technician's copy.");
  save();
  show("job", id);
}
function toggleNeedsOrder(id, index, checked) {
  setPartOrderStatus(id, index, checked ? "needs-ordering" : "none");
}

function submitTimesheet(e, id) {
  e.preventDefault();
  const j = jobs.find(x => x.id === id);
  if (!j) return;
  const f = new FormData(e.target);
  const hours = parseFloat(f.get("hours"));
  const tech = (f.get("tech") || "").trim();
  if (!tech || !hours) { flash("Enter the technician and hours from the timesheet.", "warn"); return; }
  const entry = {
    id: uid(), date: f.get("date") || todayISO(), tech, hours,
    notes: (f.get("notes") || "").trim(),
    needParts: !!f.get("needParts"), extraLabor: !!f.get("extraLabor"),
    jobComplete: !!f.get("jobComplete"), source: "manual"
  };
  j.timesheets.push(entry);
  const flags = [];
  if (entry.needParts) flags.push("needs parts");
  if (entry.extraLabor) flags.push("extra labor");
  if (entry.jobComplete) flags.push("Job Complete");
  addHistory(j, "Timesheet added", tech + ", " + hours + " hour" + (hours === 1 ? "" : "s") + (flags.length ? ". " + flags.join(", ") + "." : "."), "TimeChex (manual)");
  if (entry.jobComplete) {
    j.jobComplete = true;
    addHistory(j, "Ready for invoicing", "Job Complete on the timesheet.", "TimeChex (manual)");
  }
  save();
  show("job", id);
}

function markJobComplete(id) {
  const j = jobs.find(x => x.id === id);
  if (!j) return;
  j.jobComplete = true;
  if (!(j.timesheets || []).some(t => t.jobComplete)) {
    j.timesheets.push({
      id: uid(), date: todayISO(), tech: j.assignedTo || "Shop", hours: 0,
      notes: "Marked job complete from the CRM (stand-in until TimeChex posts this flag).",
      needParts: false, extraLabor: false, jobComplete: true, source: "manual"
    });
  }
  addHistory(j, "Ready for invoicing", "Marked job complete (from timesheet).", "Shop");
  save();
  show("job", id);
}

function startInvoiceReview(id) {
  const j = jobs.find(x => x.id === id);
  if (!j) return;
  if (docStage(j) !== "Sales Order" || subState(j) !== "Ready for invoicing") {
    flash("A sales order is ready for invoicing after a timesheet is marked Job Complete.", "warn");
    return;
  }
  show("review", id);
}

function applyLaborBilling(j, billedMap) {
  const recorded = timesheetHours(j);
  const bits = [];
  (j.labor || []).forEach((l, i) => {
    if (isOrderPartsLine(l)) {
      l.billedHours = 0;
      return;
    }
    let hrs;
    if (billedMap && billedMap[i] != null && billedMap[i] !== "") hrs = parseFloat(billedMap[i]);
    else if (billedMap && billedMap[String(i)] != null && billedMap[String(i)] !== "") hrs = parseFloat(billedMap[String(i)]);
    else hrs = quotedHours(l);
    if (isNaN(hrs) || hrs < 0) hrs = quotedHours(l);
    l.billedHours = hrs;
    bits.push((l.desc || "Labor") + ": quoted " + quotedHours(l) + " hrs, recorded " + (/* per-line recorded shown in review */ "") + billedHoursOf(l) + " hrs billed");
  });
  // Fix the recorded mention in the summary rather than per-line when multiple lines share a timesheet pool
  const clean = (j.labor || []).filter(l => !isOrderPartsLine(l)).map(l =>
    (l.desc || "Labor") + " — quoted " + quotedHours(l) + " hrs, billed " + billedHoursOf(l) + " hrs"
  );
  addHistory(j, "Labor billing decided",
    (clean.join("; ") || "No labor lines.") + ". Timesheet recorded " + recorded + " hrs total. The invoice uses billed hours, not quoted or timesheet hours automatically.");
}

function createInvoiceFromReview(id, billedMap) {
  if (id && id.preventDefault) return; // form should call createInvoiceFromReviewFromForm
  const j = jobs.find(x => x.id === id);
  if (!j) return;
  applyLaborBilling(j, billedMap || null);
  j.stage = "Invoice";
  j.invoicedAt = nowISO();
  j.invoiceNumber = j.invoiceNumber || (shopInvoicePrefix() + "-" + docNum(j));
  const due = amountDue(j);
  addHistory(j, "Invoice created", j.invoiceNumber + ". Amount due after deposits and payments: " + money(Math.max(0, due)) + " (based on billed labor).");
  save();
  show("invoice-doc", id);
}

function createInvoiceFromReviewFromForm(e, id) {
  e.preventDefault();
  const map = {};
  e.target.querySelectorAll("[name=billedHours]").forEach(inp => { map[inp.getAttribute("data-i")] = inp.value; });
  createInvoiceFromReview(id, map);
}

function updateBillingPreview(id) {
  const j = jobs.find(x => x.id === id);
  if (!j) return;
  let labor = 0;
  (j.labor || []).forEach((l, i) => {
    const input = document.querySelector('[name=billedHours][data-i="' + i + '"]');
    const hrs = input ? (parseFloat(input.value) || 0) : billedHoursOf(l);
    labor += hrs * laborRate(l);
  });
  const subtotal = labor + serviceTotalOf(j) + partsTotal(j);
  const addons = (typeof companyDocumentAddons === "function") ? companyDocumentAddons(j, subtotal) : { total: 0 };
  const total = Math.round((subtotal + (addons.total || 0)) * 100) / 100;
  const due = Math.round((total - moneyCollected(j)) * 100) / 100;
  const el = document.getElementById("billing-preview-total");
  if (el) el.innerHTML = "<strong>Invoice total " + money(total) + "</strong> · Deposits and payments " + money(moneyCollected(j)) + " · Amount that will be owed " + money(Math.max(0, due));
  let billedHrs = 0;
  (j.labor || []).forEach((l, i) => {
    const input = document.querySelector('[name=billedHours][data-i="' + i + '"]');
    const hrs = input ? (parseFloat(input.value) || 0) : billedHoursOf(l);
    billedHrs += isOrderPartsLine(l) ? 0 : hrs;
    const amt = document.getElementById("bill-amt-" + i);
    if (amt) amt.textContent = money(hrs * laborRate(l));
  });
  const billEl = document.getElementById("billing-preview-hours");
  if (billEl) billEl.textContent = billedHrs;
}


function submitPayment(e, id) {
  e.preventDefault();
  const j = jobs.find(x => x.id === id);
  if (!j) return;
  const f = new FormData(e.target);
  const amount = parseFloat(f.get("amount"));
  if (!amount || amount <= 0) { flash("Enter the payment amount received.", "warn"); return; }
  const rec = { id: uid(), date: f.get("date") || todayISO(), amount, method: f.get("method") || "Other", note: (f.get("note") || "").trim(), kind: f.get("kind") || "payment" };
  j.payments.push(rec);
  const fee = rec.kind === "credit" ? null : applyCardFeeToPayment(j, rec);
  const due = amountDue(j);
  addHistory(j, rec.kind === "credit" ? "Credit recorded" : "Payment recorded",
    money(amount) + " " + rec.method.toLowerCase() + (rec.note ? ". " + rec.note : "") + (fee ? " Card fee " + money(fee.amount) + " recorded." : "") + ". Remaining balance " + money(Math.max(0, due)) + (due < -0.005 ? " (credit " + money(-due) + ")" : "."));
  if (due <= 0.005 && docStage(j) === "Invoice") {
    addHistory(j, "Invoice paid", due < -0.005 ? "Paid with a credit of " + money(-due) + " remaining." : "Paid in full.");
    j.stage = "Archive";
    j.archivedAt = nowISO();
    addHistory(j, "Archived", "Paid in full and filed.");
    save();
    show("archive-doc", id);
    return;
  }
  save();
  show("job", id);
}

function mergeInto(sourceId, targetId) {
  if (sourceId === targetId) { flash("Choose a different sales order to merge into.", "warn"); return; }
  const src = jobs.find(x => x.id === sourceId);
  const tgt = jobs.find(x => x.id === targetId);
  if (!src || !tgt) return;
  if (docStage(tgt) !== "Sales Order") { flash("You can only merge into an open sales order.", "warn"); return; }
  const srcStage = docStage(src);
  if (!(srcStage === "Quote" || srcStage === "Sales Order")) {
    flash("Only a quote or sales order can be merged into another sales order.", "warn");
    return;
  }
  if (srcStage === "Quote") {
    const check = canBecomeSalesOrder(src);
    if (!check.ok) {
      flash("This quote still needs its own approval and deposit before it can be merged. " + check.message, "warn");
      return;
    }
  }
  tgt.labor = tgt.labor.concat(src.labor || []);
  tgt.services = tgt.services.concat(src.services || []);
  tgt.parts = tgt.parts.concat(src.parts || []);
  tgt.approvals = tgt.approvals.concat(src.approvals || []);
  tgt.payments = tgt.payments.concat(src.payments || []);
  tgt.timesheets = tgt.timesheets.concat(src.timesheets || []);
  tgt.workGroups = [...new Set([...(tgt.workGroups || []), ...(src.workGroups || [])])];
  (src.history || []).forEach(h => tgt.history.push(Object.assign({}, h, { detail: (h.detail || "") + " (from " + displayJobNumber(src) + ")" })));
  tgt.mergedFrom.push({ id: src.id, jobNumber: src.jobNumber, at: nowISO(), summary: displayJobNumber(src) + " — " + money(jobAmount(src)) });
  if (src.jobComplete) tgt.jobComplete = true;
  addHistory(tgt, "Merged in " + displayJobNumber(src), "Lines, deposits, approvals, timesheets, and history were added to this sales order.");
  src.mergedInto = tgt.id;
  src.stage = "Archive";
  src.archivedAt = nowISO();
  addHistory(src, "Merged into " + displayJobNumber(tgt), "This record was combined into the other sales order. History is kept here and copied there.");
  save();
  show("job", tgt.id);
}

function updateStatus(jid, status) {
  flash("Stages move through the pipeline (Estimate → Quote → Sales Order → Invoice → Archive). Use the buttons on this page rather than jumping the stage by hand.", "warn");
  show("job", jid);
}

const _addLine = addLine;
addLine = function(jid, type) {
  const j = jobs.find(x => x.id === jid);
  if (!j || docStage(j) === "Archive" || docStage(j) === "Invoice") {
    flash("Lines on an invoice or archive are locked. Add work on the sales order before invoicing, or merge a new quote into an open sales order.", "warn");
    return;
  }
  j[type].push(type === "labor" ? {hours:1, desc:"", rate: shopRates().tech, source:"desk"} : type === "services" ? {qty:1, amount:0, desc:""} : {qty:1, desc:"", price:0});
  addHistory(j, "Line added", "Added a " + (type === "services" ? "service" : type === "labor" ? "labor" : "parts") + " line.");
  save();
  show("job", jid);
};
const _updateLine = updateLine;
updateLine = function(jid, type, i, field, val) {
  const j = jobs.find(x => x.id === jid);
  if (!j || docStage(j) === "Archive" || docStage(j) === "Invoice") return;
  _updateLine(jid, type, i, field, val);
};
const _removeLine = removeLine;
removeLine = function(jid, type, i) {
  const j = jobs.find(x => x.id === jid);
  if (!j || docStage(j) === "Archive" || docStage(j) === "Invoice") {
    flash("Lines on an invoice or archive are locked.", "warn");
    return;
  }
  const desc = j[type] && j[type][i] ? (j[type][i].desc || "") : "";
  _removeLine(jid, type, i);
  addHistory(j, "Line removed", desc || (type + " line"));
  save();
};

function stageBadge(j) {
  const stage = docStage(j);
  const sub = subState(j);
  const flag = (stage === "Sales Order" || stage === "Quote") && partsNeedOrdering(j)
    ? ` <span class="sub-badge flag">Parts need ordering</span>` : "";
  return `<span class="stage-badge stage-${stage.replace(/\s+/g, "-").toLowerCase()}">${esc(stage)}</span> <span class="sub-badge">${esc(sub)}</span>${flag}`;
}

function renderHome() {
  const open = jobs.filter(j => docStage(j) !== "Archive" && !j.mergedInto);
  const archived = jobs.filter(j => docStage(j) === "Archive");
  const byStage = s => open.filter(j => docStage(j) === s);
  const sum = arr => arr.reduce((s, j) => s + jobAmount(j), 0);
  const openValue = sum(open);
  const invoiceDue = byStage("Invoice").reduce((s, j) => s + Math.max(0, amountDue(j)), 0);
  const unpriced = parts.filter(p => needsPrice(p)).length;
  const zeroLines = open.reduce((n, j) => n + (j.parts || []).filter(p => needsPrice(p)).length, 0);
  const tsHours = jobs.filter(j => !j.mergedInto).reduce((s, j) => s + (j.timesheets || []).reduce((t, e) => t + (parseFloat(e.hours) || 0), 0), 0);
  const quotedHours = open.reduce((s, j) => s + jobLaborHours(j), 0);

  const SUBS = {
    "Estimate": ["Draft", "Ready to quote"],
    "Quote": ["Waiting approval", "Waiting deposit", "Ready for sales order"],
    "Sales Order": ["Needs scheduling", "In progress", "Ready for invoicing", "Parts need ordering"],
    "Invoice": ["Awaiting payment", "Partially paid", "Paid"],
    "Archive": ["Paid and archived", "Merged"]
  };

  const pipeline = STAGES.map(stage => {
    const list = stage === "Archive" ? archived : byStage(stage);
    const value = stage === "Invoice"
      ? list.reduce((s, j) => s + Math.max(0, amountDue(j)), 0)
      : (stage === "Archive" ? sum(list.filter(j => !j.mergedInto)) : sum(list));
    const valueLabel = stage === "Invoice" ? "still owed" : (stage === "Archive" ? "filed total" : "document total");
    const pool = stage === "Archive" ? archived : open.filter(j => docStage(j) === stage);
    const subs = (SUBS[stage] || []).map(name => {
      const n = name === "Parts need ordering"
        ? pool.filter(j => partsNeedOrdering(j)).length
        : pool.filter(j => subState(j) === name).length;
      return `<span class="pipe-sub${n ? "" : " empty"}${name === "Parts need ordering" && n ? " flag" : ""}">${esc(name)} <b>${n}</b></span>`;
    }).join("");
    return `<button type="button" class="pipe-card" data-testid="pipe-${stage}" onclick="openPipeline('${stage}')">
      <span class="pipe-name">${esc(stage)}</span>
      <span class="pipe-count">${list.length}</span>
      <span class="pipe-value">${money(value)}</span>
      <span class="pipe-value-label">${valueLabel}</span>
      <span class="pipe-subs">${subs}</span>
    </button>`;
  }).join("");

  const attention = [];
  open.forEach(j => {
    const sub = subState(j);
    const flags = [];
    if (["Waiting approval", "Waiting deposit", "Needs scheduling", "Ready for invoicing", "Awaiting payment", "Partially paid"].includes(sub)) flags.push(sub);
    if (docStage(j) === "Sales Order" && partsNeedOrdering(j)) flags.push("Parts need ordering");
    if (flags.length) {
      const amt = (sub.includes("paid") || sub.includes("payment")) ? amountDue(j) : jobAmount(j);
      attention.push({ j, sub: flags[0], flags, amt });
    }
  });
  const order = ["Ready for invoicing", "Parts need ordering", "Waiting deposit", "Waiting approval", "Needs scheduling", "Partially paid", "Awaiting payment"];
  attention.sort((a, b) => {
    const ar = Math.min(...a.flags.map(f => { const i = order.indexOf(f); return i < 0 ? 99 : i; }));
    const br = Math.min(...b.flags.map(f => { const i = order.indexOf(f); return i < 0 ? 99 : i; }));
    return ar - br;
  });

  const scheduled = open.filter(j => docStage(j) === "Sales Order" && subState(j) === "In progress");
  const toSchedule = open.filter(j => subState(j) === "Needs scheduling");
  const waitingParts = open.filter(j => docStage(j) === "Sales Order" && partsNeedOrdering(j));

  const attentionHtml = attention.length ? attention.map(({ j, flags, amt }) => `
    <div class="hub-row" onclick="show('job','${j.id}')">
      <div class="hub-row-main">
        <strong>${esc(j.customerName || "No customer yet")}</strong>
        <div class="hub-why">${esc(j.boat || "—")} · ${esc(j.motor || "—")} · ${esc(jobLabel(j))}</div>
      </div>
      <div class="hub-row-side">
        ${flags.map(f => `<span class="sub-badge${f === "Parts need ordering" ? " flag" : ""}">${esc(f)}</span>`).join(" ")}
        <span class="hub-amt">${money(amt)}</span>
      </div>
    </div>`).join("") : `<p class="muted-copy">Nothing is waiting on approval, a deposit, scheduling, parts, invoicing, or payment.</p>`;

  const row = (j, extra) => `
    <div class="hub-row" onclick="show('job','${j.id}')">
      <div class="hub-row-main">
        <strong>${esc(j.customerName || "No customer")}</strong>
        <div class="hub-why">${esc(j.boat || "—")} · ${esc(extra || jobLabel(j))}</div>
      </div>
      <div class="hub-row-side"><span class="hub-amt">${money(jobAmount(j))}</span></div>
    </div>`;

  return `
  <div class="hub">
    <div class="page-head">
      <div>
        <h2>Shop Hub</h2>
        <p class="hub-lead">The whole shop at a glance — every estimate, quote, sales order, and invoice.</p>
      </div>
    </div>
    <div class="hub-kpis">
      <div class="stat-card">
        <div class="stat-value money">${money(openValue)}</div>
        <div class="stat-label">Total value of open work</div>
        <div class="stat-note">${open.length} open record${open.length === 1 ? "" : "s"} (not yet archived)</div>
      </div>
      <div class="stat-card gold">
        <div class="stat-value money">${money(invoiceDue)}</div>
        <div class="stat-label">Amount still owed on invoices</div>
        <div class="stat-note">${byStage("Invoice").length} open invoice${byStage("Invoice").length === 1 ? "" : "s"}</div>
      </div>
      <div class="stat-card blue">
        <div class="stat-value">${quotedHours}</div>
        <div class="stat-label">Labor hours on open work</div>
        <div class="stat-note">Quoted on open records · ${tsHours} hours already entered on timesheets</div>
      </div>
      <div class="stat-card">
        <div class="stat-value">${unpriced}</div>
        <div class="stat-label">Catalog items still needing a price</div>
        <div class="stat-note">${zeroLines} unpriced part line${zeroLines === 1 ? "" : "s"} on open work</div>
      </div>
    </div>
    <div class="section">
      <h2>Pipeline</h2>
      <p class="muted-copy">A record starts as an estimate and moves to quote, sales order, invoice, then archive. Counts and dollar amounts come from the records in the shop, not placeholders.</p>
      <div class="pipeline pipeline-five">${pipeline}</div>
    </div>
    <div class="hub-grid">
      <div class="section">
        <h2>Needs attention</h2>
        ${attentionHtml}
      </div>
      <div class="section">
        <h2>Scheduled / in progress</h2>
        <p class="muted-copy">Sales orders with a technician and a date on the calendar. ShopChex will show these in the yard. <em>ShopChex calendar coming.</em></p>
        ${scheduled.length ? scheduled.map(j => row(j, (j.assignedTo || "") + " · " + (j.schedule && j.schedule.start ? fmtWhen(j.schedule.start) : ""))).join("") : "<p class='muted-copy'>No sales orders are scheduled and in progress.</p>"}
        <h3 class="hub-subhead">Waiting to be scheduled</h3>
        ${toSchedule.length ? toSchedule.map(j => row(j, "Needs a technician and a date")).join("") : "<p class='muted-copy'>Nothing is waiting to be scheduled.</p>"}
        <h3 class="hub-subhead">Parts need ordering</h3>
        ${waitingParts.length ? waitingParts.map(j => row(j, "Assigned to " + (j.assignedTo || "AOM Shop"))).join("") : "<p class='muted-copy'>No sales orders have parts flagged as needing to be ordered.</p>"}
      </div>
    </div>
    <div class="section">
      <h2>Hours already entered</h2>
      <p class="muted-copy">Timesheet entries attached to sales orders, including hours imported from TimeChex.</p>
      <div class="labor-stats">
        <div><strong>${tsHours}</strong><span>Hours on timesheets</span></div>
        <div><strong>${quotedHours}</strong><span>Hours quoted on open work</span></div>
      </div>
    </div>
  </div>`;
}

let boardStageFilter = "";
function openPipeline(stage) {
  boardStageFilter = stage || "";
  show("board");
}

function renderBoard() {
  const list = boardStageFilter === "Archive"
    ? jobs.filter(j => docStage(j) === "Archive")
    : jobs.filter(j => docStage(j) !== "Archive" && !j.mergedInto && (!boardStageFilter || docStage(j) === boardStageFilter));

  const chips = [`<button type="button" class="chip${!boardStageFilter ? " on" : ""}" onclick="openPipeline('')">All open</button>`]
    .concat(STAGES.map(s => {
      const n = s === "Archive" ? jobs.filter(j => docStage(j) === s).length : jobs.filter(j => docStage(j) === s && !j.mergedInto).length;
      return `<button type="button" class="chip${boardStageFilter === s ? " on" : ""}" onclick="openPipeline('${s}')">${esc(s)} <b>${n}</b></button>`;
    })).join("");

  if (!jobs.length) return `<div class="section"><h2>No work yet</h2><p>Use New Estimate to start.</p></div>`;

  const groups = new Map();
  list.forEach(j => {
    const key = (j.customerName || "No customer yet").toString().trim().toLowerCase() || "none";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(j);
  });

  function card(j) {
    const search = [j.customerName, j.boat, j.motor, docStage(j), subState(j), jobLabel(j), punchLabel(j), (j.workGroups || []).join(" "), (j.numberAliases || docNumberAliases(j)).join(" ")].join(" ").toLowerCase();
    return `<div class="job-row" data-search="${esc(search)}" onclick="show('job','${j.id}')">
      <div>
        <strong>${esc(j.boat || "No boat yet")}</strong> · ${esc(j.motor || "No motor yet")}
        <div class="meta">${esc(jobLabel(j))} · Punch ID ${esc(punchLabel(j))}${j.assignedTo ? " · " + esc(j.assignedTo) : ""}</div>
      </div>
      <div class="job-row-side">
        ${stageBadge(j)}${typeof tcxBalanceBadge === "function" ? tcxBalanceBadge(j) : ""}
        <span class="hub-amt">${docStage(j) === "Invoice" ? money(Math.max(0, amountDue(j))) + " due" : money(jobAmount(j))}</span>
      </div>
    </div>`;
  }

  const body = [...groups.entries()].map(([, arr]) => {
    const name = arr[0].customerName || "No customer yet";
    return `<div class="cust-group">
      <h3>${esc(name)} <span class="meta">${arr.length}</span></h3>
      ${arr.map(card).join("")}
    </div>`;
  }).join("") || `<p class="muted-copy">No records in this stage.</p>`;

  return `
  <div class="page-head">
    <h2>${boardStageFilter ? esc(boardStageFilter) : "Open work"}</h2>
    <button class="btn" onclick="show('new')">+ New Estimate</button>
  </div>
  <div class="chip-row">${chips}</div>
  <div style="margin:0.6rem 0">
    <input id="boardSearch" placeholder="Search customer, boat, punch ID…" oninput="filterBoard(this.value)" style="width:100%;max-width:420px">
  </div>
  ${body}`;
}

function renderArchive() {
  const archived = jobs.filter(j => docStage(j) === "Archive");
  const paid = archived.filter(j => !j.mergedInto);
  const merged = archived.filter(j => j.mergedInto);
  const row = j => `<tr onclick="show('${j.mergedInto ? "job" : "archive-doc"}','${j.id}')" style="cursor:pointer">
    <td>${esc(jobLabel(j))}</td>
    <td>${esc(j.customerName || "—")}</td>
    <td>${esc(j.boat || "")}</td>
    <td>${esc(subState(j))}</td>
    <td>${j.mergedInto ? "—" : money(jobAmount(j))}</td>
  </tr>`;
  return `
  <div class="page-head"><h2>Archive</h2></div>
  <p class="muted-copy">Paid invoices and records that were merged into another sales order. Open one to see the full history.</p>
  <h3 class="hub-subhead">Paid and filed</h3>
  <table class="data-table" style="margin-bottom:1rem">
    <thead><tr><th>Record</th><th>Customer</th><th>Boat</th><th>State</th><th>Total</th></tr></thead>
    <tbody>${paid.length ? paid.map(row).join("") : `<tr><td colspan="5" style="color:#666">No paid archives yet.</td></tr>`}</tbody>
  </table>
  <h3 class="hub-subhead">Merged into another sales order</h3>
  <table class="data-table">
    <thead><tr><th>Record</th><th>Customer</th><th>Boat</th><th>State</th><th></th></tr></thead>
    <tbody>${merged.length ? merged.map(row).join("") : `<tr><td colspan="5" style="color:#666">No merged records yet.</td></tr>`}</tbody>
  </table>`;
}

function linesLocked(j) {
  return docStage(j) === "Invoice" || docStage(j) === "Archive";
}

function renderJob(id) {
  const j = jobs.find(x => x.id === id);
  if (!j) return show("board");
  ensureDocShape(j);
  const stage = docStage(j);
  const sub = subState(j);
  const locked = linesLocked(j);
  const bal = j.customerId ? formatBalance(customerBalance(j.customerId)) : null;
  const due = amountDue(j);
  const req = requiredDeposit(j);
  const checkQ = canBecomeQuote(j);
  const checkSO = canBecomeSalesOrder(j);

  let actions = `<button class="btn secondary" type="button" onclick="show('board')">← Work</button>`;
  if (stage === "Estimate") actions += `<button class="btn" data-testid="to-quote" type="button" onclick="promoteToQuote('${j.id}')">Turn into a quote</button>`;
  if (stage === "Quote") actions += `<button class="btn" data-testid="to-so" type="button" onclick="promoteToSalesOrder('${j.id}')">Turn into a sales order</button>`;
  if (stage === "Sales Order" && sub === "Ready for invoicing") {
    actions += `<button class="btn" data-testid="to-invoice-review" type="button" onclick="startInvoiceReview('${j.id}')">Review and create invoice</button>`;
  }
  if (stage === "Sales Order" && sub !== "Ready for invoicing") {
    actions += `<button class="btn secondary" data-testid="mark-complete" type="button" onclick="markJobComplete('${j.id}')">Mark job complete (from timesheet)</button>`;
  }
  if (stage === "Invoice" || stage === "Archive") {
    actions += `<button class="btn" type="button" onclick="show('invoice-doc','${j.id}')">Open invoice document</button>`;
  }
  if (stage === "Sales Order" || (stage === "Quote" && checkSO.ok)) {
    actions += `<button class="btn secondary" type="button" onclick="show('merge','${j.id}')">Merge into another sales order</button>`;
  }

  const attachCustomer = stage === "Estimate" && !j.customerId ? `
    <div class="section">
      <h2>Customer (optional on an estimate)</h2>
      <p class="muted-copy">A customer is required before this can become a quote. You can add one now or later.</p>
      <form onsubmit="attachCustomerToDoc(event,'${j.id}')">
        <div class="form-grid">
          <div style="grid-column:1/-1">
            <label>Find an existing customer</label>
            <input oninput="searchCust(this.value)" placeholder="Type a name or phone">
            <div id="custResults"></div>
            <input type="hidden" name="existingId" id="existingCustomerId">
          </div>
          <div><label>Or new customer name</label><input name="name"></div>
          <div><label>Phone</label><input name="phone"></div>
          <div><label>Email</label><input name="email"></div>
        </div>
        <button class="btn" type="submit" style="margin-top:0.6rem">Attach customer</button>
      </form>
    </div>` : "";

  const approvalBlock = (stage === "Quote" || (j.approvals || []).length) ? `
    <div class="section" id="approval-section">
      <h2>Customer approval</h2>
      ${(j.approvals || []).map(a => `<div class="hist-item"><strong>${esc(a.who)}</strong> · ${esc(a.how)} · ${esc(fmtWhen(a.when))}${a.note ? `<div class="muted-copy">${esc(a.note)}</div>` : ""}</div>`).join("") || "<p class='muted-copy'>No approval recorded yet.</p>"}
      ${stage === "Quote" && !(j.approvals || []).length ? `
      <form onsubmit="submitApproval(event,'${j.id}')" data-testid="approval-form">
        <div class="form-grid">
          <div><label>Who approved *</label><input name="who" required placeholder="Customer name"></div>
          <div><label>When</label><input name="when" type="datetime-local" value="${todayISO()}T12:00"></div>
          <div><label>How</label><select name="how">${APPROVAL_HOW.map(h => `<option>${h}</option>`).join("")}</select></div>
          <div style="grid-column:1/-1"><label>Note</label><input name="note" placeholder="Optional"></div>
        </div>
        <button class="btn" type="submit" style="margin-top:0.6rem">Record approval</button>
      </form>` : ""}
    </div>` : "";

  const depositBlock = (stage === "Quote" || (j.payments || []).length || j.depositOverride) ? `
    <div class="section" id="deposit-section">
      <h2>Deposit</h2>
      <p class="muted-copy">${esc(requiredDepositExplained(j))}. Required now: <strong>${money(req)}</strong>. Collected: <strong>${money(depositsCollected(j))}</strong>.</p>
      ${j.depositOverride ? `<p class="muted-copy">Override recorded by ${esc(j.depositOverride.who)} on ${esc(fmtWhen(j.depositOverride.when))}.</p>` : ""}
      ${paymentsOf(j, "deposit").map(paymentHistoryLine).join("")}
      ${stage === "Quote" ? `
      <form onsubmit="submitDeposit(event,'${j.id}')" data-testid="deposit-form">
        <div class="form-grid">
          <div><label>Amount received *</label><input name="amount" type="number" step="0.01" min="0.01" required oninput="refreshCardFeeHint(this.form)"></div>
          <div><label>Date</label><input name="date" type="date" value="${todayISO()}"></div>
          <div><label>Method</label><select name="method" onchange="refreshCardFeeHint(this.form)">${shopPayMethods().map(h => `<option>${h}</option>`).join("")}</select></div>
          <div><label>Note</label><input name="note"></div>
        </div>
        <button class="btn" type="submit" style="margin-top:0.6rem">Record deposit</button>
      </form>
      <details style="margin-top:0.8rem" ${j.depositOverride ? "open" : ""}>
        <summary>Override the required deposit</summary>
        <form onsubmit="submitOverride(event,'${j.id}')" data-testid="override-form" style="margin-top:0.6rem">
          <div class="form-grid">
            <div><label>New required amount</label><input name="requiredAmount" type="number" step="0.01" min="0" value="${j.depositOverride ? j.depositOverride.requiredAmount : 0}"></div>
            <div><label>Who is overriding</label><input name="who" value="Shop"></div>
            <div style="grid-column:1/-1"><label>Reason *</label><input name="reason" required placeholder="Why this deposit can be different"></div>
          </div>
          <button class="btn secondary" type="submit" style="margin-top:0.6rem">Record override</button>
        </form>
      </details>` : ""}
    </div>` : "";

  const schedBlock = (stage === "Quote" || stage === "Sales Order") ? `
    <div class="section" id="schedule-section">
      <h2>Technician and schedule</h2>
      <p class="muted-copy">${stage === "Quote" && hasLaborOrService(j) ? "Required before this quote can become a sales order, because there is labor or a service on it. " : (hasLaborOrService(j) ? "Technician and start time for this sales order. " : "Optional when there is no labor or service. ")}This date and time is what ShopChex will use later.</p>
      <form onsubmit="submitSchedule(event,'${j.id}')">
        <div class="form-grid">
          <div><label>Assigned to</label>
            <input name="assignedTo" list="tech-list" value="${esc(j.assignedTo || "")}" placeholder="Technician, or AOM Shop">
            <datalist id="tech-list">${shopTechsForSelect(j.assignedTo).map(t => `<option value="${t}"></option>`).join("")}</datalist>
          </div>
          <div><label>Start</label><input name="start" type="datetime-local" value="${esc((j.schedule && j.schedule.start) || "")}"></div>
          <div><label>End</label><input name="end" type="datetime-local" value="${esc((j.schedule && j.schedule.end) || "")}"></div>
          <div><label>Note</label><input name="note" value="${esc((j.schedule && j.schedule.note) || "")}"></div>
        </div>
        <button class="btn secondary" type="submit" style="margin-top:0.6rem">Save assignment and schedule</button>
      </form>
    </div>` : (j.assignedTo || (j.schedule && j.schedule.start) ? `<div class="section"><h2>Technician and schedule</h2><p>${esc(j.assignedTo || "—")} · ${j.schedule && j.schedule.start ? esc(fmtWhen(j.schedule.start)) : "Not scheduled"}</p></div>` : "");

  const tsBlock = (stage === "Sales Order" || (j.timesheets || []).length) ? `
    <div class="section" id="timesheet-section">
      <h2>Timesheets</h2>
      <p class="muted-copy">Entries from TimeChex attach here, and you can still enter them by hand. A Job Complete flag tells the CRM this sales order is ready for invoicing.</p>
      ${(j.timesheets || []).length ? `<table class="data-table"><thead><tr><th>Date</th><th>Tech</th><th>Hours</th><th>Flags</th><th>Notes</th></tr></thead><tbody>
        ${j.timesheets.map(t => `<tr>
          <td>${esc(fmtDate(t.date))}</td>
          <td>${esc(t.tech)}</td>
          <td>${t.hours}</td>
          <td>${[t.needParts ? "Needs parts" : "", t.extraLabor ? "Extra labor" : "", t.jobComplete ? "Job Complete" : ""].filter(Boolean).join(" · ") || "—"}</td>
          <td>${esc(t.notes || "")}</td>
        </tr>`).join("")}
      </tbody></table>` : "<p class='muted-copy'>No timesheet entries yet.</p>"}
      ${stage === "Sales Order" && sub !== "Ready for invoicing" ? `
      <form onsubmit="submitTimesheet(event,'${j.id}')" data-testid="timesheet-form" style="margin-top:0.8rem">
        <div class="form-grid">
          <div><label>Date</label><input name="date" type="date" value="${todayISO()}"></div>
          <div><label>Technician *</label><input name="tech" list="tech-list" required value="${esc(j.assignedTo || "")}"></div>
          <div><label>Hours *</label><input name="hours" type="number" step="0.25" min="0.25" required></div>
          <div><label>Notes</label><input name="notes"></div>
          <div class="checkbox-row" style="grid-column:1/-1">
            <label><input type="checkbox" name="needParts" value="1"> Needs parts</label>
            <label><input type="checkbox" name="extraLabor" value="1"> Extra labor</label>
            <label><input type="checkbox" name="jobComplete" value="1"> Job Complete</label>
          </div>
        </div>
        <button class="btn secondary" type="submit" style="margin-top:0.6rem">Add timesheet entry</button>
      </form>` : ""}
    </div>` : "";

  const payBlock = (stage === "Invoice") ? `
    <div class="section" id="payment-section">
      <h2>Payments</h2>
      <p class="muted-copy">The invoice total is ${money(jobAmount(j))}. Deposits and payments already recorded: ${money(moneyCollected(j))}. Amount owed: <strong>${money(Math.max(0, due))}</strong>${due < -0.005 ? " (credit " + money(-due) + ")" : ""}.</p>
      <div data-testid="payment-history">${paymentsInDisplayOrder(j.payments).map(paymentHistoryLine).join("")}</div>
      <form onsubmit="submitPayment(event,'${j.id}')" data-testid="payment-form">
        <div class="form-grid">
          <div><label>Amount received *</label><input name="amount" type="number" step="0.01" min="0.01" required oninput="refreshCardFeeHint(this.form)"></div>
          <div><label>Date</label><input name="date" type="date" value="${todayISO()}"></div>
          <div><label>Method</label><select name="method" onchange="refreshCardFeeHint(this.form)">${shopPayMethods().map(h => `<option>${h}</option>`).join("")}</select></div>
          <div><label>Type</label><select name="kind"><option value="payment">Payment</option><option value="credit">Credit</option></select></div>
          <div style="grid-column:1/-1"><label>Note</label><input name="note"></div>
        </div>
        <button class="btn" type="submit" style="margin-top:0.6rem">Record payment</button>
      </form>
    </div>` : "";

  const historyBlock = `
    <div class="section" id="history-section">
      <h2>History</h2>
      <div class="timeline">
        ${(j.history || []).slice().reverse().map(h => `<div class="hist-item"><strong>${esc(h.event)}</strong> · ${esc(fmtWhen(h.at))} · ${esc(h.by || "")}<div class="muted-copy">${esc(h.detail || "")}</div></div>`).join("") || "<p class='muted-copy'>No history yet.</p>"}
      </div>
      ${(j.mergedFrom || []).length ? `<p class="muted-copy">Merged in: ${j.mergedFrom.map(m => esc(m.summary || m.jobNumber)).join("; ")}</p>` : ""}
      ${j.mergedInto ? `<p class="muted-copy">This record was merged into <a href="#" onclick="show('job','${j.mergedInto}');return false">the other sales order</a>.</p>` : ""}
    </div>`;

  const ruleNote = stage === "Estimate" && !checkQ.ok ? `<div class="flash-msg warn" id="flash-msg">${esc(checkQ.message)}</div>`
    : stage === "Quote" && !checkSO.ok ? `<div class="flash-msg warn" id="flash-msg">${esc(checkSO.message)}</div>`
    : `<div class="flash-msg warn" id="flash-msg" hidden></div>`;

  const orderOpts = [
    ["none", "In stock / no order"],
    ["needs-ordering", "Needs ordering"],
    ["ordered", "Ordered"],
    ["received", "Received"]
  ];
  const partCheck = (l, i) => {
    const st = partOrderStatus(l);
    if (locked) {
      return st && st !== "none" ? ` <span class="sub-badge${st === "needs-ordering" ? " flag" : ""}">${esc(st.replace("-", " "))}</span>` : "";
    }
    return ` <label class="tiny-check">Order status
      <select onchange="setPartOrderStatus('${j.id}',${i},this.value)">${orderOpts.map(([v,lab]) => `<option value="${v}" ${st===v?"selected":""}>${lab}</option>`).join("")}</select>
    </label>`;
  };
  const partsFlagBanner = (stage === "Sales Order" || stage === "Quote") && partsNeedOrdering(j) ? `
    <div class="flash-msg flag" id="parts-flag-banner">
      <strong>Parts need ordering.</strong> This flag shows on the CRM and on the technician's copy of the sales order. Work can start without every part in hand — the flag is separate from whether the job is in progress.
    </div>` : "";

  return `
  <div class="job-head">
    <div>
      <h2>${esc(j.customerName || "No customer yet")} — ${esc(j.boat || "No boat yet")} <span class="id-badge">${esc(jobLabel(j))}</span></h2>
      <div class="meta">${stageBadge(j)} · Cust # ${esc(j.customerNumber || "—")} · Received ${esc(fmtDate(j.received))} · Motor: ${esc(j.motor || "—")}
      ${bal && j.customerId ? ` · <a href="#" onclick="show('customer','${j.customerId}');return false">Customer balance <span class="${bal.cls}">${bal.text}</span></a>` : ""}</div>
    </div>
    <div class="doc-actions">${actions}</div>
  </div>
  ${ruleNote}
  ${partsFlagBanner}
  <div class="invoice-bar">
    <div class="punch">TimeChex punch ID: <strong>${esc(punchLabel(j))}</strong></div>
    <div>
      <span class="total">${stage === "Invoice" || stage === "Archive" ? "Amount owed: " + money(Math.max(0, due)) : "Document total: " + money(jobAmount(j))}</span>
    </div>
  </div>
  ${attachCustomer}
  <div class="sections-grid">
    <div class="section">
      <h2>Labor</h2>
      <div class="line" style="font-size:11px;font-weight:700;color:#002868;margin-bottom:0.2rem"><span>Hrs</span><span>Description</span><span>Amount</span><span></span></div>
      <div id="labor-lines">${(j.labor || []).map((l, i) => lineLabor(j.id, i, l)).join("") || "<p class='muted-copy'>No labor yet.</p>"}</div>
      ${locked ? "" : `<button class="btn secondary" onclick="addLine('${j.id}','labor')">+ Labor</button>`}
      <div class="total">${money(laborTotalOf(j))}</div>
    </div>
    <div class="section">
      <h2>Services</h2>
      <div id="service-lines">${(j.services || []).map((l, i) => lineService(j.id, i, l)).join("") || "<p class='muted-copy'>No services yet.</p>"}</div>
      ${locked ? "" : `<button class="btn secondary" onclick="addLine('${j.id}','services')">+ Service</button>`}
      <div class="total">${money(serviceTotalOf(j))}</div>
    </div>
    <div class="section">
      <h2>Parts</h2>
      <div id="parts-lines">${(j.parts || []).map((l, i) => `<div class="part-line-wrap">${lineParts(j.id, i, l)}<div class="part-flag">${partCheck(l, i)}</div></div>`).join("") || "<p class='muted-copy'>No parts yet.</p>"}</div>
      ${locked ? "" : `<button class="btn secondary" onclick="addLine('${j.id}','parts')">+ Part</button>`}
      <div class="total">${money(partsTotal(j))}</div>
    </div>
  </div>
  ${approvalBlock}
  ${depositBlock}
  ${schedBlock}
  ${tsBlock}
  ${payBlock}
  ${historyBlock}`;
}

function attachCustomerToDoc(e, id) {
  e.preventDefault();
  const j = jobs.find(x => x.id === id);
  if (!j) return;
  const f = new FormData(e.target);
  let c = customers.find(x => x.id === (f.get("existingId") || (document.getElementById("existingCustomerId") && document.getElementById("existingCustomerId").value)));
  const name = (f.get("name") || "").trim();
  if (!c && name) {
    c = customers.find(x => (x.name || "").toLowerCase() === name.toLowerCase());
    if (!c) {
      c = { id: uid(), customerNumber: nextCustomerNumber(), name, phone: f.get("phone") || "", email: f.get("email") || "" };
      customers.push(c);
    }
  }
  if (!c) { flash("Choose an existing customer or enter a name.", "warn"); return; }
  j.customerId = c.id;
  j.customerName = c.name;
  j.customerNumber = c.customerNumber;
  addHistory(j, "Customer attached", c.name);
  save();
  show("job", id);
}

const _fillCust = fillCust;
fillCust = function(id) {
  _fillCust(id);
  const hidden = document.getElementById("existingCustomerId");
  if (hidden) hidden.value = id;
};

function renderMerge(id) {
  const j = jobs.find(x => x.id === id);
  if (!j) return show("board");
  const targets = jobs.filter(x => x.id !== id && docStage(x) === "Sales Order" && !x.mergedInto);
  return `
  <div class="page-head"><h2>Merge ${esc(jobLabel(j))} into another sales order</h2></div>
  <div class="section">
    <p class="muted-copy">Use this when a customer starts added work as a separate quote, approves it, pays its deposit, and then wants that work combined with an existing sales order. History, deposits, approvals, timesheets, and lines are kept.</p>
    ${!targets.length ? "<p>There is no other open sales order to merge into.</p>" : `
    <form data-testid="merge-form" onsubmit="event.preventDefault(); mergeInto('${j.id}', this.targetId.value)">
      <label>Merge this record into</label>
      <select name="targetId">${targets.map(t => `<option value="${t.id}">${esc(jobLabel(t))} — ${esc(t.customerName || "")} — ${esc(t.boat || "")} — ${money(jobAmount(t))}</option>`).join("")}</select>
      <div style="margin-top:0.8rem">
        <button class="btn" type="submit">Merge and keep history</button>
        <button class="btn secondary" type="button" onclick="show('job','${j.id}')">Cancel</button>
      </div>
    </form>`}
  </div>`;
}

function laborBillingTable(j, editable) {
  const recordedTotal = timesheetHours(j);
  const billable = (j.labor || []).map((l, i) => ({ l, i })).filter(({ l }) => !isOrderPartsLine(l) && l.source !== "timechex");
  const single = billable.length === 1;
  const rows = billable.map(({ l, i }) => {
    const quoted = quotedHours(l);
    const recorded = single ? recordedTotal : "—";
    const billed = l.billedHours != null && l.billedHours !== "" ? billedHoursOf(l) : quoted;
    const billedCell = editable
      ? `<input name="billedHours" data-i="${i}" type="number" step="0.25" min="0" value="${billed}" oninput="updateBillingPreview('${j.id}')" style="width:5.5rem">`
      : String(billed);
    const recLabel = recorded === "—" ? "—" : recorded;
    return `<tr>
      <td>${esc(l.desc || "Labor")}</td>
      <td>${quoted}</td>
      <td>${recLabel}</td>
      <td>${billedCell}</td>
      <td class="bill-amt" id="bill-amt-${i}">${money((editable ? billed : billedHoursOf(l)) * laborRate(l))}</td>
    </tr>`;
  }).join("") || `<tr><td colspan="5" class="muted-copy">No labor lines to bill.</td></tr>`;
  return `
    <h3 class="hub-subhead">Labor to bill</h3>
    <p class="muted-copy">Timesheets stay a separate log. Quoted hours and hours recorded on timesheets are shown side by side. The shop decides <strong>hours to bill</strong> for each line (default is the quoted hours). The invoice total uses billed hours. Timesheet recorded in total: <strong>${recordedTotal}</strong> hrs.</p>
    <table class="data-table billing-table" id="billing-table">
      <thead><tr><th>Labor</th><th><span class="bill-wide">Quoted hours</span><span class="bill-narrow">Quoted</span></th><th><span class="bill-wide">Timesheet recorded</span><span class="bill-narrow">Recorded</span></th><th><span class="bill-wide">Hours to bill</span><span class="bill-narrow">To bill</span></th><th>Amount</th></tr></thead>
      <tbody>${rows}</tbody>
      <tfoot><tr><td><span class="bill-wide">Timesheet total</span><span class="bill-narrow">Total</span></td><td>${billable.reduce((s,x)=>s+quotedHours(x.l),0)}</td><td>${recordedTotal}</td><td id="billing-preview-hours">${billable.reduce((s,x)=>s+((x.l.billedHours!=null&&x.l.billedHours!=="")?billedHoursOf(x.l):quotedHours(x.l)),0)}</td><td></td></tr></tfoot>
    </table>`;
}

function reviewBody(j, heading, opts) {
  const editable = !!(opts && opts.editableBilling);
  return `
  <div class="section">
    <p class="muted-copy">${heading}</p>
    <p><strong>${esc(j.customerName || "")}</strong>${[j.boat, j.motor].filter(Boolean).map(x => " · " + esc(x)).join("")}<br>
    Punch ID ${esc(punchLabel(j))} · Assigned ${esc(j.assignedTo || "—")} · ${j.schedule && j.schedule.start ? esc(fmtWhen(j.schedule.start)) : "Not scheduled"}</p>
    ${laborBillingTable(j, editable)}
    <h3 class="hub-subhead">Services and parts</h3>
    <table class="data-table">
      <thead><tr><th>Type</th><th>Description</th><th>Qty / Hrs</th><th>Amount</th></tr></thead>
      <tbody>
        ${(j.services || []).map(l => `<tr><td>Service</td><td>${esc(l.desc || "")}</td><td>${l.qty || 1}</td><td>${money(serviceAmount(l))}</td></tr>`).join("")}
        ${(j.parts || []).map(l => `<tr><td>Part</td><td>${esc(l.desc || "")}${partOrderStatus(l) !== "none" ? " (" + partOrderStatus(l).replace("-", " ") + ")" : ""}</td><td>${l.qty}</td><td>${money(partAmount(l))}</td></tr>`).join("")}
        ${!(j.services||[]).length && !(j.parts||[]).length ? `<tr><td colspan="4" class="muted-copy">No services or parts.</td></tr>` : ""}
      </tbody>
    </table>
    <p id="billing-preview-total"><strong>Document total ${money(jobAmount(j))}</strong> · Deposits and payments ${money(moneyCollected(j))} · Amount that will be owed ${money(Math.max(0, amountDue(j)))}</p>
    <h3 class="hub-subhead">Approvals</h3>
    ${(j.approvals || []).map(a => `<div class="hist-item">${esc(a.who)} · ${esc(a.how)} · ${esc(fmtWhen(a.when))} · ${esc(a.note || "")}</div>`).join("") || "<p class='muted-copy'>None recorded.</p>"}
    <h3 class="hub-subhead">Deposits and payments already received</h3>
    ${paymentsInDisplayOrder(j.payments).map(paymentHistoryLine).join("") || "<p class='muted-copy'>None yet.</p>"}
    <h3 class="hub-subhead">Timesheets</h3>
    ${(j.timesheets || []).map(t => `<div class="hist-item">${esc(fmtDate(t.date))} · ${esc(t.tech)} · ${t.hours} hrs · ${esc(t.notes || "")}${t.jobComplete ? " · Job Complete" : ""}</div>`).join("") || "<p class='muted-copy'>None.</p>"}
    ${(j.mergedFrom || []).length ? `<h3 class="hub-subhead">Merged work</h3>` + j.mergedFrom.map(m => `<div class="hist-item">${esc(m.summary)} · ${esc(fmtWhen(m.at))}</div>`).join("") : ""}
    <h3 class="hub-subhead">Full history</h3>
    <div class="timeline">${(j.history || []).map(h => `<div class="hist-item"><strong>${esc(h.event)}</strong> · ${esc(fmtWhen(h.at))} · ${esc(h.by || "")}<div class="muted-copy">${esc(h.detail || "")}</div></div>`).join("")}</div>
  </div>`;
}

function renderInvoiceReview(id) {
  const j = jobs.find(x => x.id === id);
  if (!j) return show("board");
  const createBtn = `<button class="btn" data-testid="create-invoice" type="submit">Create invoice</button>`;
  return `
  <form id="invoice-review-form" onsubmit="createInvoiceFromReviewFromForm(event,'${j.id}')">
  <div class="page-head">
    <h2>Invoice review — ${esc(jobLabel(j))}</h2>
    <div><button class="btn secondary" type="button" onclick="show('job','${j.id}')">← Back</button> ${createBtn}</div>
  </div>
  ${reviewBody(j, "Walk through everything from the original estimate to today, then decide how many labor hours to bill and create the formal invoice. Creating the invoice posts the remaining amount as owed on the customer’s profile.", { editableBilling: true })}
  <div class="section">${createBtn}</div>
  </form>`;
}

function invoiceInnerHtml(j) {
  const cust = customers.find(c => c.id === j.customerId) || {};
  const due = amountDue(j);
  const paidStamp = due <= 0.005 ? `<div class="paid-stamp">${due < -0.005 ? "CREDIT" : "PAID"}</div>` : "";
  return `
  <div class="inv-sheet">
    <header class="inv-head">
      <div class="inv-brand">
        <div class="inv-mark" aria-hidden="true">★</div>
        <div>
          <strong>American Outboard Motors</strong>
          <span>12611 Ocean Gateway, Cordova, MD 21625</span>
        </div>
      </div>
      <div class="inv-meta">
        <em>Invoice</em>
        <div>${esc(j.invoiceNumber || (shopInvoicePrefix() + "-" + docNum(j)))}</div>
        <div>${esc(fmtDate(j.invoicedAt || todayISO()))}</div>
      </div>
    </header>
    <div class="inv-stripe"></div>
    <div class="inv-two">
      <div>
        <h4>Bill to</h4>
        <strong>${esc(j.customerName || "")}</strong><br>
        ${esc(cust.address || "")}<br>
        ${esc(cust.phone || "")} ${esc(cust.email || "")}
      </div>
      <div>
        <h4>Work</h4>
        ${j.boat ? `Boat: ${esc(j.boat)}<br>` : ""}
        ${j.motor ? `Motor: ${esc(j.motor)}<br>` : ""}
        Punch ID: ${esc(punchLabel(j))}<br>
        Record: ${esc(jobLabel(j))}
      </div>
    </div>
    <table class="inv-table">
      <thead><tr><th>Description</th><th>Qty / Hrs</th><th>Amount</th></tr></thead>
      <tbody>
        ${(j.labor || []).filter(l => !isOrderPartsLine(l)).map(l => `<tr><td>${esc(l.desc || "Labor")}${usesBilledHours(j) && billedHoursOf(l) !== quotedHours(l) ? " (billed " + billedHoursOf(l) + " of " + quotedHours(l) + " quoted)" : ""}</td><td>${usesBilledHours(j) ? billedHoursOf(l) : quotedHours(l)}</td><td>${money(laborAmount(l, j))}</td></tr>`).join("")}
        ${(j.services || []).map(l => `<tr><td>${esc(l.desc || "Service")}</td><td>${l.qty || 1}</td><td>${money(serviceAmount(l))}</td></tr>`).join("")}
        ${(j.parts || []).map(l => `<tr><td>${esc(l.desc || "Part")}${needsPrice(l) ? " (price needed)" : ""}</td><td>${l.qty}</td><td>${money(partAmount(l))}</td></tr>`).join("")}
      </tbody>
    </table>
    <div class="inv-totals">
      <div><span>Subtotal</span><strong>${money(jobAmount(j))}</strong></div>
      ${(j.payments || []).map(p => `<div><span>${esc(p.kind)} · ${esc(fmtDate(p.date))} · ${esc(p.method)}</span><strong>− ${money(p.amount)}</strong></div>`).join("")}
      <div class="inv-due"><span>${due < -0.005 ? "Credit" : "Amount due"}</span><strong>${due < -0.005 ? money(-due) : money(Math.max(0, due))}</strong></div>
    </div>
    ${paidStamp}
    <p class="inv-foot">Thank you for choosing American Outboard Motors. Payments are recorded by the shop (no bank connection yet).</p>
  </div>`;
}

function renderInvoiceDoc(id) {
  const j = jobs.find(x => x.id === id);
  if (!j) return show("board");
  if (docStage(j) !== "Invoice" && docStage(j) !== "Archive") {
    return `<div class="section"><p>An invoice document is created after the review step.</p><button class="btn secondary" onclick="show('job','${j.id}')">← Back</button></div>`;
  }
  return `
  <div class="page-head no-print">
    <h2>Invoice document</h2>
    <div>
      <button class="btn secondary" onclick="show('${docStage(j) === "Archive" ? "archive-doc" : "job"}','${j.id}')">← Back</button>
      <button class="btn" onclick="window.print()">Print / PDF</button>
    </div>
  </div>
  ${invoiceInnerHtml(j)}`;
}

function renderArchiveDoc(id) {
  const j = jobs.find(x => x.id === id);
  if (!j) return show("archive");
  return `
  <div class="page-head no-print">
    <h2>Archive — ${esc(jobLabel(j))}</h2>
    <div>
      <button class="btn secondary" onclick="show('archive')">← Archive</button>
      ${!j.mergedInto ? `<button class="btn" onclick="show('invoice-doc','${j.id}')">Invoice document</button>` : ""}
    </div>
  </div>
  <div class="section">
    <p>${stageBadge(j)} · ${esc(j.customerName || "")}${[j.boat, j.motor].filter(Boolean).map(x => " · " + esc(x)).join("")} · Total ${money(jobAmount(j))} · Collected ${money(moneyCollected(j))}</p>
    <p class="muted-copy">This is the bundled file: lines, approvals, deposits, payments, timesheets, merges, and the full history.</p>
  </div>
  ${reviewBody(j, "Full history from the original estimate through payment and archive.")}`;
}

function renderNew() {
  return `
  <div class="page-head"><h2>New Estimate</h2></div>
  <div class="section">
    <p class="muted-copy">An estimate can start with parts, labor, or services. A customer, boat, or motor is optional — both a customer and at least one line are required before it can become a quote.</p>
    <div class="search-box">
      <label>Find existing customer</label>
      <input id="custSearch" oninput="searchCust(this.value)" placeholder="Type name or phone...">
      <div id="custResults"></div>
    </div>
    <form onsubmit="createQuote(event)" data-testid="new-estimate">
      <input type="hidden" name="existingId" id="existingCustomerId">
      <div class="form-grid">
        <div><label>Customer name</label><input name="name" placeholder="Optional on an estimate"></div>
        <div><label>Phone</label><input name="phone"></div>
        <div><label>Email</label><input name="email"></div>
        <div><label>Boat</label><input name="boat" placeholder="Scout 185"></div>
        <div><label>Motor</label><input name="motor" placeholder="Yamaha F115"></div>
      </div>
      <div style="margin:1rem 0">
        <label style="font-weight:700;color:#002868">Labor</label>
        <div id="quote-labor"></div>
        <button type="button" class="btn secondary" onclick="addQuoteLabor()" style="margin-top:0.4rem">+ Add Labor</button>
      </div>
      <div style="margin:1rem 0">
        <label style="font-weight:700;color:#002868">Services</label>
        <div id="quote-services"></div>
        <button type="button" class="btn secondary" onclick="addQuoteService()" style="margin-top:0.4rem">+ Add Service</button>
      </div>
      <div style="margin:1rem 0">
        <label style="font-weight:700;color:#002868">Parts</label>
        <div id="quote-parts"></div>
        <button type="button" class="btn secondary" onclick="addQuotePart()" style="margin-top:0.4rem">+ Add Part</button>
      </div>
      <div style="margin:0.8rem 0">
        <label>Work Groups</label>
        <div class="checkbox-row">
          ${WORK_GROUPS.map(g => `<label><input type="checkbox" name="workGroups" value="${g}"> ${g}</label>`).join("")}
        </div>
      </div>
      <div style="margin:0.6rem 0">
        <label>Note</label>
        <textarea name="note" placeholder="Optional notes" style="width:100%;min-height:60px"></textarea>
      </div>
      <button class="btn" type="submit">Save Estimate</button>
      <button class="btn secondary" type="button" onclick="show('board')">Cancel</button>
    </form>
  </div>`;
}

function addQuoteService() {
  const div = document.getElementById("quote-services");
  if (!div) return;
  const row = document.createElement("div");
  row.className = "line services est-line";
  row.style.marginBottom = "0.4rem";
  row.innerHTML = `
    <input name="serviceQty" type="number" step="1" value="1" style="width:60px" placeholder="Qty" autocomplete="off">
    <input name="serviceDesc" placeholder="Service description" style="flex:1" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" data-lpignore="true" data-form-type="other">
    <input name="serviceAmount" type="number" step="0.01" placeholder="Amount" style="width:90px" autocomplete="off">
    <button type="button" class="btn secondary" onclick="this.parentElement.remove()" style="padding:0.2rem 0.4rem">×</button>`;
  div.appendChild(row);
}

function createQuote(e) {
  e.preventDefault();
  const f = new FormData(e.target);
  const existingId = f.get("existingId") || "";
  const name = (f.get("name") || "").trim();
  let customer = existingId ? customers.find(c => c.id === existingId) : null;
  if (!customer && name) {
    customer = customers.find(c => (c.name || "").toLowerCase() === name.toLowerCase());
    if (!customer) {
      customer = { id: uid(), customerNumber: nextCustomerNumber(), name, phone: f.get("phone") || "", email: f.get("email") || "" };
      customers.push(customer);
    }
  }
  const workGroups = f.getAll("workGroups");
  const labor = [];
  const hours = f.getAll("laborHours");
  const hoursMax = f.getAll("laborHoursMax");
  const ldescs = f.getAll("laborDesc");
  hours.forEach((h, i) => {
    if (h && ldescs[i]) {
      const rec = { hours: parseFloat(h) || 0, desc: ldescs[i], rate: shopRates().tech, source: "desk" };
      if (hoursMax[i]) rec.hoursMax = hoursMax[i];
      labor.push(normalizeLaborHours(rec));
    }
  });
  const services = [];
  const sq = f.getAll("serviceQty");
  const sd = f.getAll("serviceDesc");
  const sa = f.getAll("serviceAmount");
  sq.forEach((q, i) => { if (sd[i]) services.push({ qty: parseFloat(q) || 1, desc: sd[i], amount: parseFloat(sa[i]) || 0 }); });
  const partsLines = [];
  const qtys = f.getAll("partQty");
  const pdescs = f.getAll("partDesc");
  const prices = f.getAll("partPrice");
  qtys.forEach((q, i) => { if (pdescs[i]) partsLines.push({ qty: parseFloat(q) || 1, desc: pdescs[i], price: parseFloat(prices[i]) || 0 }); });
  const job = {
    id: uid(), jobNumber: nextJobNumber(), punchId: makePunchId(),
    customerId: customer ? customer.id : "",
    customerName: customer ? customer.name : "",
    customerNumber: customer ? customer.customerNumber : "",
    boat: f.get("boat") || "", motor: f.get("motor") || "", sn: "",
    stage: "Estimate", status: "Estimate", workGroups, note: f.get("note") || "",
    labor, services, parts: partsLines,
    approvals: [], payments: [], timesheets: [], mergedFrom: [],
    schedule: { start: "", end: "", note: "" },
    received: todayISO(), created: nowISO(), history: []
  };
  addHistory(job, "Estimate created", customer ? ("For " + customer.name + ".") : "Started without a customer.");
  ensureDocShape(job);
  jobs.unshift(job);
  save();
  show("job", job.id);
}

// The Customers list and customer profile now live in profiles.js (one builder).

function printInvoice(id) {
  show("invoice-doc", id);
  setTimeout(() => window.print(), 250);
}

const _show = show;
show = function(view, id) {
  currentView = view;
  const aliases = { "archive-doc": "archive", "review": "board", "invoice-doc": "board", "merge": "board" };
  setActiveNav(aliases[view] || view);
  const app = document.getElementById("app");
  if (!app) return _show(view, id);
  if (view === "review") { app.innerHTML = renderInvoiceReview(id); }
  else if (view === "invoice-doc") { app.innerHTML = renderInvoiceDoc(id); }
  else if (view === "archive-doc") { app.innerHTML = renderArchiveDoc(id); }
  else if (view === "merge") { app.innerHTML = renderMerge(id); }
  else { _show(view, id); }
  window.scrollTo(0, 0);
  const main = document.querySelector("main");
  if (main) main.scrollTop = 0;
};

exportData = function() {
  const blob = new Blob([JSON.stringify({ docs: jobs, jobs, customers, boats, motors, parts }, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "aom-crm-export.json";
  a.click();
};


function normalizeShopAssignee(name) {
  if (!name) return name;
  const n = String(name).trim();
  if (n === "AOM" || n === "AOM (main shop)" || n === "AOM Shop (main shop)") return "AOM Shop";
  if (n === "Sam") return "Dora";
  return name;
}
function normalizeTechs() {
  jobs.forEach(j => {
    if (j.assignedTo) j.assignedTo = normalizeShopAssignee(j.assignedTo);
    (j.timesheets || []).forEach(ts => { if (ts.tech) ts.tech = normalizeShopAssignee(ts.tech); });
    (j.history || []).forEach(h => {
      ["detail", "event"].forEach(k => {
        if (!h[k]) return;
        h[k] = String(h[k]).replaceAll("AOM (main shop)", "AOM Shop");
        h[k] = h[k].replace(/(^|[^A-Za-z])Sam(?! Carter)(?![A-Za-z])/g, "$1Dora");
      });
    });
    (j.parts || []).forEach(part => {
      if (!part.orderStatus && part.needsOrder) part.orderStatus = "needs-ordering";
    });
    if (j.id === "j-ellis") {
      const ts = (j.timesheets || []).find(x => x.id === "ts-ellis-1");
      if (ts && Number(ts.hours) === 3 && /Annual service finished/.test(ts.notes || "")) ts.hours = 4;
    }
  });
}

try {
  migrateAllDocs();
  enrichSeedIfNeeded(false);
  normalizeTechs();
  save();
} catch (e) {
  console.error("Pipeline migration failed", e);
}
