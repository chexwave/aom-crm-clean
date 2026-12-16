/* American Outboard Motors — Shop Hub tiles, calendar, techs, company, inventory */

const INV_STATUSES = ["untracked", "in stock", "low", "out", "on order", "needs ordering"];
const DEFAULT_TECH_LINKS = [
  { id: "lnk-yamaha", category: "Manufacturer", label: "Yamaha Outboards", url: "https://yamahaoutboards.com/" },
  { id: "lnk-mercury", category: "Manufacturer", label: "Mercury Marine", url: "https://www.mercurymarine.com/" },
  { id: "lnk-suzuki", category: "Manufacturer", label: "Suzuki Marine", url: "https://www.suzukimarine.com/" },
  { id: "lnk-honda", category: "Manufacturer manuals", label: "Honda Marine manuals", url: "" },
  { id: "lnk-parts", category: "Parts suppliers", label: "Add a parts supplier", url: "" }
];

function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw);
  } catch (e) { /* ignore */ }
  return fallback;
}
function saveJSON(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* ignore */ }
}

function companyData() {
  const saved = loadJSON("aom_company", {});
  return Object.assign({
    businessName: "American Outboard Motors",
    phone: "",
    email: "",
    website: "",
    hours: "",
    address: "12611 Ocean Gateway, Cordova, MD 21625",
    notes: "",
    files: [],
    folders: [],
    links: []
  }, saved);
}

function loadTechLinks() {
  const saved = loadJSON("aom_tech_links", null);
  return Array.isArray(saved) && saved.length ? saved : DEFAULT_TECH_LINKS.map(l => Object.assign({}, l));
}
function loadCalEvents() { return loadJSON("aom_calendar_events", []) || []; }

function ensurePartInventory(p) {
  if (!p) return p;
  if (p.qtyOnHand == null || p.qtyOnHand === "") p.qtyOnHand = 0;
  if (p.reorderPoint == null) p.reorderPoint = "";
  if (!p.inventoryStatus) p.inventoryStatus = "untracked";
  return p;
}
function inventoryStatus(p) {
  ensurePartInventory(p);
  if (p.inventoryStatus && p.inventoryStatus !== "auto" && p.inventoryStatus !== "untracked") return p.inventoryStatus;
  const qty = parseFloat(p.qtyOnHand) || 0;
  const rp = p.reorderPoint;
  const hasReorder = rp !== "" && rp != null && !isNaN(parseFloat(rp));
  if (hasReorder) {
    if (qty <= 0) return "out";
    if (qty <= parseFloat(rp)) return "low";
    return "in stock";
  }
  if (qty > 0) return "in stock";
  return "untracked";
}
function inventoryLabel(s) {
  return s === "untracked" ? "Not tracked yet" : s;
}

function openDoc(id) {
  const j = jobs.find(x => x.id === id);
  if (!j) return show("board");
  if (docStage(j) === "Archive") show("archive-doc", id);
  else show("job", id);
}

function docChips(j) {
  const chips = [`<span class="sub-badge">${esc(subState(j))}</span>`];
  if (typeof tcxBalanceBadge === "function" && tcxBalanceBadge(j)) chips.push(tcxBalanceBadge(j));
  if (partsNeedOrdering(j) && docStage(j) !== "Archive") chips.push(`<span class="sub-badge flag">Parts need ordering</span>`);
  return chips.join(" ");
}

function scheduledEvents() {
  const out = [];
  jobs.filter(j => !j.mergedInto).forEach(j => {
    const start = j.schedule && j.schedule.start;
    if (!start) return;
    const stage = docStage(j);
    if (stage === "Archive" || stage === "Estimate") return;
    out.push({
      kind: "sales-order",
      id: j.id,
      start: start,
      end: (j.schedule && j.schedule.end) || "",
      title: (j.customerName || "Work") + " — " + (j.boat || jobLabel(j)),
      detail: jobLabel(j) + (j.assignedTo ? " · " + j.assignedTo : "") + (j.schedule.note ? " · " + j.schedule.note : ""),
      tech: j.assignedTo || "",
      j
    });
  });
  loadCalEvents().forEach(e => {
    out.push({
      kind: "shop",
      id: e.id,
      start: e.start,
      end: e.end || "",
      title: e.title || "Shop event",
      detail: e.note || "",
      tech: e.tech || "",
      event: e
    });
  });
  out.sort((a, b) => String(a.start).localeCompare(String(b.start)));
  return out;
}

function techNextEvent(tech) {
  const now = new Date();
  const mine = scheduledEvents().filter(e => e.tech === tech && docStage(e.j || {}) !== "Invoice");
  const assigned = jobs.filter(j => !j.mergedInto && j.assignedTo === tech && docStage(j) !== "Archive" && docStage(j) !== "Invoice");
  const active = assigned.filter(j => subState(j) === "In progress");
  // Prefer a scheduled event that is happening now
  const current = mine.find(e => {
    const s = new Date(e.start);
    const end = e.end ? new Date(e.end) : new Date(s.getTime() + 4 * 3600000);
    return !isNaN(s) && s <= now && now <= end;
  });
  if (current) return { kind: "active", label: "Now", event: current, j: current.j };
  // Next future scheduled event
  const future = mine.find(e => new Date(e.start) >= now);
  if (future) return { kind: "next", label: "Next", event: future, j: future.j };
  // In-progress work with a past start, or no start
  if (active.length) {
    const j = active[0];
    const ev = mine.find(e => e.j && e.j.id === j.id);
    return { kind: "active", label: "In progress", event: ev || null, j };
  }
  const queued = assigned.find(j => subState(j) === "Needs scheduling" || subState(j) === "Ready for invoicing");
  if (queued) return { kind: "waiting", label: subState(queued), event: null, j: queued };
  return { kind: "none", label: "No scheduled work", event: null, j: null };
}

function soFlaggedParts() {
  const items = [];
  jobs.filter(j => docStage(j) === "Sales Order" && !j.mergedInto).forEach(j => {
    (j.parts || []).forEach(p => {
      const st = partOrderStatus(p);
      if (st === "needs-ordering" || st === "ordered") {
        items.push({ j, p, status: st });
      }
    });
  });
  return items;
}

function quoteEstimateParts() {
  const items = [];
  jobs.filter(j => !j.mergedInto && (docStage(j) === "Estimate" || docStage(j) === "Quote")).forEach(j => {
    (j.parts || []).forEach(p => {
      if (!(p.desc || "").trim() && !p.sku && !p.catalogId) return;
      items.push({ j, p, status: partOrderStatus(p) });
    });
  });
  return items;
}

function normPartKey(s) {
  return String(s || "").trim().toLowerCase().replace(/\s+/g, " ");
}

function findCatalogMatch(line) {
  if (!line) return null;
  if (line.catalogId) {
    const byId = parts.find(p => p.id === line.catalogId);
    if (byId) return byId;
  }
  const sku = String(line.sku || line.partNo || "").trim().toLowerCase();
  if (sku) {
    const bySku = parts.find(p => String(p.sku || "").trim().toLowerCase() === sku);
    if (bySku) return bySku;
  }
  const desc = normPartKey(line.desc);
  if (!desc) return null;
  const exact = parts.find(p => {
    const d = normPartKey(p.description);
    const name = normPartKey((p.brand || "") + " " + (p.productName || ""));
    const product = normPartKey(p.productName);
    const nameSku = normPartKey(name + " " + (p.sku || ""));
    return desc === d || desc === name || desc === product || desc === nameSku;
  });
  if (exact) return exact;
  if (sku) return null;
  // A catalog SKU written into the description, e.g. "Trim Hose 182116"
  return parts.find(p => {
    const ps = String(p.sku || "").trim();
    if (ps.length < 3) return false;
    const re = new RegExp("(^|[^a-z0-9])" + ps.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "([^a-z0-9]|$)", "i");
    return re.test(line.desc || "");
  }) || null;
}

function isUnlistedPart(line) {
  return !!(line && normPartKey(line.desc)) && !findCatalogMatch(line);
}

function unlistedPartGroups() {
  const map = new Map();
  jobs.filter(j => !j.mergedInto && docStage(j) !== "Archive").forEach(j => {
    (j.parts || []).forEach((p, i) => {
      if (!isUnlistedPart(p)) return;
      const key = normPartKey(p.desc);
      if (!map.has(key)) map.set(key, { key, desc: (p.desc || "").trim(), sku: p.sku || p.partNo || "", lines: [] });
      const g = map.get(key);
      if (!g.sku && (p.sku || p.partNo)) g.sku = p.sku || p.partNo;
      g.lines.push({ j, p, i });
    });
  });
  return [...map.values()].sort((a, b) => a.desc.localeCompare(b.desc));
}

