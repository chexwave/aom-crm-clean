/* American Outboard Motors — ShopChex Phase 1 (4D shop calendar)
   A 3D view of the 2-bay shop and yard for one day, built from the same
   records the Calendar uses. three.js is bundled in assets/vendor/three
   and loaded only when this page opens, so the app works offline.
   Boats are gray placeholders sized from the boat record. No record
   fields are added or changed here. */

var scState = { day: "", mode: "day", sheet: null, selected: null, legend: false, pending: null, storage: null, view: "shop" };
var scWorld = null;          // live three.js world (null when the page is closed)
var scWorldToken = 0;        // bumps on every enter/leave so late async loads are dropped
var scThreeLib = null;       // cached module imports

var SC_MODELS = {
  shop: "assets/models/marine_shop_2bay.glb?v=sc1",
  fleet: "assets/models/fleet/",
  kit: "assets/models/kit/",
  v: "?v=sc2"
};

/* AOM storage boats — the 12 fleet models, parked for review. These are NOT CRM records:
   nothing here is read from or written to customer or boat data. */
var SC_FLEET = [
  { id: "01", file: "01_center_console_24ft.glb", short: "24' Center Console", ver: "Master CP04", hull: "Center console", feet: 24, support: "hull" },
  { id: "02", file: "02_bowrider_21ft.glb", short: "21' Bowrider", ver: "Master CP04", hull: "Bowrider", feet: 21, support: "hull" },
  { id: "03a", file: "03a_pontoon_24ft_tritoon.glb", short: "24' Tritoon", ver: "Master CP04", hull: "Pontoon (3 logs)", feet: 24, support: "pontoon", logs: [-0.955, 0, 0.955] },
  { id: "03b", file: "03b_pontoon_24ft_2log.glb", short: "24' Pontoon", ver: "Master CP04", hull: "Pontoon (2 logs)", feet: 24, support: "pontoon", logs: [-0.955, 0.955] },
  { id: "04", file: "04_pilothouse_25ft_v6.glb", short: "25' Pilothouse V6", ver: "Master CP04", hull: "Pilothouse", feet: 25, support: "hull" },
  { id: "05", file: "05_bay_boat_22ft_v4.glb", short: "22' Bay Boat V4", ver: "V4", hull: "Bay boat", feet: 22, support: "hull" },
  { id: "06", file: "06_express_cruiser_34ft_v3.glb", short: "34' Express Cruiser V3", ver: "V3", hull: "Express cruiser", feet: 34, support: "hull" },
  { id: "07", file: "07_sailboat_32ft_v4.glb", short: "32' Sailboat V4", ver: "V4", hull: "Sailboat (fin keel)", feet: 32, support: "sail" },
  { id: "08", file: "08_sportfish_40ft_v3.glb", short: "40' Sportfish V3", ver: "V3", hull: "Sportfish", feet: 40, support: "hull" },
  { id: "09", file: "09_bass_boat_19ft.glb", short: "19' Bass Boat", ver: "V1", hull: "Bass boat", feet: 19, support: "hull" },
  { id: "10", file: "10_pwc_jetski_v2.glb", short: "PWC Jet Ski V2", ver: "V2", hull: "PWC", feet: 10.5, support: "pwc" },
  { id: "11", file: "11_jon_boat_14ft_v2.glb", short: "14' Jon Boat V2", ver: "V2", hull: "Jon boat", feet: 14, support: "flat" }
];
/* Kit parts on display by the parts shed */
var SC_KIT = [
  { id: "kit-outboard", file: "outboard_v6.glb", short: "V6 Outboard", hull: "Kit part · motor", x: 19.6, z: 51.5, lift: 1.18, stand: "rack" },
  { id: "kit-sterndrive", file: "sterndrive_outdrive.glb", short: "Sterndrive", hull: "Kit part · drive", x: 21.2, z: 51.5, lift: 0.85, stand: "rack" },
  { id: "kit-jack", file: "boat_jack_stand.glb", short: "Jack Stand", hull: "Kit part · support", x: 19.6, z: 54.4, lift: 0, stand: "" },
  { id: "kit-blocks", file: "keel_cribbing_blocks.glb", short: "Keel Blocks", hull: "Kit part · support", x: 21.2, z: 54.4, lift: 0, stand: "" }
];
/* Show/hide groups. Tagged ones come from the model files (extras.shopchex_*);
   the Master CP04 boats have no tags, so those use part names. */
var SC_GROUPS = {
  ttop: { label: "T-top", tag: "shopchex_ttop_group" },
  bimini: { label: "Bimini", tag: "shopchex_bimini_group", names: /^(bimini_top|bimini_canvas|bimini_frame)$/ },
  tower: { label: "Tower", tag: "shopchex_tower_group", names: /^wake_tower_/ },
  sails: { label: "Sails", tag: "shopchex_sails_group" },
  roof: { label: "Roof", tag: "shopchex_roof_group" },
  flybridge: { label: "Flybridge", tag: "shopchex_roof_group" },
  chair: { label: "Fighting chair", tag: "shopchex_chair_group" },
  bowrail: { label: "Bow rail", tag: "shopchex_bow_rail" },
  sunpad: { label: "Sunpad", tag: "shopchex_sunpad_group" },
  portconsole: { label: "Port console", tag: "shopchex_port_console" },
  seats: { label: "Seats", tag: "shopchex_pedestal_seats" },
  seat: { label: "Seat", tag: "shopchex_seat_group" },
  enginebay: { label: "Engine (under seat)", tag: "shopchex_engine_bay" },
  jonseats: { label: "Seats", tag: "shopchex_seats_group" },
  gear: { label: "Gear", tag: "shopchex_gear_group" }
};
var SC_MODEL_GROUPS = {
  "01": ["ttop:t_top_"], "02": ["tower", "bimini"], "03a": ["bimini"], "03b": ["bimini"], "04": ["roof"],
  "05": ["ttop"], "06": ["bimini", "sunpad"], "07": ["sails"], "08": ["tower", "flybridge", "chair", "bowrail"],
  "09": ["portconsole", "seats"], "10": ["seat", "enginebay"], "11": ["jonseats", "gear"]
};
/* Storage pads in the AOM storage area behind the customer yard (x, z, yaw) */
var SC_STORAGE_SPOTS = [
  { x: -16.5, z: 42, yaw: 0 }, { x: -11, z: 42, yaw: 0 }, { x: -5.5, z: 42, yaw: 0 },
  { x: 0, z: 42, yaw: 0 }, { x: 5.5, z: 42, yaw: 0 }, { x: 11, z: 42, yaw: 0 },
  { x: -16.5, z: 56, yaw: 0 }, { x: -10.5, z: 56, yaw: 0 }, { x: -2.5, z: 56, yaw: 0 },
  { x: 5.5, z: 56, yaw: 0 }, { x: 11, z: 56, yaw: 0 }, { x: 15.8, z: 56, yaw: 0 }
];
var SC_LOT = { x0: -24, x1: 24, z0: -13, z1: 64 };
var SC_BAYS = [
  { id: "bay1", label: "Bay 1", x: -4.0, y: 0.72, z: -0.5, kind: "bay" },
  { id: "bay2", label: "Bay 2", x: 2.2, y: 0.72, z: -0.5, kind: "bay" }
];
var SC_STANDS = [
  { id: "stand1", label: "Work stand 1", x: -14.5, y: 0.6, z: -3.5, kind: "stand" },
  { id: "stand2", label: "Work stand 2", x: -14.5, y: 0.6, z: 6.0, kind: "stand" },
  { id: "stand3", label: "Work stand 3", x: 14.5, y: 0.6, z: -3.5, kind: "stand" }
];
var SC_YARD = (function() {
  const out = [];
  [15.5, 26].forEach((z, r) => {
    for (let i = 0; i < 7; i++) out.push({ id: "yard" + (r * 7 + i + 1), label: "Yard spot " + (r * 7 + i + 1), x: -13.5 + i * 4.5, y: 0.75, z, kind: "yard" });
  });
  return out;
})();

