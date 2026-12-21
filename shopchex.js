/* American Outboard Motors — ShopChex Phase 1 (4D shop calendar)
   A 3D view of the 2-bay shop and yard for one day, built from the same
   records the Calendar uses. three.js is bundled in assets/vendor/three
   and loaded only when this page opens, so the app works offline.
   Boats are gray placeholders sized from the boat record. No record
   fields are added or changed here. */

var scState = { day: "", mode: "day", sheet: null, selected: null, legend: false, pending: null, storage: null, view: "shop", t: null, playing: false, speed: 1, scrubOpen: true, views: false, saveOpen: false, hotspots: null, viewNote: "" };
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
/* Kit parts on display in the motor section, by building 2 */
var SC_KIT = [
  { id: "kit-outboard", file: "outboard_v6.glb", short: "V6 Outboard", hull: "Kit part · motor", x: 65, z: 87.6, lift: 1.18, stand: "rack" },
  { id: "kit-sterndrive", file: "sterndrive_outdrive.glb", short: "Sterndrive", hull: "Kit part · drive", x: 67.2, z: 87.6, lift: 0.85, stand: "rack" },
  { id: "kit-jack", file: "boat_jack_stand.glb", short: "Jack Stand", hull: "Kit part · support", x: 69.4, z: 87.6, lift: 0, stand: "" },
  { id: "kit-blocks", file: "keel_cribbing_blocks.glb", short: "Keel Blocks", hull: "Kit part · support", x: 71.6, z: 87.6, lift: 0, stand: "" }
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
/* ---------- The real AOM site (from Michael's zone map + satellite) ----------
   Site meters: +X = east, +Z = south (north is -Z), US Route 50 runs north-south on the west edge.
   Scale is a best guess from the satellite view (about 0.09 m per screenshot pixel).
   Zones: C = customer boats & parking (strip by the road), S = AOM storage boats (north + the driveway),
   M = motor section (southeast, racks of outboards). Building 1 = work shop & office, 2 = front office & sales. */
var SC_SITE = { cx: 64, cz: 88, x0: 12, x1: 122, z0: 2, z1: 172, roadX: 9.5 };
var SC_SHOP = { x: 46.5, z: 123, yaw: -Math.PI / 2 };   // the shop model is building 1; its doors face the road (west). Interior is packed with storage.
function scShopToSite(lx, lz) { return { x: SC_SHOP.x - lz, z: SC_SHOP.z + lx }; }
/* AOM storage pads in zone S (x, z, yaw): north row + the row along the driveway */
var SC_STORAGE_SPOTS = (function() {
  const ord = ["11", "10", "09", "02", "05", "01", "03a", "03b", "04", "06", "08", "07"];
  const pos = {
    "11": [14.5, 16], "10": [19.5, 16], "09": [24.5, 16], "02": [29.5, 16], "05": [34.6, 16],
    "01": [31, 73.5], "03a": [37.5, 73.5], "03b": [44, 73.5], "04": [50.5, 73.5], "06": [57, 73.5], "08": [64, 73.5], "07": [71.2, 73.5]
  };
  return SC_FLEET.map(m => { const p = pos[m.id] || [14 + ord.indexOf(m.id) * 5, 16]; return { x: p[0], z: p[1], yaw: 0 }; });
})();
/* No work bays inside building 1: the shop is packed full of stored stuff (Michael, Dec 16).
   All shop jobs go on the outdoor work stands south of the shop. 8 stands: two rows of 4. */
var SC_STANDS = (function() {
  const out = [];
  [[136.5, 0], [146, Math.PI]].forEach(([z, yaw]) => {
    [38, 43.5, 49, 54.5].forEach(x => { const n = out.length + 1; out.push({ id: "stand" + n, label: "Work stand " + n, x, y: 0.6, z, kind: "stand", yaw }); });
  });
  return out;
})();
/* The one empty spot kept clear inside the packed shop, for the bay Michael plans to clear by next year.
   Site box of building 1 interior: x 39.3-53.7, z 114.9-131.1. Future bay is by the west (road side) door. */
var SC_FUTURE_BAY = { x0: 39.9, x1: 47.4, z0: 115.8, z1: 121.3, label: "Future bay (2027)" };
/* Zone C: customer boat spots along Route 50, bows to the road; spot 1 is by the shop */
var SC_YARD = (function() {
  const out = [];
  for (let i = 0; i < 22; i++) out.push({ id: "yard" + (i + 1), label: "Customer spot " + (i + 1), x: 18.5, y: 0.75, z: 132 - i * 4.5, kind: "yard", yaw: -Math.PI / 2 });
  return out;
})();
/* Zones (outlines on the ground, colors from Michael's map) */
var SC_ZONES = [
  { id: "C", name: "Customer boats & parking", color: "#F08A24", pts: [[12, 31], [30.5, 31], [30.5, 141.5], [12, 141.5]] },
  { id: "S", name: "AOM storage boats", color: "#E9C21E", pts: [[12, 3], [72, 3], [72, 24], [96, 24], [96, 82], [28, 82], [28, 29.5], [12, 29.5]] },
  { id: "M", name: "Motor section", color: "#38A84A", pts: [[62.5, 84.5], [123, 84.5], [123, 171], [56, 171], [56, 141.5], [62.5, 141.5]] }
];
/* Camera presets (site center, half sizes, tilt) */
var SC_VIEWS = {
  yard: { label: "Whole yard", c: [65, 86], hx: 58, hz: 86, elev: 62, azim: 0, dElev: 42, dAzim: -18 },
  shop: { label: "Shop", c: [45.5, 132], hx: 12, hz: 18, elev: 50, azim: -55, dElev: 40, dAzim: -55 },
  cust: { label: "Customer boats", c: [21, 83], hx: 10, hz: 56, elev: 66, azim: -8, dElev: 40, dAzim: -80 },
  storage: { label: "AOM storage", c: [46, 46], hx: 34, hz: 38, elev: 60, azim: 0, dElev: 40, dAzim: -10 },
  motors: { label: "Motor section", c: [91, 126], hx: 31, hz: 43, elev: 56, azim: 18, dElev: 40, dAzim: 24 }
};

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

/* Spots for the chosen day (building 1 = the shop, packed full, so nothing goes inside; zone C = customer strip by Route 50):
   - jobs on that day fill the outdoor work stands south of the shop, then zone C
   - boats at the shop or yard right now: in-progress work takes a free work stand, the rest go to zone C */
function scPlacements(key) {
  const groups = [];
  const byKey = {};
  scJobsOnDay(key).forEach(j => {
    const boat = scBoatFor(j);
    const k = boat ? "b:" + boat.id : (j.boat ? "n:" + String(j.boat).toLowerCase() + ":" + (j.customerId || "") : "j:" + j.id);
    if (!byKey[k]) { byKey[k] = { key: k, boat, jobs: [], source: "day" }; groups.push(byKey[k]); }
    byKey[k].jobs.push(j);
  });
  const slots = SC_STANDS.slice();
  const yard = SC_YARD.slice();
  const out = [];
  groups.forEach(g => {
    const spot = slots.length ? slots.shift() : yard.shift();
    if (spot) out.push(Object.assign(g, { spot }));
  });
  const list = typeof boats !== "undefined" ? boats : [];
  const jobList = typeof jobs !== "undefined" ? jobs : [];
  list.forEach(b => {
    if (!b || byKey["b:" + b.id]) return;
    if (b.status && b.status !== "Active") return;
    if (!/shop|yard/i.test(String(b.location || ""))) return;
    if (!yard.length && !slots.length) return;
    const recs = jobList.filter(j => !j.mergedInto && (j.boatId === b.id) && scStage(j) !== "Estimate" && scStage(j) !== "Archive");
    const g = { key: "b:" + b.id, boat: b, jobs: recs, source: "yard" };
    // work in progress takes a free outdoor work stand; waiting / ready / stored boats sit in zone C
    const spot = (scGroupStatus(g) === "In Progress" && slots.length) ? slots.shift() : yard.shift();
    if (spot) out.push(Object.assign(g, { spot }));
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
    <div class="sc-tint" id="scTint" aria-hidden="true"></div>
    <div class="sc-hotspots" id="scHotspots"></div>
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
        <span>Jobs <b>${listJobs}</b></span>${scScrubOn() && scWorld ? `<span class="sc-chip-sep"></span><span class="sc-now-count">Now <b>${scActiveNow()}</b></span>` : ""}<span class="sc-chip-sep"></span><span class="${needs.length ? "sc-needs" : ""}">Needs <b>${needs.length}</b></span>
      </button>
    </div>
    <div class="sc-dock sc-dock-right">
      <button type="button" class="sc-btn sc-viewsbtn ${scState.views ? "on" : ""}" data-testid="sc-views-btn" aria-expanded="${!!scState.views}" onclick="scToggleViews()">Views</button>
      <button type="button" class="sc-btn sc-round" title="Reset view" aria-label="Reset view" data-testid="sc-reset" onclick="scResetView()">⟲</button>
      <button type="button" class="sc-btn sc-round ${scState.legend ? "on" : ""}" title="What am I looking at?" aria-label="Legend" data-testid="sc-legend-btn" onclick="scToggleLegend()">?</button>
    </div>
    <div class="sc-scrub-wrap" data-testid="sc-scrub-wrap">${scScrubHTML()}</div>
    ${scState.views ? scViewsHTML() : ""}
    ${scState.legend ? scLegendHTML() : ""}
    ${scState.sheet ? scSheetHTML(week, weekDays, dayJobs, needs) : ""}
    ${scState.selected ? scCardHTML() : ""}`;
  scLayoutOverlays();
}

function scLegendHTML() {
  const ids = { yard: "sc-view-yard", shop: "sc-view-shop", cust: "sc-view-cust", storage: "sc-view-storage", motors: "sc-view-motors" };
  return `<div class="sc-legend" data-testid="sc-legend">
    <button type="button" class="sc-x" aria-label="Close" onclick="scToggleLegend()">✕</button>
    <div class="sc-views" data-testid="sc-views">${Object.keys(ids).map(k => `<button type="button" class="sc-btn ${scState.view === k ? "on" : ""}" data-testid="${ids[k]}" onclick="scPickView('${k}')">${({ yard: "Whole yard", shop: "Shop & stands", cust: "Front yard", storage: "AOM storage", motors: "Motor section" })[k]}</button>`).join("")}</div>
    <p class="sc-key"><span><i class="sc-kdot" style="background:#1D4E89"></i>Tech pad</span><span><i class="sc-kdot" style="background:#2F6FD6"></i>AOM storage</span><span><i class="sc-kdot" style="background:#9AA1AA"></i>Stand-in boat</span></p>
    <p class="sc-key"><span><b class="sc-zc">C</b> Customers</span><span><b class="sc-zs">S</b> Storage</span><span><b class="sc-zm">M</b> Motors</span><span><b>1</b> Shop <b>2</b> Sales</span></p>
    <label class="sc-switch" data-testid="sc-storage-toggle">
      <input type="checkbox" ${scStorageOn() ? "checked" : ""} onchange="scSetStorage(this.checked)">
      <span>Show AOM storage boats</span>
    </label>
    <p class="sc-hint">Drag to turn · pinch to zoom · tap a boat</p>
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
  const prev = scState.day;
  scState.day = scKey(key);
  if (scScrubOn() && prev !== scState.day) {
    const at = scScrubAt();
    const idx = Math.max(0, scScrubDays().indexOf(scState.day));
    scState.t = idx * 1440 + at.min;
  }
  scState.selected = null;
  scRenderUI();
  scPlaceBoats();
}
function scStep(n) { scSetDay(scAddDays(scState.day, scState.mode === "week" ? n * 7 : n)); }
function scSetMode(m) {
  const at = scScrubAt();
  scState.mode = m === "week" ? "week" : "day";
  if (scScrubOn()) { const idx = Math.max(0, scScrubDays().indexOf(scState.day)); scState.t = idx * 1440 + at.min; }
  scRenderUI();
}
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
  const wasStorage = scState.view === "storage";
  scApplyStorage();
  scRenderUI();
  if (scWorld && !on && wasStorage) scGoView("shop");
  else scRequestRender();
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
  scState.playing = false;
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
  else if (scState.views) scToggleViews();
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
    import("./assets/vendor/three/OrbitControls.js"),
    import("./assets/vendor/three/BufferGeometryUtils.js")
  ]).then(([THREE, G, O, U]) => (scThreeLib = { THREE, GLTFLoader: G.GLTFLoader, OrbitControls: O.OrbitControls, BufferGeometryUtils: U }));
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
  scene.fog = new THREE.Fog("#DCEAF6", 420, 1100);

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

  const camera = new THREE.PerspectiveCamera(45, 1, 0.6, 1500);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = false;
  controls.maxPolarAngle = 1.38;
  controls.minDistance = 3;
  controls.maxDistance = 420;
  controls.screenSpacePanning = false;

  const hemi = new THREE.HemisphereLight("#FFFFFF", "#8FA37E", 1.35);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight("#FFF8EE", 2.9);
  sun.position.set(SC_SITE.cx - 46, 80, SC_SITE.cz + 58);
  const fill = new THREE.DirectionalLight("#E6F0FF", 0.7);
  fill.position.set(SC_SITE.cx + 40, 30, SC_SITE.cz - 40);
  scene.add(fill);
  sun.castShadow = true;
  const shadowRes = scIsPhone() ? 2048 : 4096;
  sun.shadow.mapSize.set(shadowRes, shadowRes);
  sun.shadow.normalBias = 0.04;
  const sc = sun.shadow.camera;
  sc.left = -108; sc.right = 108; sc.top = 112; sc.bottom = -112; sc.near = 1; sc.far = 320;
  sun.shadow.bias = -0.0008;
  sun.target.position.set(SC_SITE.cx, 0, SC_SITE.cz);
  scene.add(sun, sun.target);

  scWorld = { THREE, lib, renderer, scene, camera, controls, host, sun, hemi, groups: [], boatRoot: new THREE.Group(), storageRoot: new THREE.Group(), storageItems: [], meshes: [], raf: 0, mats: {}, loader: new lib.GLTFLoader() };
  scWorld.storageRoot.visible = scStorageOn();
  scene.add(scWorld.boatRoot, scWorld.storageRoot);
  scBuildGround();
  scResize();
  scResetView(true);
  scApplySun();
  scBuildHotspots();
  controls.addEventListener("start", () => { if (scWorld && scWorld.anim) scWorld.anim = null; });

  controls.addEventListener("change", scRequestRender);
  scWorld.ro = new ResizeObserver(() => scResize());
  scWorld.ro.observe(host);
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
  const mg = c.getContext("2d");
  mg.font = o.font;
  const need = Math.ceil(mg.measureText(text).width / 0.92);
  if (need > o.w) o.w = Math.min(4096, need);
  c.width = o.w; c.height = o.h;
  const g = c.getContext("2d");
  if (o.bg) { g.fillStyle = o.bg; g.fillRect(0, 0, o.w, o.h); }
  if (o.stripe) { g.fillStyle = o.stripe; g.fillRect(0, o.h - o.h * 0.14, o.w, o.h * 0.14); }
  g.fillStyle = o.color;
  g.font = o.font;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, o.w / 2, o.h / 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.userData.aspect = o.h / o.w;
  return t;
}
function scFloorText(text, x, y, z, w, opts) {
  const THREE = scWorld.THREE;
  const tex = scTextTexture(text, opts);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * tex.userData.aspect), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
  m.rotation.order = "YXZ";
  m.rotation.set(-Math.PI / 2, (opts && opts.yaw) || 0, 0);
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