/* ---------- Hub ---------- */
function renderHome() {
  const open = jobs.filter(j => docStage(j) !== "Archive" && !j.mergedInto);
  const archived = jobs.filter(j => docStage(j) === "Archive");
  const byStage = s => (s === "Archive" ? archived : open.filter(j => docStage(j) === s));

  function sortPipeline(stage, list) {
    const copy = list.slice();
    const rank = j => {
      const sub = subState(j);
      const order = ["Ready for invoicing", "Waiting deposit", "Waiting approval", "Needs scheduling", "Partially paid", "Awaiting payment", "In progress", "Ready to quote", "Draft"];
      let r = order.indexOf(sub);
      if (r < 0) r = 50;
      if (partsNeedOrdering(j)) r -= 0.2;
      return r;
    };
    copy.sort((a, b) => rank(a) - rank(b) || String(b.received || "").localeCompare(String(a.received || "")));
    return copy;
  }

  const pipeline = STAGES.map(stage => {
    const list = sortPipeline(stage, byStage(stage));
    const rows = list.length ? list.map(j => {
      const line2 = [j.boat || "", j.motor || ""].filter(Boolean).join(" · ") || "No boat or motor yet";
      return `<button type="button" class="pipe-item" onclick="event.stopPropagation(); openDoc('${j.id}')">
        <span class="pipe-item-name">${esc(j.customerName || "No customer yet")}</span>
        <span class="pipe-item-meta">${esc(line2)}</span>
        <span class="pipe-item-id">${esc(jobLabel(j))}</span>
        <span class="pipe-item-chips">${docChips(j)}</span>
      </button>`;
    }).join("") : `<p class="pipe-empty">None right now.</p>`;
    return `<section class="pipe-card pipe-box" data-testid="pipe-${stage}">
      <div class="pipe-box-head">
        <span class="pipe-name">${esc(stage)}</span>
        <span class="pipe-count">${list.length}</span>
      </div>
      <div class="pipe-scroll-wrap">
        <div class="pipe-scroll" role="list">${rows}</div>
        <div class="pipe-rail" aria-hidden="true"><div class="pipe-thumb"></div></div>
      </div>
    </section>`;
  }).join("");

  const flagged = soFlaggedParts();
  const eqParts = quoteEstimateParts();
  const eqCount = eqParts.length;
  const catalogWatch = parts.filter(p => ["low", "out", "on order", "needs ordering"].includes(inventoryStatus(p)));
  const attentionCount = open.filter(j => {
    const sub = subState(j);
    return ["Waiting approval", "Waiting deposit", "Needs scheduling", "Ready for invoicing", "Awaiting payment", "Partially paid"].includes(sub) || partsNeedOrdering(j);
  }).length;
  const unpriced = parts.filter(p => needsPrice(p)).length;

  const techRows = shopTechs(true).map(tech => {
    const next = techNextEvent(tech);
    let when = "";
    let what = next.label;
    if (next.event) {
      when = fmtWhen(next.event.start);
      what = next.event.title;
    } else if (next.j) {
      what = (next.j.customerName || "") + " — " + (next.j.boat || jobLabel(next.j));
      when = next.label;
    }
    return `<button type="button" class="tech-row" onclick="show('tech','${esc(tech)}')">
      <strong>${esc(tech)}</strong>
      <span class="tech-what">${esc(what)}</span>
      <span class="tech-when">${esc(when || "—")}</span>
    </button>`;
  }).join("");

  const invRows = (() => {
    const rows = flagged.map(({ j, p, status }) => `
      <button type="button" class="inv-row" onclick="openDoc('${j.id}')">
        <strong>${esc(p.desc || "Part")}</strong>
        <span>${esc(j.customerName || "")} · ${esc(jobLabel(j))}</span>
        <span class="sub-badge flag">${esc(status.replace("-", " "))}</span>
      </button>`);
    catalogWatch.forEach(p => {
      rows.push(`<button type="button" class="inv-row" onclick="show('part','${p.id}')">
        <strong>${esc((p.brand || "") + " " + (p.productName || ""))}</strong>
        <span>Catalog · qty ${p.qtyOnHand || 0}</span>
        <span class="sub-badge">${esc(inventoryLabel(inventoryStatus(p)))}</span>
      </button>`);
    });
    const shown = rows.slice(0, 2);
    return shown.length ? shown.join("") : `<p class="muted-copy">Nothing is flagged as needing to be ordered.</p>`;
  })();

  const nowMs = Date.now() - 3600000;
  const allEv = scheduledEvents();
  const futureEv = allEv.filter(e => { const s = new Date(e.start); return !isNaN(s) && s.getTime() >= nowMs; });
  const pastEv = allEv.filter(e => { const s = new Date(e.start); return !isNaN(s) && s.getTime() < nowMs; });
  const upcoming = (futureEv.length ? futureEv : pastEv.slice(-2)).slice(0, 2);
  const calNote = futureEv.length ? "" : `<p class="muted-copy">No upcoming work from today. Recent dates:</p>`;
  const calPreview = upcoming.length ? calNote + upcoming.map(e => `
    <div class="cal-mini-row" onclick="show('calendar')">
      <strong>${esc(fmtWhen(e.start))}</strong>
      <span>${esc(e.title)}</span>
    </div>`).join("") : `<p class="muted-copy">No scheduled work yet. Open the calendar to add a shop event or schedule a sales order.</p>`;

  const co = companyData();

  return `
  <div class="hub">
    <div class="page-head">
      <div>
        <h2>Shop Hub</h2>
        <p class="hub-lead">The whole shop at a glance. ${attentionCount} record${attentionCount === 1 ? "" : "s"} need attention · ${flagged.length} part${flagged.length === 1 ? "" : "s"} flagged on sales orders · ${unpriced} catalog item${unpriced === 1 ? "" : "s"} still need a price.</p>
      </div>
    </div>

    <div class="section pipe-section">
      <h2>Pipeline <span class="pipe-hint">Click a record to open it. Scroll a box when the list is long.</span></h2>
      <div class="pipeline pipeline-five pipeline-lists">${pipeline}</div>
    </div>

    <div class="hub-tiles">
      <section class="tile tile-world" onclick="show('shopchex')">
        <div class="tile-head">
          <h2>ShopChex World</h2>
          <span class="coming-tag">Beta</span>
        </div>
        <p class="muted-copy">The 4D calendar — the shop and yard in 3D for any day, built from the same schedule as the Calendar.</p>
        <div class="world-preview">
          <img src="assets/shopchex-world-preview.png" alt="Preview of ShopChex World, a 3D shop yard">
        </div>
        <span class="tile-go">Open ShopChex →</span>
      </section>

      <section class="tile tile-cal" onclick="show('calendar')">
        <div class="tile-head"><h2>Calendar</h2></div>
        <p class="muted-copy">A normal week and month calendar of scheduled sales orders and shop events.</p>
        <div class="tile-body">${calPreview}</div>
        <span class="tile-go">Open calendar →</span>
      </section>

      <section class="tile tile-techs">
        <div class="tile-head" onclick="show('tech','Jeremy')">
          <h2>Tech Status</h2>
        </div>
        <p class="muted-copy">Active or next scheduled work for each technician. Click a name to open their page.</p>
        <div class="tile-body tech-list">${techRows}</div>
        <a class="tile-go" href="#" onclick="event.preventDefault(); event.stopPropagation(); show('timesheets')">Open Timesheets →</a>
      </section>

      <section class="tile tile-company" onclick="show('company')">
        <div class="tile-head"><h2>Company Profile</h2></div>
        <p class="company-tile-name">${esc(co.businessName)}</p>
        <p class="muted-copy">${esc(co.address || "Cordova, MD")}</p>
        <p class="muted-copy">${co.phone ? esc(co.phone) : "Phone not entered yet"} · ${co.email ? esc(co.email) : "Email not entered yet"}</p>
        <span class="tile-go">Open company profile →</span>
      </section>

      <section class="tile tile-inv" onclick="show('parts')">
        <div class="tile-head">
          <h2>Inventory</h2>
          <span class="pipe-count">${flagged.length + catalogWatch.length}</span>
        </div>
        <p class="muted-copy">Parts that need ordering on sales orders, and catalog stock that is low, out, or on order.</p>
        <div class="tile-body inv-list">${invRows}</div>
        ${eqCount ? `<p class="inv-ref muted-copy">${eqCount} also listed on estimates &amp; quotes (not approved yet)</p>` : ""}
      </section>
    </div>
  </div>`;
}

function fmtWhen(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d)) return String(iso);
  return d.toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}
function fmtDay(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d)) return String(iso);
  return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}
function ymd(d) {
  const dt = (d instanceof Date) ? d : new Date(d);
  if (isNaN(dt)) return "";
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const day = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
function startOfWeek(d) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - x.getDay());
  return x;
}
function addDays(d, n) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + n); return x; }

let calendarMode = "month";
let calendarCursor = new Date();