/* ---------- Dates + small helpers ---------- */
function scKey(d) {
  const x = (d instanceof Date) ? d : new Date(String(d || "").slice(0, 10) + "T12:00:00");
  if (isNaN(x)) return scKey(new Date());
  return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0");
}
function scToday() { return scKey(new Date()); }
function scDate(key) { return new Date(scKey(key) + "T12:00:00"); }
function scAddDays(key, n) { const d = scDate(key); d.setDate(d.getDate() + n); return scKey(d); }
function scWeekStart(key) {
  const d = scDate(key);
  const dow = d.getDay();
  d.setDate(d.getDate() + (dow === 0 ? -6 : 1 - dow));
  return scKey(d);
}
function scEsc(s) {
  if (typeof esc === "function") return esc(s);
  return String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function scFmtDay(key, opts) {
  return scDate(key).toLocaleDateString("en-US", opts || { weekday: "short", month: "short", day: "numeric" });
}
function scHM(hours) {
  const mins = Math.round((Number(hours) || 0) * 60);
  if (mins <= 0) return "";
  const h = Math.floor(mins / 60), m = mins % 60;
  if (h && m) return h + "h " + m + "m";
  return h ? h + "h" : m + "m";
}
function scStage(j) { return typeof docStage === "function" ? docStage(j) : (j.stage || ""); }
function scStatus(j) { return typeof assignmentStatus === "function" ? assignmentStatus(j) : "Scheduled"; }
function scComplete(j) {
  if (typeof calJobComplete === "function") return calJobComplete(j);
  const st = scStage(j);
  return st === "Invoice" || st === "Archive" || !!j.jobComplete;
}
function scTechNames(j) {
  if (typeof jobTechRecords === "function") {
    const recs = jobTechRecords(j) || [];
    if (recs.length) return recs.map(r => r.name);
  }
  return j.assignedTo ? [j.assignedTo] : [];
}
function scTechColor(name) {
  if (!name) return "#8A94A3";
  return typeof techColor === "function" ? techColor(name) : "#0B1F3A";
}
function scJobNumber(j) {
  if (typeof jobLabel === "function") return jobLabel(j);
  return j.jobNumber || j.id;
}
function scTimeText(j) {
  const sch = j.schedule || {};
  const anytime = typeof isAnyTimeSchedule === "function" ? isAnyTimeSchedule(sch) : !String(sch.start || "").includes("T");
  if (anytime) return "Any time";
  const t = String(sch.start || "").slice(11, 16);
  return (typeof fmtClock === "function" && t) ? fmtClock(t) : t;
}
function scDurationHours(j) {
  const sch = j.schedule || {};
  if (sch.durationHours) return Number(sch.durationHours) || 0;
  if (sch.start && sch.end && String(sch.start).includes("T") && String(sch.end).includes("T")) {
    const a = new Date(sch.start), b = new Date(sch.end);
    if (!isNaN(a) && !isNaN(b) && b > a) return (b - a) / 3600000;
  }
  return 0;
}
function scBoatFor(j) {
  if (typeof invFindBoat === "function") return invFindBoat(j);
  const list = typeof boats !== "undefined" ? boats : [];
  if (j.boatId) { const b = list.find(x => x.id === j.boatId); if (b) return b; }
  return null;
}
function scCustomerName(boat, j) {
  if (j && j.customerName) return j.customerName;
  const list = typeof customers !== "undefined" ? customers : [];
  const c = boat && list.find(x => x.id === boat.currentCustomerId);
  return c ? (c.name || [c.first, c.last].filter(Boolean).join(" ")) : "";
}
function scBoatFeet(boat) {
  const m = String((boat && boat.size) || "").match(/([\d.]+)/);
  const ft = m ? parseFloat(m[1]) : 0;
  return ft >= 8 && ft <= 60 ? ft : 20;
}

/* ---------- Which jobs show (same rule as the Calendar) ---------- */
function scJobsOnDay(key) {
  const list = typeof jobs !== "undefined" ? jobs : [];
  return list.filter(j => {
    if (!j || j.mergedInto) return false;
    const st = scStage(j);
    if (st === "Archive" || st === "Estimate") return false;
    const sch = j.schedule || {};
    if (!sch.start) return false;
    const s = scKey(sch.start);
    const e = sch.end ? scKey(sch.end) : s;
    return key >= s && key <= (e >= s ? e : s);
  }).sort((a, b) => {
    const at = scTimeText(a) === "Any time" ? "99" : String(a.schedule.start);
    const bt = scTimeText(b) === "Any time" ? "99" : String(b.schedule.start);
    return at.localeCompare(bt) || String(a.customerName || "").localeCompare(String(b.customerName || ""));
  });
}
function scNeedsList() {
  return typeof jobsNeedingAssignOrSchedule === "function" ? jobsNeedingAssignOrSchedule() : [];
}

/* Spots for the chosen day:
   - jobs on that day fill Bay 1, Bay 2, then the work stands, then the yard
   - boats sitting at the shop or yard right now fill the remaining yard spots */
function scPlacements(key) {
  const groups = [];
  const byKey = {};
  scJobsOnDay(key).forEach(j => {
    const boat = scBoatFor(j);
    const k = boat ? "b:" + boat.id : (j.boat ? "n:" + String(j.boat).toLowerCase() + ":" + (j.customerId || "") : "j:" + j.id);
    if (!byKey[k]) { byKey[k] = { key: k, boat, jobs: [], source: "day" }; groups.push(byKey[k]); }
    byKey[k].jobs.push(j);
  });
  const slots = SC_BAYS.concat(SC_STANDS);
  const yard = SC_YARD.slice();
  const out = [];
  groups.forEach((g, i) => {
    const spot = i < slots.length ? slots[i] : yard.shift();
    if (spot) out.push(Object.assign(g, { spot }));
  });
  const list = typeof boats !== "undefined" ? boats : [];
  const jobList = typeof jobs !== "undefined" ? jobs : [];
  list.forEach(b => {
    if (!b || byKey["b:" + b.id]) return;
    if (b.status && b.status !== "Active") return;
    if (!/shop|yard/i.test(String(b.location || ""))) return;
    if (!yard.length) return;
    const recs = jobList.filter(j => !j.mergedInto && (j.boatId === b.id) && scStage(j) !== "Estimate" && scStage(j) !== "Archive");
    out.push({ key: "b:" + b.id, boat: b, jobs: recs, source: "yard", spot: yard.shift() });
  });
  return out;
}
function scGroupStatus(g) {
  if (g.source === "day") {
    const sts = g.jobs.map(scStatus);
    if (sts.includes("In Progress")) return "In Progress";
    if (sts.includes("Scheduled")) return "Scheduled";
    if (sts.includes("Tentative")) return "Tentative";
    if (sts.every(s => s === "Complete")) return "Done";
    return sts[0] || "Scheduled";
  }
  const open = g.jobs.filter(j => !scComplete(j));
  if (open.some(j => scStatus(j) === "In Progress")) return "In Progress";
  if (open.length) return "Waiting";
  if (g.jobs.some(j => scStage(j) === "Invoice")) return "Ready for pickup";
  return "Stored";
}
function scGroupTech(g) {
  const pick = g.jobs.find(j => !scComplete(j)) || g.jobs[0];
  if (!pick) return "";
  const names = scTechNames(pick).filter(n => !(typeof isPoolTech === "function" && isPoolTech(n)));
  return names[0] || "";
}
function scGroupTitle(g) {
  if (g.boat && g.boat.name) return g.boat.name;
  return (g.jobs[0] && (g.jobs[0].boat || g.jobs[0].motor)) || "Boat";
}
function scStatusClass(st) {
  return { "In Progress": "go", "Scheduled": "set", "Tentative": "warn", "Done": "ok", "Ready for pickup": "ok", "Waiting": "wait", "Stored": "idle" }[st] || "set";
}

/* ---------- Page shell ---------- */
function renderShopChex() {
  if (!scState.day) scState.day = scToday();
  return `
  <div class="sc-page" id="scPage" data-testid="shopchex">
    <div class="sc-world" id="scWorld" data-testid="sc-world"></div>
    <div class="sc-labels" id="scLabels" aria-hidden="false"></div>
    <div class="sc-ui" id="scUi"></div>
    <div class="sc-loading" id="scLoading" data-testid="sc-loading">Loading the shop…</div>
  </div>`;
}

function scRenderUI() {
  const ui = document.getElementById("scUi");
  if (!ui) return;
  const key = scState.day;
  const today = scToday();
  const isToday = key === today;
  const dayJobs = scJobsOnDay(key);
  const needs = scNeedsList();
  const week = scState.mode === "week";
  const ws = scWeekStart(key);
  const weekDays = Array.from({ length: 7 }, (_, i) => scAddDays(ws, i));
  const listJobs = week ? weekDays.reduce((n, d) => n + scJobsOnDay(d).length, 0) : dayJobs.length;
  const title = week
    ? scFmtDay(ws, { month: "short", day: "numeric" }) + " – " + scFmtDay(weekDays[6], { month: "short", day: "numeric" })
    : scFmtDay(key);

  const weekRow = week ? `<div class="sc-week" data-testid="sc-week">${weekDays.map(d => {
    const n = scJobsOnDay(d).length;
    const dt = scDate(d);
    return `<button type="button" class="sc-wd ${d === key ? "on" : ""} ${d === today ? "today" : ""}" data-testid="sc-weekday" data-date="${d}" onclick="scSetDay('${d}')">
      <span class="sc-wd-name">${dt.toLocaleDateString("en-US", { weekday: "short" })}</span>
      <span class="sc-wd-num">${dt.getDate()}</span>
      <span class="sc-wd-count ${n ? "has" : ""}">${n}</span>
    </button>`;
  }).join("")}</div>` : "";

  ui.innerHTML = `
    <div class="sc-top" data-testid="sc-strip">
      <button type="button" class="sc-btn sc-arrow" data-testid="sc-prev" aria-label="${week ? "Previous week" : "Previous day"}" onclick="scStep(-1)">◀</button>
      <div class="sc-date" data-testid="sc-date" data-date="${key}"><strong>${scEsc(title)}</strong>${!week && isToday ? `<span class="sc-today-dot">Today</span>` : ""}</div>
      <button type="button" class="sc-btn sc-arrow" data-testid="sc-next" aria-label="${week ? "Next week" : "Next day"}" onclick="scStep(1)">▶</button>
      <button type="button" class="sc-btn sc-todaybtn ${isToday ? "dim" : ""}" data-testid="sc-today" onclick="scSetDay(scToday())">Today</button>
      <div class="sc-seg" role="group" aria-label="Day or week">
        <button type="button" class="${week ? "" : "on"}" data-testid="sc-mode-day" onclick="scSetMode('day')">Day</button>
        <button type="button" class="${week ? "on" : ""}" data-testid="sc-mode-week" onclick="scSetMode('week')">Week</button>
      </div>
    </div>
    ${weekRow}
    <div class="sc-dock sc-dock-left">
      <button type="button" class="sc-chip ${scState.sheet ? "on" : ""}" data-testid="sc-jobs-chip" onclick="scToggleSheet()">
        <span>Jobs <b>${listJobs}</b></span><span class="sc-chip-sep"></span><span class="${needs.length ? "sc-needs" : ""}">Needs <b>${needs.length}</b></span>
      </button>
    </div>
    <div class="sc-dock sc-dock-right">
      <button type="button" class="sc-btn sc-round" title="Reset view" aria-label="Reset view" data-testid="sc-reset" onclick="scResetView()">⟲</button>
      <button type="button" class="sc-btn sc-round ${scState.legend ? "on" : ""}" title="What am I looking at?" aria-label="Legend" data-testid="sc-legend-btn" onclick="scToggleLegend()">?</button>
    </div>
    ${scState.legend ? scLegendHTML() : ""}
    ${scState.sheet ? scSheetHTML(week, weekDays, dayJobs, needs) : ""}
    ${scState.selected ? scCardHTML() : ""}`;
  scLayoutOverlays();
}

function scLegendHTML() {
  return `<div class="sc-legend" data-testid="sc-legend">
    <button type="button" class="sc-x" aria-label="Close" onclick="scToggleLegend()">✕</button>
    <p><b>Bays and work stands</b> — jobs on the picked day.</p>
    <p><b>Yard</b> — boats sitting at the shop or yard right now.</p>
    <p><b>Colored pad</b> — the tech on the job. Gray boats are stand-ins until boat looks are added.</p>
    <p><b class="sc-aom-key">Blue pad</b> — AOM storage boats (the model set, not customer records).</p>
    <label class="sc-switch" data-testid="sc-storage-toggle">
      <input type="checkbox" ${scStorageOn() ? "checked" : ""} onchange="scSetStorage(this.checked)">
      <span>Show AOM storage boats</span>
    </label>
    <div class="sc-legend-btns">
      <button type="button" class="sc-btn ${scState.view === "storage" ? "on" : ""}" data-testid="sc-view-storage" onclick="scViewStorage()">Go to storage</button>
      <button type="button" class="sc-btn ${scState.view === "shop" ? "on" : ""}" data-testid="sc-view-shop" onclick="scViewShop()">Go to shop</button>
    </div>
    <p class="sc-hint">Drag to turn · pinch or scroll to zoom · tap a boat for details.</p>
  </div>`;
}

function scJobRow(j, opts) {
  const names = scTechNames(j);
  const color = scTechColor(names[0]);
  const st = opts && opts.needs ? (typeof queueReason === "function" ? queueReason(j) : "Needs a date or tech") : scStatus(j);
  const dur = scHM(scDurationHours(j));
  const time = opts && opts.needs ? scStage(j) : [scTimeText(j), dur].filter(Boolean).join(" · ");
  const dots = names.length ? names.map(n => `<i class="sc-dot" style="background:${scEsc(scTechColor(n))}"></i>${scEsc(n)}`).join(" ") : `<span class="sc-muted">No tech</span>`;
  const findBtn = opts && opts.find ? `<button type="button" class="sc-find" data-testid="sc-find" title="Show in 3D" aria-label="Show in 3D" onclick="event.stopPropagation(); scFindJob('${scEsc(j.id)}','${scEsc(opts.day || "")}')">◎</button>` : "";
  return `<div class="sc-row" role="button" tabindex="0" data-testid="${opts && opts.needs ? "sc-needs-row" : "sc-job-row"}" data-job="${scEsc(j.id)}" style="border-left-color:${scEsc(color)}" onclick="scOpenRecord('${scEsc(j.id)}')">
    <div class="sc-row-main">
      <div class="sc-row-top"><b>${scEsc(j.customerName || "No customer")}</b><span class="sc-row-num">${scEsc(scJobNumber(j))}</span></div>
      <div class="sc-row-sub">${scEsc(j.boat || j.motor || "No boat")} · ${scEsc(time)}</div>
      <div class="sc-row-sub">${dots} <span class="sc-pill sc-${opts && opts.needs ? "miss" : scStatusClass(st)}">${scEsc(st)}</span></div>
    </div>
    ${findBtn}
  </div>`;
}

function scSheetHTML(week, weekDays, dayJobs, needs) {
  let body = "";
  if (week) {
    body = weekDays.map(d => {
      const list = scJobsOnDay(d);
      if (!list.length) return "";
      return `<div class="sc-group-h">${scEsc(scFmtDay(d))}</div>` + list.map(j => scJobRow(j, { find: true, day: d })).join("");
    }).join("") || `<p class="sc-empty" data-testid="sc-empty">No jobs on the calendar this week.</p>`;
  } else {
    body = dayJobs.length ? dayJobs.map(j => scJobRow(j, { find: true, day: scState.day })).join("") : `<p class="sc-empty" data-testid="sc-empty">No jobs on the calendar this day.</p>`;
  }
  const needsBody = needs.length ? needs.map(j => scJobRow(j, { needs: true })).join("") : `<p class="sc-empty">Nothing is waiting for a date or a tech.</p>`;
  return `<aside class="sc-sheet" data-testid="sc-sheet">
    <div class="sc-sheet-head">
      <span class="sc-grab" aria-hidden="true"></span>
      <h3>${week ? "This week" : scEsc(scFmtDay(scState.day))}</h3>
      <button type="button" class="sc-x" aria-label="Close list" data-testid="sc-sheet-close" onclick="scToggleSheet(false)">✕</button>
    </div>
    <div class="sc-sheet-body">
      <div class="sc-sec" data-testid="sc-day-list">${body}</div>
      <div class="sc-group-h sc-needs-h">Needs scheduling or a tech <span class="sc-count">${needs.length}</span></div>
      <div class="sc-sec" data-testid="sc-needs-list">${needsBody}</div>
    </div>
  </aside>`;
}

function scStorageItem(key) {
  const w = scWorld;
  return w && w.storageItems ? w.storageItems.find(x => x.key === key) || null : null;
}
function scCardHTML() {
  if (String(scState.selected || "").startsWith("s:")) return scModelCardHTML();
  const g = scWorld && scWorld.groups ? scWorld.groups.find(x => x.key === scState.selected) : null;
  if (!g) return "";
  const b = g.boat;
  const st = scGroupStatus(g);
  const tech = scGroupTech(g);
  const spec = b ? [b.year, b.brand, b.model].filter(Boolean).join(" ") + (b.size ? " · " + b.size : "") : "";
  const jobsShown = g.source === "day" ? g.jobs : g.jobs.filter(j => !scComplete(j) || scStage(j) === "Invoice");
  const rows = jobsShown.map(j => {
    const dur = scHM(scDurationHours(j));
    const when = j.schedule && j.schedule.start ? scFmtDay(scKey(j.schedule.start)) + " · " + scTimeText(j) + (dur ? " · " + dur : "") : "Not scheduled";
    return `<button type="button" class="sc-card-job" data-testid="sc-card-job" data-job="${scEsc(j.id)}" onclick="scOpenRecord('${scEsc(j.id)}')">
      <span><b>${scEsc(scJobNumber(j))}</b> · ${scEsc(scStage(j))} · ${scEsc(scStatus(j))}</span>
      <span class="sc-muted">${scEsc(when)}${j.schedule && j.schedule.note ? " · " + scEsc(j.schedule.note) : ""}</span>
    </button>`;
  }).join("");
  const main = jobsShown[0];
  const openBtn = main
    ? `<button type="button" class="sc-primary" data-testid="sc-open-record" onclick="scOpenRecord('${scEsc(main.id)}')">Open record</button>`
    : (b ? `<button type="button" class="sc-primary" data-testid="sc-open-record" onclick="show('boat','${scEsc(b.id)}')">Open boat</button>` : "");
  return `<aside class="sc-card" data-testid="sc-card" data-key="${scEsc(g.key)}">
    <div class="sc-card-head" style="border-left-color:${scEsc(scTechColor(tech))}">
      <div class="sc-card-title">
        <b>${scEsc(scGroupTitle(g))}</b>
        <span class="sc-muted">${scEsc(scCustomerName(b, g.jobs[0]) || "No customer")} · ${scEsc(g.spot.label)}</span>
      </div>
      <button type="button" class="sc-x" aria-label="Close" data-testid="sc-card-close" onclick="scSelect(null)">✕</button>
    </div>
    <div class="sc-card-meta">
      <span class="sc-pill sc-${scStatusClass(st)}">${scEsc(st)}</span>
      ${tech ? `<span><i class="sc-dot" style="background:${scEsc(scTechColor(tech))}"></i>${scEsc(tech)}</span>` : `<span class="sc-muted">No tech</span>`}
      ${spec ? `<span class="sc-muted sc-spec">${scEsc(spec)}</span>` : ""}
    </div>
    ${rows ? `<div class="sc-card-jobs">${rows}</div>` : ""}
    <div class="sc-card-actions">${openBtn}</div>
  </aside>`;
}

function scModelCardHTML() {
  const it = scStorageItem(scState.selected);
  if (!it) return "";
  const m = it.model;
  const tris = it.tris ? it.tris.toLocaleString("en-US") : "…";
  const len = it.size ? (it.size[2] / 0.3048).toFixed(1) + " ft (" + it.size[2].toFixed(2) + " m)" : "…";
  const beam = it.size ? (it.size[0] / 0.3048).toFixed(1) + " ft" : "";
  const groups = (it.groups || []).map(gp => {
    const on = gp.visible;
    return `<button type="button" class="sc-toggle ${on ? "on" : ""}" data-testid="sc-group-toggle" data-group="${scEsc(gp.id)}" aria-pressed="${on}" onclick="scToggleModelGroup('${scEsc(it.key)}','${scEsc(gp.id)}')"><i></i>${scEsc(gp.label)}</button>`;
  }).join("");
  const focused = scState.focusKey === it.key;
  return `<aside class="sc-card sc-mcard" data-testid="sc-model-card" data-key="${scEsc(it.key)}" data-model="${scEsc(m.id)}">
    <div class="sc-card-head sc-aom-head">
      <div class="sc-card-title">
        <b>${scEsc(m.short)}</b>
        <span class="sc-muted"><span class="sc-aom-tag">AOM storage</span> · ${m.kit ? "Kit part" : "Model #" + scEsc(m.id) + " · " + scEsc(m.ver)}</span>
      </div>
      <button type="button" class="sc-x" aria-label="Close" data-testid="sc-card-close" onclick="scSelect(null)">✕</button>
    </div>
    <div class="sc-mstats" data-testid="sc-model-stats">
      <span><em>Length</em><b>${scEsc(len)}</b></span>
      ${beam && !m.kit ? `<span><em>Beam</em><b>${scEsc(beam)}</b></span>` : ""}
      <span><em>${m.kit ? "Type" : "Hull"}</em><b>${scEsc(m.hull.replace(/^Kit part · /, ""))}</b></span>
      <span><em>Triangles</em><b>${scEsc(tris)}</b></span>
    </div>
    ${groups ? `<div class="sc-groups" data-testid="sc-groups">${groups}</div>` : ""}
    <div class="sc-card-actions sc-macts">
      <button type="button" class="sc-btn sc-nav" data-testid="sc-model-prev" aria-label="Previous model" onclick="scStepModel(-1)">◀</button>
      <button type="button" class="sc-primary ${focused ? "on" : ""}" data-testid="sc-focus" onclick="scFocusModel('${scEsc(it.key)}')">${focused ? "Focused · drag to orbit" : "Focus"}</button>
      <button type="button" class="sc-btn sc-nav" data-testid="sc-model-next" aria-label="Next model" onclick="scStepModel(1)">▶</button>
    </div>
  </aside>`;
}

/* ---------- Actions ---------- */
function scOpenRecord(id) {
  if (typeof openWorkDoc === "function") openWorkDoc(id);
  else show("job", id);
}
function scSetDay(key) {
  scState.day = scKey(key);
  scState.selected = null;
  scRenderUI();
  scPlaceBoats();
}
function scStep(n) { scSetDay(scAddDays(scState.day, scState.mode === "week" ? n * 7 : n)); }
function scSetMode(m) { scState.mode = m === "week" ? "week" : "day"; scRenderUI(); }
function scToggleSheet(force) {
  scState.sheet = (force === undefined ? !scState.sheet : !!force) ? "jobs" : null;
  if (scState.sheet && scIsPhone()) scState.selected = null;
  if (scState.sheet) scState.legend = false;
  scRenderUI();
  scHighlight();
}
function scToggleLegend() { scState.legend = !scState.legend; scRenderUI(); }
function scSelect(key) {
  if (scState.selected && scState.selected !== key && String(scState.selected).startsWith("s:")) scState.focusKey = null;
  if (!key) scState.focusKey = null;
  scState.selected = key || null;
  if (key && scIsPhone()) scState.sheet = null;
  if (key) scState.legend = false;
  scRenderUI();
  scHighlight();
  if (key) scFocusOn(key);
}
function scFindJob(id, day) {
  if (day && day !== scState.day) { scState.day = day; scPlaceBoats(); }
  const g = scWorld && scWorld.groups ? scWorld.groups.find(x => x.jobs.some(j => j.id === id)) : null;
  if (g) scSelect(g.key);
  else { scState.pending = id; scRenderUI(); }
}
function openShopChex(day, jobId) {
  scState.day = day ? scKey(day) : scToday();
  scState.mode = "day";
  scState.pending = jobId || null;
  scState.selected = null;
  show("shopchex");
}
function scIsPhone() { return window.innerWidth < 760; }

/* ---------- AOM storage toggle ---------- */
function scStorageOn() {
  if (scState.storage === null || scState.storage === undefined) {
    let v = null;
    try { v = localStorage.getItem("aom_shopchex_storage"); } catch (e) {}
    scState.storage = v === null ? true : v === "1";   // default ON
  }
  return !!scState.storage;
}
function scSetStorage(on) {
  scState.storage = !!on;
  try { localStorage.setItem("aom_shopchex_storage", on ? "1" : "0"); } catch (e) {}
  if (!on && String(scState.selected || "").startsWith("s:")) { scState.selected = null; scState.focusKey = null; }
  if (!on && scState.view === "storage") scState.view = "shop";
  scApplyStorage();
  scRenderUI();
  if (scWorld) scResetView();
}
function scApplyStorage() {
  const w = scWorld;
  if (!w || !w.storageRoot) return;
  const on = scStorageOn();
  w.storageRoot.visible = on;
  if (on) scLoadStorage();
  scBuildLabels();
  scHighlight();
}

/* ---------- Layout ---------- */
function scLayout() {
  const page = document.getElementById("scPage");
  if (!page) return;
  const top = page.getBoundingClientRect().top + window.scrollY;
  const nav = document.querySelector(".bottom-nav");
  const navH = nav && getComputedStyle(nav).display !== "none" ? nav.getBoundingClientRect().height : 0;
  const h = Math.max(320, Math.floor(window.innerHeight - top - navH));
  page.style.height = h + "px";
  if (scWorld) scResize();
  scLayoutOverlays();
}
function scLayoutOverlays() {
  const page = document.getElementById("scPage");
  if (!page) return;
  const top = page.querySelector(".sc-top");
  const week = page.querySelector(".sc-week");
  const offset = (top ? top.offsetHeight + 8 : 0) + (week ? week.offsetHeight + 6 : 0) + 8;
  page.style.setProperty("--sc-top-h", offset + "px");
}

/* ---------- Enter / leave ---------- */
function scEnter() {
  document.body.classList.add("sc-on");
  if (!scState.sheetInit) {
    scState.sheetInit = true;
    if (window.innerWidth >= 1100) scState.sheet = "jobs";   // wide screens have room for the list
  }
  scRenderUI();
  scLayout();
  if (!scWorld && !scEnter._bound) {
    window.addEventListener("resize", scLayout);
    document.addEventListener("keydown", scKey_onKey);
    scEnter._bound = true;
  }
  scStartWorld();
}
function scLeave() {
  document.body.classList.remove("sc-on");
  scWorldToken++;
  if (scWorld) {
    const w = scWorld;
    scWorld = null;
    try { cancelAnimationFrame(w.raf); } catch (e) {}
    try { w.ro && w.ro.disconnect(); } catch (e) {}
    try { w.controls && w.controls.dispose(); } catch (e) {}
    try {
      w.scene.traverse(o => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { if (m.map) m.map.dispose(); m.dispose(); });
      });
      if (w.scene.background && w.scene.background.isTexture) w.scene.background.dispose();
      if (w.scene.environment) w.scene.environment.dispose();
    } catch (e) {}
    try {
    } catch (e) {}
    try { w.renderer.dispose(); w.renderer.forceContextLoss(); } catch (e) {}
    try { w.renderer.domElement.remove(); } catch (e) {}
  }
}
function scKey_onKey(e) {
  if (currentView !== "shopchex" || e.key !== "Escape") return;
  if (scState.focusKey) { scState.focusKey = null; scViewStorage(); }
  else if (scState.selected) scSelect(null);
  else if (scState.sheet) scToggleSheet(false);
  else if (scState.legend) scToggleLegend();
}
function scHasWebGL2() {
  try {
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl2");
    if (!gl) return false;
    const lose = gl.getExtension("WEBGL_lose_context");
    if (lose) lose.loseContext();
    return true;
  } catch (e) { return false; }
}
function scLoadThree() {
  if (scThreeLib) return Promise.resolve(scThreeLib);
  return Promise.all([
    import("./assets/vendor/three/three.module.js"),
    import("./assets/vendor/three/GLTFLoader.js"),
    import("./assets/vendor/three/OrbitControls.js")
  ]).then(([THREE, G, O]) => (scThreeLib = { THREE, GLTFLoader: G.GLTFLoader, OrbitControls: O.OrbitControls }));
}
function scSetLoading(msg) {
  const el = document.getElementById("scLoading");
  if (!el) return;
  if (!msg) { el.remove(); return; }
  el.innerHTML = msg;
}