/* ---------- The AOM site: ground, Route 50, paths, zones, buildings, motor racks, trees ----------
   Static pieces are merged by material so the whole site is a handful of draw calls. */
function scRand(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
function scStripeTex(opts) {
  const THREE = scWorld.THREE;
  const o = Object.assign({ base: "#AEB4B9", dark: "rgba(0,0,0,0.16)", light: "rgba(255,255,255,0.18)", n: 16, horiz: false, rust: 0 }, opts || {});
  const c = document.createElement("canvas");
  c.width = 128; c.height = 128;
  const g = c.getContext("2d");
  g.fillStyle = o.base; g.fillRect(0, 0, 128, 128);
  const step = 128 / o.n;
  for (let i = 0; i < o.n; i++) {
    g.fillStyle = o.dark;
    if (o.horiz) g.fillRect(0, i * step, 128, step * 0.32); else g.fillRect(i * step, 0, step * 0.32, 128);
    g.fillStyle = o.light;
    if (o.horiz) g.fillRect(0, i * step + step * 0.5, 128, step * 0.18); else g.fillRect(i * step + step * 0.5, 0, step * 0.18, 128);
  }
  if (o.rust) {
    const r = scRand(o.rust);
    for (let i = 0; i < 26; i++) {
      g.fillStyle = `rgba(${120 + r() * 40 | 0},${62 + r() * 20 | 0},${30 + r() * 12 | 0},${0.18 + r() * 0.25})`;
      const x = r() * 128, y = r() * 128;
      if (o.horiz) g.fillRect(x, y, 8 + r() * 30, 2 + r() * 5); else g.fillRect(x, y, 2 + r() * 5, 8 + r() * 30);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
function scTexMat(name, texOpts, extra, repeat) {
  const w = scWorld;
  if (!w.mats[name]) {
    const t = scStripeTex(texOpts);
    if (repeat) t.repeat.set(repeat[0], repeat[1]);
    w.mats[name] = new w.THREE.MeshStandardMaterial(Object.assign({ map: t, roughness: 0.7, metalness: 0.15 }, extra || {}));
  }
  return w.mats[name];
}
/* flat ribbon along a path of [x, z] points (curved when smooth) */
function scRibbonGeo(pts, width, y, smooth, closed) {
  const THREE = scWorld.THREE;
  let p = pts.map(q => new THREE.Vector2(q[0], q[1]));
  if (smooth) {
    const curve = new THREE.CatmullRomCurve3(pts.map(q => new THREE.Vector3(q[0], 0, q[1])), false, "centripetal");
    p = curve.getSpacedPoints(Math.max(8, pts.length * 14)).map(v => new THREE.Vector2(v.x, v.z));
  }
  if (closed) p = p.concat([p[0], p[1]]);
  const pos = [], nor = [], uv = [], idx = [];
  const h = width / 2;
  for (let i = 0; i < p.length; i++) {
    const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)];
    let dx = b.x - a.x, dz = b.y - a.y;
    const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
    const nx = -dz, nz = dx;
    pos.push(p[i].x + nx * h, y, p[i].y + nz * h, p[i].x - nx * h, y, p[i].y - nz * h);
    nor.push(0, 1, 0, 0, 1, 0);
    uv.push(0, i, 1, i);
    if (i < p.length - 1) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}
function scRectGeo(x0, z0, x1, z1, y) {
  const g = new scWorld.THREE.PlaneGeometry(x1 - x0, z1 - z0);
  g.rotateX(-Math.PI / 2);
  g.translate((x0 + x1) / 2, y, (z0 + z1) / 2);
  return g;
}
/* gable roof prism: width across the ridge (W), length along it (L), rise R; ridge along local Z */
function scGableGeo(W, L, R) {
  const THREE = scWorld.THREE;
  const sh = new THREE.Shape();
  sh.moveTo(-W / 2, 0); sh.lineTo(W / 2, 0); sh.lineTo(0, R); sh.lineTo(-W / 2, 0);
  const g = new THREE.ExtrudeGeometry(sh, { depth: L, bevelEnabled: false });
  g.translate(0, 0, -L / 2);
  return g;
}
/* one building: box walls + gable (or flat) roof. b = { x0, x1, z0, z1, h, rise, ridge: "x"|"z", wall, roof, yaw } */
function scBuilding(add, b) {
  const THREE = scWorld.THREE;
  const W = b.x1 - b.x0, D = b.z1 - b.z0;
  const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
  const m = new THREE.Matrix4().makeRotationY(b.yaw || 0).setPosition(cx, 0, cz);
  const walls = new THREE.BoxGeometry(W, b.h, D);
  walls.translate(0, b.h / 2, 0);
  add(walls.applyMatrix4(m), b.wall, true);
  if (b.trim) {
    const t = new THREE.BoxGeometry(W + 0.06, 0.35, D + 0.06);
    t.translate(0, b.h - 0.3, 0);
    add(t.applyMatrix4(m), b.trim, true);
  }
  const ov = 0.35;
  let roof;
  if (b.rise) {
    const alongZ = b.ridge !== "x";
    roof = scGableGeo((alongZ ? W : D) + ov * 2, (alongZ ? D : W) + ov * 2, b.rise);
    if (!alongZ) roof.rotateY(Math.PI / 2);
    roof.translate(0, b.h, 0);
  } else {
    roof = new THREE.BoxGeometry(W + ov * 2, 0.22, D + ov * 2);
    roof.translate(0, b.h + 0.11, 0);
  }
  add(roof.applyMatrix4(m), b.roof, true);
}
/* box trailer: body on wheels, landing legs at the front */
function scBoxTrailer(add, x, z, yaw, bodyMat) {
  const THREE = scWorld.THREE;
  const m = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, 0, z);
  const body = new THREE.BoxGeometry(2.6, 2.75, 14.6);
  body.translate(0, 1.25 + 1.375, 0);
  add(body.applyMatrix4(m), bodyMat, true);
  const dark = scMat("trailerDark", "#24282E", { metalness: 0.3, roughness: 0.6 });
  const frame = new THREE.BoxGeometry(2.3, 0.3, 14.2);
  frame.translate(0, 1.1, 0);
  add(frame.applyMatrix4(m), dark, true);
  [-5.4, -6.7].forEach(zz => {
    const wh = new THREE.CylinderGeometry(0.5, 0.5, 2.45, 10);
    wh.rotateZ(Math.PI / 2); wh.translate(0, 0.5, zz);
    add(wh.applyMatrix4(m), scMat("tire", "#1C1F24"), true);
  });
  [-1, 1].forEach(sd => {
    const leg = new THREE.BoxGeometry(0.16, 1.15, 0.16);
    leg.translate(sd * 0.9, 0.58, 4.6);
    add(leg.applyMatrix4(m), dark, true);
  });
}
/* Quonset (round roof) building, axis along Z */
function scQuonset(add, x, z, r, len, mat, endMat) {
  const THREE = scWorld.THREE;
  const shell = new THREE.CylinderGeometry(r, r, len, 28, 1, true, Math.PI / 2, Math.PI);
  shell.rotateX(Math.PI / 2);
  shell.translate(x, 0, z);
  add(shell, mat, true);
  [-1, 1].forEach(sd => {
    const end = new THREE.CircleGeometry(r, 28, 0, Math.PI);
    if (sd > 0) end.rotateY(Math.PI);
    end.translate(x, 0, z + sd * len / 2 * -1);
    add(end, endMat, true);
  });
}

function scBuildGround() {
  const w = scWorld, THREE = w.THREE, scene = w.scene;
  const buckets = new Map();
  const add = (geo, mat, cast) => {
    const k = mat.uuid + (cast ? "c" : "r");
    if (!buckets.has(k)) buckets.set(k, { mat, cast, geos: [] });
    let g = geo.index ? geo.toNonIndexed() : geo;
    g.clearGroups && g.clearGroups();
    ["position", "normal", "uv"].forEach(n => { if (!g.attributes[n] && n === "uv") g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); });
    Object.keys(g.attributes).forEach(n => { if (!["position", "normal", "uv"].includes(n)) g.deleteAttribute(n); });
    buckets.get(k).geos.push(g);
  };
  // grass everywhere, then the gravel/dirt lot, then grass patches inside the lot
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), scMat("grass", "#7E9B61"));
  grass.rotation.x = -Math.PI / 2;
  grass.position.set(SC_SITE.cx, -0.05, SC_SITE.cz);
  grass.receiveShadow = true;
  scene.add(grass);
  const gravel = scMat("gravel", "#A39A86", { roughness: 0.95 });
  const patch = scMat("grassPatch", "#7A9860", { roughness: 0.95 });
  add(scRectGeo(SC_SITE.x0, SC_SITE.z0, SC_SITE.x1, SC_SITE.z1, 0), gravel);
  [[72, 2, 122, 22], [70, 22, 97, 41], [12, 143, 35, 172], [49, 167, 64, 172], [12, 2, 13.5, 143]].forEach(r => add(scRectGeo(r[0], r[1], r[2], r[3], 0.012), patch));
  // US Route 50: two lanes each way with a grass median
  const roadMat = (name) => {
    if (!w.mats[name]) {
      const c = document.createElement("canvas"); c.width = 128; c.height = 256;
      const g = c.getContext("2d");
      g.fillStyle = "#4C5258"; g.fillRect(0, 0, 128, 256);
      g.fillStyle = "#F4F4F0"; g.fillRect(3, 0, 4, 256); g.fillRect(121, 0, 4, 256);
      g.fillRect(62, 0, 4, 96);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 600 / 12); t.anisotropy = 4;
      w.mats[name] = new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 });
    }
    return w.mats[name];
  };
  [[1.5, 9.5], [-18, -10]].forEach(([a, b]) => {
    const r = new THREE.Mesh(new THREE.PlaneGeometry(b - a, 600), roadMat("road"));
    r.rotation.x = -Math.PI / 2;
    r.position.set((a + b) / 2, 0.01, 80);
    r.receiveShadow = true;
    scene.add(r);
  });
  // driveways and entrances (packed dirt)
  const dirt = scMat("dirt", "#C2AE8A", { roughness: 0.95 });
  add(scRibbonGeo([[27, 22], [27, 141]], 6, 0.022), dirt);
  add(scRibbonGeo([[9.5, 31], [27, 31]], 7, 0.024), dirt);
  add(scRibbonGeo([[9.5, 138], [27, 138]], 7, 0.024), dirt);
  add(scRibbonGeo([[24, 60], [45, 60], [62, 60.5], [80, 64.5], [93, 70], [99, 80], [102, 100], [104, 125], [106, 146], [101, 160], [86, 166], [66, 166.5]], 6, 0.026, true), dirt);
  add(scRibbonGeo([[30, 9], [60, 8], [70, 13]], 5, 0.024, true), dirt);
  // zone outlines in the map colors
  SC_ZONES.forEach(z => add(scRibbonGeo(z.pts, 0.45, 0.034, false, true), new THREE.MeshBasicMaterial({ color: z.color, transparent: true, opacity: 0.8, depthWrite: false }) ));
  // customer spot lines (boats bow-to-road) and work stand lines
  const line = new THREE.MeshBasicMaterial({ color: "#F4F6F8" });
  SC_YARD.forEach((s, i) => {
    add(scRectGeo(14, s.z - 2.3, 23.2, s.z - 2.2, 0.04), line);
    if (i === SC_YARD.length - 1) add(scRectGeo(14, s.z + 2.2, 23.2, s.z + 2.3, 0.04), line);
  });
  SC_STANDS.forEach(s => {
    add(scRectGeo(s.x - 2.6, s.z - 4.4, s.x - 2.5, s.z + 4.4, 0.04), line);
    add(scRectGeo(s.x + 2.5, s.z - 4.4, s.x + 2.6, s.z + 4.4, 0.04), line);
  });
  // customer parking in front of the sales door
  [100, 104.3, 108.6, 112.9].forEach(z => add(scRectGeo(31.2, z - 0.05, 36.2, z + 0.05, 0.04), line));

  // ---- buildings (soft corrugated look) ----
  const galv = scTexMat("roofGalv", { base: "#B4BBC0", n: 18, rust: 7 }, { metalness: 0.35, roughness: 0.55 }, [3, 3]);
  const rusty = scTexMat("roofRust", { base: "#9C8470", n: 18, rust: 11 }, { metalness: 0.2, roughness: 0.75 }, [3, 3]);
  const darkRoof = scTexMat("roofDark", { base: "#4F5D69", n: 18, rust: 3 }, { metalness: 0.3, roughness: 0.6 }, [3, 3]);
  const tealRoof = scTexMat("roofTeal", { base: "#41606A", n: 18 }, { metalness: 0.3, roughness: 0.6 }, [3, 3]);
  const wallCream = scTexMat("wallCream", { base: "#E6E0D0", n: 40, dark: "rgba(0,0,0,0.07)" }, { metalness: 0.05, roughness: 0.8 });
  const wallGray = scTexMat("wallGray", { base: "#C9CCCB", n: 40, dark: "rgba(0,0,0,0.08)", rust: 5 }, { metalness: 0.15, roughness: 0.75 });
  const wallWhite = scTexMat("wallWhite", { base: "#F1F1EC", n: 48, dark: "rgba(0,0,0,0.05)" }, { metalness: 0.05, roughness: 0.8 });
  const navy = scMat("trimNavy", "#1D3F73", { metalness: 0.3 });
  // 1: the shop model sits here; this is its office end (roof on)
  scBuilding(add, { x0: 54, x1: 62, z0: 115.2, z1: 130.8, h: 3.6, rise: 1.4, ridge: "z", wall: wallCream, roof: galv, trim: navy });
  // 2: front office & sales counter
  scBuilding(add, { x0: 37, x1: 62, z0: 100, z1: 113.8, h: 4.4, rise: 1.8, ridge: "x", wall: wallCream, roof: rusty, trim: navy });
  // storage buildings
  scBuilding(add, { x0: 40, x1: 56, z0: 86, z1: 98, h: 3.8, rise: 1.3, ridge: "x", wall: wallGray, roof: rusty });             // north end of the middle row
  scBuilding(add, { x0: 43, x1: 68, z0: 23, z1: 47, h: 5.6, rise: 3.2, ridge: "x", wall: wallGray, roof: galv });              // 12613
  [70.8, 75.8, 80.8].forEach(x => scBuilding(add, { x0: x - 2.2, x1: x + 2.2, z0: 44, z1: 62, h: 3.1, rise: 0.7, ridge: "z", wall: wallWhite, roof: galv, yaw: -0.18 }));
  scBuilding(add, { x0: 98, x1: 113, z0: 35, z1: 43.5, h: 4, rise: 1.4, ridge: "x", wall: wallGray, roof: darkRoof });
  scBuilding(add, { x0: 74.2, x1: 76.6, z0: 98, z1: 114, h: 3, rise: 0, wall: wallWhite, roof: galv });
  scBuilding(add, { x0: 65, x1: 79, z0: 141.5, z1: 158, h: 4, rise: 1.5, ridge: "z", wall: wallGray, roof: tealRoof });
  scBuilding(add, { x0: 86, x1: 100, z0: 141.5, z1: 160, h: 4.5, rise: 1.8, ridge: "z", wall: wallWhite, roof: galv });
  // 12607: the owners' house (not storage) - cream siding, steep brown shingle roof, chimney, porch, door and windows
  const houseWall = scMat("houseWall", "#EFE3C6", { roughness: 0.9 });
  const houseRoof = scMat("houseRoof", "#6B4A33", { roughness: 0.9 });
  scBuilding(add, { x0: 36, x1: 48, z0: 156, z1: 169, h: 3.2, rise: 3.0, ridge: "z", wall: houseWall, roof: houseRoof, trim: scMat("houseTrim", "#FFFFFF", { roughness: 0.8 }) });
  const chim = new THREE.BoxGeometry(0.9, 2.4, 0.9); chim.translate(44.6, 5.2, 165.5);
  add(chim, scMat("brick", "#9A4B36", { roughness: 0.9 }), true);
  const porch = new THREE.BoxGeometry(3.2, 0.18, 1.8); porch.translate(42, 0.35, 154.9);
  add(porch, scMat("porch", "#B9B1A2", { roughness: 0.9 }), true);
  const porchRoof = new THREE.BoxGeometry(3.6, 0.12, 2.1); porchRoof.translate(42, 2.55, 154.8);
  add(porchRoof, houseRoof, true);
  [-1, 1].forEach(sd => { const post = new THREE.BoxGeometry(0.14, 2.2, 0.14); post.translate(42 + sd * 1.45, 1.4, 154.1); add(post, scMat("houseTrim", "#FFFFFF", { roughness: 0.8 }), true); });
  const hdoor = new THREE.BoxGeometry(1.0, 2.05, 0.08); hdoor.translate(42, 1.45, 155.95);
  add(hdoor, scMat("houseDoor", "#1D3F73", { roughness: 0.6 }), true);
  const winMat = scMat("houseWin", "#9FC6E6", { roughness: 0.25, metalness: 0.2 });
  [[38.2, 155.95], [45.8, 155.95]].forEach(([x, z]) => { const wn = new THREE.BoxGeometry(1.5, 1.3, 0.08); wn.translate(x, 1.8, z); add(wn, winMat, false); });
  [158.6, 162.5, 166.4].forEach(z => [-1, 1].forEach(sd => { const wn = new THREE.BoxGeometry(0.08, 1.2, 1.4); wn.translate(sd < 0 ? 35.95 : 48.05, 1.8, z); add(wn, winMat, false); }));
  // small lawn + path to the south drive
  add(scRectGeo(33.5, 153.5, 50.5, 171, 0.016), scMat("lawn", "#6F9A52", { roughness: 0.95 }));
  add(scRectGeo(41.4, 152.2, 42.6, 154.9, 0.03), scMat("walk", "#CFC7B6", { roughness: 0.9 }));
  // round-roof building
  scQuonset(add, 86.5, 99.5, 9.5, 26, scTexMat("quonset", { base: "#AEB6BC", n: 22, horiz: true, rust: 13 }, { metalness: 0.4, roughness: 0.5, side: THREE.DoubleSide }, [1, 6]), wallGray);
  // box trailers (storage) on the east side
  const trWhite = scMat("trailerWhite", "#EDEDE8", { roughness: 0.6 });
  const trYellow = scMat("trailerYellow", "#D9A52B", { roughness: 0.6 });
  [[107.5, 47, trWhite], [107.5, 52, trWhite], [107.5, 57, trYellow], [107.5, 62, trWhite]].forEach(([x, z, m]) => scBoxTrailer(add, x, z, Math.PI / 2, m));
  [[108.3, 76.5], [111.6, 76.5]].forEach(([x, z]) => scBoxTrailer(add, x, z, 0, trWhite));
  scBoxTrailer(add, 60, 152, 0, trWhite);
  // a little sales sign on building 2's road side
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.1), new THREE.MeshBasicMaterial({ map: scTextTexture("AMERICAN OUTBOARD MOTORS", { w: 1024, h: 192, font: "bold 84px Arial, sans-serif", color: "#FFFFFF", bg: "#1D3F73", stripe: "#C41E3A" }) }));
  sign.position.set(36.9, 3.3, 106.9);
  sign.rotation.y = -Math.PI / 2;
  scene.add(sign);

  // ---- merge static pieces by material ----
  const merge = w.lib.BufferGeometryUtils.mergeGeometries;
  w.siteMeshes = [];
  buckets.forEach(bk => {
    const geo = merge(bk.geos, false);
    bk.geos.forEach(g => g.dispose());
    if (!geo) return;
    const mesh = new THREE.Mesh(geo, bk.mat);
    mesh.receiveShadow = true;
    mesh.castShadow = !!bk.cast;
    if (bk.mat.transparent) mesh.renderOrder = 1;
    scene.add(mesh);
    w.siteMeshes.push(mesh);
  });

  scBuildMotorYard();
  scBuildTrees();

  // painted zone names + spot words
  const soft = { color: "rgba(255,255,255,0.6)" };
  scFloorText("C · CUSTOMER BOATS", 27, 0.05, 84, 30, { color: "rgba(255,236,214,0.75)", yaw: Math.PI / 2 });
  scFloorText("S · AOM STORAGE", 36.5, 0.05, 53, 13, { color: "rgba(255,244,200,0.8)" });
  scFloorText("M · MOTORS", 82.6, 0.05, 151, 14, { color: "rgba(214,255,220,0.75)", yaw: Math.PI / 2 });
  scFloorText("PARKING", 33.7, 0.05, 98.6, 4.6, soft);
  scFloorText("WORK STANDS", 47.5, 0.05, 152.2, 10, soft);
  // soft building labels (no taps; they hide when crowded)
  w.siteLabels = [
    { text: "1 · Work shop & office", x: 50, y: 0.3, z: 133.2, cls: "main" },
    { text: "2 · Front office & sales", x: 49.5, y: 7.5, z: 106, cls: "main" },
    { text: "Storage · 12613", x: 55.5, y: 10, z: 35 },
    { text: "Storage", x: 48, y: 6.5, z: 92 },
    { text: "Storage sheds", x: 76, y: 5, z: 53 },
    { text: "Storage (round roof)", x: 86.5, y: 11, z: 99.5 },
    { text: "Box trailers · storage", x: 108, y: 6, z: 54.5 },
    { text: "Storage", x: 105.5, y: 6, z: 39 },
    { text: "Storage", x: 72, y: 6.5, z: 149.5 },
    { text: "Storage", x: 93, y: 7, z: 150.5 },
    { text: "Owners' house (12607)", x: 42, y: 6.4, z: 162.5, cls: "house" },
    { text: "US Route 50", x: 5.5, y: 0.5, z: 96 },
    { text: "North entrance", x: 17, y: 0.4, z: 31, cls: "entry" },
    { text: "South entrance", x: 17, y: 0.4, z: 138, cls: "entry" },
    { text: "Future bay (2027)", x: (SC_FUTURE_BAY.x0 + SC_FUTURE_BAY.x1) / 2, y: 1.2, z: (SC_FUTURE_BAY.z0 + SC_FUTURE_BAY.z1) / 2, cls: "future" }
  ];
}