function eventsOnDay(day) {
  const key = ymd(day);
  return scheduledEvents().filter(e => ymd(e.start) === key);
}

function renderCalendar() {
  const cursor = calendarCursor;
  const mode = calendarMode;
  const events = scheduledEvents();
  const modeBtns = `
    <div class="cal-toolbar">
      <div class="seg">
        <button type="button" class="${mode === "month" ? "on" : ""}" onclick="calendarMode='month'; show('calendar')">Month</button>
        <button type="button" class="${mode === "week" ? "on" : ""}" onclick="calendarMode='week'; show('calendar')">Week</button>
      </div>
      <div class="cal-nav">
        <button type="button" class="ghost-btn" onclick="shiftCalendar(-1)">←</button>
        <strong class="cal-title">${esc(calTitle(cursor, mode))}</strong>
        <button type="button" class="ghost-btn" onclick="shiftCalendar(1)">→</button>
        <button type="button" class="ghost-btn" onclick="calendarCursor=new Date(); show('calendar')">Today</button>
      </div>
      <button type="button" class="ghost-btn" onclick="promptShopEvent()">Add shop event</button>
    </div>`;

  let grid = "";
  if (mode === "week") {
    const start = startOfWeek(cursor);
    const cols = [];
    for (let i = 0; i < 7; i++) {
      const day = addDays(start, i);
      const evs = eventsOnDay(day);
      const isToday = ymd(day) === ymd(new Date());
      cols.push(`<div class="cal-week-col ${isToday ? "is-today" : ""}">
        <div class="cal-week-head">${esc(day.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }))}</div>
        ${evs.length ? evs.map(calEventChip).join("") : `<p class="cal-none">No work scheduled</p>`}
      </div>`);
    }
    grid = `<div class="cal-week">${cols.join("")}</div>`;
  } else {
    const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    const start = startOfWeek(first);
    const last = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0);
    const end = addDays(startOfWeek(last), 6);
    const cells = [];
    cells.push(`<div class="cal-dow">Sun</div><div class="cal-dow">Mon</div><div class="cal-dow">Tue</div><div class="cal-dow">Wed</div><div class="cal-dow">Thu</div><div class="cal-dow">Fri</div><div class="cal-dow">Sat</div>`);
    for (let d = new Date(start); d <= end; d = addDays(d, 1)) {
      const inMonth = d.getMonth() === cursor.getMonth();
      const isToday = ymd(d) === ymd(new Date());
      const evs = eventsOnDay(d);
      cells.push(`<div class="cal-cell ${inMonth ? "" : "out"} ${isToday ? "is-today" : ""}">
        <span class="cal-num">${d.getDate()}</span>
        ${evs.map(calEventChip).join("")}
      </div>`);
    }
    grid = `<div class="cal-month">${cells.join("")}</div>`;
  }

  const list = events.length ? `<table class="list-table"><thead><tr><th>When</th><th>What</th><th>Assigned to</th><th></th></tr></thead><tbody>${
    events.map(e => `<tr>
      <td>${esc(fmtWhen(e.start))}${e.end ? `<div class="muted-copy">to ${esc(fmtWhen(e.end))}</div>` : ""}</td>
      <td><strong>${esc(e.title)}</strong><div class="muted-copy">${esc(e.detail)}</div></td>
      <td>${esc(e.tech || "—")}</td>
      <td>${e.kind === "sales-order" ? `<button type="button" class="ghost-btn" onclick="openDoc('${e.id}')">Open</button>` : `<button type="button" class="ghost-btn" onclick="removeShopEvent('${e.id}')">Remove</button>`}</td>
    </tr>`).join("")
  }</tbody></table>` : `<p class="muted-copy">No scheduled sales orders or shop events yet. Assign a start time on a sales order, or add a shop event above.</p>`;

  return `
  <div class="page-head">
    <div>
      <p class="crumb"><a href="#" onclick="show('home');return false">Shop Hub</a> / Calendar</p>
      <h2>Calendar</h2>
      <p class="muted-copy">Work schedule from sales orders, plus any other shop events you add. Click an event to open the record.</p>
    </div>
  </div>
  ${modeBtns}
  ${grid}
  <h3 class="section-title">All scheduled work</h3>
  ${list}`;
}

function calTitle(cursor, mode) {
  if (mode === "week") {
    const s = startOfWeek(cursor);
    const e = addDays(s, 6);
    const opts = { month: "short", day: "numeric", year: "numeric" };
    return s.toLocaleDateString("en-US", opts) + " – " + e.toLocaleDateString("en-US", opts);
  }
  return cursor.toLocaleDateString("en-US", { month: "long", year: "numeric" });
}
function calEventChip(e) {
  const time = (() => {
    const d = new Date(e.start);
    if (isNaN(d)) return "";
    return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  })();
  const click = e.kind === "sales-order" ? `onclick="event.stopPropagation(); openDoc('${e.id}')"` : `onclick="event.stopPropagation(); show('calendar')"`;
  return `<button type="button" class="cal-chip ${e.kind}" ${click} title="${esc(e.detail)}">
    <span class="cal-chip-time">${esc(time)}</span>
    <span class="cal-chip-title">${esc(e.title)}</span>
    ${e.tech ? `<span class="cal-chip-tech">${esc(e.tech)}</span>` : ""}
  </button>`;
}
function shiftCalendar(dir) {
  const d = new Date(calendarCursor);
  if (calendarMode === "week") d.setDate(d.getDate() + dir * 7);
  else d.setMonth(d.getMonth() + dir);
  calendarCursor = d;
  show("calendar");
}
function promptShopEvent() {
  const title = prompt("Event name (for example, shop closed or training):");
  if (!title) return;
  const start = prompt("Start (YYYY-MM-DD or YYYY-MM-DDTHH:MM):");
  if (!start) return;
  const events = loadCalEvents();
  events.push({ id: "ev-" + Date.now(), title: title.trim(), start, end: "", note: "", tech: "" });
  saveJSON("aom_calendar_events", events);
  show("calendar");
}
function removeShopEvent(id) {
  const events = loadCalEvents().filter(e => e.id !== id);
  saveJSON("aom_calendar_events", events);
  show("calendar");
}


/* ---------- Company ---------- */
function renderCompany() {
  const c = companyData();
  const files = Array.isArray(c.files) ? c.files : [];
  const folders = Array.isArray(c.folders) ? c.folders : [];
  const links = Array.isArray(c.links) ? c.links : [];
  return `
  <div class="page-head">
    <div>
      <p class="crumb"><a href="#" onclick="show('home');return false">Shop Hub</a> / Company</p>
      <h2>Company Profile</h2>
      <p class="muted-copy">American Outboard Motors contact info, links, files, and admin tools. Leave a field blank if you do not have it yet — nothing is filled in for you.</p>
    </div>
  </div>

  <form class="card form-card company-form" onsubmit="saveCompanyForm(event)">
    <h3>Contact</h3>
    <div class="form-grid">
      <label>Business name<input name="businessName" value="${esc(c.businessName)}"></label>
      <label>Phone<input name="phone" value="${esc(c.phone)}" placeholder="Not entered yet"></label>
      <label>Email<input name="email" type="email" value="${esc(c.email)}" placeholder="Not entered yet"></label>
      <label>Website<input name="website" value="${esc(c.website)}" placeholder="Not entered yet"></label>
      <label class="span-2">Address<input name="address" value="${esc(c.address)}" placeholder="Street, city, state"></label>
      <label>Shop hours<input name="hours" value="${esc(c.hours)}" placeholder="Not entered yet"></label>
      <label class="span-2">Notes<textarea name="notes" rows="3" placeholder="Anything else about the company">${esc(c.notes)}</textarea></label>
    </div>
    <div class="form-actions"><button type="submit" class="primary-btn">Save company info</button></div>
  </form>

  <div class="two-col">
    <section class="card">
      <h3>Links</h3>
      <p class="muted-copy">Public or shop links you want on the company page. Add a real URL when you have one.</p>
      ${links.length ? `<ul class="plain-list">${links.map((l, i) => `<li>${l.url ? `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label || l.url)}</a>` : esc(l.label || "Untitled")} ${l.note ? `<span class="muted-copy"> — ${esc(l.note)}</span>` : ""} <button type="button" class="ghost-btn" onclick="removeCompanyLink(${i})">Remove</button></li>`).join("")}</ul>` : `<p class="muted-copy">No company links yet.</p>`}
      <form class="inline-add" onsubmit="addCompanyLink(event)">
        <input name="label" placeholder="Label" required>
        <input name="url" placeholder="https://… (optional)">
        <button type="submit" class="ghost-btn">Add link</button>
      </form>
    </section>
    <section class="card">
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

  <section class="card">
    <h3>Files</h3>
    <p class="muted-copy">No files have been uploaded yet. You can keep a list of file names here until upload is added.</p>
    ${files.length ? `<ul class="plain-list">${files.map((f, i) => `<li>${esc(f.name)}${f.note ? `<span class="muted-copy"> — ${esc(f.note)}</span>` : ""} <button type="button" class="ghost-btn" onclick="removeCompanyFile(${i})">Remove</button></li>`).join("")}</ul>` : ""}
    <form class="inline-add" onsubmit="addCompanyFile(event)">
      <input name="name" placeholder="File name" required>
      <input name="note" placeholder="Note (optional)">
      <button type="submit" class="ghost-btn">Add file name</button>
    </form>
  </section>

  <section class="card admin-card">
    <h3>Admin utilities</h3>
    <p class="muted-copy">Tools for this computer copy of the CRM. Reset seed restores the sample shop data. Export backup saves all CRM data to one file. Restore backup puts a backup file back (it replaces what is here).</p>
    <div class="admin-actions">
      <button type="button" class="ghost-btn" data-testid="export-backup" onclick="exportBackup()">Export backup</button>
      <button type="button" class="ghost-btn" data-testid="restore-backup" onclick="restoreBackup()">Restore backup</button>
      <button type="button" class="ghost-btn" onclick="resetSeed()">Reset to sample data</button>
      <button type="button" class="ghost-btn" onclick="show('board')">Open work list</button>
      <button type="button" class="ghost-btn" onclick="show('archive')">Open archive</button>
      <button type="button" class="ghost-btn" onclick="show('customers')">Open customers</button>
      <button type="button" class="ghost-btn" onclick="show('parts')">Open parts</button>
      <button type="button" class="ghost-btn" onclick="show('calendar')">Open calendar</button>
      <button type="button" class="ghost-btn" onclick="show('tech')">Open techs</button>
    </div>
  </section>`;
}