function scStartWorld() {
  const token = ++scWorldToken;
  if (!scHasWebGL2()) {
    scSetLoading(`<b>3D is not available on this device.</b><br>The job list still works — tap <b>Jobs</b> below.`);
    const el = document.getElementById("scLoading");
    if (el) { el.classList.add("sc-nogl"); el.setAttribute("data-testid", "sc-nogl"); }
    return;
  }
  scLoadThree().then(lib => {
    if (token !== scWorldToken) return;
    scBuildWorld(lib);
    return scLoadShop(lib, token);
  }).then(() => {
    if (token !== scWorldToken || !scWorld) return;
    if (scStorageOn()) scLoadStorage();
  }).then(() => {
    if (token !== scWorldToken || !scWorld) return;
    scSetLoading(null);
    scWorld.ready = true;
    document.getElementById("scPage") && document.getElementById("scPage").setAttribute("data-ready", "1");
    scRequestRender();
  }).catch(err => {
    if (token !== scWorldToken) return;
    scSetLoading(`<b>The 3D shop did not load.</b><br>${scEsc(err && err.message ? err.message : "Unknown problem")}`);
  });
}

/* ---------- three.js world ---------- */
function scBuildWorld(lib) {
  const { THREE, OrbitControls } = lib;
  const host = document.getElementById("scWorld");
  if (!host) return;
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.localClippingEnabled = true;
  renderer.domElement.setAttribute("data-testid", "sc-canvas");
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = scSkyTexture(THREE);
  scene.fog = new THREE.Fog("#DCEAF6", 230, 520);

  // brighter, filmic look so the model colors read true instead of pale
  renderer.toneMapping = THREE.NeutralToneMapping !== undefined ? THREE.NeutralToneMapping : THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    const skyTex = scSkyTexture(THREE, true);
    const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(50, 16, 12), new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide }));
    envScene.add(skyMesh);
    scene.environment = pmrem.fromScene(envScene, 0.04).texture;
    scene.environmentIntensity = 0.55;
    pmrem.dispose();
    skyMesh.geometry.dispose(); skyMesh.material.dispose(); skyTex.dispose();
  } catch (e) { /* no environment light; plain lights still work */ }

  const camera = new THREE.PerspectiveCamera(45, 1, 0.5, 700);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = false;
  controls.maxPolarAngle = 1.38;
  controls.minDistance = 3;
  controls.maxDistance = 190;
  controls.screenSpacePanning = false;

  scene.add(new THREE.HemisphereLight("#FFFFFF", "#8FA37E", 1.35));
  const sun = new THREE.DirectionalLight("#FFF8EE", 2.9);
  sun.position.set(-26, 44, 34);
  const fill = new THREE.DirectionalLight("#E6F0FF", 0.7);
  fill.position.set(30, 22, -20);
  scene.add(fill);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -48; sc.right = 48; sc.top = 56; sc.bottom = -56; sc.near = 1; sc.far = 170;
  sun.shadow.bias = -0.0008;
  sun.target.position.set(0, 0, 22);
  scene.add(sun, sun.target);

  scWorld = { THREE, renderer, scene, camera, controls, host, groups: [], boatRoot: new THREE.Group(), storageRoot: new THREE.Group(), storageItems: [], meshes: [], raf: 0, mats: {}, loader: new lib.GLTFLoader() };
  scWorld.storageRoot.visible = scStorageOn();
  scene.add(scWorld.boatRoot, scWorld.storageRoot);
  scBuildGround();
  scResetView(true);

  controls.addEventListener("change", scRequestRender);
  scWorld.ro = new ResizeObserver(() => scResize());
  scWorld.ro.observe(host);
  scResize();
  scBindPicking();
  scPlaceBoats();
}