/* Zone M: rows of rust-red steel racks full of outboards. All instanced: 1 draw call each for
   uprights, beams, motor cowls and motor legs, plus loose motors lying around. */
function scBuildMotorYard() {
  const w = scWorld, THREE = w.THREE;
  const rnd = scRand(909);
  const bays = [];   // [x, z, alongX]
  const row = (x0, z, n) => { for (let i = 0; i < n; i++) bays.push([x0 + 1.2 + i * 2.4, z]); };
  for (let k = 0; k < 7; k++) row(64.5, 116.5 + k * 3.2, 13);        // south of the round-roof building
  for (let k = 0; k < 7; k++) row(63.6, 91.6 + k * 3.2, 4);          // between building 2 and the round roof
  for (let k = 0; k < 24; k++) row(110, 89.5 + k * 3.25, 5);         // east of the drive
  const H = 2.6, levels = [1.15, 2.35];
  const rack = scMat("rackRust", "#8E3B22", { metalness: 0.45, roughness: 0.55 });
  const upGeo = new THREE.BoxGeometry(0.09, H, 0.09); upGeo.translate(0, H / 2, 0);
  const beamGeo = new THREE.BoxGeometry(2.4, 0.09, 0.09);
  const ups = new THREE.InstancedMesh(upGeo, rack, bays.length * 2 + 30);
  const beams = new THREE.InstancedMesh(beamGeo, rack, bays.length * levels.length * 2);
  const m = new THREE.Matrix4();
  let u = 0, b = 0;
  const rowEnds = {};
  bays.forEach(([x, z]) => {
    [-0.45, 0.45].forEach(dz => { m.makeTranslation(x - 1.2, 0, z + dz); ups.setMatrixAt(u++, m); });
    const key = z.toFixed(2);
    rowEnds[key] = Math.max(rowEnds[key] || -1e9, x + 1.2);
    levels.forEach(h => [-0.45, 0.45].forEach(dz => { m.makeTranslation(x, h, z + dz); beams.setMatrixAt(b++, m); }));
  });
  Object.keys(rowEnds).forEach(k => {
    if (u + 2 > ups.count) return;
    [-0.45, 0.45].forEach(dz => { m.makeTranslation(rowEnds[k], 0, +k + dz); ups.setMatrixAt(u++, m); });
  });
  ups.count = u; beams.count = b;
  // motor shape: cowl + midsection + lower unit with a cav plate (one merged geometry)
  const parts = [
    [0.44, 0.52, 0.6, 0, 0.26, 0.04],
    [0.24, 0.5, 0.3, 0, -0.25, -0.05],
    [0.14, 0.42, 0.34, 0, -0.71, -0.02],
    [0.34, 0.03, 0.48, 0, -0.52, 0.02],
    [0.1, 0.16, 0.06, 0, -0.84, 0.17]
  ].map(([sx, sy, sz, x, y, z]) => { const g = new THREE.BoxGeometry(sx, sy, sz); g.translate(x, y, z); return g; });
  const motorGeo = w.lib.BufferGeometryUtils.mergeGeometries(parts, false);
  parts.forEach(g => g.dispose());
  const palette = ["#F1F0EA", "#1E1F22", "#2C2E33", "#9BA2A8", "#2A4D8F", "#3366AA", "#D8D3C2", "#5D6E5A", "#B33A2C", "#C8CBCE", "#0F2C55", "#E7E2CF"].map(c => new THREE.Color(c));
  const loose = [];
  const scatter = (x0, z0, x1, z1, n) => { for (let i = 0; i < n; i++) loose.push([x0 + rnd() * (x1 - x0), z0 + rnd() * (z1 - z0)]); };
  scatter(80.2, 142, 85.4, 162, 70);
  scatter(62, 142, 64.4, 158, 30);
  scatter(64, 160.5, 100, 165, 90);
  scatter(97, 114, 100.5, 140, 50);
  scatter(110, 167, 122, 170.5, 50);
  const perBay = 4;
  const motors = new THREE.InstancedMesh(motorGeo, scMat("motorCowl", "#FFFFFF", { roughness: 0.45, metalness: 0.2 }), bays.length * levels.length * perBay + loose.length);
  const q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), p = new THREE.Vector3();
  let n = 0;
  bays.forEach(([x, z]) => {
    levels.forEach(h => {
      for (let i = 0; i < perBay; i++) {
        if (rnd() < 0.1) continue;
        const s = 0.75 + rnd() * 0.6;
        e.set(0, (rnd() < 0.5 ? 0 : Math.PI) + (rnd() - 0.5) * 0.3, 0);
        q.setFromEuler(e);
        sc.set(s, s, s);
        p.set(x - 0.9 + i * 0.6, h + 0.05 + 0.05 * s, z + (rnd() - 0.5) * 0.15);
        m.compose(p, q, sc);
        motors.setMatrixAt(n, m);
        motors.setColorAt(n, palette[(rnd() * palette.length) | 0]);
        n++;
      }
    });
  });
  loose.forEach(([x, z]) => {
    const s = 0.7 + rnd() * 0.7;
    e.set(rnd() < 0.6 ? Math.PI / 2 : 0, rnd() * Math.PI * 2, 0, "YXZ");
    q.setFromEuler(e);
    sc.set(s, s, s);
    p.set(x, e.x ? 0.24 * s : 0.95 * s, z);
    m.compose(p, q, sc);
    motors.setMatrixAt(n, m);
    motors.setColorAt(n, palette[(rnd() * palette.length) | 0]);
    n++;
  });
  motors.count = n;
  [ups, beams, motors].forEach(im => { im.castShadow = true; im.receiveShadow = true; im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); w.scene.add(im); });
  if (motors.instanceColor) motors.instanceColor.needsUpdate = true;
  w.motorYard = { bays: bays.length, motors: n, racks: ups, beams, cowls: motors };
}