function saveCompanyForm(ev) {
  ev.preventDefault();
  const fd = new FormData(ev.target);
  const c = companyData();
  c.businessName = String(fd.get("businessName") || "").trim() || "American Outboard Motors";
  c.phone = String(fd.get("phone") || "").trim();
  c.email = String(fd.get("email") || "").trim();
  c.website = String(fd.get("website") || "").trim();
  c.address = String(fd.get("address") || "").trim();
  c.hours = String(fd.get("hours") || "").trim();
  c.notes = String(fd.get("notes") || "").trim();
  saveJSON("aom_company", c);
  toast("Company info saved.");
  show("company");
}
function addCompanyLink(ev) {
  ev.preventDefault();
  const fd = new FormData(ev.target);
  const c = companyData();
  c.links = c.links || [];
  c.links.push({ label: String(fd.get("label") || "").trim(), url: String(fd.get("url") || "").trim(), note: "" });
  saveJSON("aom_company", c);
  show("company");
}
function removeCompanyLink(i) {
  const c = companyData();
  c.links.splice(i, 1);
  saveJSON("aom_company", c);
  show("company");
}
function addCompanyFolder(ev) {
  ev.preventDefault();
  const fd = new FormData(ev.target);
  const c = companyData();
  c.folders = c.folders || [];
  c.folders.push({ name: String(fd.get("name") || "").trim(), note: String(fd.get("note") || "").trim() });
  saveJSON("aom_company", c);
  show("company");
}
function removeCompanyFolder(i) {
  const c = companyData();
  c.folders.splice(i, 1);
  saveJSON("aom_company", c);
  show("company");
}
function addCompanyFile(ev) {
  ev.preventDefault();
  const fd = new FormData(ev.target);
  const c = companyData();
  c.files = c.files || [];
  c.files.push({ name: String(fd.get("name") || "").trim(), note: String(fd.get("note") || "").trim() });
  saveJSON("aom_company", c);
  show("company");
}
function removeCompanyFile(i) {
  const c = companyData();
  c.files.splice(i, 1);
  saveJSON("aom_company", c);
  show("company");
}

/* ---------- ShopChex placeholder (replaced by shopchex.js when it loads) ---------- */
function renderShopChex() {
  return `
  <div class="page-head">
    <div>
      <p class="crumb"><a href="#" onclick="show('home');return false">Shop Hub</a> / ShopChex World</p>
      <h2>ShopChex World</h2>
      <p class="muted-copy">The 4D calendar viewer. This is a still preview of ShopChex World Beta V2. It is not connected to live sales orders yet — that work comes later.</p>
    </div>
  </div>
  <div class="world-page">
    <span class="coming-tag">Coming</span>
    <img src="assets/shopchex-world-preview.png" alt="Still preview of ShopChex World, a 3D shop yard with boats and bays">
    <p class="muted-copy">When this is wired up, the yard will show scheduled sales orders in 3D. Until then, use the Calendar page for a normal week and month view of the work schedule.</p>
    <button type="button" class="primary-btn" onclick="show('calendar')">Open calendar</button>
  </div>`;
}


/* ---------- Techs ---------- */
function renderTech(selected) {
  const tech = shopTechs(true).includes(selected) ? selected : "";
  const links = loadTechLinks();
  const next = tech ? techNextEvent(tech) : null;

  const nextBlock = tech ? (() => {
    if (!next || next.kind === "none") return `<p class="muted-copy">${esc(tech)} has no scheduled work and no open sales order right now.</p>`;
    const j = next.j;
    const ev = next.event;
    return `<div class="tech-next card">
      <p class="eyebrow">${esc(next.label)}</p>
      <h3>${esc(j ? (j.customerName || "") + " — " + (j.boat || jobLabel(j)) : (ev && ev.title) || "Work")}</h3>
      <p class="muted-copy">${esc(ev ? fmtWhen(ev.start) : (j ? subState(j) : ""))}${j && j.assignedTo ? " · Assigned to " + esc(j.assignedTo) : ""}</p>
      ${j ? `<button type="button" class="primary-btn" onclick="openDoc('${j.id}')">Open sales order</button>` : ""}
    </div>`;
  })() : `<p class="muted-copy">Pick a technician to see their active or next scheduled work, or use the lists below to assign and schedule sales orders.</p>`;

  const openSO = jobs.filter(j => !j.mergedInto && (docStage(j) === "Sales Order" || docStage(j) === "Quote"));
  const mine = tech ? jobs.filter(j => !j.mergedInto && j.assignedTo === tech && docStage(j) !== "Archive") : [];
  const unassigned = jobs.filter(j => !j.mergedInto && docStage(j) === "Sales Order" && (!j.assignedTo || j.assignedTo === "AOM Shop" && tech !== "AOM Shop"));

  function soRow(j) {
    return `<tr>
      <td><button type="button" class="linkish" onclick="openDoc('${j.id}')">${esc(jobLabel(j))}</button></td>
      <td>${esc(j.customerName || "—")}</td>
      <td>${esc(j.boat || "—")}</td>
      <td>${esc(j.assignedTo || "Not assigned")}</td>
      <td>${esc(subState(j))}${partsNeedOrdering(j) ? " · Parts need ordering" : ""}</td>
      <td>${j.schedule && j.schedule.start ? esc(fmtWhen(j.schedule.start)) : "Not scheduled"}</td>
    </tr>`;
  }

  const timesheets = [];
  jobs.forEach(j => (j.timesheets || []).forEach(t => timesheets.push({ j, t })));
  const tsRows = (tech ? timesheets.filter(x => x.t.tech === tech || (!x.t.tech && x.j.assignedTo === tech)) : timesheets);

  const linkRows = links.map((l, i) => `<tr>
    <td>${esc(l.category || "")}</td>
    <td>${esc(l.label || "")}</td>
    <td>${l.url ? `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.url)}</a>` : `<span class="muted-copy">No URL yet — add the real page when you have it</span>`}</td>
    <td><button type="button" class="ghost-btn" onclick="removeTechLink(${i})">Remove</button></td>
  </tr>`).join("");

  const soOptions = jobs.filter(j => !j.mergedInto && (docStage(j) === "Sales Order" || docStage(j) === "Quote" || docStage(j) === "Invoice"))
    .map(j => `<option value="${j.id}">${esc(jobLabel(j) + " — " + (j.customerName || "") + " (" + (j.assignedTo || "unassigned") + ")")}</option>`).join("");

  return `
  <div class="page-head">
    <div>
      <p class="crumb"><a href="#" onclick="show('home');return false">Shop Hub</a> / Techs${tech ? " / " + esc(tech) : ""}</p>
      <h2>${tech ? esc(tech) : "Technicians"}</h2>
      <p class="muted-copy">Assign technicians to sales orders, set a schedule, look up timesheet records, and keep a list of manuals and parts sites.</p>
    </div>
  </div>

  <div class="tech-tabs">
    <button type="button" class="${!tech ? "on" : ""}" onclick="show('tech')">All techs</button>
    ${shopTechs(true).map(t => `<button type="button" class="${tech === t ? "on" : ""}" onclick="show('tech','${esc(t)}')">${esc(t)}</button>`).join("")}
  </div>

  ${nextBlock}

  <div class="two-col">
    <section class="card">
      <h3>Assign a technician</h3>
      <form class="stack-form" onsubmit="assignTechFromForm(event)">
        <label>Sales order or quote
          <select name="docId" required><option value="">Choose a record</option>${soOptions}</select>
        </label>
        <label>Assign to
          <select name="tech">${shopTechsForSelect(tech).map(t => `<option ${tech === t ? "selected" : ""}>${esc(t)}</option>`).join("")}</select>
        </label>
        <button type="submit" class="primary-btn">Save assignment</button>
      </form>
    </section>
    <section class="card">
      <h3>Schedule a sales order</h3>
      <form class="stack-form" onsubmit="scheduleFromForm(event)">
        <label>Sales order
          <select name="docId" required><option value="">Choose a record</option>${soOptions}</select>
        </label>
        <label>Start<input name="start" type="datetime-local" required></label>
        <label>End (optional)<input name="end" type="datetime-local"></label>
        <label>Note<input name="note" placeholder="Optional"></label>
        <button type="submit" class="primary-btn">Save schedule</button>
      </form>
    </section>
  </div>

  <section class="card">
    <h3>${tech ? esc(tech) + " — open work" : "Open work"}</h3>
    ${(tech ? mine : openSO).length ? `<table class="list-table"><thead><tr><th>Record</th><th>Customer</th><th>Boat</th><th>Assigned to</th><th>Status</th><th>Scheduled</th></tr></thead><tbody>${(tech ? mine : openSO).map(soRow).join("")}</tbody></table>` : `<p class="muted-copy">No open work${tech ? " for " + esc(tech) : ""}.</p>`}
  </section>

  <section class="card">
    <div class="card-head-row">
      <h3>Timesheet records${tech ? " — " + esc(tech) : ""}</h3>
      <button type="button" class="ghost-btn" onclick="show('calendar')">View calendar</button>
    </div>
    ${tsRows.length ? `<table class="list-table"><thead><tr><th>When</th><th>Record</th><th>Technician</th><th>Hours</th><th>Note</th></tr></thead><tbody>${tsRows.map(({j,t}) => `<tr>
      <td>${esc(t.date || "—")}</td>
      <td><button type="button" class="linkish" onclick="openDoc('${j.id}')">${esc(jobLabel(j))}</button></td>
      <td>${esc(t.tech || j.assignedTo || "—")}</td>
      <td>${esc(String(t.hours || 0))}</td>
      <td>${esc(t.notes || t.note || "")}</td>
    </tr>`).join("")}</tbody></table>` : `<p class="muted-copy">No timesheet records${tech ? " for " + esc(tech) : ""} yet. Hours clocked in TimeChex show up here.</p>`}
  </section>

  <section class="card">
    <h3>Manuals and parts sites</h3>
    <p class="muted-copy">Keep the pages techs use often. Official manufacturer home pages are listed below. Categories without a URL are placeholders — add the real page when you have it. Do not paste a guess.</p>
    <table class="list-table"><thead><tr><th>Category</th><th>Label</th><th>URL</th><th></th></tr></thead><tbody>${linkRows || `<tr><td colspan="4">No links yet.</td></tr>`}</tbody></table>
    <form class="inline-add" onsubmit="addTechLink(event)">
      <input name="category" placeholder="Category (for example, Manufacturer manuals)" required>
      <input name="label" placeholder="Label" required>
      <input name="url" placeholder="https://… (leave blank if you do not have it yet)">
      <button type="submit" class="ghost-btn">Add link</button>
    </form>
  </section>`;
}