function scMat(name, color, extra) {
  const w = scWorld;
  if (!w.mats[name]) w.mats[name] = new w.THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.85, metalness: 0.05 }, extra || {}));
  return w.mats[name];
}
function scTextTexture(text, opts) {
  const THREE = scWorld.THREE;
  const o = Object.assign({ w: 512, h: 128, font: "bold 76px Arial, sans-serif", color: "rgba(255,255,255,0.92)" }, opts || {});
  const c = document.createElement("canvas");
  c.width = o.w; c.height = o.h;
  const g = c.getContext("2d");
  g.fillStyle = o.color;
  g.font = o.font;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, o.w / 2, o.h / 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function scFloorText(text, x, y, z, w, opts) {
  const THREE = scWorld.THREE;
  const tex = scTextTexture(text, opts);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 4), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, y, z);
  m.renderOrder = 1;
  scWorld.scene.add(m);
  return m;
}
function scSkyTexture(THREE, env) {
  const c = document.createElement("canvas");
  c.width = 16; c.height = 256;
  const g = c.getContext("2d");
  const grd = g.createLinearGradient(0, 0, 0, 256);
  if (env) {
    grd.addColorStop(0, "#6FAEE6"); grd.addColorStop(0.5, "#CFE3F4"); grd.addColorStop(0.52, "#9DB08A"); grd.addColorStop(1, "#7E9468");
  } else {
    grd.addColorStop(0, "#5FA3E0"); grd.addColorStop(0.45, "#A9CFEE"); grd.addColorStop(1, "#E3EFF8");
  }
  g.fillStyle = grd;
  g.fillRect(0, 0, 16, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (env) t.mapping = THREE.EquirectangularReflectionMapping;
  return t;
}

function scBuildGround() {
  const w = scWorld, THREE = w.THREE, scene = w.scene;
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), scMat("grass", "#86A06E"));
  grass.rotation.x = -Math.PI / 2;
  grass.position.y = -0.02;
  grass.receiveShadow = true;
  scene.add(grass);
  const lot = new THREE.Mesh(new THREE.PlaneGeometry(SC_LOT.x1 - SC_LOT.x0, SC_LOT.z1 - SC_LOT.z0), scMat("asphalt", "#666C74"));
  lot.rotation.x = -Math.PI / 2;
  lot.position.set((SC_LOT.x0 + SC_LOT.x1) / 2, 0.0, (SC_LOT.z0 + SC_LOT.z1) / 2);
  lot.receiveShadow = true;
  scene.add(lot);
  // water along the back edge — the shop sits by the creek
  const water = new THREE.Mesh(new THREE.PlaneGeometry(400, 60), scMat("water", "#4E86B5", { roughness: 0.35, metalness: 0.1 }));
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, -0.01, -48);
  scene.add(water);
  // spot lines
  const lineMat = new THREE.MeshBasicMaterial({ color: "#F4F6F8" });
  const lineGeoX = new THREE.PlaneGeometry(3.6, 0.1);
  const lineGeoZ = new THREE.PlaneGeometry(0.1, 9);
  SC_YARD.concat(SC_STANDS).forEach(s => {
    const len = s.kind === "stand" ? 8.5 : 9;
    [[-1.8, 0], [1.8, 0]].forEach(([dx]) => {
      const l = new THREE.Mesh(lineGeoZ, lineMat);
      l.rotation.x = -Math.PI / 2;
      l.position.set(s.x + dx, 0.015, s.z);
      l.scale.z = len / 9;
      scene.add(l);
    });
    const back = new THREE.Mesh(lineGeoX, lineMat);
    back.rotation.x = -Math.PI / 2;
    back.position.set(s.x, 0.015, s.z - len / 2);
    scene.add(back);
  });
  scFloorText("YARD", 0, 0.02, 32.6, 8, { color: "rgba(255,255,255,0.55)" });
  // AOM storage area: a blue band line and painted name
  const band = new THREE.Mesh(new THREE.PlaneGeometry(SC_LOT.x1 - SC_LOT.x0 - 2, 0.35), new THREE.MeshBasicMaterial({ color: "#2F6FD6" }));
  band.rotation.x = -Math.PI / 2;
  band.position.set(0, 0.012, 35.6);
  scene.add(band);
  scFloorText("AOM STORAGE", 0, 0.02, 37.4, 14, { color: "rgba(120,170,255,0.85)" });
  // small parts shed for the kit parts
  const shed = new THREE.Group();
  const wall = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.6, 3.2), scMat("shed", "#E6E2D6"));
  wall.position.y = 1.3; wall.castShadow = true; wall.receiveShadow = true;
  const roofm = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.18, 3.6), scMat("shedroof", "#1D3F73", { metalness: 0.3 }));
  roofm.position.y = 2.7; roofm.castShadow = true;
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.1, 0.06), scMat("sheddoor", "#1D3F73"));
  door.position.set(-1.2, 1.05, 1.62);
  shed.add(wall, roofm, door);
  shed.position.set(20.2, 0, 46.6);
  scene.add(shed);
  scFloorText("PARTS", 20.2, 0.02, 49.0, 3.2, { color: "rgba(255,255,255,0.6)" });
  scFloorText("STANDS", -14.5, 0.02, 12, 7, { color: "rgba(255,255,255,0.6)" });
  scFloorText("STAND", 14.5, 0.02, 3, 5.5, { color: "rgba(255,255,255,0.6)" });
  SC_BAYS.forEach(b => scFloorText(b.label.toUpperCase(), b.x, 0.14, 5.4, 4, { color: "rgba(11,31,58,0.55)" }));
}