/* tree line around the lot */
function scBuildTrees() {
  const w = scWorld, THREE = w.THREE;
  const rnd = scRand(99);
  const spots = [];
  for (let x = 14; x < 130; x += 5 + rnd() * 3) spots.push([x, -6 - rnd() * 8]);
  for (let z = -6; z < 180; z += 5 + rnd() * 3) spots.push([128 + rnd() * 8, z]);
  for (let x = 66; x < 130; x += 6 + rnd() * 4) spots.push([x, 177 + rnd() * 6]);
  for (let x = 14; x < 34; x += 6 + rnd() * 4) spots.push([x, 177 + rnd() * 6]);
  spots.push([92, 6], [100, 12], [116, 10], [84, 28]);
  const crown = new THREE.ConeGeometry(2.6, 7, 7); crown.translate(0, 5.2, 0);
  const trunk = new THREE.CylinderGeometry(0.22, 0.3, 1.9, 6); trunk.translate(0, 0.95, 0);
  const tc = new THREE.InstancedMesh(crown, scMat("treeTop", "#FFFFFF", { roughness: 0.9 }), spots.length);
  const tt = new THREE.InstancedMesh(trunk, scMat("treeTrunk", "#5A4632", { roughness: 0.9 }), spots.length);
  const m = new THREE.Matrix4(), col = new THREE.Color();
  spots.forEach(([x, z], i) => {
    const s = 0.8 + rnd() * 0.7;
    m.makeScale(s, s * (0.9 + rnd() * 0.5), s).setPosition(x, 0, z);
    tc.setMatrixAt(i, m); tt.setMatrixAt(i, m);
    tc.setColorAt(i, col.setHSL(0.27 + rnd() * 0.06, 0.38, 0.24 + rnd() * 0.08));
  });
  [tc, tt].forEach(im => { im.castShadow = true; im.receiveShadow = true; im.computeBoundingSphere(); w.scene.add(im); });
}

/* Building 1 inside: packed full of stored motors, parts, crates and shelves (no room to work today).
   One area by the west door stays empty and is outlined: "Future bay (2027)". Nothing is ever placed inside. */