function assignTechFromForm(ev) {
  ev.preventDefault();
  const fd = new FormData(ev.target);
  const id = fd.get("docId");
  const tech = fd.get("tech");
  const j = jobs.find(x => x.id === id);
  if (!j) return;
  j.assignedTo = tech;
  if (Array.isArray(j.history)) j.history.push({ at: new Date().toISOString(), text: "Assigned to " + tech + "." });
  save();
  toast("Assigned to " + tech + ".");
  show("tech", tech);
}
function scheduleFromForm(ev) {
  ev.preventDefault();
  const fd = new FormData(ev.target);
  const id = fd.get("docId");
  const j = jobs.find(x => x.id === id);
  if (!j) return;
  j.schedule = j.schedule || {};
  j.schedule.start = String(fd.get("start") || "");
  j.schedule.end = String(fd.get("end") || "");
  j.schedule.note = String(fd.get("note") || "").trim();
  if (Array.isArray(j.history)) j.history.push({ at: new Date().toISOString(), text: "Scheduled for " + j.schedule.start + "." });
  save();
  toast("Schedule saved.");
  show("tech", j.assignedTo || "");
}
function addTechLink(ev) {
  ev.preventDefault();
  const fd = new FormData(ev.target);
  const links = loadTechLinks();
  links.push({
    id: "lnk-" + Date.now(),
    category: String(fd.get("category") || "").trim(),
    label: String(fd.get("label") || "").trim(),
    url: String(fd.get("url") || "").trim()
  });
  saveJSON("aom_tech_links", links);
  show("tech", currentView === "tech" ? arguments[1] : undefined);
  // stay on current tech if possible
  const hashTech = document.querySelector(".tech-tabs button.on");
  show("tech", hashTech && hashTech.textContent !== "All techs" ? hashTech.textContent : "");
}
function removeTechLink(i) {
  const links = loadTechLinks();
  links.splice(i, 1);
  saveJSON("aom_tech_links", links);
  const hashTech = document.querySelector(".tech-tabs button.on");
  show("tech", hashTech && hashTech.textContent !== "All techs" ? hashTech.textContent : "");
}


let currentTech = "";

function addTechLink(ev) {
  ev.preventDefault();
  const fd = new FormData(ev.target);
  const links = loadTechLinks();
  links.push({
    id: "lnk-" + Date.now(),
    category: String(fd.get("category") || "").trim(),
    label: String(fd.get("label") || "").trim(),
    url: String(fd.get("url") || "").trim()
  });
  saveJSON("aom_tech_links", links);
  show("tech", currentTech);
}
function removeTechLink(i) {
  const links = loadTechLinks();
  links.splice(i, 1);
  saveJSON("aom_tech_links", links);
  show("tech", currentTech);
}

/* ---------- Parts / inventory ---------- */
const _renderParts = renderParts;
const _renderPart = renderPart;
const _renderNewPart = renderNewPart;
const _createPart = createPart;
const _savePart = savePart;