function scLoadShop(lib, token) {
  const w = scWorld;
  if (!w) return Promise.resolve();
  return new Promise(resolve => {
    const loader = new lib.GLTFLoader();
    loader.load(SC_MODELS.shop, gltf => {
      if (token !== scWorldToken || !scWorld) return resolve();
      const root = gltf.scene;
      root.traverse(o => {
        if (o.isMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
        }
      });
      // Dollhouse cutaway: no roof or hoist, and walls are cut at 3 m so the bays show from above
      ["building_roof", "shop_overhead_hoist", "bay_1_door_open"].forEach(n => { const o = root.getObjectByName(n); if (o) o.visible = false; });
      const cut = [new w.THREE.Plane(new w.THREE.Vector3(0, -1, 0), 3.0)];
      root.traverse(o => {
        if (!o.isMesh || o.name === "building_slab") return;
        (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { m.clippingPlanes = cut; m.clipShadows = true; m.side = w.THREE.DoubleSide; });
      });
      root.getObjectByName("building_slab") && (root.getObjectByName("building_slab").castShadow = false);
      w.scene.add(root);
      w.shop = root;
      resolve();
    }, undefined, () => {
      // fallback: a plain slab and walls so the page still works
      if (token !== scWorldToken || !scWorld) return resolve();
      const THREE = w.THREE;
      const slab = new THREE.Mesh(new THREE.BoxGeometry(16.8, 0.12, 16.8), scMat("slab", "#B9BDC2"));
      slab.position.set(0, 0.06, 1);
      slab.receiveShadow = true;
      w.scene.add(slab);
      resolve();
    });
  });
}