function scBuildShopStorage() {
  const w = scWorld;
  if (!w || w.shopStorage) return;
  const THREE = w.THREE;
  const rnd = scRand(2027);
  const grp = new THREE.Group();
  grp.name = "shop_packed_storage";
  const inner = { x0: 39.7, x1: 53.3, z0: 115.3, z1: 130.7 };
  const fb = SC_FUTURE_BAY;
  const inFuture = (x, z, m) => x > fb.x0 - m && x < fb.x1 + m && z > fb.z0 - m && z < fb.z1 + m;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sv = new THREE.Vector3(), pv = new THREE.Vector3();
  const put = (im, i, x, y, z, sx, sy, sz, ry) => { e.set(0, ry || 0, 0); q.setFromEuler(e); sv.set(sx, sy, sz); pv.set(x, y, z); m4.compose(pv, q, sv); im.setMatrixAt(i, m4); };

  // shelves along the east, north and south walls
  const shelves = [];
  for (let z = inner.z0 + 1.6; z < inner.z1 - 1.2; z += 2.6) shelves.push({ x: inner.x1 - 0.55, z, ry: Math.PI / 2 });
  for (let x = inner.x0 + 1.4; x < inner.x1 - 1.6; x += 2.6) { shelves.push({ x, z: inner.z0 + 0.5, ry: 0 }); shelves.push({ x, z: inner.z1 - 0.5, ry: 0 }); }
  const frameGeo = (() => {
    const ps = [];
    [[-1.2, 1.1], [1.2, 1.1], [-1.2, -1.1], [1.2, -1.1]].forEach(([x, z]) => { const g = new THREE.BoxGeometry(0.07, 2.3, 0.07); g.translate(x, 1.15, z * 0.36); ps.push(g); });
    [0.25, 1.05, 1.85].forEach(y => { const g = new THREE.BoxGeometry(2.5, 0.05, 0.85); g.translate(0, y, 0); ps.push(g); });
    return w.lib.BufferGeometryUtils.mergeGeometries(ps, false);
  })();
  const shelf = new THREE.InstancedMesh(frameGeo, scMat("shelfSteel", "#5C6670", { metalness: 0.4, roughness: 0.6 }), shelves.length);
  shelves.forEach((sh, i) => put(shelf, i, sh.x, 0.12, sh.z, 1, 1, 1, sh.ry));

  // things on the shelves: crates, boxes, motors
  const shelfItems = [];
  shelves.forEach(sh => {
    [0.28, 1.08, 1.88].forEach(y => {
      for (let k = -1; k <= 1; k++) {
        if (rnd() < 0.18) continue;
        const along = k * 0.8 + (rnd() - 0.5) * 0.1;
        const x = sh.ry ? sh.x : sh.x + along, z = sh.ry ? sh.z + along : sh.z;
        shelfItems.push({ x, y: 0.12 + y, z, kind: rnd() < 0.4 ? "motor" : "box", s: 0.75 + rnd() * 0.35, ry: sh.ry + (rnd() - 0.5) * 0.3 });
      }
    });
  });
  // things on the floor, packed in loose rows, keeping the future bay clear
  const floorItems = [];
  for (let z = inner.z0 + 1.7; z < inner.z1 - 1.5; z += 1.25) {
    for (let x = inner.x0 + 1.0; x < inner.x1 - 1.5; x += 1.2) {
      const px = x + (rnd() - 0.5) * 0.25, pz = z + (rnd() - 0.5) * 0.25;
      if (inFuture(px, pz, 0.55)) continue;
      if (rnd() < 0.12) continue;
      floorItems.push({ x: px, y: 0.12, z: pz, kind: rnd() < 0.45 ? "motor" : (rnd() < 0.5 ? "crate" : "box"), s: 0.8 + rnd() * 0.45, ry: (rnd() - 0.5) * 0.8 });
    }
  }
  const all = shelfItems.concat(floorItems);
  const boxGeo = new THREE.BoxGeometry(0.8, 0.6, 0.65);
  const boxes = new THREE.InstancedMesh(boxGeo, scMat("storedBox", "#FFFFFF", { roughness: 0.85 }), all.length);
  const boxCols = ["#B58A55", "#C9A36B", "#8E6B45", "#3F6FA8", "#A33A2E", "#D8D2C0", "#5E7A55"].map(c => new THREE.Color(c));
  // stored motor: cowl, mid section, lower unit (one small merged shape)
  const mp = [[0.4, 0.46, 0.52, 0, 0.95, 0.02], [0.22, 0.46, 0.28, 0, 0.49, -0.04], [0.13, 0.34, 0.3, 0, 0.1, -0.02]].map(([sx, sy, sz, x, y, z]) => { const g = new THREE.BoxGeometry(sx, sy, sz); g.translate(x, y, z); return g; });
  const motorGeo = w.lib.BufferGeometryUtils.mergeGeometries(mp, false);
  mp.forEach(g => g.dispose());
  const motors = new THREE.InstancedMesh(motorGeo, scMat("storedMotor", "#FFFFFF", { roughness: 0.5, metalness: 0.2 }), all.length);
  const motorCols = ["#F1F0EA", "#1E1F22", "#9BA2A8", "#2A4D8F", "#D8D3C2", "#B33A2C", "#C8CBCE"].map(c => new THREE.Color(c));
  let nb = 0, nm = 0;
  all.forEach(it => {
    if (it.kind === "motor") { put(motors, nm, it.x, it.y, it.z, it.s, it.s, it.s, it.ry); motors.setColorAt(nm, motorCols[(rnd() * motorCols.length) | 0]); nm++; }
    else { const big = it.kind === "crate" ? 1.25 : 1; put(boxes, nb, it.x, it.y + 0.3 * big, it.z, big * it.s, big, big * it.s, it.ry); boxes.setColorAt(nb, boxCols[(rnd() * boxCols.length) | 0]); nb++; }
  });
  boxes.count = nb; motors.count = nm;
  [shelf, boxes, motors].forEach(im => { im.castShadow = true; im.receiveShadow = true; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.computeBoundingSphere(); grp.add(im); });

  // future bay: empty outlined spot with a light blue floor and a red-white-blue border
  const fw = fb.x1 - fb.x0, fl = fb.z1 - fb.z0, fcx = (fb.x0 + fb.x1) / 2, fcz = (fb.z0 + fb.z1) / 2;
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(fw, fl), new THREE.MeshBasicMaterial({ color: "#BFD6FF", transparent: true, opacity: 0.55, depthWrite: false }));
  pad.rotation.x = -Math.PI / 2; pad.position.set(fcx, 0.135, fcz); pad.renderOrder = 2;
  grp.add(pad);
  const border = [[fb.x0, fb.z0, fw, 0.18], [fb.x0, fb.z1, fw, 0.18], [fb.x0, fb.z0, 0.18, fl], [fb.x1, fb.z0, 0.18, fl]];
  border.forEach(([x, z, bw, bl], i) => {
    const b = new THREE.Mesh(new THREE.PlaneGeometry(bw + 0.18, bl + 0.18), new THREE.MeshBasicMaterial({ color: i % 2 ? "#C41E3A" : "#1D4E89" }));
    b.rotation.x = -Math.PI / 2;
    b.position.set(x + (bw === fw ? fw / 2 : 0), 0.14, z + (bl === fl ? fl / 2 : 0));
    b.renderOrder = 3;
    grp.add(b);
  });
  grp.userData.futureBay = { x: fcx, z: fcz };
  w.scene.add(grp);
  w.shopStorage = { group: grp, items: nb + nm, shelves: shelves.length };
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
      // Roof off so the packed-full shop and the future bay spot show from above (no working bays inside today)
      ["building_roof", "shop_overhead_hoist", "bay_1_door_open"].forEach(n => { const o = root.getObjectByName(n); if (o) o.visible = false; });
      const cut = [new w.THREE.Plane(new w.THREE.Vector3(0, -1, 0), 3.0)];
      root.traverse(o => {
        if (!o.isMesh || o.name === "building_slab") return;
        (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { m.clippingPlanes = cut; m.clipShadows = true; m.side = w.THREE.DoubleSide; });
      });
      root.getObjectByName("building_slab") && (root.getObjectByName("building_slab").castShadow = false);
      // building 1 on the real site: doors face the road (west)
      root.rotation.y = SC_SHOP.yaw;
      root.position.set(SC_SHOP.x, 0, SC_SHOP.z);
      w.scene.add(root);
      w.shop = root;
      scBuildShopStorage();
      resolve();
    }, undefined, () => {
      // fallback: a plain slab and walls so the page still works
      if (token !== scWorldToken || !scWorld) return resolve();
      const THREE = w.THREE;
      const slab = new THREE.Mesh(new THREE.BoxGeometry(16.8, 0.12, 16.8), scMat("slab", "#B9BDC2"));
      slab.position.set(SC_SHOP.x - 1, 0.06, SC_SHOP.z);
      slab.receiveShadow = true;
      w.scene.add(slab);
      scBuildShopStorage();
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
  holder.rotation.y = g.spot.yaw || 0;
  holder.userData.key = g.key;
  holder.userData.height = H + 1.4;
  holder.userData.length = L;

  // tech pad on the floor (gray when nobody is on it)
  const tech = scGroupTech(g);
  const padMat = new THREE.MeshBasicMaterial({ color: scTechColor(tech), transparent: true, opacity: 0.38, depthWrite: false });
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(B + 0.9, L + 1.4), padMat);
  pad.rotation.order = "YXZ";
  pad.rotation.set(-Math.PI / 2, g.spot.yaw || 0, 0);
  pad.position.set(g.spot.x, (g.spot.kind === "bay" ? 0.13 : 0.05) + 0.005, g.spot.z);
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
  if (scScrubOn()) { const at = scScrubAt(); w.groups = scPlacementsAt(at.day, at.min); }
  else w.groups = scPlacements(scState.day);
  w.meshes = w.groups.map(g => { const m = scMakeBoat(g); g.obj = m; return m; });
  scApplyPhaseLook();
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

/* camera for a preset: fit the area on screen from the preset's angle */
function scViewPose(name) {
  const w = scWorld, THREE = w.THREE;
  const v = scAllViews()[name] || SC_VIEWS.shop;
  const phone = scIsPhone();
  const aspect = w.camera.aspect || 1;
  const portrait = aspect < 1.15;
  const elev = THREE.MathUtils.degToRad(portrait ? v.elev : v.dElev);
  const az = THREE.MathUtils.degToRad(portrait ? v.azim : v.dAzim);
  const ca = Math.abs(Math.cos(az)), sa = Math.abs(Math.sin(az));
  const hx = v.hx * ca + v.hz * sa, hz = v.hx * sa + v.hz * ca;
  const tv = Math.tan(THREE.MathUtils.degToRad(w.camera.fov) / 2), th = tv * aspect;
  const dist = Math.max(hx / th, hz * Math.sin(elev) / tv + hz * Math.cos(elev) * 0.35) * (phone ? 1.04 : 1.02);
  const tgt = new THREE.Vector3(v.c[0], 0, v.c[1]);
  const dir = new THREE.Vector3(Math.sin(az) * Math.cos(elev), Math.sin(elev), Math.cos(az) * Math.cos(elev));
  return { pos: tgt.clone().addScaledVector(dir, dist), tgt };
}
function scGoView(name, silent) {
  const w = scWorld;
  scState.view = name;
  scState.focusKey = null;
  if (!w) return;
  const pose = scViewPose(name);
  if (silent) {
    w.camera.position.copy(pose.pos);
    w.controls.target.copy(pose.tgt);
    w.controls.update();
    return;
  }
  scFlyTo(pose.pos, pose.tgt, 650);
}
function scPickView(name) {
  scState.legend = false;
  if (name === "storage" && !scStorageOn()) { scState.storage = true; try { localStorage.setItem("aom_shopchex_storage", "1"); } catch (e) {} scApplyStorage(); }
  scRenderUI();
  scGoView(name);
}
/* triangles + draw calls for the last frame (shadow pass included) */
function scPerf() {
  const w = scWorld;
  if (!w) return null;
  w.renderer.render(w.scene, w.camera);
  const r = w.renderer.info.render;
  return { calls: r.calls, triangles: r.triangles, geometries: w.renderer.info.memory.geometries, textures: w.renderer.info.memory.textures, motors: w.motorYard ? w.motorYard.motors : 0, rackBays: w.motorYard ? w.motorYard.bays : 0 };
}
function scResetView(silent) {
  if (!scWorld) return;
  scGoAny(scDefaultView(), true);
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
  if (w.moveAnim) { const m = w.moveAnim(now); if (m) more = true; else w.moveAnim = null; scApplyPhaseLook(); }
  if (scState.playing) { if (scPlayTick(now)) more = true; }
  w.boatRoot.children.forEach(c => { if (c.userData && c.userData.ring && c.userData.ring.visible) { c.userData.ring.position.x = c.position.x; c.userData.ring.position.z = c.position.z; } });
  w.renderer.render(w.scene, w.camera);
  scUpdateLabels();
  scUpdateHotspots();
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
  // soft building labels: shown only where there is room
  const top = scLabelTopLimit() + 4;
  (w.siteLabels || []).forEach((sl, i) => {
    const el = w.siteEls && w.siteEls[i];
    if (!el) return;
    v.set(sl.x, sl.y, sl.z).project(w.camera);
    const x = (v.x + 1) / 2 * width, y = (1 - v.y) / 2 * height;
    if (v.z > 1 || x < 0 || x > width || y < top || y > height - 10) { el.style.display = "none"; return; }
    el.style.display = "";
    el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -50%)`;
    const lw = el.offsetWidth, lh = el.offsetHeight;
    const rect = { l: x - lw / 2 - 2, r: x + lw / 2 + 2, t: y - lh / 2 - 2, b: y + lh / 2 + 2 };
    if (rect.l < 0 || rect.r > width || hit(rect)) { el.style.display = "none"; return; }
    placed.push(rect);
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
    if (scState.views) { scState.views = false; scRenderUI(); }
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
  pad.position.set(spot.x, 0.05, spot.z);
  pad.renderOrder = 2;
  pad.userData.key = key;
  w.storageRoot.add(pad);
  const edge = new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-padW / 2, 0, -padL / 2), new THREE.Vector3(padW / 2, 0, -padL / 2), new THREE.Vector3(padW / 2, 0, padL / 2), new THREE.Vector3(-padW / 2, 0, padL / 2)]),
    new THREE.LineBasicMaterial({ color: "#BFD6FF" }));
  edge.position.set(spot.x, 0.056, spot.z);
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
  pad.position.set(k.x, 0.05, k.z);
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
      <span class="sc-l2">${scEsc(cust || "No customer")} · <em class="sc-st-${scStatusClass(st)}">${scEsc(st)}</em>${scPhaseText(g) ? ` · <em class="sc-phase sc-phase-${g.phase}">${scEsc(scPhaseText(g))}</em>` : ""}</span>
    </button>`;
  }).join("");
  const store = (scStorageOn() ? w.storageItems : []).map(it => `<button type="button" class="sc-label sc-src-storage" data-testid="sc-storage-label" data-key="${scEsc(it.key)}" onclick="scSelect('${scEsc(it.key)}')">
      <span class="sc-l1">${scEsc(it.model.short)}</span>
      <span class="sc-l2">AOM storage${it.model.kit ? " · kit part" : ""}</span>
    </button>`).join("");
  const site = (w.siteLabels || []).map(sl => `<div class="sc-slabel ${sl.cls ? "sc-slabel-" + sl.cls : ""}" data-testid="sc-site-label">${scEsc(sl.text)}</div>`).join("");
  host.innerHTML = cust + store + site;
  w.siteEls = Array.from(host.querySelectorAll(".sc-slabel"));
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
function scViewStorage() { scPickView("storage"); }
function scViewShop() { scPickView("shop"); }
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