renderParts = function() {
  parts.forEach(ensurePartInventory);
  const flagged = soFlaggedParts();
  const watch = parts.filter(p => ["low", "out", "on order", "needs ordering"].includes(inventoryStatus(p)));
  const eqParts = quoteEstimateParts();
  const unlisted = unlistedPartGroups();
  const flagBlock = flagged.length ? `
    <section class="card inv-flag-card" data-testid="needs-ordering">
      <h3>Needs ordering from sales orders</h3>
      <p class="muted-copy">Only approved sales orders. Parts on estimates and quotes stay in the reference list below until the customer approves.</p>
      <table class="list-table">
        <thead><tr><th>Part</th><th>Sales order</th><th>Customer</th><th>Status</th></tr></thead>
        <tbody>
          ${flagged.map(({j,p,status}) => `<tr class="click-row" onclick="openDoc('${j.id}')">
            <td><strong>${esc(p.desc || "Part")}</strong>${isUnlistedPart(p) ? ` <span class="sub-badge not-catalog">Not in catalog</span>` : ""}${p.sku || p.partNo ? `<div class="muted-copy">${esc(p.sku || p.partNo)}</div>` : ""}</td>
            <td>${esc(jobLabel(j))}</td>
            <td>${esc(j.customerName || "—")}</td>
            <td><span class="sub-badge flag">${esc(status.replace("-", " "))}</span></td>
          </tr>`).join("")}
        </tbody>
      </table>
    </section>` : `<section class="card inv-flag-card" data-testid="needs-ordering"><h3>Needs ordering from sales orders</h3><p class="muted-copy">No parts are flagged as needing to be ordered on open sales orders.</p></section>`;

  const unlistedBlock = `
    <section class="card inv-unlisted-card" data-testid="new-parts-to-add">
      <h3>New parts to add</h3>
      <p class="muted-copy">These lines use a name that is not in the catalog yet — often a generic description like “lower unit” or “connecting rod.” Add the part here, or attach a catalog item and part number later. Any records that use this name will be updated.</p>
      ${unlisted.length ? `<table class="list-table">
        <thead><tr><th>Name on the record</th><th>Used on</th><th></th></tr></thead>
        <tbody>
          ${unlisted.map((g, gi) => `<tr>
            <td><strong>${esc(g.desc)}</strong>${g.sku ? `<div class="muted-copy">${esc(g.sku)}</div>` : `<div class="muted-copy">No part number yet</div>`}</td>
            <td>${g.lines.map(l => `<button type="button" class="linkish" onclick="openDoc('${l.j.id}')">${esc(jobLabel(l.j))}</button> · ${esc(l.j.customerName || "")}<br>`).join("")}</td>
            <td>
              <button type="button" class="ghost-btn" onclick="startAddUnlistedToCatalog(${gi})">Add to catalog</button>
              <button type="button" class="ghost-btn" onclick="startAttachUnlisted(${gi})">Attach part number</button>
            </td>
          </tr>`).join("")}
        </tbody>
      </table>` : `<p class="muted-copy">Nothing pending. New generic or unknown parts will show up here.</p>`}
      <div id="unlisted-action"></div>
    </section>`;

  const eqBlock = `
    <details class="card inv-ref-card" data-testid="estimate-quote-parts">
      <summary>On estimates &amp; quotes (not approved) <span class="pipe-count">${eqParts.length}</span></summary>
      <p class="muted-copy">A quiet reference for stock orders and inventory counts. These parts are not in “Needs ordering” until the quote is approved and becomes a sales order.</p>
      ${eqParts.length ? `<table class="list-table">
        <thead><tr><th>Part</th><th>Record</th><th>Customer</th><th>Stage</th></tr></thead>
        <tbody>
          ${eqParts.map(({j,p}) => `<tr class="click-row" onclick="openDoc('${j.id}')">
            <td><strong>${esc(p.desc || "Part")}</strong>${isUnlistedPart(p) ? ` <span class="sub-badge not-catalog">Not in catalog</span>` : ""}${p.qty ? `<div class="muted-copy">Qty ${esc(String(p.qty))}</div>` : ""}</td>
            <td>${esc(jobLabel(j))}</td>
            <td>${esc(j.customerName || "—")}</td>
            <td>${esc(docStage(j))}</td>
          </tr>`).join("")}
        </tbody>
      </table>` : `<p class="muted-copy">No parts on open estimates or quotes right now.</p>`}
    </details>`;

  return `
  <div class="page-head">
    <div>
      <p class="crumb"><a href="#" onclick="show('home');return false">Shop Hub</a> / Parts</p>
      <h2>Parts and inventory</h2>
      <p class="muted-copy">Catalog items plus quantity on hand and inventory status. ${flagged.length} part${flagged.length === 1 ? "" : "s"} need ordering on sales orders. ${unlisted.length} name${unlisted.length === 1 ? "" : "s"} are not in the catalog yet. Items with no stock and no reorder point are marked “Not tracked yet.”</p>
    </div>
    <div>
      <button class="ghost-btn" type="button" onclick="mergeCatalog(); dedupeParts(); parts.forEach(ensurePartInventory); save(); show('parts')">Reload catalog</button>
      <button class="primary-btn" type="button" onclick="show('newpart')">New part</button>
    </div>
  </div>
  ${flagBlock}
  ${eqBlock}
  ${unlistedBlock}
  <div class="inv-toolbar">
    <input id="partSearch" placeholder="Search brand, category, SKU, name…" oninput="filterParts(this.value)">
    <div class="seg" id="inv-filter">
      <button type="button" class="on" onclick="filterPartsStatus('all', this)">All</button>
      <button type="button" onclick="filterPartsStatus('needs', this)">Needs ordering</button>
      <button type="button" onclick="filterPartsStatus('low', this)">Low / out</button>
      <button type="button" onclick="filterPartsStatus('on order', this)">On order</button>
      <button type="button" onclick="filterPartsStatus('untracked', this)">Not tracked yet</button>
    </div>
  </div>
  ${parts.length ? `
  <div style="overflow-x:auto">
    <table class="data-table list-table" id="partTable">
      <thead>
        <tr>
          <th onclick="sortTable('partTable', 0)" style="cursor:pointer">Brand</th>
          <th onclick="sortTable('partTable', 1)" style="cursor:pointer">Product</th>
          <th onclick="sortTable('partTable', 2)" style="cursor:pointer">Category</th>
          <th onclick="sortTable('partTable', 3)" style="cursor:pointer">SKU</th>
          <th onclick="sortTable('partTable', 4)" style="cursor:pointer">Qty on hand</th>
          <th onclick="sortTable('partTable', 5)" style="cursor:pointer">Reorder at</th>
          <th onclick="sortTable('partTable', 6)" style="cursor:pointer">Inventory</th>
          <th onclick="sortTable('partTable', 7)" style="cursor:pointer">Customer cost</th>
        </tr>
      </thead>
      <tbody>
        ${parts.map(p => {
          const st = inventoryStatus(p);
          return `<tr data-search="${esc((p.brand+' '+p.category+' '+p.productName+' '+p.sku+' '+(p.upc||'')+' '+p.description).toLowerCase())}" data-inv="${esc(st)}" onclick="show('part','${p.id}')">
            <td style="font-weight:700">${esc(p.brand || "—")}</td>
            <td>${esc(p.productName || "—")}</td>
            <td>${esc(p.category || "—")}</td>
            <td>${esc(p.sku || "—")}</td>
            <td>${esc(String(p.qtyOnHand ?? 0))}</td>
            <td>${p.reorderPoint === "" || p.reorderPoint == null ? "—" : esc(String(p.reorderPoint))}</td>
            <td><span class="inv-badge ${st.replace(/\s+/g,"-")}">${esc(inventoryLabel(st))}</span></td>
            <td>$${(p.price||0).toFixed(2)}${needsPrice(p) ? ' <span class="price-needed">price needed</span>' : ""}</td>
          </tr>`;
        }).join("")}
      </tbody>
    </table>
  </div>` : `<div class="section"><p>No parts yet. Add the common ones.</p></div>`}`;
};

function filterPartsStatus(which, btn) {
  document.querySelectorAll("#inv-filter button").forEach(b => b.classList.remove("on"));
  if (btn) btn.classList.add("on");
  document.querySelectorAll("#partTable tbody tr").forEach(row => {
    const st = row.dataset.inv || "";
    let ok = true;
    if (which === "needs") ok = st === "needs ordering";
    else if (which === "low") ok = st === "low" || st === "out";
    else if (which === "on order") ok = st === "on order";
    else if (which === "untracked") ok = st === "untracked";
    row.style.display = ok ? "" : "none";
  });
}

renderPart = function(id) {
  const p = parts.find(x => x.id === id);
  if (!p) return show("parts");
  ensurePartInventory(p);
  const brandOptions = [...new Set([...BRANDS, p.brand].filter(Boolean))].map(b => `<option value="${esc(b)}">`).join("");
  const catOptions = [...new Set([...CATEGORIES, p.category].filter(Boolean))].map(c => `<option value="${esc(c)}">`).join("");
  const st = inventoryStatus(p);
  const usedOn = soFlaggedParts().filter(x => (x.p.partNo && p.sku && x.p.partNo === p.sku) || (x.p.desc && p.description && x.p.desc === p.description) || (x.p.desc && p.productName && x.p.desc.indexOf(p.productName) !== -1));
  return `
  <div class="page-head">
    <div>
      <p class="crumb"><a href="#" onclick="show('parts');return false">Parts</a> / ${esc(p.brand || "")} ${esc(p.productName || "")}</p>
      <h2>${esc(p.brand || "")} ${esc(p.productName || "")}</h2>
    </div>
    <button class="ghost-btn" type="button" onclick="show('parts')">Back to parts</button>
  </div>
  <div class="section card">
    <form onsubmit="savePart(event, '${p.id}')">
      <div class="form-grid">
        <div><label>Brand</label>
          <input name="brand" list="brandList" value="${esc(p.brand||"")}" placeholder="Type to filter...">
          <datalist id="brandList">${brandOptions}</datalist>
        </div>
        <div><label>Category</label>
          <input name="category" list="catList" value="${esc(p.category||"")}" placeholder="Type to filter...">
          <datalist id="catList">${catOptions}</datalist>
        </div>
        <div><label>Product Name</label><input name="productName" value="${esc(p.productName||"")}"></div>
        <div><label>Quantity / Size</label><input name="qtySize" value="${esc(p.qtySize||"")}"></div>
        <div><label>SKU</label><input name="sku" value="${esc(p.sku||"")}"></div>
        <div><label>UPC (optional)</label><input name="upc" value="${esc(p.upc||"")}" placeholder="barcode"></div>
        <div><label>Qty on hand</label><input name="qtyOnHand" type="number" min="0" step="1" value="${p.qtyOnHand||0}"></div>
        <div><label>Reorder point</label><input name="reorderPoint" type="number" min="0" step="1" value="${p.reorderPoint === "" || p.reorderPoint == null ? "" : p.reorderPoint}" placeholder="Leave blank if not tracked"></div>
        <div><label>Inventory status</label>
          <select name="inventoryStatus">
            <option value="untracked" ${p.inventoryStatus === "untracked" || !p.inventoryStatus ? "selected" : ""}>Auto / not tracked yet</option>
            <option value="in stock" ${p.inventoryStatus === "in stock" ? "selected" : ""}>In stock</option>
            <option value="low" ${p.inventoryStatus === "low" ? "selected" : ""}>Low</option>
            <option value="out" ${p.inventoryStatus === "out" ? "selected" : ""}>Out</option>
            <option value="on order" ${p.inventoryStatus === "on order" ? "selected" : ""}>On order</option>
            <option value="needs ordering" ${p.inventoryStatus === "needs ordering" ? "selected" : ""}>Needs ordering</option>
          </select>
          <p class="muted-copy">Current status: ${esc(inventoryLabel(st))}. If you leave this on Auto, status comes from quantity and the reorder point.</p>
        </div>
        <div><label>Description</label><input name="description" value="${esc(p.description||"")}"></div>
        <div><label>Customer cost</label><input name="price" type="number" step="0.01" value="${p.price||0}">${needsPrice(p) ? '<span class="price-needed" style="margin-top:0.3rem;margin-left:0">price needed</span>' : ""}</div>
      </div>
      <br>
      <button class="primary-btn" type="submit">Save part</button>
      <button class="ghost-btn" type="button" onclick="deletePart('${p.id}')">Delete</button>
    </form>
  </div>
  ${usedOn.length ? `<section class="card"><h3>Flagged on sales orders</h3><ul class="plain-list">${usedOn.map(({j,status}) => `<li><button type="button" class="linkish" onclick="openDoc('${j.id}')">${esc(jobLabel(j))} — ${esc(j.customerName || "")}</button> · ${esc(status.replace("-"," "))}</li>`).join("")}</ul></section>` : ""}`;
};