/* Placeholder boat: neutral gray hull + deck + console + outboard, sized from the boat record. */
function scMakeBoat(g) {
  const w = scWorld, THREE = w.THREE;
  const feet = scBoatFeet(g.boat);
  const L = feet * 0.3048;
  const B = Math.min(3.3, Math.max(1.8, L * 0.36));
  const H = 0.8 + L * 0.035;
  const grp = new THREE.Group();
  grp.userData.key = g.key;

  const shape = new THREE.Shape();
  shape.moveTo(-B / 2, L / 2);
  shape.lineTo(B / 2, L / 2);
  shape.lineTo(B / 2, -L * 0.12);
  shape.quadraticCurveTo(B * 0.46, -L * 0.42, 0, -L / 2);
  shape.quadraticCurveTo(-B * 0.46, -L * 0.42, -B / 2, -L * 0.12);
  shape.lineTo(-B / 2, L / 2);
  const hullGeo = new THREE.ExtrudeGeometry(shape, { depth: H, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 2, curveSegments: 10 });
  hullGeo.rotateX(-Math.PI / 2);   // shape -Y (bow) -> +Z
  hullGeo.translate(0, 0, 0);
  const hull = new THREE.Mesh(hullGeo, scMat("hull", "#9AA1AA", { roughness: 0.55 }));
  hull.castShadow = true;
  hull.receiveShadow = true;
  grp.add(hull);

  const deckShape = new THREE.Shape();
  const ib = B / 2 - 0.18, il = L / 2 - 0.2;
  deckShape.moveTo(-ib, il);
  deckShape.lineTo(ib, il);
  deckShape.lineTo(ib, -L * 0.1);
  deckShape.quadraticCurveTo(ib * 0.9, -L * 0.38, 0, -il);
  deckShape.quadraticCurveTo(-ib * 0.9, -L * 0.38, -ib, -L * 0.1);
  deckShape.lineTo(-ib, il);
  const deckGeo = new THREE.ShapeGeometry(deckShape, 10);
  deckGeo.rotateX(-Math.PI / 2);
  const deck = new THREE.Mesh(deckGeo, scMat("deck", "#D9DDE2", { roughness: 0.7 }));
  deck.position.y = H + 0.09;
  deck.receiveShadow = true;
  grp.add(deck);

  const con = new THREE.Mesh(new THREE.BoxGeometry(B * 0.42, 0.95, Math.max(0.7, L * 0.1)), scMat("console", "#6B7280"));
  con.position.set(0, H + 0.55, -L * 0.02);
  con.castShadow = true;
  grp.add(con);
  const motor = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.15, 0.6), scMat("motor", "#3A3F47", { roughness: 0.45 }));
  motor.position.set(0, H * 0.55, -L / 2 - 0.38);
  motor.castShadow = true;
  grp.add(motor);
  // bow faces +Z (fleet rule), outboard on the stern at -Z

  // support: blocks in the shop, trailer in the yard
  const sup = new THREE.Group();
  if (g.spot.kind === "yard") {
    const railMat = scMat("trailer", "#2B2F36", { metalness: 0.4, roughness: 0.5 });
    [-B * 0.3, B * 0.3].forEach(x => {
      const r = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, L * 0.92), railMat);
      r.position.set(x, -0.2, 0);
      r.castShadow = true;
      sup.add(r);
      const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.22, 14), scMat("tire", "#1C1F24"));
      wh.rotation.z = Math.PI / 2;
      wh.position.set(x * 1.75, -0.42, L * 0.08);
      wh.castShadow = true;
      sup.add(wh);
    });
    const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 1.6), railMat);
    tongue.position.set(0, -0.2, L / 2 + 0.6);
    sup.add(tongue);
  } else {
    const blk = scMat("blocks", "#8A6A45");
    [-L * 0.28, L * 0.18].forEach(z => {
      const k = new THREE.Mesh(new THREE.BoxGeometry(0.5, g.spot.y, 0.5), blk);
      k.position.set(0, -g.spot.y / 2 + 0.06, z);
      k.castShadow = true;
      sup.add(k);
    });
    const stand = scMat("stands", "#C9A227", { metalness: 0.3 });
    [[-1, -0.25], [1, -0.25], [-1, 0.2], [1, 0.2]].forEach(([sx, sz]) => {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, g.spot.y + 0.4, 8), stand);
      p.position.set(sx * (B / 2 + 0.05), -g.spot.y / 2 + 0.25, sz * L);
      sup.add(p);
    });
  }
  grp.add(sup);

  const holder = new THREE.Group();
  holder.add(grp);
  holder.position.set(g.spot.x, g.spot.y, g.spot.z);
  holder.userData.key = g.key;
  holder.userData.height = H + 1.4;
  holder.userData.length = L;

  // tech pad on the floor (gray when nobody is on it)
  const tech = scGroupTech(g);
  const padMat = new THREE.MeshBasicMaterial({ color: scTechColor(tech), transparent: true, opacity: 0.38, depthWrite: false });
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(B + 0.9, L + 1.4), padMat);
  pad.rotation.x = -Math.PI / 2;
  pad.position.set(g.spot.x, (g.spot.kind === "bay" ? 0.13 : 0.02) + 0.005, g.spot.z);
  pad.renderOrder = 2;
  pad.userData.key = g.key;
  w.boatRoot.add(pad);
  holder.userData.pad = pad;
  w.boatRoot.add(holder);
  return holder;
}

function scPlaceBoats() {
  const w = scWorld;
  if (!w) return;
  // clear old boats (geometry is per-boat; shared materials stay)
  while (w.boatRoot.children.length) {
    const c = w.boatRoot.children.pop();
    c.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      if (o.material && o.material.transparent && o.material !== w.mats[o.material.name]) o.material.dispose();
    });
  }
  w.groups = scPlacements(scState.day);
  w.meshes = w.groups.map(g => { const m = scMakeBoat(g); g.obj = m; return m; });
  // labels (customer boats + AOM storage)
  scBuildLabels();
  const page = document.getElementById("scPage");
  if (page) page.setAttribute("data-boats", String(w.groups.length));
  if (scState.pending) {
    const id = scState.pending;
    scState.pending = null;
    const g = w.groups.find(x => x.jobs.some(j => j.id === id));
    if (g) { scState.selected = g.key; scRenderUI(); scFocusOn(g.key); }
  }
  scHighlight();
  scRequestRender();
}

function scHighlight() {
  const w = scWorld;
  if (!w) return;
  w.groups.forEach(g => {
    const pad = g.obj && g.obj.userData.pad;
    if (pad) pad.material.opacity = scState.selected === g.key ? 0.85 : (scState.selected ? 0.22 : 0.38);
  });
  (w.storageItems || []).forEach(it => {
    if (it.pad) it.pad.material.opacity = scState.selected === it.key ? 0.85 : (scState.selected ? 0.26 : 0.42);
  });
  (w.labelEls || []).forEach(el => el.classList.toggle("sel", el.getAttribute("data-key") === scState.selected));
  scRequestRender();
}

function scResetView(silent) {
  const w = scWorld;
  if (!w) return;
  const phone = scIsPhone();
  // looking from the yard toward the open bay doors
  if (phone) { w.camera.position.set(6, 36, 38); w.controls.target.set(-4, 0, 8); }
  else { w.camera.position.set(16, 25, 36); w.controls.target.set(-1, 0, 6); }
  w.controls.update();
  scState.view = "shop";
  scState.focusKey = null;
  if (!silent) scRequestRender();
}
function scFocusOn(key) {
  const w = scWorld;
  if (!w) return;
  if (String(key).startsWith("s:")) return;   // storage models: the card's Focus button flies in close
  const g = w.groups.find(x => x.key === key);
  if (!g || !g.obj) return;
  const THREE = w.THREE;
  const from = w.controls.target.clone();
  const to = new THREE.Vector3(g.spot.x, 0.5, g.spot.z);
  const camFrom = w.camera.position.clone();
  const delta = to.clone().sub(from);
  const t0 = performance.now();
  const dur = 380;
  w.anim = (now) => {
    const k = Math.min(1, (now - t0) / dur);
    const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    w.controls.target.copy(from).addScaledVector(delta, e);
    w.camera.position.copy(camFrom).addScaledVector(delta, e);
    w.controls.update();
    return k < 1;
  };
  scRequestRender();
}

function scResize() {
  const w = scWorld;
  if (!w) return;
  const r = w.host.getBoundingClientRect();
  const width = Math.max(1, Math.floor(r.width)), height = Math.max(1, Math.floor(r.height));
  if (w.size && w.size[0] === width && w.size[1] === height) return;
  w.size = [width, height];
  w.renderer.setSize(width, height, false);
  w.renderer.domElement.style.width = width + "px";
  w.renderer.domElement.style.height = height + "px";
  w.camera.aspect = width / height;
  w.camera.updateProjectionMatrix();
  scRequestRender();
}
function scRequestRender() {
  const w = scWorld;
  if (!w || w.raf) return;
  w.raf = requestAnimationFrame(scFrame);
}
function scFrame(now) {
  const w = scWorld;
  if (!w) return;
  w.raf = 0;
  let more = false;
  if (w.anim) { more = w.anim(now); if (!more) w.anim = null; }
  w.renderer.render(w.scene, w.camera);
  scUpdateLabels();
  if (more) scRequestRender();
}

function scLabelTopLimit() {
  const page = document.getElementById("scPage");
  if (!page) return 0;
  let lim = 0;
  [page.querySelector(".sc-top"), page.querySelector(".sc-week")].forEach(el => {
    if (el) lim = Math.max(lim, el.getBoundingClientRect().bottom - page.getBoundingClientRect().top);
  });
  return lim;
}

/* HTML labels follow the boats. When two would overlap, the lower one shrinks to the name, then to a dot. */
function scUpdateLabels() {
  const w = scWorld;
  if (!w || !w.labelEls) return;
  const THREE = w.THREE;
  const v = new THREE.Vector3();
  const width = w.size ? w.size[0] : 1, height = w.size ? w.size[1] : 1;
  const items = [];
  (w.labelItems || []).forEach((li, i) => {
    const el = w.labelEls[i];
    if (!el) return;
    let key, px, py, pz, pri;
    if (li.kind === "store") {
      const it = li.it;
      if (!it.obj) return;
      key = it.key; px = it.spot.x; py = it.labelY; pz = it.spot.z; pri = 3;
    } else {
      const g = li.g;
      if (!g.obj) return;
      key = g.key; px = g.spot.x; py = g.spot.y + g.obj.userData.height; pz = g.spot.z; pri = g.source === "day" ? 1 : 2;
    }
    v.set(px, py, pz).project(w.camera);
    const x = (v.x + 1) / 2 * width, y = (1 - v.y) / 2 * height;
    let off = v.z > 1 || x < -40 || x > width + 40 || y < -20 || y > height + 20;
    // keep labels out from under the date strip at the top
    if (!off && y < scLabelTopLimit() + 4) off = true;
    items.push({ el, x, y, off, sel: scState.selected === key, pri: scState.selected === key ? 0 : pri });
  });
  items.sort((a, b) => a.pri - b.pri || a.y - b.y);
  const placed = [];
  const hit = (r) => placed.some(p => r.l < p.r && r.r > p.l && r.t < p.b && r.b > p.t);
  items.forEach(it => {
    const el = it.el;
    if (it.off) { el.style.display = "none"; return; }
    el.style.display = "";
    el.style.transform = `translate(${Math.round(it.x)}px, ${Math.round(it.y)}px) translate(-50%, -100%)`;
    const measure = (m) => {
      el.className = el.className.replace(/\bsc-m-\w+\b/g, "").trim() + " sc-m-" + m;
      return [el.offsetWidth, el.offsetHeight];
    };
    for (const m of ["full", "name", "dot"]) {
      const [lw, lh] = measure(m);
      const rect = { l: it.x - lw / 2 - 2, r: it.x + lw / 2 + 2, t: it.y - lh - 2, b: it.y + 2 };
      if (it.sel || m === "dot" || !hit(rect)) { placed.push(rect); break; }
    }
  });
}