/* ================= Phase 2: time scrubber + views, saved angles, hotspots ================= */

/* ---------- Time scrubber ----------
   scState.t = null  -> "All day": the normal day placement (every job of the day on its stand)
   scState.t = minutes from the start of the picked day (day mode) or from Monday 00:00 (week mode)
   Shop hours on the slider: 7:00 AM to 6:00 PM, 15 minute steps. Read-only: nothing is written to CRM records. */
var SC_T0 = 7 * 60, SC_T1 = 18 * 60, SC_TSTEP = 15;
var SC_DEFAULT_WINDOWS = [[13 * 60, 17 * 60], [8 * 60, 12 * 60], [10 * 60, 14 * 60]];   // any-time jobs: afternoon first, then morning, midday

function scClockMin(s) { const m = String(s || "").match(/T(\d{2}):(\d{2})/); return m ? (+m[1]) * 60 + (+m[2]) : null; }
function scFmtClockMin(min) {
  min = Math.round(min);
  let h = Math.floor(min / 60) % 24, m = min % 60;
  const ap = h >= 12 ? "PM" : "AM";
  h = h % 12; if (h === 0) h = 12;
  return h + ":" + String(m).padStart(2, "0") + " " + ap;
}
function scDayDiff(a, b) { return Math.round((scDate(a) - scDate(b)) / 86400000); }
function scScrubOn() { return scState.t !== null && scState.t !== undefined; }
function scScrubDays() {
  if (scState.mode === "week") { const ws = scWeekStart(scState.day); return Array.from({ length: 7 }, (_, i) => scAddDays(ws, i)); }
  return [scState.day];
}
/* the day + minute of day the scrubber points at */
function scScrubAt() {
  const days = scScrubDays();
  if (!scScrubOn()) return { day: scState.day, min: null, idx: days.indexOf(scState.day) };
  const idx = Math.max(0, Math.min(days.length - 1, Math.floor(scState.t / 1440)));
  return { day: days[idx], min: scState.t - idx * 1440, idx };
}
function scScrubText() {
  if (!scScrubOn()) return "All day";
  const at = scScrubAt();
  const pre = scState.mode === "week" ? scDate(at.day).toLocaleDateString("en-US", { weekday: "short" }) + " " : "";
  return pre + scFmtClockMin(at.min);
}
/* Work window of a job on a day, in minutes. Jobs with no clock time get a morning / midday / afternoon window by order. */
function scJobWindow(j, day, anyIdx) {
  const sch = j.schedule || {};
  const anytime = scTimeText(j) === "Any time";
  const s = scKey(sch.start || day), e = sch.end ? scKey(sch.end) : s;
  if (!anytime && scClockMin(sch.start) !== null) {
    let start = s < day ? SC_T0 : scClockMin(sch.start);
    let end;
    if (sch.end && scClockMin(sch.end) !== null && e >= s) end = e > day ? SC_T1 : scClockMin(sch.end);
    else if (sch.durationHours) end = start + Number(sch.durationHours) * 60;
    else end = start + 120;
    if (!(end > start)) end = start + 60;
    return { start, end, guessed: false };
  }
  const wdw = SC_DEFAULT_WINDOWS[(anyIdx || 0) % 3];
  return { start: wdw[0], end: wdw[1], guessed: true };
}
/* Where a day-job boat is at a minute: "before" (waiting in the front yard), "during" (on its work stand), "after" (back in the front yard) */
function scGroupPhase(g, day, min, anyIdx) {
  let before = true, after = true, win = null;
  g.jobs.forEach(j => {
    const wd = scJobWindow(j, day, anyIdx);
    if (!win) win = wd;
    if (min >= wd.start) before = false;
    if (min < wd.end) after = false;
  });
  g.window = win;
  return before ? "before" : after ? "after" : "during";
}
function scPhaseText(g) {
  if (!scScrubOn() || !g.phase) return "";
  if (g.phase === "during") return "Working now";
  if (g.phase === "before") return "Waiting in front yard";
  return scGroupStatus(g) === "Ready for pickup" || g.jobs.every(scComplete) ? "Ready for pickup" : "Back in front yard";
}

/* Time-aware placement for the scrubbed minute */
function scPlacementsAt(day, min) {
  const groups = [], byKey = {};
  scJobsOnDay(day).forEach(j => {
    const boat = scBoatFor(j);
    const k = boat ? "b:" + boat.id : (j.boat ? "n:" + String(j.boat).toLowerCase() + ":" + (j.customerId || "") : "j:" + j.id);
    if (!byKey[k]) { byKey[k] = { key: k, boat, jobs: [], source: "day" }; groups.push(byKey[k]); }
    byKey[k].jobs.push(j);
  });
  let anyIdx = 0;
  groups.forEach(g => {
    const any = g.jobs.every(j => scTimeText(j) === "Any time");
    g.phase = scGroupPhase(g, day, min, any ? anyIdx : 0);
    if (any) anyIdx++;
  });
  const stands = SC_STANDS.slice();
  const yard = SC_YARD.slice();
  const out = [];
  // boats being worked on right now take the work stands, in time order
  groups.filter(g => g.phase === "during").forEach(g => {
    const spot = stands.length ? stands.shift() : yard.shift();
    if (spot) out.push(Object.assign(g, { spot }));
  });
  // boats at the shop right now that are in progress but not on today's schedule keep a stand if one is free
  const list = typeof boats !== "undefined" ? boats : [];
  const jobList = typeof jobs !== "undefined" ? jobs : [];
  const others = [];
  list.forEach(b => {
    if (!b || byKey["b:" + b.id]) return;
    if (b.status && b.status !== "Active") return;
    if (!/shop|yard/i.test(String(b.location || ""))) return;
    const recs = jobList.filter(j => !j.mergedInto && (j.boatId === b.id) && scStage(j) !== "Estimate" && scStage(j) !== "Archive");
    others.push({ key: "b:" + b.id, boat: b, jobs: recs, source: "yard" });
  });
  const shopNow = min >= SC_T0 && min < SC_T1;
  others.forEach(g => {
    if (shopNow && stands.length && scGroupStatus(g) === "In Progress") out.push(Object.assign(g, { spot: stands.shift() }));
    else if (yard.length) out.push(Object.assign(g, { spot: yard.shift() }));
  });
  // day boats waiting for their time, or done for the day, wait in the front yard (zone C)
  groups.filter(g => g.phase !== "during").forEach(g => {
    if (yard.length) out.push(Object.assign(g, { spot: yard.shift() }));
  });
  return out;
}
function scActiveNow() {
  const w = scWorld;
  if (!w) return 0;
  return w.groups.filter(g => g.source === "day" && (!scScrubOn() || g.phase === "during")).length;
}

/* Sun and sky over the shop day: warm low morning light, bright midday, golden late afternoon */
var SC_SUN_KEYS = [
  { m: 7 * 60, sun: "#FFC48A", si: 2.2, sky: "#FFE0C2", hemi: 1.1, fog: "#F3DCC8", az: -80, el: 14 },
  { m: 9 * 60, sun: "#FFE3C2", si: 2.6, sky: "#F3E8DC", hemi: 1.25, fog: "#E6E6E2", az: -60, el: 32 },
  { m: 12 * 60, sun: "#FFF8EE", si: 2.9, sky: "#FFFFFF", hemi: 1.35, fog: "#DCEAF6", az: -10, el: 68 },
  { m: 15 * 60, sun: "#FFEBCB", si: 2.7, sky: "#FFF1DC", hemi: 1.25, fog: "#E9E4DA", az: 40, el: 42 },
  { m: 17 * 60, sun: "#FFB36B", si: 2.3, sky: "#FFD9B0", hemi: 1.05, fog: "#F2D2B0", az: 70, el: 18 },
  { m: 18 * 60, sun: "#FF9A55", si: 1.9, sky: "#F7C39A", hemi: 0.95, fog: "#EBC0A0", az: 82, el: 9 }
];
function scApplySun() {
  const w = scWorld;
  if (!w || !w.sun) return;
  const THREE = w.THREE;
  let k;
  if (!scScrubOn()) k = { sun: "#FFF8EE", si: 2.9, sky: "#FFFFFF", hemi: 1.35, fog: "#DCEAF6", az: null };
  else {
    const min = scScrubAt().min;
    let i = 0;
    while (i < SC_SUN_KEYS.length - 2 && min > SC_SUN_KEYS[i + 1].m) i++;
    const a = SC_SUN_KEYS[i], b = SC_SUN_KEYS[i + 1];
    const f = Math.max(0, Math.min(1, (min - a.m) / (b.m - a.m)));
    const mix = (x, y) => new THREE.Color(x).lerp(new THREE.Color(y), f);
    k = { sun: mix(a.sun, b.sun), si: a.si + (b.si - a.si) * f, sky: mix(a.sky, b.sky), hemi: a.hemi + (b.hemi - a.hemi) * f, fog: mix(a.fog, b.fog), az: a.az + (b.az - a.az) * f, el: a.el + (b.el - a.el) * f };
  }
  w.sun.color.set(k.sun);
  w.sun.intensity = k.si;
  if (w.hemi) w.hemi.intensity = k.hemi;
  w.renderer.domElement.style.filter = "";
  if (w.scene.background && w.scene.background.isTexture) {
    // tint the sky by multiplying: done with a CSS filter on the canvas background is not possible, so tint fog + a sky color overlay
  }
  if (w.scene.fog) w.scene.fog.color.set(k.fog);
  if (k.az !== null) {
    const az = THREE.MathUtils.degToRad(k.az), el = THREE.MathUtils.degToRad(k.el), R = 110;
    w.sun.position.set(SC_SITE.cx + Math.sin(az) * Math.cos(el) * R, Math.sin(el) * R + 6, SC_SITE.cz + Math.cos(az) * Math.cos(el) * R * 0.6 + 20);
  } else {
    w.sun.position.set(SC_SITE.cx - 46, 80, SC_SITE.cz + 58);
  }
  // warm / golden tint over the picture, very light
  const tint = document.getElementById("scTint");
  if (tint) {
    let css = "transparent";
    if (scScrubOn()) {
      const c = new THREE.Color(k.sky);
      const warm = Math.max(0, Math.min(1, (c.r - c.b) * 2.2));
      css = `rgba(${Math.round(255)}, ${Math.round(170 + 60 * (1 - warm))}, ${Math.round(90 + 120 * (1 - warm))}, ${(warm * 0.22).toFixed(3)})`;
    }
    tint.style.background = css;
  }
  const page = document.getElementById("scPage");
  if (page) page.setAttribute("data-sun", scScrubOn() ? String(Math.round(scScrubAt().min)) : "all");
  scRequestRender();
}