renderNewPart = function() {
  const brandOptions = BRANDS.map(b => `<option value="${esc(b)}">`).join("");
  const catOptions = CATEGORIES.map(c => `<option value="${esc(c)}">`).join("");
  return `
  <div class="section card">
    <div class="page-head"><h2>New part</h2></div>
    <form onsubmit="createPart(event)">
      <div class="form-grid">
        <div><label>Brand</label>
          <input name="brand" list="brandListNew" placeholder="Type to filter (e.g. Liq)">
          <datalist id="brandListNew">${brandOptions}</datalist>
        </div>
        <div><label>Category</label>
          <input name="category" list="catListNew" placeholder="Type to filter (e.g. Mot)">
          <datalist id="catListNew">${catOptions}</datalist>
        </div>
        <div><label>Product Name</label><input name="productName" placeholder="10W-40"></div>
        <div><label>Quantity / Size</label><input name="qtySize" placeholder="1L"></div>
        <div><label>SKU</label><input name="sku" placeholder="20506"></div>
        <div><label>UPC (optional)</label><input name="upc" placeholder="barcode"></div>
        <div><label>Qty on hand</label><input name="qtyOnHand" type="number" value="0"></div>
        <div><label>Reorder point</label><input name="reorderPoint" type="number" placeholder="Leave blank if not tracked"></div>
        <div><label>Inventory status</label>
          <select name="inventoryStatus">
            <option value="untracked" selected>Auto / not tracked yet</option>
            <option value="in stock">In stock</option>
            <option value="low">Low</option>
            <option value="out">Out</option>
            <option value="on order">On order</option>
            <option value="needs ordering">Needs ordering</option>
          </select>
        </div>
        <div><label>Description</label><input name="description" placeholder="Marine 4T Motor Oil SAE 10W-40"></div>
        <div><label>Customer cost</label><input name="price" type="number" step="0.01" value="0"></div>
      </div>
      <br>
      <button class="primary-btn" type="submit">Add part</button>
      <button class="ghost-btn" type="button" onclick="show('parts')">Cancel</button>
    </form>
  </div>`;
};

createPart = function(e) {
  e.preventDefault();
  const f = new FormData(e.target);
  const rp = f.get("reorderPoint");
  parts.push({
    id: uid(),
    brand: f.get("brand"),
    category: f.get("category"),
    productName: f.get("productName"),
    qtySize: f.get("qtySize"),
    sku: f.get("sku"),
    upc: f.get("upc") || "",
    description: f.get("description"),
    price: parseFloat(f.get("price")) || 0,
    qtyOnHand: parseInt(f.get("qtyOnHand"), 10) || 0,
    reorderPoint: (rp === "" || rp == null) ? "" : parseInt(rp, 10),
    inventoryStatus: f.get("inventoryStatus") || "untracked"
  });
  save();
  show("parts");
};

savePart = function(e, id) {
  e.preventDefault();
  const f = new FormData(e.target);
  const p = parts.find(x => x.id === id);
  if (!p) return;
  p.brand = f.get("brand");
  p.category = f.get("category");
  p.productName = f.get("productName");
  p.qtySize = f.get("qtySize");
  p.sku = f.get("sku");
  p.upc = f.get("upc") || "";
  p.description = f.get("description");
  p.price = parseFloat(f.get("price")) || 0;
  p.qtyOnHand = parseInt(f.get("qtyOnHand"), 10) || 0;
  const rp = f.get("reorderPoint");
  p.reorderPoint = (rp === "" || rp == null) ? "" : parseInt(rp, 10);
  p.inventoryStatus = f.get("inventoryStatus") || "untracked";
  save();
  show("part", id);
};


/* ---------- Unlisted / generic parts ---------- */
function startAddUnlistedToCatalog(gi) {
  const g = unlistedPartGroups()[gi];
  if (!g) return;
  const box = document.getElementById("unlisted-action");
  if (!box) { show("newpart"); sessionStorage.setItem("aom_newpart_prefill", JSON.stringify({ productName: g.desc, description: g.desc, sku: g.sku || "", linkKey: g.key })); return; }
  box.innerHTML = `<form class="stack-form unlisted-form" onsubmit="submitAddUnlisted(event)">
    <h4>Add “${esc(g.desc)}” to the catalog</h4>
    <input type="hidden" name="linkKey" value="${esc(g.key)}">
    <label>Product name <input name="productName" value="${esc(g.desc)}" required></label>
    <label>Brand <input name="brand" placeholder="Optional"></label>
    <label>Part number / SKU <input name="sku" value="${esc(g.sku)}" placeholder="Leave blank if you do not have it yet"></label>
    <label>Description <input name="description" value="${esc(g.desc)}"></label>
    <label>Customer cost <input name="price" type="number" step="0.01" value="0"></label>
    <div class="form-actions">
      <button type="submit" class="primary-btn">Add to catalog and attach</button>
      <button type="button" class="ghost-btn" onclick="document.getElementById('unlisted-action').innerHTML=''">Cancel</button>
    </div>
  </form>`;
  box.scrollIntoView({ block: "nearest" });
}

function startAttachUnlisted(gi) {
  const g = unlistedPartGroups()[gi];
  if (!g) return;
  const box = document.getElementById("unlisted-action");
  if (!box) return;
  const opts = parts.map(p => `<option value="${p.id}">${esc((p.brand || "") + " " + (p.productName || "") + (p.sku ? " · " + p.sku : ""))}</option>`).join("");
  box.innerHTML = `<form class="stack-form unlisted-form" onsubmit="submitAttachUnlisted(event)">
    <h4>Attach a catalog part to “${esc(g.desc)}”</h4>
    <input type="hidden" name="linkKey" value="${esc(g.key)}">
    <label>Catalog item
      <select name="catalogId" required>
        <option value="">Choose a catalog part</option>
        ${opts}
      </select>
    </label>
    <p class="muted-copy">The name on the record stays the same. The part number from the catalog is attached to every line that uses this name.</p>
    <div class="form-actions">
      <button type="submit" class="primary-btn">Attach part number</button>
      <button type="button" class="ghost-btn" onclick="document.getElementById('unlisted-action').innerHTML=''">Cancel</button>
    </div>
  </form>`;
  box.scrollIntoView({ block: "nearest" });
}

function submitAddUnlisted(ev) {
  ev.preventDefault();
  const fd = new FormData(ev.target);
  const linkKey = String(fd.get("linkKey") || "");
  const item = {
    id: uid(),
    brand: String(fd.get("brand") || "").trim(),
    category: "",
    productName: String(fd.get("productName") || "").trim(),
    qtySize: "",
    sku: String(fd.get("sku") || "").trim(),
    upc: "",
    description: String(fd.get("description") || "").trim(),
    price: parseFloat(fd.get("price")) || 0,
    qtyOnHand: 0,
    reorderPoint: "",
    inventoryStatus: "untracked"
  };
  parts.push(item);
  ensurePartInventory(item);
  linkLinesToCatalog(linkKey, item);
  save();
  toast("Added to the catalog and attached to the records that use this name.");
  show("parts");
}