/* Tap a boat in the 3D view */
function scBindPicking() {
  const w = scWorld;
  const el = w.renderer.domElement;
  let down = null;
  el.addEventListener("pointerdown", e => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  el.addEventListener("pointerup", e => {
    if (!down) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    const quick = performance.now() - down.t < 600;
    down = null;
    if (moved > 8 || !quick || !scWorld) return;
    const r = el.getBoundingClientRect();
    const THREE = w.THREE;
    const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, w.camera);
    const targets = w.boatRoot.children.concat(w.storageRoot && w.storageRoot.visible ? w.storageRoot.children : []);
    const hits = ray.intersectObjects(targets, true);
    let key = null;
    for (const h of hits) {
      let o = h.object, vis = true;
      for (let q = h.object; q; q = q.parent) if (!q.visible) vis = false;
      if (!vis) continue;
      while (o && !o.userData.key) o = o.parent;
      if (o) { key = o.userData.key; break; }
    }
    if (key) scSelect(key);
    else if (scState.selected) scSelect(null);
    else if (scState.legend) scToggleLegend();
  });
}


/* ---------- AOM storage: fleet models + kit parts ---------- */
var scFleetCache = {};   // url -> Promise<gltf> (kept across visits so re-opening is quick)

function scLoadGLB(url) {
  if (!scFleetCache[url]) {
    const loader = (scWorld && scWorld.loader) || (scThreeLib && new scThreeLib.GLTFLoader());
    scFleetCache[url] = new Promise((resolve, reject) => loader.load(url, resolve, undefined, reject))
      .catch(err => { delete scFleetCache[url]; throw err; });
  }
  return scFleetCache[url];
}
function scTris(obj) {
  let n = 0;
  obj.traverse(o => {
    if (!o.isMesh || !o.geometry) return;
    const g = o.geometry;
    n += (g.index ? g.index.count : (g.attributes.position ? g.attributes.position.count : 0)) / 3;
  });
  return Math.round(n);
}
function scMeshBox(root, filter) {
  const THREE = scWorld.THREE;
  const box = new THREE.Box3();
  root.updateMatrixWorld(true);
  root.traverse(o => {
    if (!o.isMesh || !o.geometry) return;
    let p = o, vis = true;
    while (p && p !== root.parent) { if (!p.visible) vis = false; p = p.parent; }
    if (!vis) return;
    if (filter && !filter(o)) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld));
  });
  return box;
}
function scCloneModel(gltf) {
  // clone keeps shared geometry; materials are cloned so nothing else is affected
  const root = gltf.scene.clone(true);
  root.traverse(o => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      o.material = Array.isArray(o.material) ? o.material.map(m => m.clone()) : o.material.clone();
    }
  });
  return root;
}
function scModelGroups(m, root) {
  const defs = SC_MODEL_GROUPS[m.id] || [];
  const out = [];
  defs.forEach(d => {
    const [gid, prefix] = d.split(":");
    const def = SC_GROUPS[gid];
    const objs = [];
    root.traverse(o => {
      if (prefix) {
        let q = o, hit = String(o.name || "").startsWith(prefix);
        while (!hit && q.parent && q.parent !== root.parent) { q = q.parent; hit = String(q.name || "").startsWith(prefix); }
        if (hit && !objs.some(x => { let q2 = o.parent; while (q2) { if (q2 === x) return true; q2 = q2.parent; } return false; })) objs.push(o);
        return;
      }
      if (o.userData && o.userData[def.tag]) objs.push(o);
      else if (def.names && def.names.test(String(o.name || ""))) objs.push(o);
    });
    if (objs.length) out.push({ id: gid, label: def.label, objs, visible: true });
  });
  return out;
}

function scLoadStorage() {
  const w = scWorld;
  if (!w || w.storageStarted) return Promise.resolve();
  w.storageStarted = true;
  const token = scWorldToken;
  const jobs = [];
  const kitP = {};
  ["boat_jack_stand.glb", "keel_cribbing_blocks.glb"].forEach(f => { kitP[f] = scLoadGLB(SC_MODELS.kit + f + SC_MODELS.v); });
  SC_FLEET.forEach((m, i) => {
    jobs.push(Promise.all([scLoadGLB(SC_MODELS.fleet + m.file + SC_MODELS.v), kitP["boat_jack_stand.glb"], kitP["keel_cribbing_blocks.glb"]]).then(([g, jack, blocks]) => {
      if (token !== scWorldToken || !scWorld) return;
      scAddStorageBoat(m, g, SC_STORAGE_SPOTS[i], jack, blocks);
      scBuildLabels();
      scRequestRender();
    }).catch(() => { w.storageFailed = (w.storageFailed || 0) + 1; }));
  });
  SC_KIT.forEach(k => {
    jobs.push(Promise.all([scLoadGLB(SC_MODELS.kit + k.file + SC_MODELS.v), kitP["boat_jack_stand.glb"]]).then(([g, jack]) => {
      if (token !== scWorldToken || !scWorld) return;
      scAddKitPart(k, g, jack);
      scBuildLabels();
      scRequestRender();
    }).catch(() => { w.storageFailed = (w.storageFailed || 0) + 1; }));
  });
  return Promise.all(jobs).then(() => {
    if (token !== scWorldToken || !scWorld) return;
    const page = document.getElementById("scPage");
    if (page) { page.setAttribute("data-storage", String(w.storageItems.length)); page.setAttribute("data-storage-ready", "1"); }
    if (String(scState.selected || "").startsWith("s:")) scRenderUI();
    scRequestRender();
  });
}

function scSupportClone(gltf) {
  const r = scCloneModel(gltf);
  return r;
}
/* Put a kit support under a point. kind: "jack" (scaled so its pad meets y=top) or "blocks" (scaled to height h) */
function scPlaceSupport(kind, gltf, parent, x, z, top, rotY) {
  const THREE = scWorld.THREE;
  const s = scSupportClone(gltf);
  const box = new THREE.Box3().setFromObject(s);
  if (kind === "jack") {
    const padTop = box.max.y;                 // ~1.30
    const sy = Math.max(0.25, top / padTop);
    s.scale.set(1, sy, 1);
  } else {
    const h = box.max.y - box.min.y;          // ~0.44
    s.scale.set(1, Math.max(0.2, top / h), 1);
  }
  s.position.set(x, 0, z);
  if (rotY) s.rotation.y = rotY;
  parent.add(s);
  return s;
}

function scAddStorageBoat(m, gltf, spot, jack, blocks) {
  const w = scWorld, THREE = w.THREE;
  const key = "s:" + m.id;
  const root = scCloneModel(gltf);
  const holder = new THREE.Group();
  holder.userData.key = key;
  const inner = new THREE.Group();
  inner.add(root);
  holder.add(inner);

  // measure in model space (origin at waterline)
  const all = new THREE.Box3().setFromObject(root);
  const hullBox = scMeshBox(root, o => /^(hull_bottom|transom_lower|transom_bottom|pontoon_log|pwc_hull|pwc_intake|hull_running_pad)/.test(o.name));
  const keelY = isFinite(hullBox.min.y) ? hullBox.min.y : all.min.y;
  const lowY = all.min.y;
  const size = [all.max.x - all.min.x, all.max.y - all.min.y, all.max.z - all.min.z];
  const halfBeam = size[0] / 2;
  const len = size[2];

  let base;   // world height of the hull bottom (or log bottom)
  if (m.support === "sail") base = 2.05;          // keel bulb rests on keel blocks
  else if (m.support === "pontoon") base = 0.46;  // logs on blocks
  else if (m.support === "pwc") base = 0.44;
  else if (m.support === "flat") base = 0.46;
  else base = 1.0;                                // V-hull on keel blocks + jack stands
  if (lowY < keelY && base - (keelY - lowY) < 0.12) base = 0.12 + (keelY - lowY);   // keep skegs/props off the ground
  const lift = base - keelY;
  inner.position.y = lift;

  const sup = new THREE.Group();
  const zc = (all.min.z + all.max.z) / 2;
  // height of the hull bottom at a spot (x, z): lowest hull vertex near that spot, in world height
  const hullMeshes = [];
  root.traverse(o => { if (o.isMesh && /^(hull_bottom|transom_lower|transom_bottom|pontoon_log|pwc_hull|pwc_intake|hull_running_pad|underhull_keel)/.test(o.name)) hullMeshes.push(o); });
  root.updateMatrixWorld(true);
  const vtmp = new THREE.Vector3();
  const hullAt = (x, z, rx, rz) => {
    let best = Infinity;
    hullMeshes.forEach(o => {
      const pos = o.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        vtmp.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
        if (Math.abs(vtmp.x - x) <= rx && Math.abs(vtmp.z - z) <= rz) best = Math.min(best, vtmp.y);
      }
    });
    return isFinite(best) ? best + lift : base;
  };
  // jack stand: the tripod splays toward local -X, so turn it to splay away from the hull
  const jackAt = (sd, x, z) => {
    const top = Math.max(0.35, hullAt(x, z, 0.2, 0.25) + 0.03);
    scPlaceSupport("jack", jack, sup, x + sd * 0.1, z, top, sd > 0 ? -Math.PI / 2 : Math.PI / 2);
  };
  if (m.support === "hull") {
    [zc - len * 0.27, zc + len * 0.2].forEach(z => scPlaceSupport("blocks", blocks, sup, 0, z, Math.max(0.3, hullAt(0, z, 0.22, 0.12)), 0));
    const sx = halfBeam * 0.8;
    [[-1, zc - len * 0.2], [1, zc - len * 0.2], [-1, zc + len * 0.16], [1, zc + len * 0.16]].forEach(([sd, z]) => jackAt(sd, sd * sx, z));
  } else if (m.support === "sail") {
    const keelBottom = lift + lowY;
    scPlaceSupport("blocks", blocks, sup, 0, zc + 0.1, Math.max(0.3, keelBottom), Math.PI / 2);
    const sx = halfBeam * 0.72;
    [[-1, zc - len * 0.18], [1, zc - len * 0.18], [-1, zc + len * 0.15], [1, zc + len * 0.15]].forEach(([sd, z]) => jackAt(sd, sd * sx, z));
  } else if (m.support === "pontoon") {
    (m.logs || []).forEach(x => { [zc - len * 0.28, zc + len * 0.25].forEach(z => scPlaceSupport("blocks", blocks, sup, x, z, base, Math.PI / 2)); });
  } else {
    [zc - len * 0.25, zc + len * 0.2].forEach(z => scPlaceSupport("blocks", blocks, sup, 0, z, Math.max(0.25, hullAt(0, z, 0.3, 0.15)), 0));
  }
  holder.add(sup);
  holder.position.set(spot.x, 0, spot.z);
  holder.rotation.y = spot.yaw || 0;

  // blue AOM pad
  const padW = Math.max(3.4, size[0] + 1.2), padL = len + 1.6;
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(padW, padL), new THREE.MeshBasicMaterial({ color: "#2F6FD6", transparent: true, opacity: 0.42, depthWrite: false }));
  pad.rotation.x = -Math.PI / 2;
  pad.position.set(spot.x, 0.022, spot.z);
  pad.renderOrder = 2;
  pad.userData.key = key;
  w.storageRoot.add(pad);
  const edge = new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-padW / 2, 0, -padL / 2), new THREE.Vector3(padW / 2, 0, -padL / 2), new THREE.Vector3(padW / 2, 0, padL / 2), new THREE.Vector3(-padW / 2, 0, padL / 2)]),
    new THREE.LineBasicMaterial({ color: "#BFD6FF" }));
  edge.position.set(spot.x, 0.026, spot.z);
  w.storageRoot.add(edge);

  w.storageRoot.add(holder);
  const topY = lift + all.max.y;
  w.storageItems.push({
    key, model: m, obj: holder, pad, groups: scModelGroups(m, root), tris: scTris(root), size,
    spot: { x: spot.x, z: spot.z, label: "AOM storage" }, labelY: topY + 0.35, radius: Math.max(len, size[1]) / 2
  });
}