function scScrubMax() { return scScrubDays().length * 1440 - (1440 - SC_T1); }
function scSetScrub(t, opts) {
  const o = opts || {};
  if (t === null || t === undefined) scState.t = null;
  else {
    const days = scScrubDays().length;
    t = Math.round(t / SC_TSTEP) * SC_TSTEP;
    // keep inside shop hours of each day
    let idx = Math.floor(t / 1440), m = t - idx * 1440;
    if (m < SC_T0) m = SC_T0;
    if (m > SC_T1) m = SC_T1;
    idx = Math.max(0, Math.min(days - 1, idx));
    scState.t = idx * 1440 + m;
    if (scState.mode === "week") {
      const d = scScrubDays()[idx];
      if (d !== scState.day) scState.day = d;
    }
  }
  scApplyScrub(!o.keepPlaying);
}
function scUpdateScrubInPlace() {
  // while playing, refresh only the time text, counts and slider so the buttons stay still under the user's finger
  const bar = document.querySelector("[data-testid=sc-scrubber]");
  const on = scScrubOn(), active = scActiveNow();
  const chip = document.querySelector("[data-testid=sc-jobs-chip]");
  const nc = chip ? chip.querySelector(".sc-now-count b") : null;
  if (!bar || (on && !nc) || (!on && nc)) { scRenderUI(); return; }
  if (nc) nc.textContent = String(active);
  bar.classList.toggle("timed", on);
  const tEl = bar.querySelector("[data-testid=sc-scrub-time]");
  if (tEl && tEl.firstChild && tEl.firstChild.nodeType === 3) tEl.firstChild.nodeValue = scScrubText();
  const aEl = bar.querySelector("[data-testid=sc-active-now]");
  if (aEl) aEl.textContent = on ? active + " working" : active + " jobs";
  const rEl = bar.querySelector("[data-testid=sc-time-reset]");
  if (rEl) rEl.classList.toggle("dim", !on);
  if (scState.mode === "week") {
    const d = scScrubAt().day;
    bar.querySelectorAll(".sc-scrub-days span").forEach((sp, i) => sp.classList.toggle("on", scScrubDays()[i] === d && on));
  }
  scSyncSlider();
}
function scApplyScrub(stopPlay, inPlace) {
  if (stopPlay) scPause();
  const w = scWorld;
  if (w) {
    const at = scScrubAt();
    const next = scScrubOn() ? scPlacementsAt(at.day, at.min) : scPlacements(scState.day);
    scMoveBoats(next);
  }
  scApplySun();
  if (inPlace && scState.playing) scUpdateScrubInPlace(); else scRenderUI();
}
function scScrubInput(v) {
  v = Number(v);
  if (v < 0) scSetScrub(null);
  else {
    // slider counts shop minutes only: map back to day minutes
    const perDay = SC_T1 - SC_T0;
    const idx = Math.floor(v / perDay), m = SC_T0 + (v - idx * perDay);
    scSetScrub(idx * 1440 + m);
  }
}
function scScrubSliderValue() {
  if (!scScrubOn()) return -1;
  const at = scScrubAt();
  return at.idx * (SC_T1 - SC_T0) + (at.min - SC_T0);
}
function scResetTime() { scPause(); scState.t = null; scApplyScrub(false); }
function scGoNow() {
  const today = scToday();
  const days = scScrubDays();
  let idx = days.indexOf(today);
  if (idx < 0) { scState.day = today; idx = scScrubDays().indexOf(today); }
  const now = new Date();
  let m = now.getHours() * 60 + now.getMinutes();
  m = Math.max(SC_T0, Math.min(SC_T1, m));
  scSetScrub(idx * 1440 + m);
}
/* keep the slider knob in step while playing (the bar is not rebuilt every tick while dragging) */
function scSyncSlider() {
  const el = document.querySelector("[data-testid=sc-time-slider]");
  if (el && document.activeElement !== el) el.value = String(scScrubSliderValue());
}
function scTogglePlay() { if (scState.playing) scPause(); else scPlay(); }
function scPlay() {
  if (!scScrubOn()) {
    const idx = Math.max(0, scScrubDays().indexOf(scState.day));
    scState.t = idx * 1440 + SC_T0;
  } else {
    const at = scScrubAt();
    if (at.min >= SC_T1 && (scState.mode !== "week" || at.idx === scScrubDays().length - 1)) scState.t = at.idx * 1440 + SC_T0;
  }
  scState.playing = true;
  scPlayClock = { last: performance.now(), acc: 0 };
  scApplyScrub(false);
  scRequestRender();
}
function scPause() {
  if (!scState.playing) return;
  scState.playing = false;
  scRenderUI();
}
var scPlayClock = null;
/* called every frame while playing: 1x = one shop hour every 1.2 s */
function scPlayTick(now) {
  if (!scState.playing || !scPlayClock) return false;
  const dt = Math.min(250, now - scPlayClock.last);
  scPlayClock.last = now;
  scPlayClock.acc += dt * (scState.speed || 1) * (60 / 1200);
  if (scPlayClock.acc >= SC_TSTEP) {
    const steps = Math.floor(scPlayClock.acc / SC_TSTEP);
    scPlayClock.acc -= steps * SC_TSTEP;
    const at = scScrubAt();
    let idx = at.idx, m = at.min + steps * SC_TSTEP;
    const days = scScrubDays().length;
    if (m > SC_T1) {
      if (scState.mode === "week" && idx < days - 1) { idx++; m = SC_T0; }
      else { m = SC_T1; scState.t = idx * 1440 + m; scState.playing = false; scApplyScrub(false); return false; }
    }
    scState.t = idx * 1440 + m;
    let dayChanged = false;
    if (scState.mode === "week") { const d = scScrubDays()[idx]; dayChanged = d !== scState.day; scState.day = d; }
    scApplyScrub(false, !dayChanged);
  }
  return scState.playing;
}
function scCycleSpeed() {
  scState.speed = scState.speed === 4 ? 1 : (scState.speed === 2 ? 4 : 2);
  scRenderUI();
}
function scToggleScrubBar() { scState.scrubOpen = !scState.scrubOpen; if (!scState.scrubOpen) scPause(); scRenderUI(); }

function scScrubHTML() {
  const perDay = SC_T1 - SC_T0;
  const max = scScrubDays().length * perDay;
  const val = scScrubSliderValue();
  const on = scScrubOn();
  const active = scActiveNow();
  if (!scState.scrubOpen) {
    return `<button type="button" class="sc-chip sc-timechip ${on ? "on" : ""}" data-testid="sc-time-chip" onclick="scToggleScrubBar()" aria-label="Show the time bar">Time · ${scEsc(scScrubText())}</button>`;
  }
  const days = scScrubDays();
  const ticks = scState.mode === "week" ? `<div class="sc-scrub-days" aria-hidden="true">${days.map(d => `<span class="${d === scScrubAt().day && on ? "on" : ""}">${scDate(d).toLocaleDateString("en-US", { weekday: "short" }).slice(0, 2)}</span>`).join("")}</div>` : "";
  return `<div class="sc-scrub ${on ? "timed" : ""}" data-testid="sc-scrubber">
    <button type="button" class="sc-sb sc-play" data-testid="sc-play" aria-label="${scState.playing ? "Pause" : "Play"}" onclick="scTogglePlay()">${scState.playing ? "Pause" : "Play"}</button>
    ${scState.playing ? `<button type="button" class="sc-sb sc-speed" data-testid="sc-speed" aria-label="Play speed" onclick="scCycleSpeed()">${scState.speed || 1}x</button>` : ""}
    <div class="sc-scrub-mid">
      <input type="range" class="sc-range" data-testid="sc-time-slider" min="-1" max="${max}" step="1" value="${val}" aria-label="Time" oninput="scScrubInput(this.value)">
    </div>
    <div class="sc-scrub-time" data-testid="sc-scrub-time">${scEsc(scScrubText())}<small data-testid="sc-active-now">${on ? active + " working" : active + " jobs"}</small></div>
    <button type="button" class="sc-sb" data-testid="sc-time-now" onclick="scGoNow()">Now</button>
    <button type="button" class="sc-sb ${on ? "" : "dim"}" data-testid="sc-time-reset" onclick="scResetTime()">All day</button>
    <button type="button" class="sc-sb sc-hide" data-testid="sc-time-hide" aria-label="Hide the time bar" onclick="scToggleScrubBar()">Hide</button>
  </div>`;
}

