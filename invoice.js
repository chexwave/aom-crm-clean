/* American Outboard Motors — printable invoice, estimate, and quote
   Used two ways:
   1. Inside the CRM (index.html): adds "Print / Save as PDF" buttons and shows the
      same invoice sheet on the Invoice document page.
   2. As the dedicated print view (invoice.html?id=...): renders one document on a
      Letter-size sheet with print CSS (no app chrome, no wallpaper).
      Estimate and Quote records use the same sheet, tailored by stage.
   Money always comes from the shared pipeline helpers (jobAmount, amountDue, ...)
   so the printed numbers match the CRM. invoice.html?id=INV-... (or any Invoice
   / Archive id) keeps the same invoice layout as before. */

const INV_DEFAULT_TERMS = [
  "Payment is due when this invoice is received unless other terms were agreed in writing.",
  "Deposits collected before work began are applied to this invoice and listed above.",
  "Parts carry the manufacturer’s warranty. Labor on the work listed is covered for 30 days.",
  "Boats and motors left 30 days after pickup notice may be charged storage.",
  "Extra work found during service is quoted and approved by the customer before it is done.",
  "The shop is not responsible for loss from fire, theft, weather, or other causes beyond its control."
].join("\n");

const INV_RATE_NAMES = { 125: "Tech", 100: "Bench", 150: "Sea trial" };

function invCompany() {
  const base = {
    businessName: "American Outboard Motors", address: "",
    phone: "", email: "", website: "", hours: "", hoursNote: "", footer: "", logo: ""
  };
  try {
    const raw = (typeof companyData === "function")
      ? companyData()
      : (JSON.parse(localStorage.getItem("aom_company") || "{}") || {});
    const c = Object.assign(base, raw);
    if (typeof companyAddressLine === "function") c.address = companyAddressLine(c);
    else if (c.address === "12611 Ocean Gateway, Cordova, MD 21625" && !c.street) c.address = [c.city, c.state].filter(Boolean).join(", ") || "Cordova, MD";
    c.phone = (typeof companyPrimaryPhone === "function" ? companyPrimaryPhone(c) : c.phone) || "";
    c.email = (typeof companyPrimaryEmail === "function" ? companyPrimaryEmail(c) : c.email) || "";
    if (typeof companyHoursSummary === "function") c.hours = companyHoursSummary(c);
    c.footer = (c.invoiceFooter != null && String(c.invoiceFooter).trim() !== "") ? c.invoiceFooter : (c.footer || "Thank you for your business.");
    c.paymentMethods = (typeof companyPayMethods === "function") ? companyPayMethods() : (c.paymentMethods || ["Cash", "Check", "Card", "Transfer", "Other"]);
    return c;
  } catch (e) { return base; }
}
function invSaveCompanyField(key, val) {
  let c = {};
  try { c = JSON.parse(localStorage.getItem("aom_company") || "{}") || {}; } catch (e) { c = {}; }
  c[key] = val;
  try { localStorage.setItem("aom_company", JSON.stringify(c)); } catch (e) { /* ignore */ }
}

function invSplitAddress(addr) {
  const s = String(addr || "").trim();
  if (!s) return [];
  const i = s.indexOf(",");
  if (i < 0) return [s];
  return [s.slice(0, i).trim(), s.slice(i + 1).trim()];
}

function invFindBoat(j) {
  const list = typeof boats !== "undefined" ? boats : [];
  if (j.boatId) { const b = list.find(x => x.id === j.boatId); if (b) return b; }
  const name = String(j.boat || "").trim().toLowerCase();
  if (!name) return null;
  return list.find(b => String(b.name || "").trim().toLowerCase() === name && (!j.customerId || b.currentCustomerId === j.customerId || (b.history || []).includes(j.customerId)))
    || list.find(b => String(b.name || "").trim().toLowerCase() === name) || null;
}
function invFindMotor(j) {
  const list = typeof motors !== "undefined" ? motors : [];
  if (j.motorId) { const m = list.find(x => x.id === j.motorId); if (m) return m; }
  const sn = String(j.sn || "").trim().toLowerCase();
  if (sn && !/^temp-sn/i.test(sn)) { const m = list.find(x => String(x.sn || "").trim().toLowerCase() === sn); if (m) return m; }
  const name = String(j.motor || "").trim().toLowerCase();
  if (!name) return null;
  const label = m => ((m.brand || "") + " " + (m.model || "")).trim().toLowerCase();
  return list.find(m => label(m) === name && (!j.customerId || m.currentCustomerId === j.customerId)) || null;
}