function scAddKitPart(k, gltf, jack) {
  const w = scWorld, THREE = w.THREE;
  const key = "s:" + k.id;
  const root = scCloneModel(gltf);
  const holder = new THREE.Group();
  holder.userData.key = key;
  const box = new THREE.Box3().setFromObject(root);
  root.position.y = -box.min.y + (k.stand === "rack" ? 0.75 : 0);
  holder.add(root);
  if (k.stand === "rack") {
    const rack = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.75, 0.7), scMat("rack", "#8A6A45"));
    rack.position.y = 0.375; rack.castShadow = true; rack.receiveShadow = true;
    holder.add(rack);
  }
  holder.position.set(k.x, 0, k.z);
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.9), new THREE.MeshBasicMaterial({ color: "#2F6FD6", transparent: true, opacity: 0.42, depthWrite: false }));
  pad.rotation.x = -Math.PI / 2;
  pad.position.set(k.x, 0.022, k.z);
  pad.renderOrder = 2;
  pad.userData.key = key;
  w.storageRoot.add(pad);
  w.storageRoot.add(holder);
  const size = [box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z];
  w.storageItems.push({
    key, model: Object.assign({ kit: true, ver: "Kit" }, k), obj: holder, pad, groups: [], tris: scTris(root), size,
    spot: { x: k.x, z: k.z, label: "AOM storage · parts" }, labelY: root.position.y + box.max.y + 0.3, radius: Math.max(size[0], size[1], size[2]) / 2
  });
}

/* ---------- Labels (customer boats + storage) ---------- */
function scBuildLabels() {
  const w = scWorld;
  const host = document.getElementById("scLabels");
  if (!w || !host) return;
  const cust = w.groups.map(g => {
    const st = scGroupStatus(g);
    const tech = scGroupTech(g);
    const cust = scCustomerName(g.boat, g.jobs[0]);
    return `<button type="button" class="sc-label sc-src-${g.source}" data-testid="sc-label" data-key="${scEsc(g.key)}" style="--tc:${scEsc(scTechColor(tech))}" onclick="scSelect('${scEsc(g.key)}')">
      <span class="sc-l1">${scEsc(scGroupTitle(g))}</span>
      <span class="sc-l2">${scEsc(cust || "No customer")} · <em class="sc-st-${scStatusClass(st)}">${scEsc(st)}</em></span>
    </button>`;
  }).join("");
  const store = (scStorageOn() ? w.storageItems : []).map(it => `<button type="button" class="sc-label sc-src-storage" data-testid="sc-storage-label" data-key="${scEsc(it.key)}" onclick="scSelect('${scEsc(it.key)}')">
      <span class="sc-l1">${scEsc(it.model.short)}</span>
      <span class="sc-l2">AOM storage${it.model.kit ? " · kit part" : ""}</span>
    </button>`).join("");
  host.innerHTML = cust + store;
  const all = w.groups.map(g => ({ kind: "cust", g })).concat((scStorageOn() ? w.storageItems : []).map(it => ({ kind: "store", it })));
  w.labelEls = Array.from(host.querySelectorAll(".sc-label"));
  w.labelItems = all;
  const page = document.getElementById("scPage");
  if (page) page.setAttribute("data-storage", String(w.storageItems.length));
}

function scToggleModelGroup(key, gid) {
  const it = scStorageItem(key);
  if (!it) return;
  const gp = it.groups.find(x => x.id === gid);
  if (!gp) return;
  gp.visible = !gp.visible;
  gp.objs.forEach(o => { o.visible = gp.visible; });
  scRenderUI();
  scRequestRender();
}
function scStepModel(n) {
  const w = scWorld;
  if (!w || !w.storageItems.length) return;
  const order = SC_FLEET.map(m => "s:" + m.id).concat(SC_KIT.map(k => "s:" + k.id)).filter(k => w.storageItems.some(it => it.key === k));
  let i = order.indexOf(scState.selected);
  i = (i + n + order.length) % order.length;
  const wasFocused = !!scState.focusKey;
  scSelect(order[i]);
  if (wasFocused) scFocusModel(order[i]);
}

/* ---------- Camera views ---------- */
function scViewStorage() {
  const w = scWorld;
  scState.view = "storage";
  scState.legend = false;
  scRenderUI();
  if (!w) return;
  const phone = scIsPhone();
  if (!scStorageOn()) { scState.storage = true; try { localStorage.setItem("aom_shopchex_storage", "1"); } catch (e) {} scApplyStorage(); scRenderUI(); }
  let pos, tgt;
  if (phone) { pos = [0, 112, 134]; tgt = [0, 0, 48]; }
  else if (w.camera.aspect < 1.3) { pos = [0, 32, 100]; tgt = [0, 0, 49]; }
  else { pos = [0, 31, 96]; tgt = [0, 0, 48]; }
  scFlyTo(new w.THREE.Vector3(...pos), new w.THREE.Vector3(...tgt), 650);
}
function scViewShop() {
  scState.view = "shop";
  scState.legend = false;
  scRenderUI();
  scResetView();
}
function scFlyTo(camTo, tgtTo, dur) {
  const w = scWorld;
  if (!w) return;
  const camFrom = w.camera.position.clone(), tgtFrom = w.controls.target.clone();
  const t0 = performance.now();
  dur = dur || 420;
  w.anim = (now) => {
    const k = Math.min(1, (now - t0) / dur);
    const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    w.camera.position.lerpVectors(camFrom, camTo, e);
    w.controls.target.lerpVectors(tgtFrom, tgtTo, e);
      w.camera.lookAt(w.controls.target);
    return k < 1;
  };
  // finish with controls in sync
  const anim = w.anim;
  w.anim = (now) => { const more = anim(now); if (!more) w.controls.update(); return more; };
  scRequestRender();
}
function scFocusModel(key) {
  const w = scWorld;
  const it = scStorageItem(key);
  if (!w || !it) return;
  scState.focusKey = key;
  const THREE = w.THREE;
  const phone = scIsPhone();
  // frame the hull and deck; tall masts may run past the top edge
  const span = Math.max(it.size[0], Math.min(it.size[2], it.model.kit ? 3 : 11), Math.min(it.size[1], 4.5));
  const vfov = THREE.MathUtils.degToRad(w.camera.fov);
  const aspect = w.camera.aspect || 1;
  const fitV = span / (2 * Math.tan(vfov / 2));
  const fitH = span / (2 * Math.tan(vfov / 2) * aspect);
  const dist = Math.max(4, Math.max(fitV, fitH) * (phone ? 1.25 : 1.2));
  const cy = Math.min(Math.max(1.0, it.labelY * 0.42), 3.2);
  const tgt = new THREE.Vector3(it.spot.x, cy, it.spot.z);
  const dir = new THREE.Vector3(0.62, 0.40, 0.78).normalize();
  const pos = tgt.clone().addScaledVector(dir, dist);
  scFlyTo(pos, tgt, 600);
  scRenderUI();
}

/* ---------- Routing ---------- */
const _showShopChex = show;
show = function(view, id) {
  if (currentView === "shopchex" || document.body.classList.contains("sc-on")) scLeave();
  const r = _showShopChex(view, id);
  if (view === "shopchex") scEnter();
  return r;
};