/* Move boats to a new placement without rebuilding them, sliding from where they are now */
function scMoveBoats(next) {
  const w = scWorld;
  if (!w) return;
  const old = {};
  w.groups.forEach(g => { if (g.obj) old[g.key] = { obj: g.obj, spot: g.spot }; });
  const sameSet = next.length === w.groups.length && next.every(g => old[g.key]);
  if (!sameSet) {
    // boats differ (another day): rebuild, then slide in
    w.groups = next;
    scRebuildBoats();
    return;
  }
  const moves = [];
  next.forEach(g => {
    const o = old[g.key];
    Object.assign(g, {});
    g.obj = o.obj;
    const holder = o.obj;
    if (o.spot.id !== g.spot.id) {
      moves.push({ holder, from: holder.position.clone(), to: new w.THREE.Vector3(g.spot.x, g.spot.y, g.spot.z), fromYaw: holder.rotation.y, toYaw: g.spot.yaw || 0, pad: holder.userData.pad, spot: g.spot });
    }
  });
  w.groups = next;
  w.meshes = next.map(g => g.obj);
  scBuildLabels();
  scApplyPhaseLook();
  if (moves.length) {
    const t0 = performance.now(), dur = 650;
    w.moveAnim = (now) => {
      const k = Math.min(1, (now - t0) / dur);
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      moves.forEach(mv => {
        mv.holder.position.lerpVectors(mv.from, mv.to, e);
        // lift a little while moving so it reads as "being moved"
        mv.holder.position.y = mv.from.y + (mv.to.y - mv.from.y) * e + Math.sin(Math.PI * e) * 0.6;
        let dy = mv.toYaw - mv.fromYaw;
        while (dy > Math.PI) dy -= Math.PI * 2;
        while (dy < -Math.PI) dy += Math.PI * 2;
        mv.holder.rotation.y = mv.fromYaw + dy * e;
        const ring = mv.holder.userData.ring;
        if (ring) { ring.position.x = mv.holder.position.x; ring.position.z = mv.holder.position.z; }
        if (mv.pad) {
          mv.pad.position.x = mv.holder.position.x;
          mv.pad.position.z = mv.holder.position.z;
          mv.pad.rotation.y = mv.holder.rotation.y;
        }
      });
      if (k >= 1) {
        moves.forEach(mv => {
          mv.holder.position.copy(mv.to);
          mv.holder.rotation.y = mv.toYaw;
          if (mv.pad) { mv.pad.position.x = mv.to.x; mv.pad.position.z = mv.to.z; mv.pad.position.y = (mv.spot.kind === "bay" ? 0.13 : 0.05) + 0.005; mv.pad.rotation.set(-Math.PI / 2, mv.toYaw, 0); }
        });
        return false;
      }
      return true;
    };
  }
  scHighlight();
  scRequestRender();
}
function scRebuildBoats() {
  const w = scWorld;
  while (w.boatRoot.children.length) {
    const c = w.boatRoot.children.pop();
    c.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      if (o.material && o.material.transparent && o.material !== w.mats[o.material.name]) o.material.dispose();
    });
  }
  w.meshes = w.groups.map(g => { const m = scMakeBoat(g); g.obj = m; return m; });
  scBuildLabels();
  scApplyPhaseLook();
  const page = document.getElementById("scPage");
  if (page) page.setAttribute("data-boats", String(w.groups.length));
  scHighlight();
  scRequestRender();
}
/* active work: a bright ring under boats being worked on at the scrubbed time */
function scApplyPhaseLook() {
  const w = scWorld;
  if (!w) return;
  w.groups.forEach(g => {
    const holder = g.obj;
    if (!holder) return;
    const active = scScrubOn() && g.source === "day" && g.phase === "during";
    let ring = holder.userData.ring;
    if (active && !ring) {
      const L = holder.userData.length || 6;
      ring = new w.THREE.Mesh(new w.THREE.RingGeometry(L * 0.55 + 0.6, L * 0.55 + 0.95, 40), new w.THREE.MeshBasicMaterial({ color: "#F2B705", transparent: true, opacity: 0.85, depthWrite: false, side: w.THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2;
      ring.renderOrder = 3;
      holder.userData.ring = ring;
      w.boatRoot.add(ring);
    }
    if (ring) {
      ring.visible = active;
      ring.position.set(holder.position.x, 0.07, holder.position.z);
    }
  });
  const page = document.getElementById("scPage");
  if (page) page.setAttribute("data-time", scScrubText());
}

/* ---------- Views: presets, work stands, saved angles, default view, hotspots ---------- */
var SC_VIEW_LIST = [
  { id: "yard", label: "Whole yard" },
  { id: "shop", label: "Shop & stands" },
  { id: "cust", label: "Front yard" },
  { id: "storage", label: "AOM storage" },
  { id: "motors", label: "Motor section" },
  { id: "house", label: "Owners' house" }
];
var SC_EXTRA_VIEWS = {
  house: { label: "Owners' house", c: [42, 162], hx: 11, hz: 12, elev: 42, azim: -40, dElev: 34, dAzim: -40 },
  future: { label: "Future bay", c: [43.6, 118.5], hx: 6, hz: 6, elev: 55, azim: -30, dElev: 45, dAzim: -30 }
};
function scAllViews() { return Object.assign({}, SC_VIEWS, SC_EXTRA_VIEWS); }
function scStandView(i) {
  const s = SC_STANDS[i];
  return { label: "Work stand " + (i + 1), c: [s.x, s.z], hx: 5.5, hz: 6.5, elev: 46, azim: -25, dElev: 38, dAzim: -25 };
}
function scSavedViews() {
  try { const v = JSON.parse(localStorage.getItem("aom_shopchex_views") || "[]"); return Array.isArray(v) ? v : []; } catch (e) { return []; }
}
function scWriteSavedViews(list) { try { localStorage.setItem("aom_shopchex_views", JSON.stringify(list)); } catch (e) {} }
function scDefaultView() {
  let v = null;
  try { v = localStorage.getItem("aom_shopchex_default_view"); } catch (e) {}
  if (!v) return "shop";
  if (v.startsWith("saved:")) return scSavedViews().some(s => "saved:" + s.id === v) ? v : "shop";
  return v;
}
function scSetDefaultView(id) {
  const cur = scDefaultView();
  const next = cur === id ? "shop" : id;   // tapping the default again goes back to Shop & stands
  try { localStorage.setItem("aom_shopchex_default_view", next); } catch (e) {}
  scState.viewNote = next === id ? "Opens here next time" : "Default is Shop & stands again";
  scRenderUI();
}
function scHotspotsOn() {
  if (scState.hotspots === null || scState.hotspots === undefined) {
    let v = null;
    try { v = localStorage.getItem("aom_shopchex_hotspots"); } catch (e) {}
    scState.hotspots = v === null ? true : v === "1";
  }
  return !!scState.hotspots;
}
function scSetHotspots(on) {
  scState.hotspots = !!on;
  try { localStorage.setItem("aom_shopchex_hotspots", on ? "1" : "0"); } catch (e) {}
  scBuildHotspots();
  scRenderUI();
  scRequestRender();
}
function scPoseFor(id) {
  const w = scWorld;
  if (!w) return null;
  if (id && id.startsWith("saved:")) {
    const s = scSavedViews().find(x => "saved:" + x.id === id);
    if (s) return { pos: new w.THREE.Vector3(...s.pos), tgt: new w.THREE.Vector3(...s.tgt) };
    id = "shop";
  }
  if (id && id.startsWith("stand")) { const keep = scAllViews; void keep; return scPoseOf(scStandView(+id.slice(5) - 1)); }
  return scViewPose(id);
}
function scPoseOf(v) {
  const w = scWorld, THREE = w.THREE;
  const aspect = w.camera.aspect || 1;
  const portrait = aspect < 1.15;
  const elev = THREE.MathUtils.degToRad(portrait ? v.elev : v.dElev);
  const az = THREE.MathUtils.degToRad(portrait ? v.azim : v.dAzim);
  const ca = Math.abs(Math.cos(az)), sa = Math.abs(Math.sin(az));
  const hx = v.hx * ca + v.hz * sa, hz = v.hx * sa + v.hz * ca;
  const tv = Math.tan(THREE.MathUtils.degToRad(w.camera.fov) / 2), th = tv * aspect;
  const dist = Math.max(hx / th, hz * Math.sin(elev) / tv + hz * Math.cos(elev) * 0.35) * 1.04;
  const tgt = new THREE.Vector3(v.c[0], 0, v.c[1]);
  const dir = new THREE.Vector3(Math.sin(az) * Math.cos(elev), Math.sin(elev), Math.cos(az) * Math.cos(elev));
  return { pos: tgt.clone().addScaledVector(dir, dist), tgt };
}
/* go to any view id: preset, stand, saved */
function scGoAny(id, silent) {
  const w = scWorld;
  if (id === "storage" && !scStorageOn()) { scState.storage = true; try { localStorage.setItem("aom_shopchex_storage", "1"); } catch (e) {} scApplyStorage(); }
  scState.view = id;
  scState.focusKey = null;
  if (!w) return;
  let pose;
  if (id && id.startsWith("stand")) pose = scPoseOf(scStandView(+id.slice(5) - 1));
  else if (id && id.startsWith("saved:")) pose = scPoseFor(id);
  else if (SC_EXTRA_VIEWS[id]) pose = scPoseOf(SC_EXTRA_VIEWS[id]);
  else pose = scViewPose(id);
  if (!pose) return;
  if (silent) { w.camera.position.copy(pose.pos); w.controls.target.copy(pose.tgt); w.controls.update(); scRequestRender(); return; }
  scFlyTo(pose.pos, pose.tgt, 700);
}
function scPickAny(id) {
  scState.views = false;
  scState.legend = false;
  scRenderUI();
  scGoAny(id);
}
function scToggleViews() {
  scState.views = !scState.views;
  if (scState.views) { scState.legend = false; scState.sheet = null; if (scIsPhone()) scState.selected = null; }
  scState.saveOpen = false;
  scState.viewNote = "";
  scRenderUI();
}
function scOpenSaveView() { scState.saveOpen = true; scRenderUI(); const el = document.getElementById("scSaveName"); if (el) el.focus(); }
function scCancelSaveView() { scState.saveOpen = false; scRenderUI(); }
function scSaveView() {
  const w = scWorld;
  const el = document.getElementById("scSaveName");
  if (!w || !el) return;
  const name = String(el.value || "").trim().slice(0, 24) || "My view " + (scSavedViews().length + 1);
  const list = scSavedViews();
  const r = n => Math.round(n * 100) / 100;
  list.push({ id: Date.now().toString(36), name, pos: w.camera.position.toArray().map(r), tgt: w.controls.target.toArray().map(r) });
  scWriteSavedViews(list);
  scState.saveOpen = false;
  scState.viewNote = "Saved “" + name + "”";
  scBuildHotspots();
  scRenderUI();
}
function scDeleteView(id) {
  scWriteSavedViews(scSavedViews().filter(s => s.id !== id));
  try { if (localStorage.getItem("aom_shopchex_default_view") === "saved:" + id) localStorage.removeItem("aom_shopchex_default_view"); } catch (e) {}
  scRenderUI();
  scBuildHotspots();
}
function scSaveKey(e) { if (e.key === "Enter") { e.preventDefault(); scSaveView(); } if (e.key === "Escape") { e.stopPropagation(); scCancelSaveView(); } }

function scViewsHTML() {
  const def = scDefaultView();
  const star = id => `<button type="button" class="sc-star ${def === id ? "on" : ""}" data-testid="sc-default-view" data-view="${scEsc(id)}" aria-pressed="${def === id}" title="${def === id ? "Default view" : "Set as default"}" aria-label="${def === id ? "Default view" : "Set as default"}" onclick="scSetDefaultView('${scEsc(id)}')">${def === id ? "Default" : "Set default"}</button>`;
  const saved = scSavedViews();
  return `<div class="sc-views-drawer" data-testid="sc-views-drawer">
    <div class="sc-vd-head"><b>Views</b>${scState.viewNote ? `<span class="sc-vd-note" data-testid="sc-view-note">${scEsc(scState.viewNote)}</span>` : ""}<button type="button" class="sc-x" aria-label="Close" data-testid="sc-views-close" onclick="scToggleViews()">✕</button></div>
    <div class="sc-vd-list">
      ${SC_VIEW_LIST.map(v => `<div class="sc-vd-row"><button type="button" class="sc-vd-go ${scState.view === v.id ? "on" : ""}" data-testid="sc-view-${v.id}" onclick="scPickAny('${v.id}')">${v.label}</button>${star(v.id)}</div>`).join("")}
      <div class="sc-vd-sub">Work stands</div>
      <div class="sc-vd-chips">
        ${SC_STANDS.map((s, i) => `<button type="button" class="sc-chip-sm ${scState.view === "stand" + (i + 1) ? "on" : ""}" data-testid="sc-view-stand${i + 1}" onclick="scPickAny('stand${i + 1}')" aria-label="Work stand ${i + 1}">${i + 1}</button>`).join("")}
        <button type="button" class="sc-chip-sm sc-chip-future ${scState.view === "future" ? "on" : ""}" data-testid="sc-view-future" onclick="scPickAny('future')">Future bay</button>
      </div>
      <div class="sc-vd-sub">My saved views</div>
      ${saved.length ? saved.map(s => `<div class="sc-vd-row" data-testid="sc-saved-view" data-id="${scEsc(s.id)}"><button type="button" class="sc-vd-go ${scState.view === "saved:" + s.id ? "on" : ""}" onclick="scPickAny('saved:${scEsc(s.id)}')">${scEsc(s.name)}</button>${star("saved:" + s.id)}<button type="button" class="sc-del" data-testid="sc-delete-view" aria-label="Delete ${scEsc(s.name)}" onclick="scDeleteView('${scEsc(s.id)}')">Delete</button></div>`).join("") : `<p class="sc-vd-empty">None yet. Move the camera, then save it.</p>`}
      ${scState.saveOpen ? `<div class="sc-save-row" data-testid="sc-save-form"><input id="scSaveName" data-testid="sc-save-name" maxlength="24" placeholder="Name this view" onkeydown="scSaveKey(event)"><button type="button" class="sc-sb sc-primary-sm" data-testid="sc-save-confirm" onclick="scSaveView()">Save</button><button type="button" class="sc-sb" onclick="scCancelSaveView()">Cancel</button></div>`
        : `<button type="button" class="sc-save-btn" data-testid="sc-save-view" onclick="scOpenSaveView()">+ Save this view</button>`}
      <label class="sc-switch" data-testid="sc-hotspots-toggle"><input type="checkbox" ${scHotspotsOn() ? "checked" : ""} onchange="scSetHotspots(this.checked)"><span>Hotspots</span></label>
    </div>
  </div>`;
}

/* Hotspots: small pins at key spots; tap one to fly there */
function scHotspotList() {
  const list = [
    { id: "shop", label: "Shop & stands", x: 47, y: 4.5, z: 138 },
    { id: "cust", label: "Front yard", x: 18.5, y: 2.5, z: 84 },
    { id: "storage", label: "AOM storage", x: 30, y: 3, z: 60 },
    { id: "motors", label: "Motor section", x: 90, y: 4, z: 126 },
    { id: "house", label: "Owners' house", x: 42, y: 7, z: 162 }
  ];
  scSavedViews().forEach(s => list.push({ id: "saved:" + s.id, label: s.name, x: s.tgt[0], y: s.tgt[1] + 2.2, z: s.tgt[2], saved: true }));
  return list;
}
function scBuildHotspots() {
  const host = document.getElementById("scHotspots");
  const w = scWorld;
  if (!host || !w) return;
  const list = scHotspotsOn() ? scHotspotList() : [];
  host.innerHTML = list.map(h => `<button type="button" class="sc-hot ${h.saved ? "saved" : ""}" data-testid="sc-hotspot" data-view="${scEsc(h.id)}" onclick="scPickAny('${scEsc(h.id)}')"><i></i><span>${scEsc(h.label)}</span></button>`).join("");
  w.hotspots = list;
  w.hotEls = Array.from(host.querySelectorAll(".sc-hot"));
  scRequestRender();
}
function scUpdateHotspots() {
  const w = scWorld;
  if (!w || !w.hotEls) return;
  const v = new w.THREE.Vector3();
  const width = w.size ? w.size[0] : 1, height = w.size ? w.size[1] : 1;
  const top = scLabelTopLimit() + 4;
  const placed = [];
  w.hotspots.forEach((h, i) => {
    const el = w.hotEls[i];
    if (!el) return;
    v.set(h.x, h.y, h.z).project(w.camera);
    const x = (v.x + 1) / 2 * width, y = (1 - v.y) / 2 * height;
    if (v.z > 1 || x < 8 || x > width - 8 || y < top || y > height - 96) { el.style.display = "none"; return; }
    // hide a pin when the camera is already close to its spot
    const lw = 22, lh = 22;
    if (placed.some(p => Math.abs(p.x - x) < lw + 4 && Math.abs(p.y - y) < lh + 4)) { el.style.display = "none"; return; }
    placed.push({ x, y });
    el.style.display = "";
    el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -50%)`;
  });
}