function invPartNumber(l) {
  if (l.sku || l.partNo) return String(l.sku || l.partNo).trim();
  const cat = typeof findCatalogMatch === "function" ? findCatalogMatch(l) : null;
  if (cat && cat.sku) return String(cat.sku).trim();
  const m = String(l.desc || "").match(/\b(\d{2}-\d{3,6}|\d{6})\b/);
  return m ? m[1] : "";
}
function invPartFlag(l) {
  // Customer printouts never show internal flags (not in catalog, generic). t129u.
  return null;
  if (l.generic) return { cls: "generic", text: "Generic part — part # to follow" };
  if (typeof isUnlistedPart === "function" && isUnlistedPart(l)) return { cls: "new", text: "New part — not in catalog yet" };
  return null;
}
function invRateName(rate) {
  const rates = (typeof shopRates === "function") ? shopRates() : { tech: 125, bench: 100, sea: 150 };
  const n = Math.round(rate);
  if (n === Math.round(rates.tech)) return "Tech";
  if (n === Math.round(rates.bench)) return "Bench";
  if (n === Math.round(rates.sea)) return "Sea trial";
  return INV_RATE_NAMES[n] || "Custom";
}
function invNum(n, dp) {
  const v = Number(n) || 0;
  return v.toLocaleString("en-US", { minimumFractionDigits: dp == null ? 2 : dp, maximumFractionDigits: dp == null ? 2 : dp });
}
function invHours(n) {
  const v = Math.round((Number(n) || 0) * 100) / 100;
  return v.toLocaleString("en-US", { minimumFractionDigits: v % 1 ? (v * 10 % 1 ? 2 : 1) : 1, maximumFractionDigits: 2 });
}
function invIsoToLocalDate(iso) {
  const sIso = String(iso || "");
  if (sIso.length <= 10) return sIso;
  const d = new Date(sIso);
  if (isNaN(d)) return sIso.slice(0, 10);
  return d.toLocaleDateString("en-CA", { timeZone: "America/New_York" });
}
function invLocalToday() {
  const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
function invDateOnly(iso) { return iso ? fmtDate(String(iso).slice(0, 10)) : ""; }
function invTimeRange(s) {
  if (!s || !s.start) return "";
  const a = new Date(s.start), b = s.end ? new Date(s.end) : null;
  if (isNaN(a)) return String(s.start);
  const day = a.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  const t = d => d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  return day + ", " + t(a) + (b && !isNaN(b) ? " – " + t(b) : "");
}

function invDocKind(j, opts) {
  opts = opts || {};
  if (opts.kind) return opts.kind;
  const stage = (typeof docStage === "function") ? docStage(j) : (j && j.stage);
  if (stage === "Estimate") return "estimate";
  if (stage === "Quote") return "quote";
  return "invoice";
}
function invAddDays(iso, n) {
  const d = new Date(String(iso || invLocalToday()).slice(0, 10) + "T12:00:00");
  d.setDate(d.getDate() + n);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
function invValidThrough(j) {
  if (j && j.validUntil) return String(j.validUntil).slice(0, 10);
  if (typeof docValidThrough === "function") return docValidThrough(j);
  const today = invLocalToday();
  const rec = String((j && j.received) || "").slice(0, 10);
  const base = rec && rec > today ? rec : today;
  return invAddDays(base, 30);
}
function invMoneyRange(lo, hi, ranged) {
  if (typeof moneyRange === "function" && ranged && Math.abs((hi || 0) - (lo || 0)) >= 0.005) return moneyRange(lo, hi);
  return money(lo);
}
function invHoursRange(lo, hi, ranged) {
  const fmt = (n) => (typeof formatHours === "function") ? formatHours(n) : String(Math.round((Number(n) || 0) * 100) / 100);
  if (ranged && Math.abs((hi || 0) - (lo || 0)) >= 0.001) return fmt(lo) + "–" + fmt(hi);
  return fmt(lo);
}

/* Build every number and label the sheet needs. opts.billed = { lineIndex: hours } for a draft preview. */
function invoiceModel(j, opts) {
  opts = opts || {};
  const stage = docStage(j);
  const kind = invDocKind(j, opts);
  const draft = kind === "invoice" && (!!opts.draft || (stage !== "Invoice" && stage !== "Archive"));
  const billedMap = opts.billed || null;
  const cust = (typeof customers !== "undefined" ? customers : []).find(c => c.id === j.customerId) || {};
  const co = invCompany();
  const rangedDoc = kind !== "invoice" && typeof jobHasLaborRange === "function" && jobHasLaborRange(j);

  const laborRows = [];
  let laborTotal = 0, laborHrs = 0, laborTotalMax = 0, laborHrsMax = 0;
  (j.labor || []).forEach((l, i) => {
    let hrs;
    if (billedMap && billedMap[i] != null) hrs = Math.max(0, parseFloat(billedMap[i]) || 0);
    else if (kind !== "invoice") hrs = quotedHours(l);
    else hrs = draft ? (l.billedHours != null && l.billedHours !== "" ? billedHoursOf(l) : quotedHours(l)) : laborHoursForTotal(l, j);
    const rate = laborRate(l);
    const amt = hrs * rate;
    const hasRange = kind !== "invoice" && typeof laborHasRange === "function" && laborHasRange(l);
    const hrsMax = hasRange ? quotedHoursMax(l) : hrs;
    const amtMax = hrsMax * rate;
    laborTotal += amt; laborHrs += hrs;
    laborTotalMax += amtMax; laborHrsMax += hrsMax;
    if (isOrderPartsLine(l) && amt === 0 && amtMax === 0) return;
    laborRows.push({ desc: l.desc || "Labor", tech: l.tech || j.assignedTo || "AOM Shop", hrs, hrsMax, quoted: quotedHours(l), hasRange, rate, rateName: invRateName(rate), amt, amtMax, note: l.note || "" });
  });
  const partRows = (j.parts || []).map(l => ({
    num: invPartNumber(l), desc: l.desc || "Part", qty: parseFloat(l.qty) || 0,
    unit: parseFloat(l.price) || 0, amt: partAmount(l), flag: invPartFlag(l), noPrice: needsPrice(l)
  }));
  const serviceRows = (j.services || []).map(l => ({
    desc: l.desc || "Service", qty: parseFloat(l.qty) || 1, unit: parseFloat(l.amount) || 0, amt: serviceAmount(l)
  }));
  const partsSum = partsTotal(j);
  const servicesSum = serviceTotalOf(j);
  const subtotal = (kind !== "invoice" || draft) ? laborTotal + partsSum + servicesSum : (typeof jobSubtotal === "function" ? jobSubtotal(j) : (laborTotal + partsSum + servicesSum));
  const subtotalMax = laborTotalMax + partsSum + servicesSum;
  const addons = (typeof companyDocumentAddons === "function") ? companyDocumentAddons(j, subtotal) : { tax: 0, taxRate: 0, taxEnabled: false, supplies: 0, environmental: 0, total: 0, suppliesOn: false, envOn: false, taxLabel: "Sales tax", suppliesLabel: "Shop supplies", envLabel: "Environmental fee" };
  const addonsMax = (typeof companyDocumentAddons === "function") ? companyDocumentAddons(j, subtotalMax) : addons;
  const taxRate = addons.taxRate || 0;
  const tax = addons.tax || 0;
  const total = subtotal + (addons.total || 0);
  const totalMax = subtotalMax + ((addonsMax && addonsMax.total) || 0);
  const deposits = (j.payments || []).filter(p => p.kind === "deposit");
  const others = (j.payments || []).filter(p => p.kind !== "deposit" && p.kind !== "fee");
  const feeLines = (j.payments || []).filter(p => p.kind === "fee");
  const depSum = deposits.reduce((s, p) => s + (parseFloat(p.amount) || 0), 0);
  const paySum = others.reduce((s, p) => s + (parseFloat(p.amount) || 0), 0);
  const feeSum = feeLines.reduce((s, p) => s + (parseFloat(p.amount) || 0), 0);
  const unpaidFees = feeLines.filter(p => p.paid === false).reduce((s, p) => s + (parseFloat(p.amount) || 0), 0);
  const due = Math.round((total + unpaidFees - depSum - paySum) * 100) / 100;
  const cardPct = (typeof companyCardFeePct === "function") ? companyCardFeePct() : 3;
  const cardFeeOnTotal = cardPct > 0 ? Math.round(total * cardPct) / 100 : 0;
  const cardFeeOnTotalMax = cardPct > 0 ? Math.round(totalMax * cardPct) / 100 : 0;
  const totalByCard = Math.round((total + cardFeeOnTotal) * 100) / 100;
  const totalByCardMax = Math.round((totalMax + cardFeeOnTotalMax) * 100) / 100;

  let status, statusCls;
  if (kind === "estimate") { status = "Non-binding estimate"; statusCls = "estimate"; }
  else if (kind === "quote") { status = "Quote"; statusCls = "quote"; }
  else if (draft) { status = "Draft — not yet invoiced"; statusCls = "draft"; }
  else if (due < -0.005) { status = "Paid — credit on account"; statusCls = "paid"; }
  else if (due <= 0.005) { status = "Paid in full"; statusCls = "paid"; }
  else if (depSum + paySum > 0) { status = "Partially paid — balance due"; statusCls = "partial"; }
  else { status = "Balance due"; statusCls = "due"; }

  const ts = (j.timesheets || []).slice().sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const done = ts.filter(t => t.jobComplete).map(t => t.date).pop() || "";
  const num = docNum(j);
  const estNumber = ((typeof shopStagePrefix === "function") ? shopStagePrefix("Estimate") : "EST") + "-" + num;
  const quoteNumber = ((typeof shopStagePrefix === "function") ? shopStagePrefix("Quote") : "QTE") + "-" + num;
  const soNumber = ((typeof shopStagePrefix === "function") ? shopStagePrefix("Sales Order") : "SO") + "-" + num;
  const invNumber = draft ? "Draft" : (j.invoiceNumber || (((typeof shopInvoicePrefix === "function") ? shopInvoicePrefix() : "INV") + "-" + num));
  const invDate = (kind !== "invoice" || draft || !j.invoicedAt) ? (kind !== "invoice" ? (invIsoToLocalDate(j.received) || invLocalToday()) : invLocalToday()) : invIsoToLocalDate(j.invoicedAt);
  const termsLabel = co.paymentTerms || "Due on receipt";
  const termsDays = parseInt(co.paymentTermsDays, 10);
  let dueDate = invDate;
  if (!isNaN(termsDays) && termsDays > 0) {
    const d = new Date(invDate + "T12:00:00"); d.setDate(d.getDate() + termsDays); dueDate = d.toISOString().slice(0, 10);
  }
  const validThrough = invValidThrough(j);
  const approval = (j.approvals || [])[0] || null;
  const techs = [...new Set([j.assignedTo, ...ts.map(t => t.tech), ...laborRows.map(r => r.tech)].filter(Boolean))];
  const depositRequired = (typeof requiredDeposit === "function") ? requiredDeposit(j) : 0;

  return {
    j, stage, kind, draft, rangedDoc, cust, co, boat: invFindBoat(j), motor: invFindMotor(j),
    laborRows, partRows, serviceRows, laborTotal, laborHrs, laborTotalMax, laborHrsMax, partsSum, servicesSum,
    subtotal, subtotalMax, taxRate, tax, total, totalMax, addons, addonsMax, deposits, others, depSum, paySum, feeSum, feeLines, due,
    cardPct, cardFeeOnTotal, cardFeeOnTotalMax, totalByCard, totalByCardMax, depositRequired, validThrough,
    status, statusCls, ts, done, num, invNumber, estNumber, quoteNumber, soNumber, invDate, termsLabel, dueDate, approval, techs,
    terms: (co.invoiceTerms != null && String(co.invoiceTerms).trim()) ? String(co.invoiceTerms) : INV_DEFAULT_TERMS,
    notes: j.invoiceNotes != null ? String(j.invoiceNotes) : ""
  };
}

function invEmblem() {
  return `<svg class="pinv-emblem" viewBox="0 0 100 100" aria-hidden="true">
    <circle cx="50" cy="50" r="48" fill="#3C3B6E"/>
    <circle cx="50" cy="50" r="41" fill="none" stroke="#FFFFFF" stroke-width="3"/>
    <circle cx="50" cy="50" r="36" fill="none" stroke="#B22234" stroke-width="4"/>
    <path d="M50 19 l7.6 15.4 17 2.5 -12.3 12 2.9 16.9 -15.2 -8 -15.2 8 2.9 -16.9 -12.3 -12 17 -2.5z" fill="#FFFFFF"/>
    <text x="50" y="84" text-anchor="middle" font-family="Barlow Condensed, Arial Narrow, sans-serif" font-weight="800" font-size="15" fill="#FFFFFF" letter-spacing="1.5">AOM</text>
  </svg>`;
}

function invRow(label, value, cls) {
  if (value == null || String(value).trim() === "") return "";
  return `<div class="pinv-kv${cls ? " " + cls : ""}"><span>${esc(label)}</span><strong>${value}</strong></div>`;
}

function invCell(label, value, cls) {
  return `<div class="pinv-cell${cls ? " " + cls : ""}"><span>${esc(label)}</span><strong>${value || "&nbsp;"}</strong></div>`;
}

function renderPrintableInvoice(j, opts) {
  const m = invoiceModel(j, opts);
  const co = m.co, c = m.cust, b = m.boat, mo = m.motor;
  const coAddr = (typeof companyAddressLines === "function") ? companyAddressLines(co) : invSplitAddress(co.address);
  const custAddr = invSplitAddress(c.address);
  const contact = [co.phone ? "Phone " + esc(co.phone) : "", co.email ? esc(co.email) : "", co.website ? esc(co.website) : ""].filter(Boolean);
  const money0 = n => money(n);
  const kind = m.kind || "invoice";
  const ranged = !!m.rangedDoc;
  const dueLabel = kind === "estimate" || kind === "quote" ? "Estimated total"
    : (m.due < -0.005 ? "Credit on account" : (m.draft ? "Estimated balance" : "Balance due"));
  const dueValue = kind === "estimate" || kind === "quote" ? invMoneyRange(m.total, m.totalMax, ranged)
    : (m.due < -0.005 ? money0(-m.due) : money0(Math.max(0, m.due)));

  // Vessel and engine
  const boatName = (b && [b.year, b.brand, b.model].filter(Boolean).join(" ")) || j.boat || "";
  const motorName = (mo && [mo.year, mo.brand, mo.model].filter(Boolean).join(" ")) || j.motor || "";
  const serial = (mo && mo.sn) || j.sn || "";
  const engineHours = j.engineHours || j.motorHours || (mo && !Array.isArray(mo.hours) && (mo.hours || mo.engineHours)) || "";
  const vessel = [
    invRow("Boat", esc(boatName) + (b && b.size ? ` <em class="pinv-soft">· ${esc(b.size)}</em>` : "")),
    b && b.hullNumber ? invRow("Hull ID", `<span class="pinv-mono">${esc(b.hullNumber)}</span>${/^aom-hull/i.test(b.hullNumber) ? ' <em class="pinv-soft">(temporary)</em>' : ""}`) : "",
    (typeof invRecordMotorList === "function" && invRecordMotorList(j).length > 1)
      ? invRecordMotorList(j).map(x => invRow((x.position || "Motor") + " motor",
          esc([x.year, x.brand, x.model].filter(Boolean).join(" ")) + (x.hp ? ` <em class="pinv-soft">· ${esc(x.hp + " hp")}</em>` : "") +
          `<br><span class="pinv-mono">${esc(x.sn ? "SN " + x.sn : "")}</span>${x.sn && /^(temp-sn|aom-temp)/i.test(x.sn) ? ' <em class="pinv-soft">(temp)</em>' : ""}` +
          (x.hours !== "" && x.hours != null ? ` <em class="pinv-soft">· ${esc(Number(x.hours).toLocaleString("en-US"))} hrs</em>` : ""))).join("")
      : [
    invRow("Motor", esc(motorName) + (mo && (mo.hp || mo.setup) ? ` <em class="pinv-soft">· ${esc([mo.hp ? mo.hp + " hp" : "", mo.setup && mo.setup !== "Single" ? mo.setup.toLowerCase() : ""].filter(Boolean).join(" "))}</em>` : "")),
    serial ? invRow("Serial #", `<span class="pinv-mono">${esc(serial)}</span>${/^(temp-sn|aom-temp)/i.test(serial) ? ' <em class="pinv-soft">(temporary)</em>' : ""}`) : "",
    (mo && mo.family) || j.family ? invRow("Engine family", `<span class="pinv-mono">${esc((mo && mo.family) || j.family)}</span>`) : "",
    j.year && !(mo && mo.year) ? invRow("Built", esc(j.year)) : "",
    engineHours ? invRow("Engine hours", esc(engineHours)) : ""
      ].join("")
  ].join("");
  const invMotorCount = (typeof invRecordMotorList === "function") ? invRecordMotorList(j).length : (motorName ? 1 : 0);
  const hasBoatInv = !!boatName, hasMotorInv = invMotorCount > 0 || !!motorName;
  const vesselTitle = hasBoatInv && hasMotorInv ? (invMotorCount > 1 ? "Boat and motors" : "Boat and motor") : (hasBoatInv ? "Boat" : "Motor");

  // Service details
  const tsDates = m.ts.map(t => t.date).filter(Boolean);
  const workRange = tsDates.length ? (tsDates[0] === tsDates[tsDates.length - 1] ? invDateOnly(tsDates[0]) : invDateOnly(tsDates[0]) + " – " + invDateOnly(tsDates[tsDates.length - 1])) : "";
  const service = [
    invRow("Assigned tech", esc(j.assignedTo || "AOM Shop")),
    m.techs.length > 1 ? invRow("Also worked", esc(m.techs.filter(t => t !== j.assignedTo).join(", "))) : "",
    invRow("Received", esc(invDateOnly(j.received))),
    invRow("Scheduled", esc(j.schedule && j.schedule.start ? invDateOnly(j.schedule.start) : "")),
    invRow(tsDates.length && tsDates[0] === tsDates[tsDates.length - 1] && tsDates[0] === m.done ? "Completed" : "Work dates", esc(workRange)),
    m.done && !(tsDates.length && tsDates[0] === tsDates[tsDates.length - 1] && tsDates[0] === m.done) ? invRow("Completed", esc(invDateOnly(m.done))) : "",
    m.approval ? invRow("Approved", esc(invDateOnly(m.approval.when)) + (m.approval.how ? ` <em class="pinv-soft">· ${esc(m.approval.how.toLowerCase())}</em>` : "") + (m.approval.who && m.approval.who !== j.customerName ? ` <em class="pinv-soft">· ${esc(m.approval.who)}</em>` : "")) : ""
  ].join("");

  // Line tables
  const partsTable = m.partRows.length ? `
  <section class="pinv-section">
    <table class="pinv-table pinv-parts">
      <colgroup><col style="width:4%"><col style="width:17%"><col><col style="width:8%"><col style="width:13%"><col style="width:14%"></colgroup>
      <thead>
        <tr class="pinv-cap"><th colspan="6"><span>Parts</span><em>${m.partRows.length} line${m.partRows.length === 1 ? "" : "s"}</em></th></tr>
        <tr><th class="c">#</th><th>Part number</th><th>Description</th><th class="r">Qty</th><th class="r">Unit price</th><th class="r">Amount</th></tr>
      </thead>
      <tbody>${m.partRows.map((r, i) => `
        <tr>
          <td class="c pinv-idx">${i + 1}</td>
          <td>${r.num ? `<span class="pinv-mono">${esc(r.num)}</span>` : ""}</td>
          <td>${esc(r.desc)}${r.flag ? `<span class="pinv-flag ${r.flag.cls}">${esc(r.flag.text)}</span>` : ""}</td>
          <td class="r num">${invNum(r.qty, r.qty % 1 ? 2 : 0)}</td>
          <td class="r num">${r.noPrice ? `<span class="pinv-soft">No charge</span>` : money0(r.unit)}</td>
          <td class="r num">${money0(r.amt)}</td>
        </tr>`).join("")}
      </tbody>
      <tfoot><tr><td colspan="5" class="r">Parts subtotal</td><td class="r num">${money0(m.partsSum)}</td></tr></tfoot>
    </table>
  </section>` : "";

  const laborHrsLabel = ranged
    ? invHoursRange(m.laborHrs, m.laborHrsMax, true) + " hours estimated"
    : (kind === "invoice" ? invHours(m.laborRows.reduce((s, r) => s + r.hrs, 0)) + " hours billed" : invHours(m.laborHrs) + " hours");
  const laborTable = m.laborRows.length ? `
  <section class="pinv-section">
    <table class="pinv-table pinv-labor">
      <colgroup><col style="width:4%"><col><col style="width:${ranged ? "12%" : "14%"}"><col style="width:${ranged ? "12%" : "13%"}"><col style="width:${ranged ? "14%" : "15%"}"><col style="width:${ranged ? "22%" : "16%"}"></colgroup>
      <thead>
        <tr class="pinv-cap"><th colspan="6"><span>Labor</span><em>${laborHrsLabel}</em></th></tr>
        <tr><th class="c">#</th><th>Description</th><th>Technician</th><th class="r">Hours</th><th class="r">Rate</th><th class="r">Amount</th></tr>
      </thead>
      <tbody>${m.laborRows.map((r, i) => `
        <tr>
          <td class="c pinv-idx">${i + 1}</td>
          <td>${esc(r.desc)}${kind === "invoice" && Math.abs(r.hrs - r.quoted) > 0.001 && r.quoted ? `<span class="pinv-sub">Quoted ${invHours(r.quoted)} hrs · billed ${invHours(r.hrs)} hrs</span>` : (r.hasRange ? `<span class="pinv-sub">${invHoursRange(r.hrs, r.hrsMax, true)} hrs</span>` : "")}</td>
          <td>${esc(r.tech)}</td>
          <td class="r num">${r.hasRange ? invHoursRange(r.hrs, r.hrsMax, true) : invHours(r.hrs)}</td>
          <td class="r num"><span class="pinv-ratename">${esc(r.rateName)}</span> ${money0(r.rate)}<span class="pinv-unit">/hr</span></td>
          <td class="r num">${invMoneyRange(r.amt, r.amtMax, r.hasRange)}</td>
        </tr>`).join("")}
      </tbody>
      <tfoot><tr><td colspan="5" class="r">Labor subtotal</td><td class="r num">${invMoneyRange(m.laborTotal, m.laborTotalMax, ranged)}</td></tr></tfoot>
    </table>
  </section>` : "";

  const servicesTable = m.serviceRows.length ? `
  <section class="pinv-section">
    <table class="pinv-table pinv-services">
      <colgroup><col style="width:4%"><col><col style="width:8%"><col style="width:13%"><col style="width:14%"></colgroup>
      <thead>
        <tr class="pinv-cap"><th colspan="5"><span>Services and shop charges</span><em>${m.serviceRows.length} line${m.serviceRows.length === 1 ? "" : "s"}</em></th></tr>
        <tr><th class="c">#</th><th>Description</th><th class="r">Qty</th><th class="r">Unit price</th><th class="r">Amount</th></tr>
      </thead>
      <tbody>${m.serviceRows.map((r, i) => `
        <tr>
          <td class="c pinv-idx">${i + 1}</td>
          <td>${esc(r.desc)}</td>
          <td class="r num">${invNum(r.qty, r.qty % 1 ? 2 : 0)}</td>
          <td class="r num">${money0(r.unit)}</td>
          <td class="r num">${money0(r.amt)}</td>
        </tr>`).join("")}
      </tbody>
      <tfoot><tr><td colspan="4" class="r">Services subtotal</td><td class="r num">${money0(m.servicesSum)}</td></tr></tfoot>
    </table>
  </section>` : "";

  const noLines = !m.partRows.length && !m.laborRows.length && !m.serviceRows.length
    ? `<section class="pinv-section"><p class="pinv-soft">No parts, labor, or services on this record.</p></section>` : "";

  // Payments ledger
  const allPays = (j.payments || []).slice().sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const kindName = k => k === "deposit" ? "Deposit" : k === "credit" ? "Credit" : k === "fee" ? "Card fee" : "Payment";
  const ledger = `
  <section class="pinv-section pinv-ledger-wrap">
    <table class="pinv-table pinv-ledger">
      <colgroup><col style="width:17.5%"><col style="width:13.5%"><col style="width:11%"><col><col style="width:18.5%"></colgroup>
      <thead>
        <tr class="pinv-cap"><th colspan="5"><span>Deposits and payments received</span><em>${allPays.length ? allPays.length + " recorded" : "None yet"}</em></th></tr>
        <tr><th>Date</th><th>Type</th><th>Method</th><th>Note</th><th class="r">Amount</th></tr>
      </thead>
      <tbody>${allPays.length ? allPays.map(p => `
        <tr${p.kind === "fee" ? " data-testid=\"card-fee-line\"" : ""}>
          <td class="num">${esc(invDateOnly(p.date))}</td>
          <td><span class="pinv-kind ${esc(p.kind || "payment")}">${esc(kindName(p.kind))}</span></td>
          <td>${esc(p.method || "")}</td>
          <td class="pinv-soft-cell">${esc(p.note || "")}</td>
          <td class="r num">${money0(p.amount)}</td>
        </tr>`).join("") : `<tr><td colspan="5" class="pinv-soft">No deposits or payments have been recorded on this invoice.</td></tr>`}
      </tbody>
      ${allPays.length ? `<tfoot>
        <tr><td colspan="4" class="r">Total received</td><td class="r num">${money0(m.depSum + m.paySum)}</td></tr>
        ${m.feeSum ? `<tr><td colspan="4" class="r">Card fees collected</td><td class="r num">${money0(m.feeSum)}</td></tr>` : ""}
      </tfoot>` : ""}
    </table>
  </section>`;

  // Work performed
  const workItems = m.ts.filter(t => (t.notes || "").trim()).map(t => `<li><span class="pinv-wdate">${esc(invDateOnly(t.date))}</span><span class="pinv-wtech">${esc(t.tech || "")}</span><span class="pinv-wtext">${esc(t.notes)}</span></li>`).join("");
  const merged = (j.mergedFrom || []).map(x => `<li><span class="pinv-wdate">${esc(invDateOnly(x.at))}</span><span class="pinv-wtech">Merged</span><span class="pinv-wtext">${esc(x.summary || "")}</span></li>`).join("");
  const groups = (j.workGroups || []).length ? `<span class="pinv-groups">${j.workGroups.map(g => `<span>${esc(g)}</span>`).join("")}</span>` : "";
  const workNote = (j.note || "").trim() ? `<p class="pinv-worknote">${esc(j.note)}</p>` : "";

  const preTax = m.subtotal + ((m.addons && (m.addons.supplies + m.addons.environmental)) || 0);
  const preTaxMax = m.subtotalMax + ((m.addonsMax && (m.addonsMax.supplies + m.addonsMax.environmental)) || 0);
  const totals = `
    <div class="pinv-totals">
      ${m.partRows.length ? `<div class="pinv-trow"><span>Parts <em class="pinv-soft">(${m.partRows.length} line${m.partRows.length === 1 ? "" : "s"})</em></span><span class="num">${money0(m.partsSum)}</span></div>` : ""}
      ${m.laborRows.length ? `<div class="pinv-trow"><span>Labor <em class="pinv-soft">(${ranged ? invHoursRange(m.laborHrs, m.laborHrsMax, true) : invHours(m.laborRows.reduce((s, r) => s + r.hrs, 0))} hrs)</em></span><span class="num">${invMoneyRange(m.laborTotal, m.laborTotalMax, ranged)}</span></div>` : ""}
      ${m.serviceRows.length ? `<div class="pinv-trow"><span>Services and shop charges</span><span class="num">${money0(m.servicesSum)}</span></div>` : ""}
      ${m.addons && m.addons.suppliesOn ? `<div class="pinv-trow"><span>${esc(m.addons.suppliesLabel)}</span><span class="num">${invMoneyRange(m.addons.supplies, m.addonsMax && m.addonsMax.supplies, ranged)}</span></div>` : ""}
      ${m.addons && m.addons.envOn ? `<div class="pinv-trow"><span>${esc(m.addons.envLabel)}</span><span class="num">${invMoneyRange(m.addons.environmental, m.addonsMax && m.addonsMax.environmental, ranged)}</span></div>` : ""}
      <div class="pinv-trow pinv-rule"><span>Subtotal</span><span class="num">${invMoneyRange(preTax, preTaxMax, ranged)}</span></div>
      <div class="pinv-trow"><span>${esc((m.addons && m.addons.taxLabel) || "Sales tax")} <em class="pinv-soft">${m.addons && m.addons.taxEnabled ? ((m.taxRate ? m.taxRate + "%" : "") + (m.addons.taxAppliesNote || "")) : "(none applied)"}</em></span><span class="num">${money0(m.tax)}</span></div>
      <div class="pinv-trow pinv-total"><span>${kind === "invoice" ? "Invoice total" : "Estimated total"}</span><span class="num" data-testid="doc-print-total">${invMoneyRange(m.total, m.totalMax, ranged)}</span></div>
      ${m.cardPct > 0 ? `<div class="pinv-cardnote" data-testid="card-fee-note">Card payments add a ${esc(String(m.cardPct))}% fee: ${invMoneyRange(m.cardFeeOnTotal, m.cardFeeOnTotalMax, ranged)} <em>(total by card ${invMoneyRange(m.totalByCard, m.totalByCardMax, ranged)})</em></div>` : ""}
      ${kind === "quote" ? `<div class="pinv-trow pinv-deposit" data-testid="quote-deposit"><span>Estimated deposit required to schedule</span><span class="num">${money0(m.depositRequired)}</span></div>` : ""}
      ${kind === "invoice" ? `<div class="pinv-trow"><span>Less deposits</span><span class="num">${m.depSum ? "−" + money0(m.depSum) : money0(0)}</span></div>
      <div class="pinv-trow"><span>Less payments</span><span class="num">${m.paySum ? "−" + money0(m.paySum) : money0(0)}</span></div>
      <div class="pinv-due ${m.statusCls}"><span>${esc(dueLabel)}</span><strong class="num">${dueValue}</strong></div>
      ${!m.draft && m.due <= 0.005 ? `<p class="pinv-paidnote">Paid in full${m.due < -0.005 ? ". A credit of " + money0(-m.due) + " stays on the customer’s account." : ". Thank you!"}</p>` : ""}` : `<div class="pinv-due ${m.statusCls}"><span>${esc(dueLabel)}</span><strong class="num">${dueValue}</strong></div>`}
    </div>`;

  const termsHtml = m.terms.split(/\n+/).filter(s => s.trim()).map(s => `<li>${esc(s.trim())}</li>`).join("");

  const title = kind === "estimate" ? "Estimate" : kind === "quote" ? "Quote" : (m.draft ? "Invoice preview" : "Invoice");
  const docNo = kind === "estimate" ? m.estNumber : kind === "quote" ? m.quoteNumber : m.invNumber;
  const strip = kind === "estimate" ? `
      ${invCell("Estimate #", esc(m.estNumber), "key")}
      ${invCell("Date", esc(fmtDate(m.invDate)))}
      ${invCell("Valid through", esc(fmtDate(m.validThrough)))}
      ${invCell("Account #", esc(c.customerNumber || j.customerNumber || ""))}
      ${invCell("Received", esc(invDateOnly(j.received)))}` : kind === "quote" ? `
      ${invCell("Quote #", esc(m.quoteNumber), "key")}
      ${invCell("Date", esc(fmtDate(m.invDate)))}
      ${invCell("Valid until", esc(fmtDate(m.validThrough)))}
      ${invCell("Account #", esc(c.customerNumber || j.customerNumber || ""))}
      ${invCell("Deposit to schedule", money0(m.depositRequired))}` : `
      ${invCell("Invoice #", esc(m.invNumber), "key")}
      ${invCell("Invoice date", esc(fmtDate(m.invDate)))}
      ${invCell("Terms", esc(m.termsLabel))}
      ${invCell("Due date", esc(fmtDate(m.dueDate)))}
      ${invCell("Account #", esc(c.customerNumber || j.customerNumber || ""))}
      ${invCell("Sales order #", esc(m.soNumber))}
      ${invCell("Quote #", esc(m.quoteNumber))}`;
  const banner = kind === "estimate"
    ? `<p class="pinv-banner" data-testid="est-banner">Non-binding estimate — final price may vary based on inspection and parts availability. Valid for 30 days (through ${esc(fmtDate(m.validThrough))}).</p>`
    : (kind === "quote" ? `<p class="pinv-banner pinv-banner-quote" data-testid="quote-banner">This quote is valid until ${esc(fmtDate(m.validThrough))}.</p>` : "");

  return `
  <article class="pinv pinv-${m.statusCls} pinv-kind-${kind}" data-invoice="${esc(docNo)}" data-doc-kind="${kind}">
    ${m.draft && kind === "invoice" ? `<div class="pinv-watermark" aria-hidden="true">DRAFT</div>` : ""}
    <header class="pinv-head">
      <div class="pinv-brand">
        ${co.logo ? `<img class="pinv-logo" src="${esc(co.logo)}" alt="">` : invEmblem()}
        <div class="pinv-co">
          <h1>${esc(co.businessName || "American Outboard Motors")}</h1>
          <p class="pinv-tag">Marine service and repair</p>
          ${coAddr.length ? `<p>${coAddr.map(esc).join("<br>")}</p>` : ""}
          ${contact.length ? `<p>${contact.join(" · ")}</p>` : ""}
          ${co.hours ? `<p>Hours: ${esc(co.hours)}</p>` : ""}
          ${co.hoursNote ? `<p>${esc(co.hoursNote)}</p>` : ""}
        </div>
      </div>
      <div class="pinv-title">
        ${kind === "invoice" && !m.draft && m.statusCls === "paid" ? `<div class="pinv-stamp" aria-hidden="true"><span>PAID</span><small>${esc(invDateOnly(allPays.length ? allPays[allPays.length - 1].date : m.invDate))}</small></div>` : ""}
        <h2>${title}</h2>
        <span class="pinv-pill ${m.statusCls}">${esc(m.status)}</span>
        <div class="pinv-statusamt"><span>${esc(dueLabel)}</span><strong class="num">${dueValue}</strong></div>
      </div>
    </header>
    <div class="pinv-flagbar" aria-hidden="true"><i></i><i></i><i></i></div>
    <div class="pinv-strip pinv-strip-${kind}">
      ${strip}
    </div>
    ${banner}

    <div class="pinv-boxes${vessel ? "" : " pinv-boxes-2"}">
      <section class="pinv-box">
        <h3>Bill to</h3>
        <p class="pinv-billname">${esc(j.customerName || c.name || "")}</p>
        ${custAddr.length ? `<p>${custAddr.map(esc).join("<br>")}</p>` : ""}
        ${c.phone ? `<p class="pinv-contact"><span>Phone</span>${esc(c.phone)}</p>` : ""}
        ${c.email ? `<p class="pinv-contact"><span>Email</span>${esc(c.email)}</p>` : ""}
      </section>
      ${vessel ? `<section class="pinv-box">
        <h3>${vesselTitle}</h3>
        ${vessel}
      </section>` : ""}
      <section class="pinv-box">
        <h3>Service details</h3>
        ${service}
      </section>
    </div>

    ${partsTable}
    ${laborTable}
    ${servicesTable}
    ${noLines}

    <div class="pinv-sumgrid">
      <div class="pinv-sumleft">
        <section class="pinv-box pinv-work">
          <h3>${kind === "invoice" ? "Work performed" : "Scope of work"} </h3>
          ${workNote}
          ${kind === "invoice" ? (workItems || merged ? `<ul class="pinv-worklog">${workItems}${merged}</ul>` : `<p class="pinv-soft">Work notes from the technician will appear here.</p>`) : (workNote ? "" : `<p class="pinv-soft">${kind === "quote" ? "Quoted work is listed in the labor, parts, and services above." : "Estimated work is listed in the labor, parts, and services above."}</p>`)}
        </section>
        <section class="pinv-box pinv-notes${m.notes.trim() ? "" : " is-empty"}">
          <h3>Notes for the customer</h3>
          <div class="pinv-editable" data-edit="notes" data-placeholder="Add a note for this ${kind === "invoice" ? "invoice" : kind} (optional).">${esc(m.notes)}</div>
        </section>
        ${kind === "invoice" || (m.depSum || m.paySum) ? ledger : ""}
      </div>
      ${totals}
    </div>

    <section class="pinv-box pinv-terms">
      <h3>Terms and conditions <em class="pinv-h3note">Standard wording — the shop can edit this</em></h3>
      <ol class="pinv-editable" data-edit="terms">${termsHtml}</ol>
      ${(co.paymentMethods && co.paymentMethods.length) ? `<p class="pinv-paymethods">We accept ${esc(co.paymentMethods.join(", ").replace(/, ([^,]*)$/, " and $1"))}.</p>` : ""}
    </section>

    ${kind === "quote" ? `
    <section class="pinv-sign pinv-approve" data-testid="quote-approval">
      <p class="pinv-approve-copy">I authorize American Outboard Motors to perform the work above and agree to the deposit &amp; terms.</p>
      <div class="pinv-signrow">
        <div class="pinv-signline wide"><span>Customer approval signature</span></div>
        <div class="pinv-signline"><span>Printed name</span></div>
        <div class="pinv-signline short"><span>Date</span></div>
      </div>
    </section>` : (kind === "invoice" ? `
    <section class="pinv-sign">
      <div class="pinv-signrow">
        <div class="pinv-signline wide"><span>Customer signature</span><em>I have reviewed the work and charges on this invoice.</em></div>
        <div class="pinv-signline"><span>Printed name</span></div>
        <div class="pinv-signline short"><span>Date</span></div>
      </div>
    </section>` : "")}

    ${kind === "invoice" ? `
    <section class="pinv-stub">
      <div class="pinv-cut"><i></i><span>✂ Please detach and return this part with your payment</span><i></i></div>
      <div class="pinv-stubgrid">
        <div class="pinv-stubco">
          <h4>Payment remittance</h4>
          <p><strong>Checks payable to</strong><br>${esc(co.businessName || "American Outboard Motors")}</p>
          ${coAddr.length ? `<p><strong>Mail or bring to</strong><br>${coAddr.map(esc).join("<br>")}</p>` : ""}
        </div>
        <div class="pinv-stubmeta">
          ${invRow("Invoice #", esc(m.invNumber))}
          ${invRow("Invoice date", esc(fmtDate(m.invDate)))}
          ${invRow("Customer", esc(j.customerName || ""))}
          ${invRow("Account #", esc(c.customerNumber || j.customerNumber || ""))}
          ${invRow("Boat", esc(j.boat || ""))}
        </div>
        <div class="pinv-stubpay">
          <div class="pinv-stubdue ${m.statusCls}"><span>${esc(dueLabel)}</span><strong class="num">${dueValue}</strong></div>
          <div class="pinv-fill"><span>Amount enclosed</span><i>$</i></div>
          <div class="pinv-checks">
            ${(co.paymentMethods || ["Cash", "Check", "Card", "Other"]).map(pm => `<span><b></b>${esc(pm)}${pm === "Check" ? " #" : ""}</span>`).join("")}
          </div>
        </div>
      </div>
    </section>` : ""}

    <footer class="pinv-foot">
      <span>${esc(co.businessName || "American Outboard Motors")}${co.address ? " · " + esc(co.address) : ""}</span>
      <span>${esc(co.footer || "Thank you for your business.")}</span>
    </footer>
  </article>`;
}

/* ---------- Opening the print view ---------- */
function invReviewBilledFromForm() {
  const map = {};
  document.querySelectorAll('#invoice-review-form input[name="billedHours"]').forEach(inp => {
    map[inp.dataset.i] = inp.value;
  });
  return map;
}
function openInvoicePrint(id, opts) {
  opts = opts || {};
  let url = "invoice.html?id=" + encodeURIComponent(id);
  if (opts.fromReview) {
    const map = invReviewBilledFromForm();
    const enc = Object.keys(map).map(k => k + ":" + map[k]).join(",");
    url += "&draft=1" + (enc ? "&bh=" + encodeURIComponent(enc) : "");
  }
  const w = window.open(url, "_blank");
  if (!w) window.location.href = url; // pop-up blocked or single-window wrapper
}
function printInvoice(id) { openInvoicePrint(id); }

/* ---------- Big multi-page example (mock data only) ---------- */
function invSeedBigInvoice() {
  if (typeof jobs === "undefined" || !Array.isArray(jobs)) return false;
  if (!jobs.find(x => x.id === "j-rivera")) return false; // only beside the example data
  if (jobs.find(x => x.id === "j-overhaul")) return false;
  const P = (qty, desc, price, sku, extra) => Object.assign({ qty, desc, price, sku: sku || "", orderStatus: "received" }, extra || {});
  const parts = [
    P(6, "LiquiMoly Marine 4 Stroke Motor Oil SAE 10W-40", 13.99, "LOM 20506", { catalogId: "p1" }),
    P(1, "Sierra Oil filter (Yamaha/Merc common)", 12.49, "18-7902", { catalogId: "p11" }),
    P(1, "Sierra 27 micron fuel filter Yamaha F150+", 38.95, "18-79809", { catalogId: "p12" }),
    P(2, "LiquiMoly Marine High Performance Gear Oil SAE 85W-90", 19.99, "LOM 20536", { catalogId: "p17" }),
    P(1, "Sierra Water Pump Impeller 18-3071", 46.5, "18-3071", { catalogId: "p16" }),
    P(4, "NGK Spark Plug DCPR6E", 9.25, "", { catalogId: "p13" }),
    P(1, "Lower unit", 1895, "", { generic: true }),
    P(1, "Connecting rod", 214, "", { generic: true }),
    P(1, "Lower unit seal kit", 89.95, ""),
    P(1, "Prop shaft bearing carrier O-ring set", 24.6, ""),
    P(2, "Trim Hose 182116", 42.75, "182116", { catalogId: "p6" }),
    P(3, "Generic Zinc Anode", 14.5, "", { catalogId: "p14" }),
    P(1, "Thermostat and gasket", 41.2, ""),
    P(1, "Water pump housing", 72.4, ""),
    P(2, "Fuel line primer bulb assembly", 28.99, ""),
    P(1, "Sta-Bil Fuel Stabilizer 10 oz", 11.99, "", { catalogId: "p5" }),
    P(1, "Sea Foam Motor Treatment 16 oz", 12.99, "", { catalogId: "p15" }),
    P(8, "Stainless hose clamps", 2.15, ""),
    P(1, "Battery terminal set", 18.5, ""),
    P(1, "Steering cable grease, marine", 9.75, ""),
    P(1, "Anode kit hardware", 0, ""),
    P(2, "Prop nut and washer kit", 16.8, "")
  ];
  const labor = [
    { hours: 1.5, desc: "Diagnose lower unit leak and pressure test", rate: 125, source: "desk", billedHours: 1.5 },
    { hours: 4, desc: "Remove and replace lower unit", rate: 125, source: "desk", billedHours: 4.5 },
    { hours: 6, desc: "Powerhead tear-down and connecting rod replacement", rate: 125, source: "desk", billedHours: 7 },
    { hours: 1, desc: "Water pump and thermostat service", rate: 125, source: "desk", billedHours: 1 },
    { hours: 1, desc: "100-hour service: oil, filters, plugs, gear oil", rate: 125, source: "desk", billedHours: 1 },
    { hours: 1.5, desc: "Bench rebuild of bearing carrier", rate: 100, source: "desk", billedHours: 1.25, tech: "Dora" },
    { hours: 0.5, desc: "Replace trim hoses and bleed trim system", rate: 125, source: "desk", billedHours: 0.5 },
    { hours: 0.5, desc: "Fuel system: primer bulb, stabilizer, treatment", rate: 125, source: "desk", billedHours: 0.5 },
    { hours: 1.5, desc: "Sea trial and final adjustments", rate: 150, source: "desk", billedHours: 1.5, tech: "Dora" }
  ];
  const services = [
    { qty: 1, desc: "Haul-out and launch", amount: 150 },
    { qty: 1, desc: "Shop supplies", amount: 35 },
    { qty: 1, desc: "Used oil and fluid disposal", amount: 15 },
    { qty: 2, desc: "Yard storage while waiting on parts (per week)", amount: 40 }
  ];
  const j = {
    id: "j-overhaul", punchId: "tacoturtle1002", jobNumber: "J-10009",
    customerId: "c-rivera", customerName: "Alex Rivera", customerNumber: "C-10001",
    boat: "Scout 185", motor: "Yamaha F115", year: "", sn: "6EK-104821", family: "",
    boatId: "b-scout", motorId: "m-f115",
    received: "2026-10-02", stage: "Archive", workGroups: ["Diagnose", "Repair", "Service", "Sea Trial"],
    note: "Customer reported water in the gear oil and a knock at idle. Lower unit replaced, connecting rod replaced, and a full 100-hour service done while the motor was apart.",
    labor, services, parts, assignedTo: "Bill",
    schedule: { start: "2026-10-06T08:00", end: "2026-10-06T16:00", note: "Lower unit and powerhead" },
    approvals: [{ who: "Alex Rivera", when: "2026-10-03T14:00:00Z", how: "In person", note: "Approved lower unit replacement and rod repair." }],
    payments: [],
    timesheets: [
      { id: "ts-ov-1", date: "2026-10-06", tech: "Bill", hours: 6, notes: "Pressure tested lower unit; seals failed. Pulled lower unit. Found a knock at idle and opened the powerhead.", needParts: true, extraLabor: true, jobComplete: false, source: "mock" },
      { id: "ts-ov-2", date: "2026-10-07", tech: "Dora", hours: 1.25, notes: "Rebuilt the bearing carrier on the bench.", needParts: false, extraLabor: false, jobComplete: false, source: "mock" },
      { id: "ts-ov-3", date: "2026-10-14", tech: "Bill", hours: 5, notes: "Connecting rod replaced. Powerhead back together and torqued to spec.", needParts: false, extraLabor: false, jobComplete: false, source: "mock" },
      { id: "ts-ov-4", date: "2026-10-15", tech: "Bill", hours: 4, notes: "New lower unit installed. Water pump, thermostat, trim hoses, and 100-hour service done.", needParts: false, extraLabor: false, jobComplete: false, source: "mock" },
      { id: "ts-ov-5", date: "2026-10-16", tech: "Dora", hours: 1.5, notes: "Sea trial: runs clean at all speeds, no water in the gear oil, trim works.", needParts: false, extraLabor: false, jobComplete: true, source: "mock" }
    ],
    mergedFrom: [], jobComplete: true,
    invoicedAt: "2026-10-17T15:00:00Z", invoiceNumber: "INV-10009", archivedAt: "2026-11-21T16:05:00Z",
    created: "2026-10-02T13:00:00Z",
    history: []
  };
  ensureDocShape(j);
  const partsSum = partsTotal(j);
  const depositAmt = Math.round(partsSum * 100) / 100;
  const total = Math.round(jobAmount(j) * 100) / 100;
  const p2 = 1500;
  const p3 = Math.round((total - depositAmt - p2) * 100) / 100;
  j.payments = [
    { id: "pay-ov-dep", date: "2026-10-03", amount: depositAmt, method: "Card", note: "Deposit equal to the parts total.", kind: "deposit" },
    { id: "pay-ov-1", date: "2026-10-24", amount: p2, method: "Check", note: "Check #2217", kind: "payment" },
    { id: "pay-ov-2", date: "2026-11-21", amount: p3, method: "Card", note: "Final payment.", kind: "payment" }
  ];
  j.history = [
    { at: "2026-10-02T13:00:00Z", event: "Estimate created", detail: "Water in gear oil, knock at idle.", by: "Shop" },
    { at: "2026-10-02T16:00:00Z", event: "Promoted to Quote", detail: "", by: "Shop" },
    { at: "2026-10-03T14:00:00Z", event: "Customer approval", detail: "Alex Rivera, in person.", by: "Shop" },
    { at: "2026-10-03T14:10:00Z", event: "Deposit collected", detail: money(depositAmt) + " card (parts total).", by: "Shop" },
    { at: "2026-10-03T14:15:00Z", event: "Promoted to Sales Order", detail: "Assigned to Bill and scheduled.", by: "Shop" },
    { at: "2026-10-16T17:00:00Z", event: "Timesheet added", detail: "Dora, 1.5 hours. Job Complete.", by: "TimeChex (mock)" },
    { at: "2026-10-17T15:00:00Z", event: "Invoice created", detail: "INV-10009. Billed hours set at invoice review.", by: "Shop" },
    { at: "2026-10-24T12:00:00Z", event: "Payment recorded", detail: money(p2) + " check.", by: "Shop" },
    { at: "2026-11-21T16:00:00Z", event: "Payment recorded", detail: money(p3) + " card. Paid in full.", by: "Shop" },
    { at: "2026-11-21T16:05:00Z", event: "Archived", detail: "Paid in full and filed.", by: "Shop" }
  ];
  jobs.push(j);
  return true;
}

if (typeof enrichSeedIfNeeded === "function") {
  const _enrichSeedInvoice = enrichSeedIfNeeded;
  enrichSeedIfNeeded = function(force) {
    const r = _enrichSeedInvoice.apply(this, arguments);
    invSeedBigInvoice();
    return r;
  };
}
try {
  if (!localStorage.getItem("aom_seed_invoice_v1")) {
    if (invSeedBigInvoice()) save();
    localStorage.setItem("aom_seed_invoice_v1", "1");
  }
} catch (e) { console.warn("Invoice example seed skipped", e); }

/* ---------- Buttons inside the CRM ---------- */
function invPrintBtn(id, extraCls, label) {
  return `<button type="button" class="btn ${extraCls || ""}" data-testid="print-invoice" onclick="openInvoicePrint('${id}')">${esc(label || "Print / Save as PDF")}</button>`;
}

if (!document.body || document.body.dataset.view !== "print") {
  if (typeof renderJob === "function") {
    const _renderJobInvoice = renderJob;
    renderJob = function(id) {
      let html = _renderJobInvoice.apply(this, arguments);
      if (typeof html !== "string") return html;
      const j = jobs.find(x => x.id === id);
      if (!j || j.mergedInto) return html;
      const st = docStage(j);
      if (st !== "Invoice" && st !== "Archive") return html;
      const link = `<button type="button" class="more-link" onclick="show('invoice-doc','${j.id}')">Open invoice document</button>`;
      return html.replace(link, link + `<button type="button" class="more-link more-link-strong" data-testid="print-invoice-link" onclick="openInvoicePrint('${j.id}')">Print / Save as PDF</button>`);
    };
  }
  if (typeof renderNextPanel === "function") {
    const _renderNextPanelInvoice = renderNextPanel;
    renderNextPanel = function(j) {
      let html = _renderNextPanelInvoice.apply(this, arguments);
      if (typeof html !== "string" || !j || j.mergedInto) return html;
      const st = docStage(j);
      if (st !== "Invoice") return html;
      const btn = invPrintBtn(j.id, "secondary", "Print / Save as PDF");
      if (html.includes('class="doc-actions"')) return html.replace('<div class="doc-actions" style="justify-content:flex-start;margin-top:0.65rem">', '<div class="doc-actions" style="justify-content:flex-start;margin-top:0.65rem">' + btn);
      return html.replace("</section>", `<div class="doc-actions" style="justify-content:flex-start;margin-top:0.65rem">${btn}</div></section>`);
    };
  }
  if (typeof renderInvoiceReview === "function") {
    const _renderReviewInvoice = renderInvoiceReview;
    renderInvoiceReview = function(id) {
      let html = _renderReviewInvoice.apply(this, arguments);
      if (typeof html !== "string") return html;
      const btn = `<button class="btn secondary" type="button" data-testid="print-invoice-preview" onclick="openInvoicePrint('${id}',{fromReview:true})">Print preview / Save as PDF</button>`;
      return html.split(`<button class="btn" data-testid="create-invoice" type="submit">Create invoice</button>`).join(btn + ` <button class="btn" data-testid="create-invoice" type="submit">Create invoice</button>`);
    };
  }
  if (typeof renderInvoiceDoc === "function") {
    renderInvoiceDoc = function(id) {
      const j = jobs.find(x => x.id === id);
      if (!j) return show("board");
      const st = docStage(j);
      const backView = st === "Archive" ? "archive-doc" : "job";
      if (st !== "Invoice" && st !== "Archive") {
        return `<div class="work-page"><div class="section"><p>An invoice document is created after the invoice review step.</p><button class="btn secondary" onclick="show('job','${j.id}')">Back to record</button></div></div>`;
      }
      return `
      <div class="work-page work-record">
        <div class="job-head">
          <div>
            <button type="button" class="back-link" onclick="show('${backView}','${j.id}')">Back to record</button>
            <p class="crumb"><a href="#" onclick="show('home');return false">Shop Hub</a> / <a href="#" onclick="show('board');return false">Work</a> / ${esc(jobLabel(j))} / Invoice document</p>
          </div>
        </div>
        <div class="inv-doc-bar section">
          <div><h2>Invoice ${esc(j.invoiceNumber || (((typeof shopInvoicePrefix === "function") ? shopInvoicePrefix() : "INV") + "-" + docNum(j)))}</h2><p class="muted-copy">This is exactly what the customer gets. Print it or save it as a PDF from the print view.</p></div>
          <div class="doc-actions">${invPrintBtn(j.id)}</div>
        </div>
        <div class="inv-frame-wrap"><iframe class="inv-frame" title="Invoice ${esc(j.invoiceNumber || "")}" src="invoice.html?id=${encodeURIComponent(j.id)}&embed=1" onload="invSizeFrame(this)"></iframe></div>
      </div>`;
    };
  }
}

function invSizeFrame(fr) {
  try {
    const doc = fr.contentDocument;
    const size = () => { const h = doc.documentElement.scrollHeight; if (h) fr.style.height = h + "px"; };
    size();
    if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(size);
    setTimeout(size, 400);
  } catch (e) { fr.style.height = "1600px"; }
}

/* ---------- Dedicated print view (invoice.html) ---------- */
function invParseBilled(s) {
  if (!s) return null;
  const map = {};
  String(s).split(",").forEach(pair => {
    const [k, v] = pair.split(":");
    if (k !== undefined && v !== undefined && v !== "") map[k] = v;
  });
  return map;
}
function invBootPrintView() {
  const params = new URLSearchParams(location.search);
  const id = params.get("id");
  if (params.get("embed") === "1") document.body.classList.add("pinv-embed");
  const root = document.getElementById("pinv-root");
  const j = (typeof jobs !== "undefined" ? jobs : []).find(x => x.id === id);
  if (!j) {
    root.innerHTML = `<div class="pinv-missing"><h1>Document not found</h1><p>Open this page from an estimate, quote, or invoice in the CRM.</p><a href="index.html">Back to the CRM</a></div>`;
    return;
  }
  const opts = { draft: params.get("draft") === "1", billed: invParseBilled(params.get("bh")) };
  const render = () => {
    root.innerHTML = renderPrintableInvoice(j, opts);
    const m = invoiceModel(j, opts);
    const kind = m.kind || "invoice";
    const docNo = kind === "estimate" ? m.estNumber : kind === "quote" ? m.quoteNumber : m.invNumber;
    const kindTitle = kind === "estimate" ? "Estimate " + docNo : kind === "quote" ? "Quote " + docNo : (m.draft ? "Invoice preview" : "Invoice " + m.invNumber);
    document.title = kindTitle + " — " + (j.customerName || "") + " — American Outboard Motors";
    const label = kindTitle + " · " + (j.customerName || "");
    let st = document.getElementById("pinv-page-style");
    if (!st) { st = document.createElement("style"); st.id = "pinv-page-style"; document.head.appendChild(st); }
    const q = s => '"' + String(s).replace(/["\\]/g, "") + '"';
    const coName = (invCompany().businessName || "American Outboard Motors");
    st.textContent = `@page { @top-left { content: ${q(label + " (continued)")}; } @bottom-left { content: ${q(coName + " · " + kindTitle)}; } } @page :first { @top-left { content: none; } }`;
    const tb = document.getElementById("pinv-toolbar-title");
    if (tb) tb.textContent = label;
    const back = document.getElementById("pinv-back");
    if (back) back.onclick = () => { if (window.opener && !window.opener.closed) { window.close(); } else { location.href = "index.html"; } };
  };
  render();
  window.invRerender = render;
  window.invCurrentJob = j;
}

function invToggleEdit() {
  const on = !document.body.classList.contains("pinv-editing");
  const els = document.querySelectorAll(".pinv-editable");
  const btn = document.getElementById("pinv-edit");
  if (on) {
    document.body.classList.add("pinv-editing");
    els.forEach(el => el.setAttribute("contenteditable", "true"));
    if (btn) btn.textContent = "Save notes and terms";
    const first = document.querySelector('.pinv-editable[data-edit="notes"]');
    if (first) first.focus();
  } else {
    const j = window.invCurrentJob;
    const notesEl = document.querySelector('.pinv-editable[data-edit="notes"]');
    const termsEl = document.querySelector('.pinv-editable[data-edit="terms"]');
    if (j && notesEl) {
      const text = notesEl.innerText.trim();
      if (text !== String(j.invoiceNotes || "")) {
        j.invoiceNotes = text;
        invSaveJobFields(j.id, text);
      }
    }
    if (termsEl) {
      const items = [...termsEl.querySelectorAll("li")].map(li => li.innerText.trim()).filter(Boolean);
      const text = items.length ? items.join("\n") : termsEl.innerText.trim();
      invSaveCompanyField("invoiceTerms", text === INV_DEFAULT_TERMS ? "" : text);
    }
    document.body.classList.remove("pinv-editing");
    if (btn) btn.textContent = "Edit notes and terms";
    if (window.invRerender) window.invRerender();
  }
}
/* Write only this record's note, re-reading storage first, so a print tab
   that has been open a while never overwrites newer work from the CRM tab. */
function invSaveJobFields(id, text) {
  const entry = { at: nowISO(), event: "Invoice notes updated", detail: text ? text.slice(0, 120) : "Cleared.", by: "Shop" };
  ["aom_docs", "aom_jobs"].forEach(key => {
    try {
      const arr = JSON.parse(localStorage.getItem(key) || "[]");
      const rec = Array.isArray(arr) && arr.find(x => x && x.id === id);
      if (!rec) return;
      rec.invoiceNotes = text;
      rec.history = rec.history || [];
      rec.history.push(entry);
      localStorage.setItem(key, JSON.stringify(arr));
    } catch (e) { console.warn("Could not save invoice notes", e); }
  });
}
function invResetTerms() {
  if (!confirm("Put the standard terms and conditions back on every invoice?")) return;
  invSaveCompanyField("invoiceTerms", "");
  if (window.invRerender) window.invRerender();
}

if (document.body && document.body.dataset.view === "print") {
  invBootPrintView();
}

if ((!document.body || document.body.dataset.view !== "print") && typeof renderArchiveDoc === "function") {
  const _renderArchiveDocInvoice = renderArchiveDoc;
  renderArchiveDoc = function(id) {
    let html = _renderArchiveDocInvoice.apply(this, arguments);
    if (typeof html !== "string") return html;
    const j = jobs.find(x => x.id === id);
    if (!j || j.mergedInto) return html;
    const link = `<button type="button" class="more-link" onclick="show('invoice-doc','${j.id}')">Open invoice document</button>`;
    return html.replace(link, link + `<button type="button" class="more-link more-link-strong" data-testid="print-invoice-link" onclick="openInvoicePrint('${j.id}')">Print / Save as PDF</button>`);
  };
}