function submitAttachUnlisted(ev) {
  ev.preventDefault();
  const fd = new FormData(ev.target);
  const item = parts.find(p => p.id === fd.get("catalogId"));
  if (!item) return;
  linkLinesToCatalog(String(fd.get("linkKey") || ""), item);
  save();
  toast("Part number attached to the matching record lines.");
  show("parts");
}

function linkLinesToCatalog(linkKey, item) {
  const key = normPartKey(linkKey);
  jobs.forEach(j => {
    (j.parts || []).forEach(p => {
      if (p.catalogId) return;
      if (normPartKey(p.desc) !== key) return;
      p.catalogId = item.id;
      if (item.sku) p.sku = item.sku;
      p.partNo = item.sku || p.partNo || "";
    });
  });
}

function syncLinesForCatalogPart(item) {
  if (!item) return;
  jobs.forEach(j => {
    (j.parts || []).forEach(p => {
      if (p.catalogId === item.id) {
        if (item.sku) { p.sku = item.sku; p.partNo = item.sku; }
      }
    });
  });
}

function addGenericPart(jid) {
  const name = prompt("Generic part name (for example, lower unit or connecting rod):");
  if (!name || !String(name).trim()) return;
  const j = jobs.find(x => x.id === jid);
  if (!j) return;
  j.parts = j.parts || [];
  j.parts.push({ qty: 1, desc: String(name).trim(), price: 0, generic: true, sku: "", catalogId: "", orderStatus: "none" });
  if (Array.isArray(j.history)) j.history.push({ at: new Date().toISOString(), event: "Generic part added", detail: String(name).trim() + " — not in the catalog yet.", by: "Shop" });
  save();
  toast("Generic part added. It is flagged as not in the catalog until you attach a part number.");
  show("job", jid);
}

function addToCatalogFromLine(jid, i) {
  const j = jobs.find(x => x.id === jid);
  const line = j && j.parts && j.parts[i];
  if (!line) return;
  sessionStorage.setItem("aom_newpart_prefill", JSON.stringify({
    productName: line.desc || "",
    description: line.desc || "",
    sku: line.sku || line.partNo || "",
    linkKey: normPartKey(line.desc)
  }));
  show("newpart");
}

const _linePartsHub = lineParts;
lineParts = function(jid, i, l) {
  const html = _linePartsHub(jid, i, l);
  if (!isUnlistedPart(l)) return html;
  const actions = `<div class="part-unlisted" data-testid="unlisted-flag">
    <span class="sub-badge not-catalog">Not in catalog</span>
    <button type="button" class="linkish" onclick="event.stopPropagation(); addToCatalogFromLine('${jid}',${i})">Add to catalog</button>
    <span class="muted-copy">or add a part number later on the Parts page</span>
  </div>`;
  return html + actions;
};

const _renderJobHub = renderJob;
renderJob = function(id) {
  const html = _renderJobHub(id);
  if (typeof html !== "string") return html;
  return html.replace(
    `<button class="btn secondary" onclick="addLine('${id}','parts')">+ Part</button>`,
    `<button class="btn secondary" onclick="addLine('${id}','parts')">+ Part</button> <button class="btn secondary" onclick="addGenericPart('${id}')">+ Generic part</button>`
  );
};

const _createPartLink = createPart;
createPart = function(e) {
  _createPartLink(e);
  const pre = (() => { try { return JSON.parse(sessionStorage.getItem("aom_newpart_prefill") || "null"); } catch (err) { return null; } })();
  if (pre && pre.linkKey) {
    const item = parts[parts.length - 1];
    if (item) { linkLinesToCatalog(pre.linkKey, item); save(); }
    sessionStorage.removeItem("aom_newpart_prefill");
    show("parts");
  }
};

const _savePartLink = savePart;
savePart = function(e, id) {
  _savePartLink(e, id);
  const item = parts.find(x => x.id === id);
  if (item) { syncLinesForCatalogPart(item); save(); }
};

const _renderNewPartPrefill = renderNewPart;
renderNewPart = function() {
  let html = _renderNewPartPrefill();
  const pre = (() => { try { return JSON.parse(sessionStorage.getItem("aom_newpart_prefill") || "null"); } catch (err) { return null; } })();
  if (!pre) return html;
  html = html.replace('placeholder="10W-40"', `placeholder="10W-40" value="${esc(pre.productName || "")}"`);
  html = html.replace('placeholder="20506"', `placeholder="20506" value="${esc(pre.sku || "")}"`);
  html = html.replace('placeholder="Marine 4T Motor Oil SAE 10W-40"', `placeholder="Marine 4T Motor Oil SAE 10W-40" value="${esc(pre.description || "")}"`);
  return html;
};


function markPipeOverflow() {
  document.querySelectorAll(".pipe-box").forEach(box => {
    const sc = box.querySelector(".pipe-scroll");
    const thumb = box.querySelector(".pipe-thumb");
    if (!sc) return;
    const overflow = sc.scrollHeight > sc.clientHeight + 1;
    box.classList.toggle("is-overflow", overflow);
    if (!thumb) return;
    const trackH = sc.clientHeight || 0;
    const ratio = sc.scrollHeight ? (sc.clientHeight / sc.scrollHeight) : 1;
    const thumbH = Math.max(22, Math.round(trackH * Math.min(1, ratio)));
    const maxTop = Math.max(0, trackH - thumbH);
    const range = sc.scrollHeight - sc.clientHeight;
    const top = overflow && range > 0 ? (sc.scrollTop / range) * maxTop : 0;
    thumb.style.height = thumbH + "px";
    thumb.style.transform = "translateY(" + Math.round(top) + "px)";
    if (!sc.dataset.railBound) {
      sc.dataset.railBound = "1";
      sc.addEventListener("scroll", markPipeOverflow, { passive: true });
    }
  });
}

function formatHeaderClock(d) {
  const time = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  const weekday = d.toLocaleDateString("en-US", { weekday: "long" });
  const date = d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  return time + " · " + weekday + " · " + date;
}

function tickHeaderClock() {
  const el = document.getElementById("headerClock");
  if (!el) return;
  const d = new Date();
  el.textContent = formatHeaderClock(d);
  el.setAttribute("datetime", d.toISOString());
}

function scheduleHeaderClock() {
  tickHeaderClock();
  const d = new Date();
  const ms = 60000 - (d.getSeconds() * 1000 + d.getMilliseconds());
  setTimeout(scheduleHeaderClock, ms + 30);
}

/* ---------- Routing + export + boot ---------- */
const _showHub = show;
show = function(view, id) {
  currentView = view;
  if (view === "tech") currentTech = id || "";
  const aliases = {
    "archive-doc": "archive",
    review: "board",
    "invoice-doc": "board",
    merge: "board",
    calendar: "calendar",
    tech: "tech",
    shopchex: "shopchex",
    company: "company"
  };
  setActiveNav(aliases[view] || view);
  const app = document.getElementById("app");
  if (!app) return _showHub(view, id);
  if (view === "calendar") app.innerHTML = renderCalendar();
  else if (view === "tech") app.innerHTML = renderTech(id);
  else if (view === "shopchex") app.innerHTML = renderShopChex();
  else if (view === "review") app.innerHTML = renderInvoiceReview(id);
  else if (view === "invoice-doc") app.innerHTML = renderInvoiceDoc(id);
  else if (view === "archive-doc") app.innerHTML = renderArchiveDoc(id);
  else if (view === "merge") app.innerHTML = renderMerge(id);
  else _showHub(view, id);
  window.scrollTo(0, 0);
  const main = document.querySelector("main");
  if (main) main.scrollTop = 0;
  if (view === "home") {
    requestAnimationFrame(markPipeOverflow);
  }
};

const _exportDataHub = exportData;
exportData = function() {
  const blob = new Blob([JSON.stringify({
    docs: jobs, jobs, customers, boats, motors, parts,
    company: companyData(),
    techLinks: loadTechLinks(),
    calendarEvents: loadCalEvents()
  }, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "aom-crm-export.json";
  a.click();
};

function bootInventory() {
  if (!Array.isArray(parts)) return;
  parts.forEach(ensurePartInventory);
}
bootInventory();
scheduleHeaderClock();

hubComing = function(name) {
  if (name === "ShopChex") { show("shopchex"); return; }
  if (name === "TimeChex") {
    show("timesheets");
    return;
  }
  toast(name + " is coming.");
};

function toast(msg) {
  let el = document.getElementById("aom-toast");
  if (!el) {
    el = document.createElement("div");
    el.id = "aom-toast";
    el.className = "aom-toast";
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove("show"), 2800);
}
