/* =====================================================================
   AOM CRM — Customer, Boat, and Motor profiles
   Customers, boats, and motors are independent profiles. Records
   (estimate → quote → sales order → invoice → archive) point at them
   by ID. Every attach, detach, transfer, and status change is dated and
   kept. Nothing is deleted.
   ===================================================================== */

const PROFILE_VERSION = 2;
const MOTOR_TYPES = ["Outboard", "IO", "Inboard"];
const PROP_ROTATIONS = ["RH", "LH"];
const ENGINE_SETUPS = ["Single", "Twin", "Triple", "Quad", "Penta"];
const MOTOR_POSITIONS = ["Single", "Port", "Starboard", "Center", "Port outer", "Port inner", "Starboard inner", "Starboard outer", "Kicker", "Trolling motor"];
const AUX_POSITIONS = ["Kicker", "Trolling motor"];
function isAux(m) { return AUX_POSITIONS.includes(m && m.position); }
function mainMotorsOn(boatId) { return motorsOnBoat(boatId).filter(m => !isAux(m)); }
function setupLabel(boatId) { const all = motorsOnBoat(boatId); const main = all.filter(m => !isAux(m)); const aux = all.filter(isAux); return [main.length ? setupForCount(main.length) : "", ...aux.map(m => m.position.toLowerCase())].filter(Boolean).join(" + ") || "No motor"; }
const TRAILER_STATUSES = ["On trailer", "In water", "On lift", "On stands", "No trailer"];
const TRANSFER_REASONS = ["Sold", "Gift", "Estate", "Fixed a mistake", "Other"];

let custListTab = "customers";   // customers | boats | motors
let custListFilter = "All";
let custListSearch = "";
const profTabs = {};             // customer id -> tab
let profEditContact = false;
let estPick = { custId: "", boatId: "", newBoat: false, newMotor: false, extraMotorIds: [] };

/* ---------- small helpers ---------- */
function pNorm(s) { return String(s || "").toUpperCase().replace(/[\s\-_.\/]/g, ""); }
function isTempSN(sn) { return /^AOM-TEMP-\d+$/i.test(String(sn || "").trim()) || /^TEMP-SN-\d+$/i.test(String(sn || "").trim()); }
function isTempHull(h) { return /^AOM-HULL-\d+$/i.test(String(h || "").trim()); }
function pToday() { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
function pDate(d) { return d ? fmtDate(d) : "—"; }
function custById(id) { return customers.find(c => c.id === id) || null; }
function boatById(id) { return boats.find(b => b.id === id) || null; }
function motorById(id) { return motors.find(m => m.id === id) || null; }
function custNameOf(id) { const c = custById(id); return c ? c.name : ""; }
function boatTitle(b) { if (!b) return ""; return b.name || [b.year, b.brand, b.model].filter(Boolean).join(" ") || "Boat"; }
function boatSpec(b) { return [b.year, b.brand, b.model].filter(Boolean).join(" "); }
function motorTitle(m) { if (!m) return ""; return [m.brand, m.model].filter(Boolean).join(" ") || "Motor"; }
function motorSpec(m) { return [m.year, m.brand, m.model, m.hp ? m.hp + " hp" : ""].filter(Boolean).join(" "); }
function isActive(x) { return !x.status || x.status === "Active"; }
function lastHours(m) {
  const list = (m && m.hours) || [];
  if (!list.length) return null;
  return list.slice().sort((a, b) => String(a.date).localeCompare(String(b.date)))[list.length - 1];
}
function fmtHours(n) { return n == null || n === "" ? "—" : Number(n).toLocaleString("en-US") + " hrs"; }
function plog(obj, event, detail) {
  if (!obj.log) obj.log = [];
  obj.log.push({ at: nowISO(), event, detail: detail || "", by: "Shop" });
}
function pickFields(o, keys) { const r = {}; keys.forEach(k => { if (o[k] != null && o[k] !== "") r[k] = o[k]; }); return r; }
function nextTempNumber(prefix) {
  const re = new RegExp("^" + prefix + "-(\\d+)$", "i");
  const pool = [];
  motors.forEach(m => pool.push(m.sn));
  boats.forEach(b => pool.push(b.hullNumber));
  jobs.forEach(j => { pool.push(j.sn); const s = j.unitSnapshot; if (s) { if (s.boat) pool.push(s.boat.hullNumber); (s.motors || []).forEach(x => pool.push(x.sn)); } });
  const nums = pool.map(v => { const m = String(v || "").trim().match(re); return m ? parseInt(m[1], 10) : 0; });
  return prefix + "-" + (Math.max(10000, ...nums) + 1);
}
function motorsOnBoat(boatId, includeInactive) {
  return motors.filter(m => m.currentBoatId === boatId && (includeInactive || isActive(m)))
    .sort((a, b) => MOTOR_POSITIONS.indexOf(a.position || "Single") - MOTOR_POSITIONS.indexOf(b.position || "Single"));
}
function setupForCount(n) { return ENGINE_SETUPS[Math.max(0, Math.min(ENGINE_SETUPS.length - 1, n - 1))]; }
function recordsForBoat(b) { return jobs.filter(j => j.boatId === b.id); }
function recordsForMotor(m) { return jobs.filter(j => (j.motorIds || []).includes(m.id) || j.motorId === m.id); }
function recordsForCustomer(c) { return jobs.filter(j => j.customerId === c.id); }
function stageOrder(j) { return ["Estimate", "Quote", "Sales Order", "Invoice", "Archive"].indexOf(docStage(j)); }
function ckey(kind) { return kind === "address" ? "addresses" : kind + "s"; }
function contactList(c, kind) {
  const key = ckey(kind);
  const single = kind === "phone" ? c.phone : kind === "email" ? c.email : c.address;
  if (!Array.isArray(c[key])) c[key] = single ? [{ label: kind === "address" ? "Home" : "Main", value: single, primary: true }] : [];
  return c[key];
}
function syncPrimaryContacts(c) {
  ["phone", "email", "address"].forEach(k => {
    const list = contactList(c, k).filter(x => String(x.value || "").trim());
    c[ckey(k)] = list;
    if (list.length && !list.some(x => x.primary)) list[0].primary = true;
    const p = list.find(x => x.primary);
    c[k] = p ? p.value : "";
  });
}
function custSearchBlob(c) {
  const bs = boats.filter(b => b.currentCustomerId === c.id || (b.owners || []).some(o => o.customerId === c.id));
  const ms = motors.filter(m => m.currentCustomerId === c.id || (m.owners || []).some(o => o.customerId === c.id));
  return [c.customerNumber, c.name, ...["phone", "email", "address"].flatMap(k => contactList(c, k).map(x => x.value)),
    ...bs.map(b => [b.name, b.brand, b.model, b.hullNumber].join(" ")),
    ...ms.map(m => [m.brand, m.model, m.sn].join(" "))].join(" ").toLowerCase();
}

/* ---------- ownership, installs, status ---------- */
function closeOpen(list, date, reason) {
  (list || []).forEach(e => { if (!e.to) { e.to = date; if (reason) e.endReason = reason; } });
}
function setMotorOwner(m, custId, reason, date, note) {
  date = date || pToday();
  const prev = m.currentCustomerId || "";
  if (prev === (custId || "")) return;
  m.owners = m.owners || [];
  closeOpen(m.owners, date, reason);
  if (custId) m.owners.push({ customerId: custId, from: date, to: "", reason: reason || "", note: note || "" });
  m.currentCustomerId = custId || null;
  m.history = [...new Set([...(m.history || []), ...(custId ? [custId] : [])])];
  plog(m, custId ? (prev ? "Owner changed" : "Attached to customer") : "Detached from customer",
    (prev ? "From " + custNameOf(prev) : "") + (custId ? (prev ? " to " : "To ") + custNameOf(custId) : "") + (reason ? " · " + reason : "") + (note ? " · " + note : ""));
}
function setBoatOwner(b, custId, reason, date, note) {
  date = date || pToday();
  const prev = b.currentCustomerId || "";
  if (prev === (custId || "")) return;
  b.owners = b.owners || [];
  closeOpen(b.owners, date, reason);
  if (custId) b.owners.push({ customerId: custId, from: date, to: "", reason: reason || "", note: note || "" });
  b.currentCustomerId = custId || null;
  b.history = [...new Set([...(b.history || []), ...(custId ? [custId] : [])])];
  plog(b, custId ? (prev ? "Owner changed" : "Attached to customer") : "Detached from customer",
    (prev ? "From " + custNameOf(prev) : "") + (custId ? (prev ? " to " : "To ") + custNameOf(custId) : "") + (reason ? " · " + reason : "") + (note ? " · " + note : ""));
  if (prev) { const pc = custById(prev); if (pc) plog(pc, custId ? "Boat transferred away" : "Boat detached", boatTitle(b) + (custId ? " to " + custNameOf(custId) : "") + (reason ? " · " + reason : "")); }
  if (custId) { const nc = custById(custId); if (nc) plog(nc, prev ? "Boat transferred in" : "Boat attached", boatTitle(b) + (prev ? " from " + custNameOf(prev) : "")); }
  motorsOnBoat(b.id, true).forEach(m => setMotorOwner(m, custId, (reason || "Owner change") + " (went with the boat)", date));
}
function refreshBoatSetup(boatId) {
  if (!boatId) return;
  const b = boatById(boatId);
  const list = mainMotorsOn(boatId);
  if (!list.length) return;
  const setup = setupForCount(list.length);
  list.forEach(m => {
    if (m.setup !== setup) { plog(m, "Engine setup updated", (m.setup || "—") + " → " + setup + " (" + list.length + " motor" + (list.length === 1 ? "" : "s") + " on " + boatTitle(b) + ")"); m.setup = setup; }
    if (list.length === 1 && m.position !== "Single") m.position = "Single";
  });
}
function installMotor(m, boatId, position, reason, date) {
  date = date || pToday();
  const prevBoat = m.currentBoatId || "";
  m.installs = m.installs || [];
  closeOpen(m.installs, date, reason);
  if (prevBoat) { const pb = boatById(prevBoat); if (pb) plog(pb, "Motor removed", motorSpec(m) + (m.position ? " (" + m.position + ")" : "") + (reason ? " · " + reason : "")); }
  m.currentBoatId = boatId || null;
  m.position = boatId ? (position || "Single") : "";
  if (boatId) {
    m.installs.push({ boatId, position: m.position, from: date, to: "", reason: reason || "" });
    const b = boatById(boatId);
    plog(m, prevBoat ? "Moved to another boat" : "Put on a boat", boatTitle(b) + " · " + m.position + (reason ? " · " + reason : ""));
    if (b) {
      plog(b, "Motor added", motorSpec(m) + " · " + m.position + (reason ? " · " + reason : ""));
      if ((b.currentCustomerId || null) !== (m.currentCustomerId || null)) setMotorOwner(m, b.currentCustomerId, "Went with the boat", date);
    }
  } else {
    plog(m, "Removed from boat", (prevBoat ? boatTitle(boatById(prevBoat)) : "") + (reason ? " · " + reason : "") + ". Now a loose motor.");
  }
  refreshBoatSetup(prevBoat);
  refreshBoatSetup(boatId);
}
function positionTaken(boatId, position, exceptId) {
  if (!boatId || !position || position === "Single") return null;
  return motorsOnBoat(boatId).find(x => x.id !== exceptId && x.position === position) || null;
}
function suggestPosition(boatId) {
  const on = mainMotorsOn(boatId);
  if (!on.length) return "Single";
  const used = on.map(m => m.position);
  return ["Port", "Starboard", "Center", "Port outer", "Port inner", "Starboard inner", "Starboard outer"].find(p => !used.includes(p)) || "Center";
}

/* ---------- snapshot on records ---------- */
const BOAT_SNAP_KEYS = ["name", "year", "brand", "model", "size", "hullNumber", "keysCode", "location", "trailerStatus"];
const MOTOR_SNAP_KEYS = ["year", "brand", "model", "hp", "type", "prop", "setup", "sn", "family"];
function recordMotorIds(j) {
  if (Array.isArray(j.motorIds) && j.motorIds.length) return j.motorIds;
  return j.motorId ? [j.motorId] : [];
}
function takeUnitSnapshot(j) {
  const b = boatById(j.boatId);
  const ms = recordMotorIds(j).map(motorById).filter(Boolean);
  if (!b && !ms.length) return null;
  return {
    takenAt: nowISO(),
    boat: b ? Object.assign({ id: b.id, hullTemp: isTempHull(b.hullNumber) }, pickFields(b, BOAT_SNAP_KEYS)) : null,
    motors: ms.map(m => {
      const intake = (j.intakeHours || []).find(h => h.motorId === m.id);
      const lh = lastHours(m);
      return Object.assign({ id: m.id, position: m.position || "Single", snTemp: isTempSN(m.sn), hours: intake ? intake.hours : (lh ? lh.hours : "") }, pickFields(m, MOTOR_SNAP_KEYS));
    })
  };
}
function recordUnitText(j) {
  const b = boatById(j.boatId);
  const ms = recordMotorIds(j).map(motorById).filter(Boolean);
  if (b) j.boat = boatTitle(b);
  if (ms.length === 1) { j.motor = motorTitle(ms[0]); j.sn = ms[0].sn || ""; j.family = ms[0].family || ""; j.year = j.year || ""; }
  else if (ms.length > 1) {
    const main = ms.filter(m => !isAux(m)), aux = ms.filter(isAux);
    const same = main.length > 1 && main.every(m => motorTitle(m) === motorTitle(main[0]));
    const mainTxt = same ? setupForCount(main.length) + " " + motorTitle(main[0]) : main.map(m => (main.length > 1 && m.position ? m.position + ": " : "") + motorTitle(m)).join(" · ");
    j.motor = [mainTxt, ...aux.map(m => m.position.toLowerCase() + " " + motorTitle(m))].filter(Boolean).join(" + ");
    j.sn = main.length === 1 ? (main[0].sn || "") : "";
  }
  if (ms.length) j.motorId = ms[0].id;
}
/* What a record should show: the snapshot once it is a sales order or later, else the live profile. */
function recordUnit(j) {
  const snap = stageOrder(j) >= 2 && j.unitSnapshot ? j.unitSnapshot : null;
  if (snap) return { snap: true, takenAt: snap.takenAt, boat: snap.boat, motors: snap.motors || [] };
  const b = boatById(j.boatId);
  const ms = recordMotorIds(j).map(motorById).filter(Boolean).map(m => {
    const intake = (j.intakeHours || []).find(h => h.motorId === m.id);
    const lh = lastHours(m);
    return Object.assign({}, m, { snTemp: isTempSN(m.sn), hours: intake ? intake.hours : (lh ? lh.hours : "") });
  });
  return { snap: false, boat: b ? Object.assign({}, b, { hullTemp: isTempHull(b.hullNumber) }) : null, motors: ms };
}

/* ---------- migration + sample data ---------- */
const OLD_SEED_BOAT_IDS = ["b-scout", "b-searay", "b-path", "b-whaler", "b-seahunt", "b-contender"];
function profileSeedLooksLegacy() {
  if (!boats.length && !motors.length) return true;
  const SEED_V1 = ["b-scout", "b-skiff", "b-searay", "b-path", "b-whaler", "b-seahunt", "b-contender"];
  if (localStorage.getItem("aom_profiles_v") === "1" && boats.every(b => SEED_V1.includes(b.id)) && !motors.find(m => m.id === "m-kicker")) return true;
  return boats.every(b => OLD_SEED_BOAT_IDS.includes(b.id)) && !boats.some(b => b.owners) && !boats.find(b => b.id === "b-skiff");
}
function applyProfileSeed() {
  const own = (cid, from, to, reason, endReason) => ({ customerId: cid, from, to: to || "", reason: reason || "", endReason: endReason || "" });
  const inst = (bid, pos, from, to, reason, endReason) => ({ boatId: bid, position: pos, from, to: to || "", reason: reason || "", endReason: endReason || "" });
  const hrs = (date, hours, source, recordId, by, note) => ({ date, hours, source, recordId: recordId || "", by: by || "AOM Shop", note: note || "" });
  boats = [
    { id: "b-scout", name: "Scout 185", year: "2018", brand: "Scout", model: "185 Dorado", size: "18.5 ft", keysCode: "Blue float key", location: "Shop yard", trailerStatus: "On trailer", hullNumber: "SCX18544D818", notes: "Dual console, good shape.", currentCustomerId: "c-rivera", status: "Active", owners: [own("c-rivera", "2018-05-12", "", "Bought new")] },
    { id: "b-skiff", name: "Carolina Skiff 19", year: "2014", brand: "Carolina Skiff", model: "198 DLV", size: "19 ft", keysCode: "", location: "", trailerStatus: "On trailer", hullNumber: "EKH19873J314", notes: "Alex's old boat.", currentCustomerId: null, status: "Sold", statusDate: "2026-06-15", statusNote: "Sold privately. The buyer is not an AOM customer.", owners: [own("c-rivera", "2014-04-01", "2026-06-15", "Bought new", "Sold")] },
    { id: "b-searay", name: "Searay", year: "2008", brand: "Sea Ray", model: "240 Sundancer", size: "24 ft", keysCode: "", location: "Customer slip", trailerStatus: "In water", hullNumber: "SERV2401H708", notes: "Needs bottom paint.", currentCustomerId: "c-hale", status: "Active", owners: [own("c-hale", "2011-07-01", "", "Bought used")] },
    { id: "b-path", name: "Pathfinder 2300", year: "2021", brand: "Pathfinder", model: "2300 HPS", size: "23 ft", keysCode: "Lockbox 4", location: "Marina", trailerStatus: "On trailer", hullNumber: "MVIP2300C121", notes: "New electronics.", currentCustomerId: "c-carter", status: "Active", owners: [own("c-carter", "2021-03-20", "", "Bought new")] },
    { id: "b-whaler", name: "Boston Whaler 170", year: "2015", brand: "Boston Whaler", model: "170 Montauk", size: "17 ft", keysCode: "", location: "Shop", trailerStatus: "On trailer", hullNumber: "BWCE5561F515", notes: "Center console.", currentCustomerId: "c-brooks", status: "Active", owners: [own("c-brooks", "2019-08-10", "", "Bought used")] },
    { id: "b-seahunt", name: "Sea Hunt 21", year: "2019", brand: "Sea Hunt", model: "BX 22 BR", size: "21 ft", keysCode: "", location: "Customer home", trailerStatus: "On trailer", hullNumber: "AOM-HULL-10001", notes: "No hull plate found at drop-off. Check the transom and registration.", currentCustomerId: "c-ellis", status: "Active", owners: [own("c-ellis", "2022-05-01", "", "Bought used")] },
    { id: "b-contender", name: "Contender 25", year: "2016", brand: "Contender", model: "25 Bay", size: "25 ft", keysCode: "Key 2", location: "Yard", trailerStatus: "On trailer", hullNumber: "JAC25778K516", notes: "Repowered to twin Yamahas in May 2025.", currentCustomerId: "c-quinn", status: "Active", owners: [own("c-hale", "2019-03-01", "2025-04-15", "Bought used", "Sold"), own("c-quinn", "2025-04-15", "", "Sold")] }
  ];
  motors = [
    { id: "m-f115", year: "2018", brand: "Yamaha", model: "F115", hp: 115, type: "Outboard", prop: "RH", setup: "Single", position: "Single", sn: "6EK-104821", family: "JYMXM01.7AF1", notes: "Runs clean.", currentCustomerId: "c-rivera", currentBoatId: "b-scout", status: "Active", owners: [own("c-rivera", "2018-05-12", "", "Bought new")], installs: [inst("b-scout", "Single", "2018-05-12", "", "Factory install")], hours: [hrs("2025-10-20", 212, "Intake"), hrs("2026-10-12", 288, "Intake", "j-rivera")] },
    { id: "m-f70", year: "2014", brand: "Yamaha", model: "F70", hp: 70, type: "Outboard", prop: "RH", setup: "Single", position: "Single", sn: "6CJ-1012345", family: "", notes: "", currentCustomerId: null, currentBoatId: "b-skiff", status: "Sold", statusDate: "2026-06-15", statusNote: "Went with the Carolina Skiff.", owners: [own("c-rivera", "2014-04-01", "2026-06-15", "Bought new", "Sold")], installs: [inst("b-skiff", "Single", "2014-04-01", "", "Factory install")], hours: [hrs("2025-05-03", 640, "Intake", "j-skiff")] },
    { id: "m-merc43", year: "2008", brand: "MerCruiser", model: "4.3L", hp: 190, type: "IO", prop: "RH", setup: "Single", position: "Single", sn: "1A330575", family: "8M9XM04.32VC", notes: "Alpha drive.", currentCustomerId: "c-hale", currentBoatId: "b-searay", status: "Active", owners: [own("c-hale", "2011-07-01", "", "Bought used")], installs: [inst("b-searay", "Single", "2011-07-01", "", "On file")], hours: [hrs("2026-10-22", 1156, "Intake", "j-hale")] },
    { id: "m-yam300", year: "2021", brand: "Yamaha", model: "F300", hp: 300, type: "Outboard", prop: "RH", setup: "Single", position: "Single", sn: "6CE-220145", family: "", notes: "V6.", currentCustomerId: "c-carter", currentBoatId: "b-path", status: "Active", owners: [own("c-carter", "2021-03-20", "", "Bought new")], installs: [inst("b-path", "Single", "2021-03-20", "", "Factory install")], hours: [hrs("2026-09-02", 402, "Intake", "j-prior")] },
    { id: "m-merc115", year: "2015", brand: "Mercury", model: "115 FourStroke", hp: 115, type: "Outboard", prop: "LH", setup: "Single", position: "Single", sn: "AOM-TEMP-10001", family: "", notes: "Serial plate is unreadable. Look for the serial on the block.", currentCustomerId: "c-brooks", currentBoatId: "b-whaler", status: "Active", owners: [own("c-brooks", "2019-08-10", "", "Bought used")], installs: [inst("b-whaler", "Single", "2019-08-10", "", "On file")], hours: [] },
    { id: "m-suz150", year: "2019", brand: "Suzuki", model: "DF150", hp: 150, type: "Outboard", prop: "RH", setup: "Single", position: "Single", sn: "15003F-334455", family: "", notes: "Four stroke.", currentCustomerId: "c-ellis", currentBoatId: "b-seahunt", status: "Active", owners: [own("c-ellis", "2022-05-01", "", "Bought used")], installs: [inst("b-seahunt", "Single", "2022-05-01", "", "On file")], hours: [hrs("2026-11-01", 530, "Intake", "j-ellis")] },
    { id: "m-yam300b", year: "2016", brand: "Yamaha", model: "F300", hp: 300, type: "Outboard", prop: "RH", setup: "Twin", position: "Port", sn: "6CE-118833", family: "", notes: "", currentCustomerId: "c-quinn", currentBoatId: "b-contender", status: "Active", owners: [own("c-quinn", "2025-05-02", "", "Bought for repower")], installs: [inst("b-contender", "Port", "2025-05-02", "", "Repower")], hours: [hrs("2025-05-02", 1180, "Repower", "", "Jeremy"), hrs("2025-10-14", 1251, "Hour meter check", "", "Bill", "Fall haul-out"), hrs("2026-11-03", 1312, "Intake", "j-quinn"), hrs("2026-11-24", 1321, "Customer told us", "", "Michael", "Riley called after a weekend run")] },
    { id: "m-yam300c", year: "2016", brand: "Yamaha", model: "F300", hp: 300, type: "Outboard", prop: "LH", setup: "Twin", position: "Starboard", sn: "6CE-118834", family: "", notes: "Counter-rotating.", currentCustomerId: "c-quinn", currentBoatId: "b-contender", status: "Active", owners: [own("c-quinn", "2025-05-02", "", "Bought for repower")], installs: [inst("b-contender", "Starboard", "2025-05-02", "", "Repower")], hours: [hrs("2025-05-02", 1176, "Repower", "", "Jeremy"), hrs("2025-10-14", 1247, "Hour meter check", "", "Bill", "Fall haul-out"), hrs("2026-11-03", 1309, "Intake", "j-quinn"), hrs("2026-11-24", 1318, "Customer told us", "", "Michael", "Riley called after a weekend run")] },
    { id: "m-kicker", year: "2020", brand: "Yamaha", model: "T9.9", hp: 9.9, type: "Outboard", prop: "RH", setup: "Single", position: "Kicker", sn: "6AU-1045123", family: "", notes: "High-thrust kicker for trolling.", currentCustomerId: "c-quinn", currentBoatId: "b-contender", status: "Active", owners: [own("c-quinn", "2025-06-01", "", "Bought new")], installs: [inst("b-contender", "Kicker", "2025-06-01", "", "Added")], hours: [hrs("2026-11-03", 88, "Intake", "", "AOM Shop")] },
    { id: "m-spare", year: "2012", brand: "Honda", model: "BF90", hp: 90, type: "Outboard", prop: "RH", setup: "Single", position: "", sn: "BBBJ-1099880", family: "", notes: "Spare. Came off the Contender at the repower.", currentCustomerId: "c-quinn", currentBoatId: null, status: "Active", owners: [own("c-hale", "2019-03-01", "2025-04-15", "Bought used", "Sold"), own("c-quinn", "2025-04-15", "", "Sold (went with the boat)")], installs: [inst("b-contender", "Single", "2019-03-01", "2025-05-02", "On file", "Repowered to twin Yamahas")], hours: [hrs("2024-06-10", 1890, "Intake")] }
  ];
  boats.forEach(b => { b.history = (b.owners || []).map(o => o.customerId); b.log = [{ at: "2026-11-29T12:00:00Z", event: "Profile on file", detail: "Sample data.", by: "Shop" }]; });
  motors.forEach(m => { m.history = (m.owners || []).map(o => o.customerId); m.log = [{ at: "2026-11-29T12:00:00Z", event: "Profile on file", detail: "Sample data.", by: "Shop" }]; });
  boats.find(b => b.id === "b-contender").log.push({ at: "2025-04-15T12:00:00Z", event: "Owner changed", detail: "From Jordan Hale to Riley Quinn · Sold", by: "Shop" }, { at: "2025-05-02T12:00:00Z", event: "Motors replaced", detail: "Honda BF90 removed (kept as a spare). Twin Yamaha F300s added, port and starboard.", by: "Shop" });
  boats.find(b => b.id === "b-skiff").log.push({ at: "2026-06-15T12:00:00Z", event: "Marked as sold", detail: "Sold privately. The buyer is not an AOM customer.", by: "Shop" });

  const links = { "j-rivera": ["b-scout", ["m-f115"]], "j-hale": ["b-searay", ["m-merc43"]], "j-carter": ["b-path", ["m-yam300"]], "j-brooks": ["b-whaler", ["m-merc115"]], "j-ellis": ["b-seahunt", ["m-suz150"]], "j-quinn": ["b-contender", ["m-yam300b", "m-yam300c"]], "j-prior": ["b-path", ["m-yam300"]], "j-parts": ["b-searay", ["m-merc43"]] };
  Object.keys(links).forEach(id => {
    const j = jobs.find(x => x.id === id); if (!j) return;
    j.boatId = links[id][0]; j.motorIds = links[id][1].slice(); j.motorId = j.motorIds[0];
    j.intakeHours = [];
    j.motorIds.forEach(mid => { const m = motorById(mid); const h = m && (m.hours || []).find(x => x.recordId === id); if (h) j.intakeHours.push({ motorId: mid, hours: h.hours }); });
    recordUnitText(j);
    delete j.unitSnapshot;
  });
  if (!jobs.find(j => j.id === "j-skiff")) {
    jobs.push({
      id: "j-skiff", punchId: "tacoheron0503", jobNumber: "J-10009",
      customerId: "c-rivera", customerName: "Alex Rivera", customerNumber: "C-10001",
      boatId: "b-skiff", motorIds: ["m-f70"], motorId: "m-f70", intakeHours: [{ motorId: "m-f70", hours: 640 }],
      boat: "Carolina Skiff 19", motor: "Yamaha F70", year: "", sn: "6CJ-1012345", family: "",
      received: "2025-05-03", stage: "Archive", status: "Archive", workGroups: ["Service"],
      labor: [{ hours: 2, desc: "Spring service", rate: 125, source: "desk" }], services: [], parts: [], assignedTo: "Jeremy",
      schedule: { start: "2025-05-05T09:00", end: "2025-05-05T11:00", note: "" },
      approvals: [{ who: "Alex Rivera", when: "2025-05-03T14:00:00Z", how: "Phone", note: "Approved." }],
      payments: [{ id: "pay-skiff-1", date: "2025-05-06", amount: 250, method: "Card", note: "Paid in full at pickup.", kind: "payment" }],
      timesheets: [{ id: "ts-skiff-1", date: "2025-05-05", tech: "Jeremy", hours: 2, notes: "Spring service done.", needParts: false, extraLabor: false, jobComplete: true, source: "mock" }],
      mergedFrom: [], jobComplete: true, invoicedAt: "2025-05-05T16:00:00Z", invoiceNumber: "INV-10009", archivedAt: "2025-05-06T12:00:00Z",
      created: "2025-05-03T12:00:00Z",
      history: [
        { at: "2025-05-03T12:00:00Z", event: "Estimate created", detail: "Spring service.", by: "Shop" },
        { at: "2025-05-03T14:10:00Z", event: "Promoted to Sales Order", detail: "", by: "Shop" },
        { at: "2025-05-05T16:00:00Z", event: "Invoice created", detail: "INV-10009.", by: "Shop" },
        { at: "2025-05-06T12:00:00Z", event: "Archived", detail: "Paid in full and filed.", by: "Shop" }
      ]
    });
  }
  customers.forEach(c => {
    if (c.id === "c-quinn" && !c.notes) c.notes = "Bought the Contender from Jordan Hale in April 2025. Keeps the old Honda as a spare.";
    if (c.id === "c-ellis" && !c.notes) c.notes = "Sea Hunt has no hull plate. Ask for the registration card next visit.";
    syncPrimaryContacts(c);
    if (c.id === "c-quinn" && c.phones.length < 2) c.phones.push({ label: "Work", value: "410-555-0181", primary: false });
    if (c.id === "c-hale" && c.addresses.length < 2) c.addresses.push({ label: "Boat slip", value: "Slip 14, Kent Narrows Marina, Grasonville, MD 21638", primary: false });
    if (c.id === "c-carter" && c.emails.length < 2) c.emails.push({ label: "Office", value: "sam@carterhvac.example.com", primary: false });
  });
}

function migrateProfiles() {
  const flag = localStorage.getItem("aom_profiles_v");
  if ((!flag || Number(flag) < PROFILE_VERSION) && profileSeedLooksLegacy()) applyProfileSeed();
  customers.forEach(c => {
    syncPrimaryContacts(c);
    if (c.notes == null) c.notes = "";
    if (!c.log) c.log = [];
    if (!c.created) c.created = "";
  });
  boats.forEach(b => {
    if (!b.status) b.status = "Active";
    if (!b.log) b.log = [];
    if (!b.owners) {
      const ids = [...new Set([b.currentCustomerId, ...(b.history || [])].filter(Boolean))];
      b.owners = ids.map(id => ({ customerId: id, from: "", to: id === b.currentCustomerId ? "" : "Unknown", reason: "On file" }));
    }
    if (!String(b.hullNumber || "").trim()) { b.hullNumber = nextTempNumber("AOM-HULL"); plog(b, "Temporary hull number assigned", b.hullNumber + ". No hull or registration number was on file."); }
  });
  motors.forEach(m => {
    if (!m.status) m.status = "Active";
    if (!m.log) m.log = [];
    if (!m.hours) m.hours = [];
    if (!m.setup) m.setup = "Single";
    if (!m.owners) {
      const ids = [...new Set([m.currentCustomerId, ...(m.history || [])].filter(Boolean))];
      m.owners = ids.map(id => ({ customerId: id, from: "", to: id === m.currentCustomerId ? "" : "Unknown", reason: "On file" }));
    }
    if (!m.installs) m.installs = m.currentBoatId ? [{ boatId: m.currentBoatId, position: m.position || "Single", from: "", to: "", reason: "On file" }] : [];
    if (m.currentBoatId && !m.position) m.position = "Single";
    if (!String(m.sn || "").trim()) { m.sn = nextTempNumber("AOM-TEMP"); plog(m, "Temporary serial number assigned", m.sn + ". No serial number was on file."); }
  });
  jobs.forEach(j => {
    if (!j.boatId && j.boat) {
      const name = String(j.boat).trim().toLowerCase();
      const b = boats.find(x => String(x.name || "").trim().toLowerCase() === name && (!j.customerId || (x.owners || []).some(o => o.customerId === j.customerId)));
      if (b) j.boatId = b.id;
    }
    if (!Array.isArray(j.motorIds) || !j.motorIds.length) {
      let ids = j.motorId ? [j.motorId] : [];
      if (!ids.length && j.sn && !isTempSN(j.sn)) { const m = motors.find(x => pNorm(x.sn) === pNorm(j.sn)); if (m) ids = [m.id]; }
      if (!ids.length && j.boatId) ids = motorsOnBoat(j.boatId, true).map(m => m.id);
      j.motorIds = ids;
      if (ids.length) j.motorId = ids[0];
    }
    if (!j.intakeHours) j.intakeHours = [];
    if (stageOrder(j) >= 2 && !j.unitSnapshot && (j.boatId || recordMotorIds(j).length)) {
      j.unitSnapshot = takeUnitSnapshot(j);
      if (j.unitSnapshot) j.unitSnapshot.backfilled = true;
    }
  });
  if (typeof ensureDocShape === "function") jobs.forEach(ensureDocShape);
  try { localStorage.setItem("aom_profiles_v", String(PROFILE_VERSION)); } catch (e) { /* ignore */ }
  save();
}

/* =====================================================================
   Badges and shared bits
   ===================================================================== */
function tempBadge(kind) { return `<span class="prof-temp" title="Temporary number. Enter the real one when you find it.">Temporary ${kind}</span>`; }
function statusBadge(x) {
  const s = x.status || "Active";
  if (s === "Active") return "";
  return `<span class="prof-status prof-status-${s.toLowerCase()}">${esc(s)}${x.statusDate ? " " + esc(pDate(x.statusDate)) : ""}</span>`;
}
function hullCell(b) { return `<span class="prof-mono">${esc(b.hullNumber || "—")}</span>${isTempHull(b.hullNumber) ? " " + tempBadge("hull #") : ""}`; }
function snCell(m) { return `<span class="prof-mono">${esc(m.sn || "—")}</span>${isTempSN(m.sn) ? " " + tempBadge("serial") : ""}`; }
function posBadge(p) { return p ? `<span class="prof-pos">${esc(p)}</span>` : ""; }
function profFlash(msg, kind) {
  const el = document.getElementById("prof-flash");
  if (!el) { if (typeof toast === "function") toast(msg); return; }
  el.className = "flash-msg " + (kind || "ok");
  el.innerHTML = msg;
  el.hidden = false;
  el.scrollIntoView({ block: "nearest" });
}
function custOptions(selected, exceptId) {
  return customers.filter(c => c.id !== exceptId).slice().sort((a, b) => a.name.localeCompare(b.name))
    .map(c => `<option value="${c.id}" ${c.id === selected ? "selected" : ""}>${esc(c.name)} · ${esc(c.customerNumber || "")}</option>`).join("");
}
function opts(list, selected) { return list.map(v => `<option ${v === selected ? "selected" : ""}>${esc(v)}</option>`).join(""); }
function profHead(o) {
  return `<div class="job-head prof-head">
    <div>
      <button type="button" class="back-link" onclick="${o.back}">${esc(o.backLabel)}</button>
      <p class="crumb">${o.crumb}</p>
      <h2>${o.title}</h2>
      ${o.meta ? `<div class="meta">${o.meta}</div>` : ""}
    </div>
    ${o.tools ? `<div class="prof-tools">${o.tools}</div>` : ""}
  </div>
  <div class="flash-msg" id="prof-flash" hidden></div>`;
}
function ownersTable(list) {
  if (!list || !list.length) return `<p class="muted-copy">No owners on file.</p>`;
  return `<table class="data-table prof-table"><thead><tr><th>Owner</th><th>From</th><th>To</th><th>How it started</th><th>How it ended</th></tr></thead><tbody>
    ${list.slice().reverse().map(o => `<tr onclick="show('customer','${o.customerId}')"><td><strong>${esc(custNameOf(o.customerId) || "Unknown")}</strong></td><td>${esc(o.from ? pDate(o.from) : "—")}</td><td>${o.to ? esc(o.to === "Unknown" ? "Unknown" : pDate(o.to)) : `<span class="prof-now">Current owner</span>`}</td><td>${esc(o.reason || "—")}</td><td>${esc(o.endReason || (o.to ? "—" : ""))}</td></tr>`).join("")}
  </tbody></table>`;
}
function logList(list) {
  const items = (list || []).slice().sort((a, b) => String(b.at).localeCompare(String(a.at)));
  if (!items.length) return `<p class="muted-copy">Nothing logged yet.</p>`;
  return `<div class="prof-log">${items.map(h => `<div class="hist-item"><strong>${esc(h.event)}</strong>${h.detail ? " — " + esc(h.detail) : ""}<span class="meta"> · ${esc(fmtWhen(h.at))}</span></div>`).join("")}</div>`;
}
function recordsTable(list, opts2) {
  opts2 = opts2 || {};
  if (!list.length) return `<p class="muted-copy">${esc(opts2.empty || "No records yet.")}</p>`;
  const rows = list.slice().sort((a, b) => String(b.received || "").localeCompare(String(a.received || ""))).map(j => {
    const stage = docStage(j);
    return `<tr class="work-row stage-${stage.replace(/\s+/g, "-").toLowerCase()}" onclick="openWorkDoc('${j.id}')">
      <td class="work-rec"><strong>${esc(jobLabel(j))}</strong><span class="meta">${esc(subState(j))}</span></td>
      ${opts2.showCustomer ? `<td>${esc(j.customerName || "—")}</td>` : ""}
      <td>${esc(j.boat || "—")}<div class="meta">${esc(j.motor || "")}</div></td>
      <td>${esc((j.labor || []).map(l => l.desc).concat((j.services || []).map(s => s.desc)).filter(Boolean).slice(0, 3).join(", ") || (j.workGroups || []).join(", ") || "—")}</td>
      <td>${esc(fmtDate(j.received))}</td>
      <td class="work-amt">${money(jobAmount(j))}</td>
    </tr>`;
  }).join("");
  return `<table class="data-table work-table prof-table"><thead><tr><th>Record</th>${opts2.showCustomer ? "<th>Customer</th>" : ""}<th>Boat / Motor</th><th>Work</th><th>Received</th><th>Amount</th></tr></thead><tbody>${rows}</tbody></table>`;
}

/* =====================================================================
   Customers list (the only list builder) — Customers / Boats / Motors
   ===================================================================== */
function renderCustomers() {
  const tabs = [["customers", "Customers", customers.length], ["boats", "Boats", boats.length], ["motors", "Motors", motors.length]]
    .map(([k, lab, n]) => `<button type="button" class="work-tab${custListTab === k ? " on" : ""}" onclick="setCustListTab('${k}')">${lab} <b>${n}</b></button>`).join("");
  let chips, body, ph, addBtn;
  if (custListTab === "boats") {
    chips = ["Active", "No owner", "Sold or retired", "Temporary hull #", "All"];
    ph = "Search boat name, make, model, hull #, owner…";
    addBtn = `<button class="btn" type="button" onclick="show('newboat')">+ New boat</button>`;
    body = boatListTable();
  } else if (custListTab === "motors") {
    chips = ["Active", "Loose (not on a boat)", "Sold or retired", "Temporary serial", "All"];
    ph = "Search make, model, serial #, owner, boat…";
    addBtn = `<button class="btn" type="button" onclick="show('newmotor')">+ New motor</button>`;
    body = motorListTable();
  } else {
    chips = ["All", "Owes money", "Has credit", "Open work", "Needs real numbers"];
    ph = "Search name, phone, email, boat, hull #, serial #…";
    addBtn = `<button class="btn" type="button" onclick="show('newcustomer')">+ New customer</button>`;
    body = customerListTable();
  }
  if (!chips.includes(custListFilter)) custListFilter = chips[0];
  const lead = custListTab === "boats" ? "Every boat on file. A boat keeps its owners and its service history, even after it is sold."
    : custListTab === "motors" ? "Every motor on file, on a boat or loose. A motor keeps its owners, boats, engine hours, and service history."
    : "Every customer with their boats, motors, open work, and balance. Click a row to open the profile.";
  return `
  <div class="work-page prof-page">
    <div class="page-head">
      <div>
        <p class="crumb"><a href="#" onclick="show('home');return false">Shop Hub</a> / Customers</p>
        <h2>${custListTab === "boats" ? "Boats" : custListTab === "motors" ? "Motors" : "Customers"}</h2>
        <p class="hub-lead">${lead}</p>
      </div>
    </div>
    <nav class="work-tabs" aria-label="Customers, boats, motors">${tabs}</nav>
    <div class="work-toolbar">
      <input id="custListSearch" type="search" placeholder="${ph}" oninput="custListSearch=this.value;filterProfileList()" value="${esc(custListSearch)}" data-testid="cust-search">
      <div class="prof-chips">${chips.map(c => `<button type="button" class="prof-chip${custListFilter === c ? " on" : ""}" onclick="setCustListFilter('${c}')">${esc(c)}</button>`).join("")}</div>
      <span class="meta" id="profListCount"></span>
      ${addBtn}
    </div>
    <div class="work-table-wrap section">${body}
      <p class="muted-copy" id="profListEmpty" hidden>Nothing matches. Try a different search or filter.</p>
    </div>
  </div>`;
}
function setCustListTab(k) { custListTab = k; custListFilter = ""; show("customers"); setTimeout(filterProfileList, 0); }
function setCustListFilter(f) { custListFilter = f; document.querySelectorAll(".prof-chip").forEach(b => b.classList.toggle("on", b.textContent === f)); filterProfileList(); }
function filterProfileList() {
  const q = String(custListSearch || "").toLowerCase().trim();
  let n = 0;
  document.querySelectorAll("#profList tbody tr").forEach(tr => {
    const tags = (tr.dataset.tags || "").split("|");
    const okF = custListFilter === "All" || tags.includes(custListFilter);
    const okQ = !q || (tr.dataset.search || "").includes(q);
    tr.style.display = okF && okQ ? "" : "none";
    if (okF && okQ) n++;
  });
  const c = document.getElementById("profListCount"); if (c) c.textContent = n + (n === 1 ? " match" : " matches");
  const e = document.getElementById("profListEmpty"); if (e) e.hidden = n > 0;
}
function customerListTable() {
  const rows = customers.slice().sort((a, b) => String(a.customerNumber).localeCompare(String(b.customerNumber))).map(c => {
    const bal = customerBalance(c.id);
    const fb = formatBalance(bal);
    const myBoats = boats.filter(b => b.currentCustomerId === c.id && isActive(b));
    const myMotors = motors.filter(m => m.currentCustomerId === c.id && isActive(m));
    const loose = myMotors.filter(m => !m.currentBoatId);
    const recs = recordsForCustomer(c);
    const open = recs.filter(j => !["Archive"].includes(docStage(j)) && !j.mergedInto);
    const last = recs.map(j => j.received).filter(Boolean).sort().pop();
    const temps = myBoats.some(b => isTempHull(b.hullNumber)) || myMotors.some(m => isTempSN(m.sn));
    const tags = ["All"]; if (bal < -0.005) tags.push("Owes money"); if (bal > 0.005) tags.push("Has credit"); if (open.length) tags.push("Open work"); if (temps) tags.push("Needs real numbers");
    const unit = myBoats.map(b => esc(boatTitle(b)) + `<span class="meta"> · ${esc(setupLabel(b.id).toLowerCase())}</span>`).join("<br>");
    return `<tr class="work-row" data-tags="${tags.join("|")}" data-search="${esc(custSearchBlob(c))}" onclick="show('customer','${c.id}')">
      <td class="work-rec"><strong>${esc(c.customerNumber || "—")}</strong></td>
      <td><strong class="prof-name">${esc(c.name)}</strong><div class="meta">${esc(c.phone || "No phone")}${c.email ? " · " + esc(c.email) : ""}</div></td>
      <td>${unit || `<span class="meta">No boats</span>`}${loose.length ? `<div class="meta">+ ${loose.length} loose motor${loose.length > 1 ? "s" : ""}</div>` : ""}${temps ? `<div>${tempBadge("number")}</div>` : ""}</td>
      <td>${open.length ? `<strong>${open.length}</strong> open` : `<span class="meta">None</span>`}</td>
      <td>${esc(last ? fmtDate(last) : "—")}</td>
      <td class="work-amt ${fb.cls}">${fb.text}<div class="meta">${esc(fb.hint)}</div></td>
    </tr>`;
  }).join("");
  return `<table class="data-table work-table" id="profList" data-testid="customer-list"><thead><tr><th>Cust #</th><th>Customer</th><th>Boats and motors</th><th>Work</th><th>Last visit</th><th>Balance</th></tr></thead><tbody>${rows}</tbody></table>`;
}
function boatListTable() {
  const rows = boats.map(b => {
    const ms = motorsOnBoat(b.id);
    const tags = ["All"]; if (isActive(b)) tags.push("Active"); else tags.push("Sold or retired");
    if (isActive(b) && !b.currentCustomerId) tags.push("No owner"); if (isTempHull(b.hullNumber)) tags.push("Temporary hull #");
    const search = [b.name, b.year, b.brand, b.model, b.hullNumber, custNameOf(b.currentCustomerId), ...(b.owners || []).map(o => custNameOf(o.customerId)), b.location].join(" ").toLowerCase();
    return `<tr class="work-row" data-tags="${tags.join("|")}" data-search="${esc(search)}" onclick="show('boat','${b.id}')">
      <td><strong class="prof-name">${esc(boatTitle(b))}</strong> ${statusBadge(b)}<div class="meta">${esc([boatSpec(b), b.size].filter(Boolean).join(" · "))}</div></td>
      <td>${hullCell(b)}</td>
      <td>${b.currentCustomerId ? esc(custNameOf(b.currentCustomerId)) : `<span class="meta">${isActive(b) ? "No owner" : "—"}</span>`}</td>
      <td>${ms.length ? ms.map(m => posBadge(ms.length > 1 || isAux(m) ? m.position : "") + " " + esc(motorTitle(m))).join("<br>") : `<span class="meta">No motor</span>`}</td>
      <td>${esc(b.location || "—")}<div class="meta">${esc(b.trailerStatus || "")}</div></td>
    </tr>`;
  }).join("");
  return `<table class="data-table work-table" id="profList"><thead><tr><th>Boat</th><th>Hull #</th><th>Owner</th><th>Motors</th><th>Location</th></tr></thead><tbody>${rows}</tbody></table>`;
}
function motorListTable() {
  const rows = motors.map(m => {
    const b = boatById(m.currentBoatId);
    const lh = lastHours(m);
    const tags = ["All"]; if (isActive(m)) tags.push("Active"); else tags.push("Sold or retired");
    if (isActive(m) && !m.currentBoatId) tags.push("Loose (not on a boat)"); if (isTempSN(m.sn)) tags.push("Temporary serial");
    const search = [m.year, m.brand, m.model, m.hp, m.sn, m.family, custNameOf(m.currentCustomerId), b ? boatTitle(b) : "loose"].join(" ").toLowerCase();
    return `<tr class="work-row" data-tags="${tags.join("|")}" data-search="${esc(search)}" onclick="show('motor','${m.id}')">
      <td><strong class="prof-name">${esc(motorTitle(m))}</strong> ${statusBadge(m)}<div class="meta">${esc([m.year, m.hp ? m.hp + " hp" : "", m.type, m.prop].filter(Boolean).join(" · "))}</div></td>
      <td>${snCell(m)}</td>
      <td>${m.currentCustomerId ? esc(custNameOf(m.currentCustomerId)) : `<span class="meta">No owner</span>`}</td>
      <td>${b ? esc(boatTitle(b)) + " " + posBadge(m.position !== "Single" ? m.position : "") : `<span class="prof-loose">Loose</span>`}</td>
      <td>${lh ? fmtHours(lh.hours) + `<div class="meta">${esc(pDate(lh.date))}</div>` : `<span class="meta">No reading</span>`}</td>
    </tr>`;
  }).join("");
  return `<table class="data-table work-table" id="profList"><thead><tr><th>Motor</th><th>Serial #</th><th>Owner</th><th>Boat</th><th>Engine hours</th></tr></thead><tbody>${rows}</tbody></table>`;
}

/* =====================================================================
   New customer
   ===================================================================== */
function renderNewCustomer() {
  return `<div class="work-page prof-page">
    ${profHead({ back: "show('customers')", backLabel: "Back to Customers", crumb: `<a href="#" onclick="show('home');return false">Shop Hub</a> / <a href="#" onclick="show('customers');return false">Customers</a> / New customer`, title: "New customer", meta: "Customer numbers are given in order. The next one is <strong>" + esc(nextCustomerNumber()) + "</strong>." })}
    <form class="section" onsubmit="createCustomer(event)">
      <h2>Contact</h2>
      <div class="form-grid">
        <div><label>Name *</label><input name="name" required oninput="checkCustomerDup()" id="ncName"></div>
        <div><label>Phone</label><input name="phone" oninput="checkCustomerDup()" id="ncPhone"></div>
        <div><label>Email</label><input name="email" type="email"></div>
        <div style="grid-column:1/-1"><label>Address</label><input name="address" placeholder="Street, City, State ZIP"></div>
        <div style="grid-column:1/-1"><label>Notes</label><textarea name="notes" rows="2"></textarea></div>
      </div>
      <div id="ncDup"></div>
      <div class="doc-actions" style="justify-content:flex-start;margin-top:0.8rem">
        <button class="btn" type="submit">Save customer</button>
        <button class="btn secondary" type="button" onclick="show('customers')">Cancel</button>
      </div>
    </form>
  </div>`;
}
function checkCustomerDup() {
  const n = String((document.getElementById("ncName") || {}).value || "").trim().toLowerCase();
  const p = String((document.getElementById("ncPhone") || {}).value || "").replace(/\D/g, "");
  const hits = customers.filter(c => (n && c.name.toLowerCase() === n) || (p.length >= 7 && contactList(c, "phone").some(x => String(x.value || "").replace(/\D/g, "") === p)));
  const box = document.getElementById("ncDup"); if (!box) return;
  box.innerHTML = hits.length ? `<div class="flash-msg warn"><strong>Already on file?</strong> ${hits.map(c => `<a href="#" onclick="show('customer','${c.id}');return false">${esc(c.name)} · ${esc(c.customerNumber)} · ${esc(c.phone || "")}</a>`).join(", ")}. Open that customer instead of making a second one.</div>` : "";
}
function createCustomer(e) {
  e.preventDefault();
  const f = new FormData(e.target);
  const c = { id: "c-" + uid(), customerNumber: nextCustomerNumber(), name: String(f.get("name") || "").trim(), phone: String(f.get("phone") || "").trim(), email: String(f.get("email") || "").trim(), address: String(f.get("address") || "").trim(), notes: String(f.get("notes") || "").trim(), created: nowISO(), log: [] };
  if (!c.name) return;
  syncPrimaryContacts(c);
  plog(c, "Customer created", c.customerNumber);
  customers.push(c);
  save();
  show("customer", c.id);
}

/* =====================================================================
   Customer profile
   ===================================================================== */
function renderCustomer(id) {
  const c = custById(id);
  if (!c) return renderCustomers();
  const tab = profTabs[id] || "units";
  const bal = customerBalance(c.id);
  const fb = formatBalance(bal);
  const recs = recordsForCustomer(c).filter(j => !j.mergedInto);
  const myBoats = boats.filter(b => b.currentCustomerId === c.id && isActive(b));
  const myMotors = motors.filter(m => m.currentCustomerId === c.id && isActive(m));
  const loose = myMotors.filter(m => !m.currentBoatId || !myBoats.find(b => b.id === m.currentBoatId));
  const pastBoats = boats.filter(b => (b.owners || []).some(o => o.customerId === c.id) && !(b.currentCustomerId === c.id && isActive(b)));
  const pastMotors = motors.filter(m => (m.owners || []).some(o => o.customerId === c.id) && !(m.currentCustomerId === c.id && isActive(m)) && !pastBoats.some(b => b.id === m.currentBoatId));
  const pays = [];
  recs.forEach(j => (j.payments || []).forEach(p => pays.push({ j, p })));
  pays.sort((a, b) => String(b.p.date).localeCompare(String(a.p.date)));

  // balance breakdown
  let owed = 0, held = 0;
  recs.forEach(j => { const st = docStage(j); if (st === "Invoice") owed += Math.max(0, amountDue(j)); else if (st !== "Archive") held += moneyCollected(j); });

  const contact = profEditContact ? contactEditForm(c) : contactView(c);

  const tabs = [["units", "Boats and motors", myBoats.length + loose.length], ["work", "Work", recs.length], ["payments", "Payments", pays.length], ["notes", "Notes and history", (c.log || []).length]]
    .map(([k, lab, n]) => `<button type="button" class="work-tab${tab === k ? " on" : ""}" onclick="profTabs['${c.id}']='${k}';show('customer','${c.id}')">${lab} <b>${n}</b></button>`).join("");

  let body = "";
  if (tab === "units") {
    const boatCards = myBoats.map(b => {
      const ms = motorsOnBoat(b.id);
      return `<div class="prof-unit">
        <div class="prof-unit-head">
          <div><a href="#" class="prof-unit-title" onclick="show('boat','${b.id}');return false">${esc(boatTitle(b))}</a>
            <div class="meta">${esc([boatSpec(b), b.size].filter(Boolean).join(" · "))}</div></div>
          <div class="prof-unit-tools"><button class="btn secondary" type="button" onclick="show('boat','${b.id}')">Open boat</button><button class="btn secondary" type="button" onclick="newEstimateFor('${c.id}','${b.id}')">New estimate</button></div>
        </div>
        <dl class="prof-facts">
          <div><dt>Hull #</dt><dd>${hullCell(b)}</dd></div>
          <div><dt>Location</dt><dd>${esc(b.location || "—")}</dd></div>
          <div><dt>Trailer</dt><dd>${esc(b.trailerStatus || "—")}</dd></div>
          <div><dt>Keys / code</dt><dd>${esc(b.keysCode || "—")}</dd></div>
        </dl>
        <div class="prof-motors">
          ${ms.length ? ms.map(m => motorRow(m)).join("") : `<p class="muted-copy">No motor on this boat.</p>`}
        </div>
      </div>`;
    }).join("");
    body = `
      <div class="section">
        <div class="prof-section-head"><h2>Boats and motors</h2>
          <div class="prof-unit-tools">
            <button class="btn" type="button" onclick="show('newboat','${c.id}')">+ Add boat</button>
            <button class="btn" type="button" onclick="show('newmotor','${c.id}')">+ Add motor</button>
            <button class="btn secondary" type="button" onclick="profAction('attachExistingBoat','${c.id}')">Attach a boat already on file</button>
            <button class="btn secondary" type="button" onclick="profAction('attachExistingMotor','${c.id}')">Attach a motor already on file</button>
          </div></div>
        <div id="prof-action"></div>
        ${boatCards || `<p class="muted-copy">No boats on file for ${esc(c.name)}.</p>`}
        ${loose.length ? `<div class="prof-unit prof-unit-loose"><div class="prof-unit-head"><div><span class="prof-unit-title">Loose motors</span><div class="meta">Owned by ${esc(c.name)} but not on a boat right now.</div></div></div><div class="prof-motors">${loose.map(m => motorRow(m, true)).join("")}</div></div>` : ""}
      </div>
      ${(pastBoats.length || pastMotors.length) ? `<div class="section prof-past"><h2>Past boats and motors</h2>
        <p class="muted-copy">Sold, retired, or moved to another owner. Their history stays on file.</p>
        ${pastBoats.map(b => pastRow("boat", b, c.id)).join("")}${pastMotors.map(m => pastRow("motor", m, c.id)).join("")}
      </div>` : ""}`;
  } else if (tab === "work") {
    body = `<div class="section work-table-wrap"><div class="prof-section-head" style="padding:0.9rem 1rem 0"><h2>Work</h2><button class="btn" type="button" onclick="newEstimateFor('${c.id}','')">+ New estimate</button></div>${recordsTable(recs, { empty: "No estimates, quotes, sales orders, or invoices yet." })}</div>`;
  } else if (tab === "payments") {
    body = `<div class="section"><h2>Deposits and payments</h2>
      ${pays.length ? `<table class="data-table prof-table"><thead><tr><th>Date</th><th>Kind</th><th>Record</th><th>Method</th><th>Note</th><th>Amount</th></tr></thead><tbody>
        ${pays.map(({ j, p }) => `<tr onclick="openWorkDoc('${j.id}')"><td>${esc(pDate(p.date))}</td><td>${esc(p.kind === "deposit" ? "Deposit" : "Payment")}</td><td><strong>${esc(jobLabel(j))}</strong></td><td>${esc(p.method || "—")}</td><td>${esc(p.note || "")}</td><td class="work-amt">${money(p.amount)}</td></tr>`).join("")}
      </tbody></table>` : `<p class="muted-copy">No deposits or payments yet.</p>`}
    </div>`;
  } else {
    body = `<div class="sections-grid prof-two">
      <form class="section" onsubmit="saveCustomerNotes(event,'${c.id}')"><h2>Notes</h2>
        <textarea name="notes" rows="6" style="width:100%" placeholder="Anything the shop should know about this customer">${esc(c.notes || "")}</textarea>
        <div class="doc-actions" style="justify-content:flex-start;margin-top:0.5rem"><button class="btn" type="submit">Save notes</button></div></form>
      <div class="section"><h2>History</h2>${logList(c.log)}</div>
    </div>`;
  }

  return `<div class="work-page prof-page" data-testid="customer-profile">
    ${profHead({
      back: "show('customers')", backLabel: "Back to Customers",
      crumb: `<a href="#" onclick="show('home');return false">Shop Hub</a> / <a href="#" onclick="show('customers');return false">Customers</a> / ${esc(c.name)}`,
      title: `${esc(c.name)} <span class="id-badge">${esc(c.customerNumber || "")}</span>`,
      meta: `${myBoats.length} boat${myBoats.length === 1 ? "" : "s"} · ${myMotors.length} motor${myMotors.length === 1 ? "" : "s"} · ${recs.filter(j => docStage(j) !== "Archive").length} open record${recs.filter(j => docStage(j) !== "Archive").length === 1 ? "" : "s"}`,
      tools: `<button class="btn" type="button" onclick="newEstimateFor('${c.id}','')">+ New estimate</button>`
    })}
    <div class="prof-top">
      <div class="section"><h2>Contact</h2>${contact}${c.notes ? `<p class="prof-note"><strong>Note:</strong> ${esc(c.notes)}</p>` : ""}</div>
      <div class="balance-hero ${fb.cls}" data-testid="customer-balance">
        <span class="kpi-label">Customer balance</span>
        <strong>${fb.text}</strong>
        <span class="kpi-note">${esc(fb.hint)}.</span>
        <dl class="prof-bal-dl">
          <div><dt>Owed on open invoices</dt><dd>${money(owed)}</dd></div>
          <div><dt>Deposits held (before invoice)</dt><dd>${money(held)}</dd></div>
        </dl>
        <span class="kpi-note">A negative number means the customer owes AOM. A positive number is a credit. $0.00 is settled.</span>
      </div>
    </div>
    <nav class="work-tabs" aria-label="Customer sections">${tabs}</nav>
    ${body}
  </div>`;
}
const CONTACT_KINDS = [["phone", "Phones", "tel", ["Main", "Cell", "Home", "Work", "Other"]], ["email", "Emails", "email", ["Main", "Personal", "Work", "Billing", "Other"]], ["address", "Addresses", "text", ["Home", "Billing", "Boat slip", "Shipping", "Other"]]];
function contactView(c) {
  const row = (k, x) => {
    const v = esc(x.value);
    const link = k === "phone" ? `<a href="tel:${v}">${v}</a>` : k === "email" ? `<a href="mailto:${v}">${v}</a>` : v;
    return `<div class="prof-contact-item"><span class="prof-contact-label">${esc(x.label || "")}</span><span>${link}</span>${x.primary ? `<span class="prof-main">Main</span>` : ""}</div>`;
  };
  return `<div class="prof-contacts">
    ${CONTACT_KINDS.map(([k, title]) => { const list = contactList(c, k); return `<div class="prof-contact-group"><div class="prof-contact-title">${title}</div>${list.length ? list.map(x => row(k, x)).join("") : `<span class="meta">None on file</span>`}</div>`; }).join("")}
  </div>
  <button class="text-link" type="button" onclick="profEditContact=true;show('customer','${c.id}')">Edit contact</button>`;
}
function contactRowHTML(k, x, i, labels) {
  return `<div class="prof-contact-row">
    <select name="${k}_label">${opts([...new Set([...labels, x.label || labels[0]])], x.label || labels[0])}</select>
    <input name="${k}_value" value="${esc(x.value || "")}" placeholder="${k === "address" ? "Street, City, State ZIP" : ""}">
    <label class="prof-main-pick"><input type="radio" name="${k}_primary" value="${i}" ${x.primary ? "checked" : ""}> Main</label>
    <button type="button" class="btn secondary" title="Remove" onclick="this.parentElement.remove()">×</button>
  </div>`;
}
function addContactRow(k) {
  const box = document.getElementById("cr-" + k); if (!box) return;
  const kind = CONTACT_KINDS.find(x => x[0] === k);
  const i = box.querySelectorAll(".prof-contact-row").length;
  box.insertAdjacentHTML("beforeend", contactRowHTML(k, { label: kind[3][i ? 1 : 0], value: "", primary: !i }, i, kind[3]));
}
function contactEditForm(c) {
  return `<form onsubmit="saveCustomer(event,'${c.id}')" class="prof-contact-form">
    <div class="form-grid"><div style="grid-column:1/-1"><label>Name</label><input name="name" value="${esc(c.name)}" required></div></div>
    ${CONTACT_KINDS.map(([k, title, , labels]) => `<div class="prof-contact-edit"><div class="prof-contact-title">${title}</div>
      <div id="cr-${k}">${contactList(c, k).map((x, i) => contactRowHTML(k, x, i, labels)).join("")}</div>
      <button type="button" class="text-link" onclick="addContactRow('${k}')">+ Add ${k === "address" ? "address" : k}</button></div>`).join("")}
    <div class="doc-actions" style="justify-content:flex-start;margin-top:0.5rem"><button class="btn" type="submit">Save contact</button><button class="btn secondary" type="button" onclick="profEditContact=false;show('customer','${c.id}')">Cancel</button></div>
  </form>`;
}
function motorRow(m, loose) {
  const lh = lastHours(m);
  return `<div class="prof-motor" onclick="show('motor','${m.id}')">
    <span>${posBadge(loose ? "Loose" : (m.position || "Single"))}</span>
    <span><strong>${esc(motorTitle(m))}</strong><span class="meta"> · ${esc([m.year, m.hp ? m.hp + " hp" : "", m.type, m.prop].filter(Boolean).join(" · "))}</span></span>
    <span>SN ${snCell(m)}</span>
    <span class="prof-hrs">${lh ? `<strong>${fmtHours(lh.hours)}</strong><span class="meta"> · ${esc(pDate(lh.date))}</span>` : `<span class="meta">No hours yet</span>`}</span>
  </div>`;
}
function pastRow(kind, x, custId) {
  const own = (x.owners || []).filter(o => o.customerId === custId).pop() || {};
  const why = !isActive(x) ? (x.status + (x.statusDate ? " " + pDate(x.statusDate) : "")) : (own.to ? (own.endReason || "Moved") + " " + pDate(own.to) + (x.currentCustomerId ? " · now with " + custNameOf(x.currentCustomerId) : "") : "");
  const title = kind === "boat" ? boatTitle(x) : motorTitle(x);
  const spec = kind === "boat" ? boatSpec(x) + " · Hull " + x.hullNumber : motorSpec(x) + " · SN " + x.sn;
  return `<div class="prof-motor prof-past-row" onclick="show('${kind}','${x.id}')"><span>${posBadge(kind === "boat" ? "Boat" : "Motor")}</span><span><strong>${esc(title)}</strong><span class="meta"> · ${esc(spec)}</span></span><span class="meta">Owned ${esc(own.from ? pDate(own.from) : "?")} – ${esc(own.to ? pDate(own.to) : "now")}</span><span>${esc(why)}</span></div>`;
}
function saveCustomer(e, id) {
  e.preventDefault();
  const form = e.target;
  const c = custById(id); if (!c) return;
  const before = JSON.stringify([c.name, c.phones, c.emails, c.addresses]);
  c.name = String(new FormData(form).get("name") || "").trim() || c.name;
  ["phone", "email", "address"].forEach(k => {
    const rows = [...form.querySelectorAll("#cr-" + k + " .prof-contact-row")];
    c[ckey(k)] = rows.map(r => ({ label: r.querySelector("select").value, value: r.querySelector("input[name=" + k + "_value]").value.trim(), primary: r.querySelector("input[type=radio]").checked })).filter(x => x.value);
  });
  syncPrimaryContacts(c);
  if (JSON.stringify([c.name, c.phones, c.emails, c.addresses]) !== before) {
    plog(c, "Contact updated", `${c.phones.length} phone(s), ${c.emails.length} email(s), ${c.addresses.length} address(es). Main phone ${c.phone || "—"}.`);
    jobs.forEach(j => { if (j.customerId === id) j.customerName = c.name; });
  }
  profEditContact = false;
  save();
  show("customer", id);
}
function saveCustomerNotes(e, id) {
  e.preventDefault();
  const c = custById(id); if (!c) return;
  c.notes = String(new FormData(e.target).get("notes") || "").trim();
  plog(c, "Notes updated", "");
  save();
  show("customer", id);
  profFlash("Notes saved.");
}
function newEstimateFor(custId, boatId) {
  show("new");
  if (custId && typeof pickEstCustomer === "function") pickEstCustomer(custId);
  if (boatId) estPickBoat(boatId);
}

/* =====================================================================
   Duplicate checks (hull # and serial #)
   ===================================================================== */
function findBoatByHull(hull, exceptId) {
  const n = pNorm(hull);
  if (!n || isTempHull(hull)) return null;
  return boats.find(b => b.id !== exceptId && pNorm(b.hullNumber) === n) || null;
}
function findMotorBySN(sn, exceptId) {
  const n = pNorm(sn);
  if (!n || isTempSN(sn)) return null;
  return motors.find(m => m.id !== exceptId && pNorm(m.sn) === n) || null;
}
function dupPanel(kind, x, ctx) {
  const recs = kind === "boat" ? recordsForBoat(x) : recordsForMotor(x);
  const where = kind === "boat"
    ? `Owner: <strong>${esc(custNameOf(x.currentCustomerId) || "No owner")}</strong>${x.status !== "Active" ? " · " + esc(x.status) : ""}`
    : `Owner: <strong>${esc(custNameOf(x.currentCustomerId) || "No owner")}</strong> · ${x.currentBoatId ? "On " + esc(boatTitle(boatById(x.currentBoatId))) + (x.position ? " (" + esc(x.position) + ")" : "") : "Loose"}${x.status !== "Active" ? " · " + esc(x.status) : ""}`;
  const lh = kind === "motor" ? lastHours(x) : null;
  const useLabel = ctx && ctx.custId ? (kind === "boat" ? "Use this boat for " : "Use this motor for ") + esc(custNameOf(ctx.custId)) : (kind === "boat" ? "Use this boat" : "Use this motor");
  return `<div class="prof-dup" data-testid="dup-warning">
    <div class="prof-dup-head"><strong>${kind === "boat" ? "This hull number is already on file." : "This serial number is already on file."}</strong>
      <span>AOM has worked on this exact ${kind === "boat" ? "boat" : "engine"} before. Use the profile on file so its history stays together.</span></div>
    <div class="prof-dup-body">
      <div><div class="prof-dup-title">${esc(kind === "boat" ? boatTitle(x) + " · " + boatSpec(x) : motorSpec(x))}</div>
        <div class="meta">${kind === "boat" ? "Hull # " : "Serial # "}<span class="prof-mono">${esc(kind === "boat" ? x.hullNumber : x.sn)}</span></div>
        <div class="meta">${where}${lh ? " · Last hours " + fmtHours(lh.hours) + " (" + esc(pDate(lh.date)) + ")" : ""}</div>
        <div class="meta">Owners on file: ${esc((x.owners || []).map(o => custNameOf(o.customerId) || "Unknown").join(" → ") || "—")}</div></div>
      <div><div class="prof-dup-sub">Service history (${recs.length})</div>
        ${recs.length ? `<ul class="prof-dup-list">${recs.slice(0, 5).map(j => `<li><a href="#" onclick="openWorkDoc('${j.id}');return false">${esc(jobLabel(j))}</a> · ${esc(fmtDate(j.received))} · ${esc(j.customerName || "")} · ${esc((j.labor || []).map(l => l.desc).slice(0, 2).join(", "))}</li>`).join("")}</ul>` : `<p class="muted-copy">No records yet.</p>`}</div>
    </div>
    <div class="doc-actions" style="justify-content:flex-start">
      ${ctx && ctx.use ? `<button class="btn" type="button" onclick="${ctx.use}">${useLabel}</button>` : ""}
      <button class="btn secondary" type="button" onclick="show('${kind}','${x.id}')">Open the ${kind} on file</button>
      ${ctx && ctx.back ? `<button class="btn secondary" type="button" onclick="${ctx.back}">Fix the number</button>` : ""}
    </div>
  </div>`;
}
/* Attach an existing boat/motor found by number to a customer (and boat) */
function useExistingBoat(boatId, custId) {
  const b = boatById(boatId); if (!b) return;
  if (custId && b.currentCustomerId !== custId) setBoatOwner(b, custId, b.currentCustomerId ? "Matched by hull number" : "Attached", pToday(), b.currentCustomerId ? "Hull number matched at entry." : "");
  if (!isActive(b)) { plog(b, "Back in service", "Was " + b.status + "."); b.status = "Active"; b.statusDate = ""; }
  save();
  show("boat", b.id);
  profFlash("Using the boat on file. Its full history came with it.");
}
function useExistingMotor(motorId, custId, boatId, position) {
  const m = motorById(motorId); if (!m) return;
  if (!isActive(m)) { plog(m, "Back in service", "Was " + m.status + "."); m.status = "Active"; m.statusDate = ""; }
  if (boatId && m.currentBoatId !== boatId) installMotor(m, boatId, position || suggestPosition(boatId), "Matched by serial number");
  else if (custId && m.currentCustomerId !== custId) { if (m.currentBoatId && boatById(m.currentBoatId) && boatById(m.currentBoatId).currentCustomerId !== custId) installMotor(m, null, "", "Moved to new owner"); setMotorOwner(m, custId, "Matched by serial number", pToday(), "Serial number matched at entry."); }
  save();
  show("motor", m.id);
  profFlash("Using the motor on file. Its full history came with it.");
}

/* =====================================================================
   New boat / new motor
   ===================================================================== */
function renderNewBoat(prefillCustomerId) {
  const c = custById(prefillCustomerId);
  return `<div class="work-page prof-page">
    ${profHead({ back: c ? `show('customer','${c.id}')` : "show('customers')", backLabel: c ? "Back to " + c.name : "Back to Customers",
      crumb: `<a href="#" onclick="show('home');return false">Shop Hub</a> / <a href="#" onclick="show('customers');return false">Customers</a>${c ? ` / <a href="#" onclick="show('customer','${c.id}');return false">${esc(c.name)}</a>` : ""} / New boat`,
      title: "New boat", meta: c ? "This boat will be attached to " + esc(c.name) + "." : "Pick an owner below, or leave it without one for now." })}
    <form class="section" id="newBoatForm" onsubmit="saveBoat(event)">
      <h2>Boat details</h2>
      ${boatFields({}, c ? c.id : "")}
      <div id="prof-dup-box"></div>
      <div class="doc-actions" style="justify-content:flex-start;margin-top:0.8rem"><button class="btn" type="submit">Save boat</button><button class="btn secondary" type="button" onclick="${c ? `show('customer','${c.id}')` : "show('customers')"}">Cancel</button></div>
    </form>
  </div>`;
}
function boatFields(b, ownerId, editing) {
  return `<div class="form-grid">
    <div><label>Boat name *</label><input name="name" required value="${esc(b.name || "")}" placeholder="Scout 185"></div>
    <div><label>Year</label><input name="year" value="${esc(b.year || "")}" inputmode="numeric"></div>
    <div><label>Brand</label><input name="brand" value="${esc(b.brand || "")}"></div>
    <div><label>Model</label><input name="model" value="${esc(b.model || "")}"></div>
    <div><label>Size</label><input name="size" value="${esc(b.size || "")}" placeholder="18.5 ft"></div>
    <div><label>Hull number</label><input name="hullNumber" id="pfHull" value="${esc(isTempHull(b.hullNumber) ? "" : (b.hullNumber || ""))}" placeholder="${isTempHull(b.hullNumber) ? esc(b.hullNumber) + " (temporary)" : "Leave blank if there is none"}" oninput="liveHullCheck('${b.id || ""}')">
      <span class="field-hint">${isTempHull(b.hullNumber) ? "Now using a temporary number. Type the real one to replace it. History stays." : "No hull or registration number? Leave it blank and a temporary AOM-HULL number is given."}</span></div>
    <div><label>Keys / code</label><input name="keysCode" value="${esc(b.keysCode || "")}"></div>
    <div><label>Location</label><input name="location" value="${esc(b.location || "")}" placeholder="Shop yard, slip, customer home…"></div>
    <div><label>Trailer status</label><select name="trailerStatus"><option value="">—</option>${opts(TRAILER_STATUSES, b.trailerStatus)}</select></div>
    ${editing ? "" : `<div><label>Owner</label><select name="ownerId"><option value="">No owner for now</option>${custOptions(ownerId)}</select></div>`}
    <div style="grid-column:1/-1"><label>Notes</label><textarea name="notes" rows="2">${esc(b.notes || "")}</textarea></div>
  </div><div id="pfHullLive"></div>`;
}
function liveHullCheck(exceptId) {
  const v = (document.getElementById("pfHull") || {}).value || "";
  const hit = findBoatByHull(v, exceptId);
  const box = document.getElementById("pfHullLive"); if (!box) return;
  box.innerHTML = hit ? `<div class="flash-msg warn">Hull number matches <a href="#" onclick="show('boat','${hit.id}');return false">${esc(boatTitle(hit))}</a> (${esc(custNameOf(hit.currentCustomerId) || "no owner")}). Saving will show its history.</div>` : "";
}
function readBoatForm(f) {
  const o = {};
  ["name", "year", "brand", "model", "size", "keysCode", "location", "trailerStatus", "notes"].forEach(k => o[k] = String(f.get(k) || "").trim());
  o.hullNumber = String(f.get("hullNumber") || "").trim().toUpperCase();
  return o;
}
function saveBoat(e, id) {
  e.preventDefault();
  const f = new FormData(e.target);
  const data = readBoatForm(f);
  if (id) return saveBoatEdit(id, data);
  const ownerId = String(f.get("ownerId") || "");
  const hit = findBoatByHull(data.hullNumber);
  if (hit) {
    const box = document.getElementById("prof-dup-box");
    box.innerHTML = dupPanel("boat", hit, { custId: ownerId, use: `useExistingBoat('${hit.id}','${ownerId}')`, back: "document.getElementById('prof-dup-box').innerHTML='';document.getElementById('pfHull').focus()" });
    box.scrollIntoView({ block: "center" });
    return;
  }
  const b = Object.assign({ id: "b-" + uid(), status: "Active", currentCustomerId: null, owners: [], history: [], log: [], created: nowISO() }, data);
  if (!b.hullNumber) b.hullNumber = nextTempNumber("AOM-HULL");
  plog(b, "Boat created", isTempHull(b.hullNumber) ? "No hull number. Temporary " + b.hullNumber + " given." : "Hull # " + b.hullNumber);
  boats.push(b);
  if (ownerId) setBoatOwner(b, ownerId, "Added", pToday());
  save();
  show("boat", b.id);
  profFlash(isTempHull(b.hullNumber) ? `Saved with temporary hull number <strong>${esc(b.hullNumber)}</strong>. Enter the real one later; the history stays.` : "Boat saved.");
}
function saveBoatEdit(id, data) {
  const b = boatById(id); if (!b) return;
  if (!data.hullNumber && isTempHull(b.hullNumber)) data.hullNumber = b.hullNumber;
  if (!data.hullNumber) data.hullNumber = nextTempNumber("AOM-HULL");
  const hit = findBoatByHull(data.hullNumber, id);
  if (hit) {
    const box = document.getElementById("prof-dup-box");
    box.innerHTML = dupPanel("boat", hit, { back: "document.getElementById('prof-dup-box').innerHTML='';document.getElementById('pfHull').focus()" }) + `<p class="muted-copy">Two boats cannot share one hull number. If these are the same boat, keep using the one on file. Nothing was saved.</p>`;
    box.scrollIntoView({ block: "center" });
    return;
  }
  const changed = Object.keys(data).filter(k => String(b[k] || "") !== String(data[k] || ""));
  if (isTempHull(b.hullNumber) && data.hullNumber !== b.hullNumber) {
    const old = b.hullNumber;
    plog(b, "Real hull number entered", old + " → " + data.hullNumber + ". History kept.");
    jobs.forEach(j => { if (j.unitSnapshot && j.unitSnapshot.boat && j.unitSnapshot.boat.hullNumber === old) { j.unitSnapshot.boat.hullNumber = data.hullNumber; j.unitSnapshot.boat.hullTemp = false; addHistory(j, "Hull number updated", "Temporary " + old + " replaced with the real hull number " + data.hullNumber + "."); } });
  }
  Object.assign(b, data);
  if (changed.length) plog(b, "Details updated", "Changed " + changed.join(", ") + ".");
  jobs.forEach(j => { if (j.boatId === b.id && stageOrder(j) < 2) recordUnitText(j); });
  save();
  show("boat", id);
  profFlash(changed.length ? "Boat saved." : "No changes.");
}

function renderNewMotor(param) {
  const c = custById(param);
  const b = boatById(param);
  const owner = b ? custById(b.currentCustomerId) : c;
  const back = b ? `show('boat','${b.id}')` : (c ? `show('customer','${c.id}')` : "show('customers')");
  return `<div class="work-page prof-page">
    ${profHead({ back, backLabel: b ? "Back to " + boatTitle(b) : (c ? "Back to " + c.name : "Back to Customers"),
      crumb: `<a href="#" onclick="show('home');return false">Shop Hub</a> / <a href="#" onclick="show('customers');return false">Customers</a>${owner ? ` / <a href="#" onclick="show('customer','${owner.id}');return false">${esc(owner.name)}</a>` : ""} / New motor`,
      title: "New motor", meta: b ? "This motor will go on " + esc(boatTitle(b)) + "." : (c ? "This motor will be attached to " + esc(c.name) + ". Pick a boat, or leave it loose." : "Pick an owner and boat below, or leave it loose.") })}
    <form class="section" id="newMotorForm" onsubmit="saveMotor(event)">
      <h2>Motor details</h2>
      ${motorFields({}, owner ? owner.id : "", b ? b.id : "")}
      <div id="prof-dup-box"></div>
      <div class="doc-actions" style="justify-content:flex-start;margin-top:0.8rem"><button class="btn" type="submit">Save motor</button><button class="btn secondary" type="button" onclick="${back}">Cancel</button></div>
    </form>
  </div>`;
}
function motorFields(m, ownerId, boatId, editing) {
  const boatOpts = boats.filter(b => isActive(b)).map(b => `<option value="${b.id}" ${b.id === boatId ? "selected" : ""}>${esc(boatTitle(b))}${b.currentCustomerId ? " · " + esc(custNameOf(b.currentCustomerId)) : ""}</option>`).join("");
  return `<div class="form-grid">
    <div><label>Year</label><input name="year" value="${esc(m.year || "")}" inputmode="numeric"></div>
    <div><label>Brand *</label><input name="brand" required value="${esc(m.brand || "")}" placeholder="Yamaha" list="pfBrands"><datalist id="pfBrands">${["Yamaha", "Mercury", "MerCruiser", "Suzuki", "Honda", "Tohatsu", "Evinrude", "Johnson", "Volvo Penta"].map(x => `<option value="${x}">`).join("")}</datalist></div>
    <div><label>Model</label><input name="model" value="${esc(m.model || "")}" placeholder="F115"></div>
    <div><label>HP</label><input name="hp" type="number" value="${esc(m.hp || "")}"></div>
    <div><label>Type</label><select name="type">${opts(MOTOR_TYPES, m.type || "Outboard")}</select></div>
    <div><label>Prop rotation</label><select name="prop">${opts(PROP_ROTATIONS, m.prop || "RH")}</select></div>
    <div><label>Engine setup</label><select name="setup">${opts(ENGINE_SETUPS, m.setup || "Single")}</select><span class="field-hint">Updates itself from how many motors are on the boat. A kicker or trolling motor does not count.</span></div>
    <div><label>Serial number (SN)</label><input name="sn" id="pfSN" value="${esc(isTempSN(m.sn) ? "" : (m.sn || ""))}" placeholder="${isTempSN(m.sn) ? esc(m.sn) + " (temporary)" : "Leave blank if you can't read it"}" oninput="liveSNCheck('${m.id || ""}')">
      <span class="field-hint">${isTempSN(m.sn) ? "Now using a temporary number. Type the real one to replace it. History stays." : "Blank? A temporary AOM-TEMP number is given."}</span></div>
    <div><label>Family</label><input name="family" value="${esc(m.family || "")}"></div>
    ${editing ? "" : `<div><label>Owner</label><select name="ownerId"><option value="">No owner for now</option>${custOptions(ownerId)}</select></div>
    <div><label>On boat</label><select name="boatId" onchange="this.form.position.value=suggestPosition(this.value)"><option value="">Loose (not on a boat)</option>${boatOpts}</select></div>
    <div><label>Position</label><select name="position">${opts(MOTOR_POSITIONS, boatId ? suggestPosition(boatId) : "Single")}</select></div>
    <div><label>Engine hours now</label><input name="hoursNow" type="number" step="0.1" placeholder="Optional"></div>`}
    <div style="grid-column:1/-1"><label>Notes</label><textarea name="notes" rows="2">${esc(m.notes || "")}</textarea></div>
  </div><div id="pfSNLive"></div>`;
}
function liveSNCheck(exceptId) {
  const v = (document.getElementById("pfSN") || {}).value || "";
  const hit = findMotorBySN(v, exceptId);
  const box = document.getElementById("pfSNLive"); if (!box) return;
  box.innerHTML = hit ? `<div class="flash-msg warn">Serial number matches <a href="#" onclick="show('motor','${hit.id}');return false">${esc(motorSpec(hit))}</a> (${esc(custNameOf(hit.currentCustomerId) || "no owner")}). Saving will show its history.</div>` : "";
}
function readMotorForm(f) {
  const o = {};
  ["year", "brand", "model", "type", "prop", "setup", "family", "notes"].forEach(k => o[k] = String(f.get(k) || "").trim());
  o.hp = f.get("hp") ? Number(f.get("hp")) : "";
  o.sn = String(f.get("sn") || "").trim().toUpperCase();
  return o;
}
function saveMotor(e, id) {
  e.preventDefault();
  const f = new FormData(e.target);
  const data = readMotorForm(f);
  if (id) return saveMotorEdit(id, data);
  const ownerId = String(f.get("ownerId") || "");
  const boatId = String(f.get("boatId") || "");
  const position = String(f.get("position") || "Single");
  const hit = findMotorBySN(data.sn);
  if (hit) {
    const box = document.getElementById("prof-dup-box");
    box.innerHTML = dupPanel("motor", hit, { custId: ownerId || (boatById(boatId) || {}).currentCustomerId, use: `useExistingMotor('${hit.id}','${ownerId}','${boatId}','${position}')`, back: "document.getElementById('prof-dup-box').innerHTML='';document.getElementById('pfSN').focus()" });
    box.scrollIntoView({ block: "center" });
    return;
  }
  const taken = positionTaken(boatId, position) || (boatId && position === "Single" && mainMotorsOn(boatId).length ? mainMotorsOn(boatId)[0] : null);
  if (taken) { profFlash(`${esc(position)} is already taken on ${esc(boatTitle(boatById(boatId)))} by ${esc(motorTitle(taken))}. Pick another position, or remove that motor first.`, "warn"); return; }
  const m = Object.assign({ id: "m-" + uid(), status: "Active", currentCustomerId: null, currentBoatId: null, position: "", owners: [], installs: [], hours: [], history: [], log: [], created: nowISO() }, data);
  if (!m.sn) m.sn = nextTempNumber("AOM-TEMP");
  plog(m, "Motor created", isTempSN(m.sn) ? "No serial number. Temporary " + m.sn + " given." : "SN " + m.sn);
  motors.push(m);
  const boatOwner = boatId ? (boatById(boatId) || {}).currentCustomerId : "";
  if (ownerId || boatOwner) setMotorOwner(m, boatOwner || ownerId, "Added", pToday());
  if (boatId) installMotor(m, boatId, position, "Added");
  const hrs = parseFloat(f.get("hoursNow"));
  if (!isNaN(hrs)) m.hours.push({ date: pToday(), hours: hrs, source: "Hour meter check", by: "AOM Shop", recordId: "" });
  save();
  show("motor", m.id);
  profFlash(isTempSN(m.sn) ? `Saved with temporary serial <strong>${esc(m.sn)}</strong>. Enter the real one later; the history stays.` : "Motor saved.");
}
function saveMotorEdit(id, data) {
  const m = motorById(id); if (!m) return;
  if (!data.sn && isTempSN(m.sn)) data.sn = m.sn;
  if (!data.sn) data.sn = nextTempNumber("AOM-TEMP");
  const hit = findMotorBySN(data.sn, id);
  if (hit) {
    const box = document.getElementById("prof-dup-box");
    box.innerHTML = dupPanel("motor", hit, { back: "document.getElementById('prof-dup-box').innerHTML='';document.getElementById('pfSN').focus()" }) + `<p class="muted-copy">Two motors cannot share one serial number. If these are the same engine, keep using the one on file. Nothing was saved.</p>`;
    box.scrollIntoView({ block: "center" });
    return;
  }
  const changed = Object.keys(data).filter(k => String(m[k] == null ? "" : m[k]) !== String(data[k] == null ? "" : data[k]));
  if (isTempSN(m.sn) && data.sn !== m.sn) {
    const old = m.sn;
    plog(m, "Real serial number entered", old + " → " + data.sn + ". History kept.");
    jobs.forEach(j => {
      let hit2 = false;
      if (j.sn === old) { j.sn = data.sn; hit2 = true; }
      (j.unitSnapshot && j.unitSnapshot.motors || []).forEach(x => { if (x.sn === old) { x.sn = data.sn; x.snTemp = false; hit2 = true; } });
      if (hit2) addHistory(j, "Serial number updated", "Temporary " + old + " replaced with the real serial number " + data.sn + ".");
    });
  }
  Object.assign(m, data);
  if (changed.length) plog(m, "Details updated", "Changed " + changed.join(", ") + ".");
  jobs.forEach(j => { if (recordMotorIds(j).includes(m.id) && stageOrder(j) < 2) recordUnitText(j); });
  save();
  show("motor", id);
  profFlash(changed.length ? "Motor saved." : "No changes.");
}

/* =====================================================================
   Boat page
   ===================================================================== */
function renderBoat(id) {
  const b = boatById(id);
  if (!b) return renderCustomers();
  const owner = custById(b.currentCustomerId);
  const ms = motorsOnBoat(b.id);
  const recs = recordsForBoat(b);
  const ownerSince = ((b.owners || []).find(o => !o.to) || {}).from;
  const back = owner ? `show('customer','${owner.id}')` : "custListTab='boats';show('customers')";
  const active = isActive(b);
  const ownerBtns = active ? [
    owner ? `<button class="btn" type="button" onclick="profAction('transferBoat','${b.id}')">Transfer to new owner</button>` : `<button class="btn" type="button" onclick="profAction('attachBoatCustomer','${b.id}')">Attach to a customer</button>`,
    owner ? `<button class="btn secondary" type="button" onclick="profAction('detachBoat','${b.id}')">Detach from ${esc(owner.name)}</button>` : "",
    `<button class="btn secondary" type="button" onclick="profAction('soldBoat','${b.id}')">Mark as sold</button>`,
    `<button class="btn secondary" type="button" onclick="profAction('retireBoat','${b.id}')">Retire</button>`
  ].join("") : `<button class="btn" type="button" onclick="profAction('reactivateBoat','${b.id}')">Put back in service</button>`;
  return `<div class="work-page prof-page" data-testid="boat-page">
    ${profHead({ back, backLabel: owner ? "Back to " + owner.name : "Back to Boats",
      crumb: `<a href="#" onclick="show('home');return false">Shop Hub</a> / <a href="#" onclick="custListTab='boats';show('customers');return false">Boats</a>${owner ? ` / <a href="#" onclick="show('customer','${owner.id}');return false">${esc(owner.name)}</a>` : ""} / ${esc(boatTitle(b))}`,
      title: `${esc(boatTitle(b))} ${statusBadge(b)}`,
      meta: `${esc([boatSpec(b), b.size].filter(Boolean).join(" · "))} · Hull # ${hullCell(b)}`,
      tools: active && owner ? `<button class="btn" type="button" onclick="newEstimateFor('${owner.id}','${b.id}')">+ New estimate for this boat</button>` : "" })}
    ${!active ? `<div class="flash-msg warn"><strong>${esc(b.status)}${b.statusDate ? " on " + esc(pDate(b.statusDate)) : ""}.</strong> ${esc(b.statusNote || "")} This boat is hidden from pickers but its history is kept.</div>` : ""}
    <div id="prof-action"></div>
    <div class="prof-grid">
      <form class="section" onsubmit="saveBoat(event,'${b.id}')"><h2>Boat details</h2>${boatFields(b, "", true)}<div id="prof-dup-box"></div>
        <div class="doc-actions" style="justify-content:flex-start;margin-top:0.7rem"><button class="btn" type="submit">Save changes</button></div></form>
      <div>
        <div class="section"><h2>Owner</h2>
          <dl class="summary-dl">
            <div><dt>Owner</dt><dd>${owner ? `<a href="#" onclick="show('customer','${owner.id}');return false">${esc(owner.name)}</a> <span class="meta">· ${esc(owner.customerNumber || "")}</span>` : `<span class="meta">No owner</span>`}</dd></div>
            ${owner ? `<div><dt>Owner since</dt><dd>${esc(ownerSince ? pDate(ownerSince) : "Unknown")}</dd></div>` : ""}
            <div><dt>Status</dt><dd>${esc(b.status || "Active")}</dd></div>
          </dl>
          <div class="prof-btns">${ownerBtns}</div>
        </div>
        <div class="section"><div class="prof-section-head"><h2>Motors (${ms.length}) ${ms.length ? `<span class="meta">· ${esc(setupLabel(b.id))}</span>` : ""}</h2>
          ${active ? `<div class="prof-unit-tools"><button class="btn secondary" type="button" onclick="show('newmotor','${b.id}')">+ New motor</button><button class="btn secondary" type="button" onclick="profAction('attachMotorToBoat','${b.id}')">Put a motor on file on this boat</button></div>` : ""}</div>
          <div class="prof-motors">${ms.length ? ms.map(m => `<div class="prof-motor-wrap">${motorRow(m)}${active ? `<button class="text-link" type="button" onclick="profAction('removeMotor','${m.id}')">Take off this boat</button>` : ""}</div>`).join("") : `<p class="muted-copy">No motor on this boat.</p>`}</div>
          ${pastInstalls(b)}
        </div>
      </div>
    </div>
    <div class="section work-table-wrap"><div style="padding:0.9rem 1rem 0"><h2>Service history (${recs.length})</h2><p class="muted-copy" style="margin:0">Every record for this boat, for every owner. It follows the boat.</p></div>${recordsTable(recs, { showCustomer: true, empty: "No work on this boat yet." })}</div>
    <div class="sections-grid prof-two">
      <div class="section"><h2>Ownership history</h2>${ownersTable(b.owners)}</div>
      <div class="section"><h2>Activity</h2>${logList(b.log)}</div>
    </div>
  </div>`;
}
function pastInstalls(b) {
  const past = [];
  motors.forEach(m => (m.installs || []).forEach(i => { if (i.boatId === b.id && i.to) past.push({ m, i }); }));
  if (!past.length) return "";
  return `<div class="prof-sub">Motors that used to be on this boat</div>${past.map(({ m, i }) => `<div class="prof-motor prof-past-row" onclick="show('motor','${m.id}')"><span>${posBadge(i.position || "Single")}</span><span><strong>${esc(motorSpec(m))}</strong></span><span class="meta">SN ${esc(m.sn)}</span><span class="meta">${esc(pDate(i.from))} – ${esc(pDate(i.to))}${i.endReason ? " · " + esc(i.endReason) : ""}</span></div>`).join("")}`;
}

/* =====================================================================
   Motor page
   ===================================================================== */
function renderMotor(id) {
  const m = motorById(id);
  if (!m) return renderCustomers();
  const owner = custById(m.currentCustomerId);
  const b = boatById(m.currentBoatId);
  const recs = recordsForMotor(m);
  const active = isActive(m);
  const lh = lastHours(m);
  const back = b ? `show('boat','${b.id}')` : (owner ? `show('customer','${owner.id}')` : "custListTab='motors';show('customers')");
  const hoursSorted = (m.hours || []).slice().sort((a, c) => String(c.date).localeCompare(String(a.date)));
  const whereBtns = active ? [
    b ? `<button class="btn" type="button" onclick="profAction('attachMotorBoat','${m.id}')">Move to another boat</button><button class="btn secondary" type="button" onclick="profAction('removeMotor','${m.id}')">Take off this boat</button>`
      : `<button class="btn" type="button" onclick="profAction('attachMotorBoat','${m.id}')">Put on a boat</button>`,
    owner ? `<button class="btn secondary" type="button" onclick="profAction('transferMotor','${m.id}')">Transfer to new owner</button><button class="btn secondary" type="button" onclick="profAction('detachMotorCustomer','${m.id}')">Detach from ${esc(owner.name)}</button>`
      : `<button class="btn secondary" type="button" onclick="profAction('attachMotorCustomer','${m.id}')">Attach to a customer</button>`,
    `<button class="btn secondary" type="button" onclick="profAction('soldMotor','${m.id}')">Mark as sold</button>`,
    `<button class="btn secondary" type="button" onclick="profAction('retireMotor','${m.id}')">Retire</button>`
  ].join("") : `<button class="btn" type="button" onclick="profAction('reactivateMotor','${m.id}')">Put back in service</button>`;
  return `<div class="work-page prof-page" data-testid="motor-page">
    ${profHead({ back, backLabel: b ? "Back to " + boatTitle(b) : (owner ? "Back to " + owner.name : "Back to Motors"),
      crumb: `<a href="#" onclick="show('home');return false">Shop Hub</a> / <a href="#" onclick="custListTab='motors';show('customers');return false">Motors</a>${owner ? ` / <a href="#" onclick="show('customer','${owner.id}');return false">${esc(owner.name)}</a>` : ""}${b ? ` / <a href="#" onclick="show('boat','${b.id}');return false">${esc(boatTitle(b))}</a>` : ""} / ${esc(motorTitle(m))}`,
      title: `${esc(motorSpec(m))} ${b ? posBadge(m.position) : `<span class="prof-loose">Loose</span>`} ${statusBadge(m)}`,
      meta: `SN ${snCell(m)} · ${esc([m.type, m.prop, m.setup].filter(Boolean).join(" · "))}${lh ? " · Last hours " + fmtHours(lh.hours) : ""}`,
      tools: active && owner ? `<button class="btn" type="button" onclick="newEstimateFor('${owner.id}','${b ? b.id : ""}')">+ New estimate</button>` : "" })}
    ${!active ? `<div class="flash-msg warn"><strong>${esc(m.status)}${m.statusDate ? " on " + esc(pDate(m.statusDate)) : ""}.</strong> ${esc(m.statusNote || "")} This motor is hidden from pickers but its history is kept.</div>` : ""}
    <div id="prof-action"></div>
    <div class="prof-grid">
      <form class="section" onsubmit="saveMotor(event,'${m.id}')"><h2>Motor details</h2>${motorFields(m, "", "", true)}<div id="prof-dup-box"></div>
        <div class="doc-actions" style="justify-content:flex-start;margin-top:0.7rem"><button class="btn" type="submit">Save changes</button></div></form>
      <div>
        <div class="section"><h2>Where it is</h2>
          <dl class="summary-dl">
            <div><dt>Owner</dt><dd>${owner ? `<a href="#" onclick="show('customer','${owner.id}');return false">${esc(owner.name)}</a>` : `<span class="meta">No owner</span>`}</dd></div>
            <div><dt>Boat</dt><dd>${b ? `<a href="#" onclick="show('boat','${b.id}');return false">${esc(boatTitle(b))}</a>` : `<span class="prof-loose">Loose (not on a boat)</span>`}</dd></div>
            ${b ? `<div><dt>Position</dt><dd>${esc(m.position || "Single")}</dd></div>` : ""}
            <div><dt>Status</dt><dd>${esc(m.status || "Active")}</dd></div>
          </dl>
          <div class="prof-btns">${whereBtns}</div>
        </div>
      </div>
    </div>
    ${engineHoursSection(m)}
    <div class="section work-table-wrap"><div style="padding:0.9rem 1rem 0"><h2>Service history (${recs.length})</h2><p class="muted-copy" style="margin:0">Every record that lists this exact engine, on any boat, for any owner.</p></div>${recordsTable(recs, { showCustomer: true, empty: "No work on this motor yet." })}</div>
    <div class="sections-grid prof-two">
      <div class="section"><h2>Boats it has been on</h2>${(m.installs || []).length ? `<table class="data-table prof-table"><thead><tr><th>Boat</th><th>Position</th><th>From</th><th>To</th><th>Why</th></tr></thead><tbody>${m.installs.slice().reverse().map(i => `<tr onclick="show('boat','${i.boatId}')"><td><strong>${esc(boatTitle(boatById(i.boatId)) || "Unknown")}</strong></td><td>${esc(i.position || "—")}</td><td>${esc(i.from ? pDate(i.from) : "—")}</td><td>${i.to ? esc(pDate(i.to)) : `<span class="prof-now">On it now</span>`}</td><td>${esc([i.reason, i.endReason].filter(Boolean).join(" → ") || "—")}</td></tr>`).join("")}</tbody></table>` : `<p class="muted-copy">Never on a boat on file.</p>`}</div>
      <div class="section"><h2>Ownership history</h2>${ownersTable(m.owners)}</div>
    </div>
    <div class="section"><h2>Activity</h2>${logList(m.log)}</div>
  </div>`;
}
/* ---------- Engine hours ---------- */
function jobServiceDate(j) {
  const done = (j.timesheets || []).filter(t => t.jobComplete).map(t => t.date).filter(Boolean).sort().pop();
  return done || (j.invoicedAt || "").slice(0, 10) || (j.schedule && j.schedule.start || "").slice(0, 10) || j.received || "";
}
function motorServiceInfo(m) {
  const done = recordsForMotor(m).filter(j => stageOrder(j) >= 3 && !j.mergedInto).map(j => {
    const ih = (j.intakeHours || []).find(h => h.motorId === m.id);
    const rd = (m.hours || []).find(h => h.recordId === j.id);
    const sn = j.unitSnapshot && (j.unitSnapshot.motors || []).find(x => x.id === m.id);
    const hrs = ih ? ih.hours : (rd ? rd.hours : (sn && sn.hours !== "" ? sn.hours : null));
    return { j, date: jobServiceDate(j), hours: hrs == null ? null : Number(hrs) };
  }).sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const last = done.pop() || null;
  const lh = lastHours(m);
  const since = last && last.hours != null && lh ? Math.max(0, Math.round((lh.hours - last.hours) * 10) / 10) : null;
  return { last, latest: lh, since };
}
function readingBy(h) { return h.by || (h.source === "Drop-off" || h.source === "Intake" ? "AOM Shop" : (h.source === "Repower" ? "AOM Shop" : "AOM Shop")); }
function engineHoursSection(m) {
  const info = motorServiceInfo(m);
  const lh = info.latest;
  const list = (m.hours || []).slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const techs = typeof TECHS !== "undefined" ? TECHS : ["AOM Shop", "Bill", "Dora", "Jeremy", "Michael"];
  const srcLabel = h => h.source === "Intake" || h.source === "Drop-off" ? "Drop-off" : (h.source || "Entered");
  const rows = list.map((h, i) => {
    const prev = list[i + 1];
    const d = prev ? Math.round((h.hours - prev.hours) * 10) / 10 : null;
    const rj = h.recordId ? jobs.find(x => x.id === h.recordId) : null;
    return `<tr${rj ? ` onclick="openWorkDoc('${rj.id}')"` : ""}>
      <td>${esc(pDate(h.date))}</td>
      <td><strong>${fmtHours(h.hours)}</strong></td>
      <td class="${d != null && d < 0 ? "balance-owed" : ""}">${d == null ? "—" : (d >= 0 ? "+" : "") + d.toLocaleString("en-US")}</td>
      <td>${esc(srcLabel(h))}${rj ? ` · <a href="#" onclick="event.stopPropagation();openWorkDoc('${rj.id}');return false">${esc(jobLabel(rj))}</a>` : ""}</td>
      <td>${esc(readingBy(h))}</td>
      <td class="meta">${esc(h.note || "")}</td>
    </tr>`;
  }).join("");
  return `<div class="section prof-hours" id="engine-hours" data-testid="engine-hours">
    <div class="prof-section-head"><h2>Engine hours</h2>
      <button class="btn" type="button" onclick="toggleHoursForm(true)" data-testid="add-reading">+ Add reading</button></div>
    <div class="hours-tiles">
      <div class="hours-tile hours-tile-main"><span class="kpi-label">Latest hours</span><strong>${lh ? Number(lh.hours).toLocaleString("en-US") : "—"}</strong><span class="meta">${lh ? esc(pDate(lh.date)) + " · " + esc(srcLabel(lh)) + " · " + esc(readingBy(lh)) : "No readings yet"}</span></div>
      <div class="hours-tile"><span class="kpi-label">Since last service</span><strong>${info.since != null ? "+" + info.since.toLocaleString("en-US") : "—"}</strong><span class="meta">${info.since != null ? "hours run since the last finished job" : (info.last ? "No hours were taken at the last service" : "No finished service on file")}</span></div>
      <div class="hours-tile"><span class="kpi-label">Last service</span><strong class="hours-tile-sm">${info.last ? esc(pDate(info.last.date)) : "—"}</strong><span class="meta">${info.last ? `<a href="#" onclick="openWorkDoc('${info.last.j.id}');return false">${esc(jobLabel(info.last.j))}</a>${info.last.hours != null ? " · at " + fmtHours(info.last.hours) : ""}` : "Shows once an invoice is made for this motor"}</span></div>
      <div class="hours-tile"><span class="kpi-label">Readings on file</span><strong class="hours-tile-sm">${list.length}</strong><span class="meta">${list.length ? "First " + esc(pDate(list[list.length - 1].date)) : "Asked for at drop-off"}</span></div>
    </div>
    <form class="prof-hours-form" id="hoursForm" onsubmit="addHoursReading(event,'${m.id}')" hidden>
      <label>Hours<input name="hours" type="number" step="0.1" min="0" required placeholder="${lh ? esc(String(lh.hours)) : "0"}"></label>
      <label>Date<input name="date" type="date" value="${pToday()}"></label>
      <label>Where it came from<select name="source">${opts(["Hour meter check", "Sea trial", "Customer told us", "Other"], "Hour meter check")}</select></label>
      <label>Entered by<select name="by">${opts(techs, "AOM Shop")}</select></label>
      <label class="hours-note">Note<input name="note" placeholder="Optional"></label>
      <div class="hours-actions"><button class="btn" type="submit">Save reading</button><button class="btn secondary" type="button" onclick="toggleHoursForm(false)">Cancel</button></div>
    </form>
    <div id="hoursWarn"></div>
    ${list.length ? `<table class="data-table prof-table hours-table"><thead><tr><th>Date</th><th>Hours</th><th>Change</th><th>Source / job</th><th>Entered by</th><th>Note</th></tr></thead><tbody>${rows}</tbody></table>`
      : `<p class="muted-copy">No hours readings yet. They are asked for at drop-off on a new estimate, or use Add reading.</p>`}
  </div>`;
}
function toggleHoursForm(on) {
  const f = document.getElementById("hoursForm"); if (!f) return;
  f.hidden = !on;
  if (on) { const i = f.querySelector("input[name=hours]"); if (i) i.focus(); }
}
function addHoursReading(e, id, force) {
  if (e) e.preventDefault();
  const m = motorById(id); if (!m) return;
  const form = e ? e.target : document.querySelector(".prof-hours-form");
  const f = new FormData(form);
  const hours = parseFloat(f.get("hours"));
  const date = String(f.get("date") || pToday());
  const note = String(f.get("note") || "").trim();
  const by = String(f.get("by") || "AOM Shop");
  if (isNaN(hours) || hours < 0) return;
  const lh = lastHours(m);
  if (lh && hours < lh.hours && !force) {
    document.getElementById("hoursWarn").innerHTML = `<div class="flash-msg warn"><strong>Hours went down.</strong> Last reading was ${fmtHours(lh.hours)} on ${esc(pDate(lh.date))}. A typo, or a new gauge? <button class="btn secondary" type="button" onclick="addHoursReading(null,'${m.id}',true)">Save it anyway</button></div>`;
    return;
  }
  m.hours.push({ date, hours, source: String(f.get("source") || "Hour meter check"), recordId: "", by, note: note || (lh && hours < lh.hours ? "Lower than last reading (confirmed)" : "") });
  plog(m, "Hours reading added", fmtHours(hours) + " on " + pDate(date) + " by " + by);
  save();
  show("motor", id);
  profFlash("Hours reading saved.");
}

/* =====================================================================
   Attach / detach / transfer / sold / retire — one panel for all
   ===================================================================== */
function profAction(kind, id) {
  const box = document.getElementById("prof-action");
  if (!box) return;
  const b = boatById(id), m = motorById(id), c = custById(id);
  const dateField = `<div><label>Date</label><input name="date" type="date" value="${pToday()}"></div>`;
  const noteField = `<div style="grid-column:1/-1"><label>Note (optional)</label><input name="note"></div>`;
  let title = "", lead = "", fields = "", go = "Confirm";
  const newCustField = `<div><label>Or a new customer (name)</label><input name="newCust" placeholder="Only if they are not on file"></div>`;
  switch (kind) {
    case "transferBoat":
      title = "Transfer " + boatTitle(b) + " to a new owner";
      lead = "The motors on this boat go with it. Old records stay with " + esc(custNameOf(b.currentCustomerId)) + ", and the boat's service history follows it to the new owner.";
      fields = `<div><label>New owner</label><select name="cust"><option value="">Pick a customer</option>${custOptions("", b.currentCustomerId)}</select></div>${newCustField}<div><label>Reason</label><select name="reason">${opts(TRANSFER_REASONS, "Sold")}</select></div>${dateField}${noteField}`;
      go = "Transfer to new owner"; break;
    case "attachBoatCustomer":
      title = "Attach " + boatTitle(b) + " to a customer"; lead = "The motors on this boat are attached too.";
      fields = `<div><label>Customer</label><select name="cust"><option value="">Pick a customer</option>${custOptions("")}</select></div>${newCustField}${dateField}${noteField}`; go = "Attach"; break;
    case "detachBoat":
      title = "Detach " + boatTitle(b) + " from " + custNameOf(b.currentCustomerId);
      lead = "The boat stays on file with no owner, and so do its motors. Use this when you don't know who owns it now. If it was sold to someone, use Transfer or Mark as sold instead.";
      fields = `${dateField}${noteField}`; go = "Detach"; break;
    case "soldBoat": case "soldMotor": {
      const x = b || m;
      title = "Mark " + (b ? boatTitle(b) : motorTitle(m)) + " as sold";
      lead = "If the buyer is an AOM customer, pick them and it becomes a transfer. Otherwise it is marked Sold and hidden from pickers. Nothing is deleted." + (b ? " Motors on the boat are marked sold with it." : "");
      fields = `<div><label>Buyer</label><select name="cust"><option value="">The buyer is not a customer</option>${custOptions("", x.currentCustomerId)}</select></div>${dateField}${noteField}`; go = "Mark as sold"; break;
    }
    case "retireBoat": case "retireMotor":
      title = "Retire " + (b ? boatTitle(b) : motorTitle(m));
      lead = (b ? "For a boat that is scrapped or gone for good." : "For an engine that is blown, scrapped, or used for parts.") + " It is hidden from pickers. Its history stays." + (m && m.currentBoatId ? " It will be taken off " + esc(boatTitle(boatById(m.currentBoatId))) + "." : "");
      fields = `${dateField}<div style="grid-column:1/-1"><label>Why</label><input name="note" placeholder="Scrapped, blown powerhead, parts only…"></div>`; go = "Retire"; break;
    case "reactivateBoat": case "reactivateMotor":
      title = "Put back in service"; lead = "It shows in pickers again. The sold or retired entry stays in its history.";
      fields = `${noteField}`; go = "Put back in service"; break;
    case "removeMotor":
      title = "Take " + motorTitle(m) + " off " + boatTitle(boatById(m.currentBoatId));
      lead = "It becomes a loose motor, still owned by " + esc(custNameOf(m.currentCustomerId) || "no one") + ".";
      fields = `<div><label>Why</label><select name="reason">${opts(["Repower", "Removed for repair", "Swapped", "Fixed a mistake", "Other"], "Repower")}</select></div>${dateField}${noteField}`; go = "Take off boat"; break;
    case "attachMotorBoat": {
      const list = boats.filter(x => isActive(x) && x.id !== m.currentBoatId);
      const mine = list.filter(x => x.currentCustomerId === m.currentCustomerId), other = list.filter(x => x.currentCustomerId !== m.currentCustomerId);
      title = (m.currentBoatId ? "Move " : "Put ") + motorTitle(m) + " on a boat";
      lead = "If the boat has a different owner, the motor's owner changes to match, and that is logged.";
      fields = `<div><label>Boat</label><select name="boat" onchange="this.form.position.value=suggestPosition(this.value)"><option value="">Pick a boat</option>${mine.length ? `<optgroup label="${esc(custNameOf(m.currentCustomerId) || "No owner")}">${mine.map(x => `<option value="${x.id}">${esc(boatTitle(x))}</option>`).join("")}</optgroup>` : ""}<optgroup label="Other boats">${other.map(x => `<option value="${x.id}">${esc(boatTitle(x))} · ${esc(custNameOf(x.currentCustomerId) || "no owner")}</option>`).join("")}</optgroup></select></div>
        <div><label>Position</label><select name="position">${opts(MOTOR_POSITIONS, "Single")}</select></div>
        <div><label>Why</label><select name="reason">${opts(["Repower", "Moved", "Fixed a mistake", "Other"], "Repower")}</select></div>${dateField}`;
      go = m.currentBoatId ? "Move motor" : "Put on boat"; break;
    }
    case "attachMotorToBoat": {
      const list = motors.filter(x => isActive(x) && x.currentBoatId !== b.id);
      const mine = list.filter(x => x.currentCustomerId === b.currentCustomerId), other = list.filter(x => x.currentCustomerId !== b.currentCustomerId);
      title = "Put a motor on file on " + boatTitle(b);
      lead = "Pick a motor that is already on file (a loose one, or one moving from another boat).";
      fields = `<div style="grid-column:span 2"><label>Motor</label><select name="motor"><option value="">Pick a motor</option>${mine.length ? `<optgroup label="${esc(custNameOf(b.currentCustomerId) || "No owner")}">${mine.map(x => `<option value="${x.id}">${esc(motorSpec(x))} · SN ${esc(x.sn)}${x.currentBoatId ? " · on " + esc(boatTitle(boatById(x.currentBoatId))) : " · loose"}</option>`).join("")}</optgroup>` : ""}<optgroup label="Other motors">${other.map(x => `<option value="${x.id}">${esc(motorSpec(x))} · SN ${esc(x.sn)} · ${esc(custNameOf(x.currentCustomerId) || "no owner")}</option>`).join("")}</optgroup></select></div>
        <div><label>Position</label><select name="position">${opts(MOTOR_POSITIONS, suggestPosition(b.id))}</select></div>
        <div><label>Why</label><select name="reason">${opts(["Repower", "Moved", "Fixed a mistake", "Other"], "Repower")}</select></div>${dateField}`;
      go = "Put on boat"; break;
    }
    case "transferMotor":
      title = "Transfer " + motorTitle(m) + " to a new owner";
      lead = (m.currentBoatId ? "It will be taken off " + esc(boatTitle(boatById(m.currentBoatId))) + " and become a loose motor for the new owner. " : "") + "Old records stay with " + esc(custNameOf(m.currentCustomerId)) + ".";
      fields = `<div><label>New owner</label><select name="cust"><option value="">Pick a customer</option>${custOptions("", m.currentCustomerId)}</select></div>${newCustField}<div><label>Reason</label><select name="reason">${opts(TRANSFER_REASONS, "Sold")}</select></div>${dateField}${noteField}`;
      go = "Transfer to new owner"; break;
    case "attachMotorCustomer":
      title = "Attach " + motorTitle(m) + " to a customer";
      fields = `<div><label>Customer</label><select name="cust"><option value="">Pick a customer</option>${custOptions("")}</select></div>${newCustField}${dateField}${noteField}`; go = "Attach"; break;
    case "detachMotorCustomer":
      title = "Detach " + motorTitle(m) + " from " + custNameOf(m.currentCustomerId);
      lead = "It stays on file with no owner." + (m.currentBoatId ? " It will also be taken off " + esc(boatTitle(boatById(m.currentBoatId))) + "." : "");
      fields = `${dateField}${noteField}`; go = "Detach"; break;
    case "attachExistingBoat": {
      const list = boats.filter(x => x.currentCustomerId !== c.id);
      title = "Attach a boat already on file to " + c.name;
      lead = "If the boat has another owner, it is transferred and the change is logged. Search by name or hull number.";
      fields = `<div style="grid-column:1/-1"><label>Boat</label><select name="boat"><option value="">Pick a boat</option>${list.map(x => `<option value="${x.id}">${esc(boatTitle(x))} · Hull ${esc(x.hullNumber)} · ${esc(custNameOf(x.currentCustomerId) || "no owner")}${isActive(x) ? "" : " · " + esc(x.status)}</option>`).join("")}</select></div><div><label>Reason</label><select name="reason">${opts(TRANSFER_REASONS, "Sold")}</select></div>${dateField}`;
      go = "Attach boat"; break;
    }
    case "attachExistingMotor": {
      const list = motors.filter(x => x.currentCustomerId !== c.id);
      title = "Attach a motor already on file to " + c.name;
      lead = "It comes over as a loose motor. Put it on a boat from the motor page.";
      fields = `<div style="grid-column:1/-1"><label>Motor</label><select name="motor"><option value="">Pick a motor</option>${list.map(x => `<option value="${x.id}">${esc(motorSpec(x))} · SN ${esc(x.sn)} · ${esc(custNameOf(x.currentCustomerId) || "no owner")}${isActive(x) ? "" : " · " + esc(x.status)}</option>`).join("")}</select></div><div><label>Reason</label><select name="reason">${opts(TRANSFER_REASONS, "Sold")}</select></div>${dateField}`;
      go = "Attach motor"; break;
    }
    default: return;
  }
  box.innerHTML = `<form class="section prof-action" onsubmit="doProfAction(event,'${kind}','${id}')" data-testid="prof-action">
    <h2>${esc(title)}</h2>${lead ? `<p class="muted-copy">${lead}</p>` : ""}
    <div class="form-grid">${fields}</div>
    <div class="doc-actions" style="justify-content:flex-start;margin-top:0.7rem"><button class="btn" type="submit">${esc(go)}</button><button class="btn secondary" type="button" onclick="document.getElementById('prof-action').innerHTML=''">Cancel</button></div>
  </form>`;
  box.scrollIntoView({ block: "nearest" });
}
function pickOrCreateCustomer(f) {
  let cid = String(f.get("cust") || "");
  const nn = String(f.get("newCust") || "").trim();
  if (!cid && nn) {
    const ex = customers.find(c => c.name.toLowerCase() === nn.toLowerCase());
    if (ex) cid = ex.id;
    else { const c = { id: "c-" + uid(), customerNumber: nextCustomerNumber(), name: nn, phone: "", email: "", address: "", notes: "", created: nowISO(), log: [] }; plog(c, "Customer created", "From a transfer."); customers.push(c); cid = c.id; }
  }
  return cid;
}
function setStatus(x, status, date, note) {
  x.status = status; x.statusDate = status === "Active" ? "" : date; x.statusNote = note || "";
}
function doProfAction(e, kind, id) {
  e.preventDefault();
  const f = new FormData(e.target);
  const date = String(f.get("date") || pToday());
  const note = String(f.get("note") || "").trim();
  const reason = String(f.get("reason") || "");
  const b = boatById(id), m = motorById(id), c = custById(id);
  const fail = msg => { profFlash(msg, "warn"); };
  let goTo = null, msg = "Saved.";
  switch (kind) {
    case "transferBoat": case "attachBoatCustomer": {
      const cid = pickOrCreateCustomer(f); if (!cid) return fail("Pick a customer, or type a new customer's name.");
      setBoatOwner(b, cid, kind === "transferBoat" ? reason : "Attached", date, note); goTo = ["boat", b.id];
      msg = kind === "transferBoat" ? "Transferred to " + esc(custNameOf(cid)) + ". The motors went with it." : "Attached to " + esc(custNameOf(cid)) + "."; break;
    }
    case "detachBoat": setBoatOwner(b, null, "Detached", date, note); goTo = ["boat", b.id]; msg = "Detached. The boat is on file with no owner."; break;
    case "soldBoat": case "soldMotor": {
      const x = b || m; const cid = String(f.get("cust") || "");
      if (cid) { if (b) setBoatOwner(b, cid, "Sold", date, note); else { if (m.currentBoatId) installMotor(m, null, "", "Sold separately", date); setMotorOwner(m, cid, "Sold", date, note); } msg = "Sold to " + esc(custNameOf(cid)) + ". Recorded as a transfer."; }
      else {
        const prevOwner = x.currentCustomerId;
        if (b) {
          closeOpen(b.owners, date, "Sold"); b.currentCustomerId = null; setStatus(b, "Sold", date, note || "Buyer is not an AOM customer."); plog(b, "Marked as sold", (prevOwner ? "Was owned by " + custNameOf(prevOwner) + ". " : "") + (note || "Buyer is not an AOM customer."));
          motorsOnBoat(b.id, true).forEach(mm => { closeOpen(mm.owners, date, "Sold with boat"); mm.currentCustomerId = null; setStatus(mm, "Sold", date, "Went with " + boatTitle(b) + "."); plog(mm, "Marked as sold", "Went with " + boatTitle(b) + "."); });
          const pc = custById(prevOwner); if (pc) plog(pc, "Boat sold", boatTitle(b) + (note ? " · " + note : ""));
        } else {
          if (m.currentBoatId) installMotor(m, null, "", "Sold", date);
          closeOpen(m.owners, date, "Sold"); m.currentCustomerId = null; setStatus(m, "Sold", date, note || "Buyer is not an AOM customer."); plog(m, "Marked as sold", (prevOwner ? "Was owned by " + custNameOf(prevOwner) + ". " : "") + (note || ""));
        }
        msg = "Marked as sold. It is hidden from pickers; its history stays.";
      }
      goTo = [b ? "boat" : "motor", x.id]; break;
    }
    case "retireBoat": setStatus(b, "Retired", date, note); plog(b, "Retired", note); goTo = ["boat", b.id]; msg = "Retired. Its history stays."; break;
    case "retireMotor": if (m.currentBoatId) installMotor(m, null, "", "Retired", date); setStatus(m, "Retired", date, note); plog(m, "Retired", note); goTo = ["motor", m.id]; msg = "Retired. Its history stays."; break;
    case "reactivateBoat": case "reactivateMotor": { const x = b || m; plog(x, "Back in service", "Was " + x.status + (note ? ". " + note : ".")); setStatus(x, "Active", "", ""); goTo = [b ? "boat" : "motor", x.id]; msg = "Back in service. Attach an owner if it has one."; break; }
    case "removeMotor": { const bid = m.currentBoatId; installMotor(m, null, "", reason, date); goTo = ["boat", bid]; msg = esc(motorTitle(m)) + " is now a loose motor."; break; }
    case "attachMotorBoat": case "attachMotorToBoat": {
      const mm = kind === "attachMotorBoat" ? m : motorById(String(f.get("motor") || ""));
      const bid = kind === "attachMotorBoat" ? String(f.get("boat") || "") : b.id;
      const pos = String(f.get("position") || "Single");
      if (!mm) return fail("Pick a motor.");
      if (!bid) return fail("Pick a boat.");
      const taken = positionTaken(bid, pos, mm.id);
      if (taken) return fail(`${esc(pos)} is already taken by ${esc(motorTitle(taken))}. Pick another position, or take that motor off first.`);
      if (mainMotorsOn(bid).filter(x => x.id !== mm.id).length >= 1 && pos === "Single") return fail("This boat already has a motor. Pick a position like Port or Starboard, or Kicker.");
      if (!isActive(mm)) { setStatus(mm, "Active", "", ""); plog(mm, "Back in service", ""); }
      installMotor(mm, bid, pos, reason, date);
      goTo = kind === "attachMotorBoat" ? ["motor", mm.id] : ["boat", bid]; msg = esc(motorTitle(mm)) + " is on " + esc(boatTitle(boatById(bid))) + " (" + esc(pos) + ")."; break;
    }
    case "transferMotor": case "attachMotorCustomer": {
      const cid = pickOrCreateCustomer(f); if (!cid) return fail("Pick a customer, or type a new customer's name.");
      if (m.currentBoatId && (boatById(m.currentBoatId) || {}).currentCustomerId !== cid) installMotor(m, null, "", "Owner change", date);
      setMotorOwner(m, cid, kind === "transferMotor" ? reason : "Attached", date, note); goTo = ["motor", m.id]; msg = "Now owned by " + esc(custNameOf(cid)) + "."; break;
    }
    case "detachMotorCustomer": if (m.currentBoatId) installMotor(m, null, "", "Detached from customer", date); setMotorOwner(m, null, "Detached", date, note); goTo = ["motor", m.id]; msg = "Detached. The motor is on file with no owner."; break;
    case "attachExistingBoat": {
      const bb = boatById(String(f.get("boat") || "")); if (!bb) return fail("Pick a boat.");
      if (!isActive(bb)) { plog(bb, "Back in service", "Was " + bb.status + "."); setStatus(bb, "Active", "", ""); motorsOnBoat(bb.id, true).forEach(mm => { if (!isActive(mm) && mm.status === "Sold") setStatus(mm, "Active", "", ""); }); }
      setBoatOwner(bb, c.id, bb.currentCustomerId ? reason : "Attached", date); goTo = ["customer", c.id]; msg = esc(boatTitle(bb)) + " is attached to " + esc(c.name) + "."; break;
    }
    case "attachExistingMotor": {
      const mm = motorById(String(f.get("motor") || "")); if (!mm) return fail("Pick a motor.");
      if (!isActive(mm)) { plog(mm, "Back in service", "Was " + mm.status + "."); setStatus(mm, "Active", "", ""); }
      if (mm.currentBoatId) installMotor(mm, null, "", "Owner change", date);
      setMotorOwner(mm, c.id, mm.currentCustomerId ? reason : "Attached", date); goTo = ["customer", c.id]; msg = esc(motorTitle(mm)) + " is attached to " + esc(c.name) + " as a loose motor."; break;
    }
  }
  save();
  if (goTo) show(goTo[0], goTo[1]);
  profFlash(msg);
}

/* =====================================================================
   New Estimate: customer → boat → motors (with hours at drop-off)
   ===================================================================== */
function estUnitPickerHTML() {
  const custId = estPick.custId;
  const c = custById(custId);
  const myBoats = custId ? boats.filter(b => b.currentCustomerId === custId && isActive(b)) : [];
  const b = boatById(estPick.boatId);
  const onBoat = b ? motorsOnBoat(b.id) : [];
  const loose = custId ? motors.filter(m => m.currentCustomerId === custId && isActive(m) && !m.currentBoatId) : [];
  const extra = estPick.extraMotorIds.map(motorById).filter(Boolean).filter(m => !onBoat.includes(m) && !loose.includes(m));
  const motorChoice = (m, checked, tag) => {
    const lh = lastHours(m);
    return `<label class="est-motor">
      <input type="checkbox" name="estMotorIds" value="${m.id}" ${checked ? "checked" : ""}>
      <span>${posBadge(tag || m.position || "Single")}</span>
      <span><strong>${esc(motorSpec(m))}</strong><span class="meta"> · SN ${esc(m.sn)}${isTempSN(m.sn) ? " (temporary)" : ""}</span></span>
      <span class="est-hours"><input name="hrs_${m.id}" type="number" step="0.1" placeholder="${lh ? esc(String(lh.hours)) : "Hours"}" title="${lh ? "Last reading " + esc(String(lh.hours)) + " on " + esc(pDate(lh.date)) : "No reading yet"}" oninput="estHoursCheck(this,'${m.id}')" aria-label="Engine hours now"><span class="meta">hrs now</span></span>
      <span class="est-hours-warn" id="hw_${m.id}"></span>
    </label>`;
  };
  const boatCards = myBoats.map(x => {
    return `<button type="button" class="est-boat${x.id === estPick.boatId ? " on" : ""}" onclick="estPickBoat('${x.id}')"><strong>${esc(boatTitle(x))}</strong><span class="meta">${esc([boatSpec(x), setupLabel(x.id)].filter(Boolean).join(" · "))}</span><span class="meta prof-mono">${esc(x.hullNumber)}</span></button>`;
  }).join("");
  return `
    <div class="est-unit">
      <div class="est-col">
        <label>Boat</label>
        ${c ? `<div class="est-boats">${boatCards}
          <button type="button" class="est-boat est-boat-ghost${!estPick.boatId && !estPick.newBoat ? " on" : ""}" onclick="estPickBoat('')"><strong>No boat</strong><span class="meta">Motor only, or add later</span></button>
          <button type="button" class="est-boat est-boat-ghost${estPick.newBoat ? " on" : ""}" onclick="estPick.newBoat=true;estPick.boatId='';refreshEstUnit()"><strong>+ New boat</strong><span class="meta">Not on file yet</span></button>
        </div>` : `<p class="muted-copy">Pick a customer to see their boats and motors. You can still add a new boat and motor here.</p>
          <div class="est-boats"><button type="button" class="est-boat est-boat-ghost${estPick.newBoat ? " on" : ""}" onclick="estPick.newBoat=true;refreshEstUnit()"><strong>+ New boat</strong><span class="meta">Not on file yet</span></button></div>`}
        ${estPick.newBoat ? `<div class="form-grid est-new">
          <div><label>Boat name</label><input name="nb_name" placeholder="Scout 185"></div>
          <div><label>Year</label><input name="nb_year"></div>
          <div><label>Brand</label><input name="nb_brand"></div>
          <div><label>Model</label><input name="nb_model"></div>
          <div><label>Hull number</label><input name="nb_hull" placeholder="Blank = temporary AOM-HULL #" oninput="estDupCheck('boat',this.value)"></div>
        </div><div id="estBoatDup"></div>` : ""}
      </div>
      <div class="est-col">
        <label>Motors on this record</label>
        ${onBoat.length ? `<div class="est-motors">${onBoat.map(m => motorChoice(m, !isAux(m), onBoat.length > 1 || isAux(m) ? m.position : "On boat")).join("")}</div>` : (b ? `<p class="muted-copy">No motor on ${esc(boatTitle(b))} yet.</p>` : "")}
        ${loose.length ? `<div class="est-sub">Loose motors for ${esc(c.name)}</div><div class="est-motors">${loose.map(m => motorChoice(m, false, "Loose")).join("")}</div>` : ""}
        ${extra.length ? `<div class="est-sub">Matched by serial number</div><div class="est-motors">${extra.map(m => motorChoice(m, true, "On file")).join("")}</div>` : ""}
        <button type="button" class="text-link" onclick="estPick.newMotor=!estPick.newMotor;refreshEstUnit()">${estPick.newMotor ? "− Hide new motor" : "+ New motor (not on file yet)"}</button>
        ${estPick.newMotor ? `<div class="form-grid est-new">
          <div><label>Brand</label><input name="nm_brand" placeholder="Yamaha"></div>
          <div><label>Model</label><input name="nm_model"></div>
          <div><label>Year</label><input name="nm_year"></div>
          <div><label>HP</label><input name="nm_hp" type="number"></div>
          <div><label>Serial number</label><input name="nm_sn" id="estNewSN" placeholder="Blank = temporary AOM-TEMP #" oninput="estDupCheck('motor',this.value)"></div>
          <div><label>Position</label><select name="nm_pos">${opts(MOTOR_POSITIONS, b ? suggestPosition(b.id) : "Single")}</select></div>
          <div><label>Engine hours now</label><input name="nm_hours" type="number" step="0.1"></div>
        </div><div id="estMotorDup"></div>` : ""}
        <p class="field-hint">Check the hour meter at drop-off. It is saved on each motor's hours log.</p>
      </div>
    </div>`;
}
function refreshEstUnit() {
  const box = document.getElementById("estUnitPicker");
  if (box) box.innerHTML = estUnitPickerHTML();
  const hid = document.getElementById("estBoatId"); if (hid) hid.value = estPick.boatId || "";
}
function estPickBoat(id) { estPick.boatId = id || ""; estPick.newBoat = false; refreshEstUnit(); }
function estHoursCheck(input, motorId) {
  const m = motorById(motorId); const el = document.getElementById("hw_" + motorId);
  if (!m || !el) return;
  const v = parseFloat(input.value); const lh = lastHours(m);
  el.textContent = lh && !isNaN(v) && v < lh.hours ? "Lower than the last reading (" + lh.hours + "). Typo or new gauge?" : "";
}
function estDupCheck(kind, val) {
  const box = document.getElementById(kind === "boat" ? "estBoatDup" : "estMotorDup"); if (!box) return;
  const hit = kind === "boat" ? findBoatByHull(val) : findMotorBySN(val);
  box.innerHTML = hit ? dupPanel(kind, hit, { custId: estPick.custId, use: kind === "boat" ? `estUseBoat('${hit.id}')` : `estUseMotor('${hit.id}')` }) : "";
}
function estUseBoat(id) { estPick.newBoat = false; estPick.boatId = id; refreshEstUnit(); }
function estUseMotor(id) { estPick.newMotor = false; if (!estPick.extraMotorIds.includes(id)) estPick.extraMotorIds.push(id); refreshEstUnit(); }

// Hook the customer picker in work.js so the boat/motor picker follows it.
refreshEstBoatOptions = function(custId) {
  estPick = { custId: custId || "", boatId: "", newBoat: false, newMotor: false, extraMotorIds: [] };
  const mine = boats.filter(b => b.currentCustomerId === custId && isActive(b));
  if (mine.length === 1) estPick.boatId = mine[0].id;
  refreshEstUnit();
};
refreshEstMotorOptions = function() { /* handled by the unit picker */ };

const _renderNewProf = renderNew;
renderNew = function() {
  estPick = { custId: "", boatId: "", newBoat: false, newMotor: false, extraMotorIds: [] };
  return _renderNewProf();
};

function applyEstimateUnit(j, f) {
  const custId = j.customerId || "";
  const today = pToday();
  const notes = [];
  let boatId = String(f.get("boatId") || "");
  // New boat
  const nb = { name: String(f.get("nb_name") || "").trim(), year: String(f.get("nb_year") || "").trim(), brand: String(f.get("nb_brand") || "").trim(), model: String(f.get("nb_model") || "").trim(), hullNumber: String(f.get("nb_hull") || "").trim().toUpperCase() };
  if (nb.name || nb.brand || nb.model || nb.hullNumber) {
    const hit = findBoatByHull(nb.hullNumber);
    if (hit) { boatId = hit.id; notes.push("Hull number matched " + boatTitle(hit) + " on file; used that boat."); if (custId && hit.currentCustomerId !== custId) notes.push("That boat is on file under " + (custNameOf(hit.currentCustomerId) || "no owner") + ". Check ownership."); }
    else {
      const b = Object.assign({ id: "b-" + uid(), size: "", keysCode: "", location: "Shop", trailerStatus: "", notes: "", status: "Active", currentCustomerId: null, owners: [], history: [], log: [], created: nowISO() }, nb);
      if (!b.name) b.name = [b.brand, b.model].filter(Boolean).join(" ") || "Boat";
      if (!b.hullNumber) b.hullNumber = nextTempNumber("AOM-HULL");
      plog(b, "Boat created", "From " + jobLabel(j) + (isTempHull(b.hullNumber) ? ". Temporary " + b.hullNumber + " given." : "."));
      boats.push(b);
      if (custId) setBoatOwner(b, custId, "Added at drop-off", today);
      boatId = b.id;
    }
  }
  const ids = f.getAll("estMotorIds").map(String);
  // New motor
  const nm = { brand: String(f.get("nm_brand") || "").trim(), model: String(f.get("nm_model") || "").trim(), year: String(f.get("nm_year") || "").trim(), hp: f.get("nm_hp") ? Number(f.get("nm_hp")) : "", sn: String(f.get("nm_sn") || "").trim().toUpperCase() };
  if (nm.brand || nm.model || nm.sn) {
    const hit = findMotorBySN(nm.sn);
    let m = hit;
    if (hit) { notes.push("Serial number matched " + motorSpec(hit) + " on file; used that motor."); if (custId && hit.currentCustomerId !== custId) notes.push("That motor is on file under " + (custNameOf(hit.currentCustomerId) || "no owner") + ". Check ownership."); }
    else {
      m = Object.assign({ id: "m-" + uid(), type: "Outboard", prop: "RH", setup: "Single", family: "", notes: "", position: "", status: "Active", currentCustomerId: null, currentBoatId: null, owners: [], installs: [], hours: [], history: [], log: [], created: nowISO() }, nm);
      if (!m.sn) m.sn = nextTempNumber("AOM-TEMP");
      plog(m, "Motor created", "From " + jobLabel(j) + (isTempSN(m.sn) ? ". Temporary " + m.sn + " given." : "."));
      motors.push(m);
      if (custId) setMotorOwner(m, custId, "Added at drop-off", today);
      if (boatId) { const pos = String(f.get("nm_pos") || "Single"); installMotor(m, boatId, positionTaken(boatId, pos) ? suggestPosition(boatId) : (mainMotorsOn(boatId).length && pos === "Single" ? suggestPosition(boatId) : pos), "Added at drop-off", today); }
      const h = parseFloat(f.get("nm_hours"));
      if (!isNaN(h)) f.set("hrs_" + m.id, String(h));
    }
    if (m && !ids.includes(m.id)) ids.push(m.id);
  }
  j.boatId = boatId || "";
  j.motorIds = ids;
  j.motorId = ids[0] || "";
  j.intakeHours = [];
  ids.forEach(mid => {
    const m = motorById(mid); if (!m) return;
    const h = parseFloat(f.get("hrs_" + mid));
    if (isNaN(h)) return;
    const lh = lastHours(m);
    m.hours = m.hours || [];
    m.hours.push({ date: today, hours: h, source: "Drop-off", by: "AOM Shop", recordId: j.id, note: lh && h < lh.hours ? "Lower than last reading" : "" });
    plog(m, "Hours at drop-off", fmtHours(h) + " · " + jobLabel(j));
    j.intakeHours.push({ motorId: mid, hours: h });
  });
  recordUnitText(j);
  const b = boatById(j.boatId);
  if (b || ids.length) addHistory(j, "Boat and motors attached", [b ? boatTitle(b) : "", ids.map(motorById).filter(Boolean).map(m => (ids.length > 1 ? m.position + ": " : "") + motorSpec(m) + (j.intakeHours.find(x => x.motorId === m.id) ? " (" + fmtHours(j.intakeHours.find(x => x.motorId === m.id).hours) + ")" : "")).join(", ")].filter(Boolean).join(" · ") + (notes.length ? " " + notes.join(" ") : ""));
}
const _createQuoteProf = createQuote;
createQuote = function(e) {
  const f = new FormData(e.target);
  const before = jobs.map(x => x.id);
  _createQuoteProf(e);
  const j = jobs.find(x => !before.includes(x.id));
  if (!j) return;
  applyEstimateUnit(j, f);
  save();
  show("job", j.id);
};

/* =====================================================================
   Record page: boat and motors block, change picker, snapshot
   ===================================================================== */
function recordUnitTitle(j) {
  const u = recordUnit(j);
  const hasB = !!u.boat || (!u.motors.length && !!j.boat), n = u.motors.length || (j.motor && !u.boat ? 1 : 0);
  if (hasB && n) return n > 1 ? "Customer, boat, and motors" : "Customer, boat, and motor";
  if (hasB) return "Customer and boat";
  if (n) return n > 1 ? "Customer and motors" : "Customer and motor";
  return "Customer";
}
function recordUnitRows(j) {
  const u = recordUnit(j);
  const b = u.boat;
  if (!b && !u.motors.length) {
    if (j.boat || j.motor) return (j.boat ? `<div><dt>Boat</dt><dd>${esc(j.boat)}</dd></div>` : "") + (j.motor ? `<div><dt>Motor</dt><dd>${esc(j.motor)}${j.sn ? `<div class="meta">SN ${esc(j.sn)}</div>` : ""}</dd></div>` : "");
    return `<div><dt>Boat / motor</dt><dd class="meta">None on this record (parts or counter work)</dd></div>`;
  }
  const boatRow = b ? `<div><dt>Boat</dt><dd><a href="#" onclick="show('boat','${b.id}');return false">${esc(b.name || boatSpec(b))}</a>${boatSpec(b) && b.name ? `<span class="meta"> · ${esc(boatSpec(b))}</span>` : ""}</dd></div>
    ${b.hullNumber ? `<div><dt>Hull #</dt><dd><span class="prof-mono">${esc(b.hullNumber)}</span>${b.hullTemp || isTempHull(b.hullNumber) ? " " + tempBadge("hull #") : ""}</dd></div>` : ""}` : "";
  const label = m => u.motors.length > 1 || AUX_POSITIONS.includes(m.position) ? esc(m.position || "Motor") + (AUX_POSITIONS.includes(m.position) ? "" : " motor") : (b ? "Motor" : "Motor (loose)");
  const motorRows = u.motors.map(m => `<div><dt>${label(m)}</dt><dd><a href="#" onclick="show('motor','${m.id}');return false">${esc(motorSpec(m))}</a>
      <div class="meta">SN <span class="prof-mono">${esc(m.sn || "—")}</span>${m.snTemp || isTempSN(m.sn) ? " " + tempBadge("serial") : ""}${m.hours !== "" && m.hours != null ? " · " + fmtHours(m.hours) : ""}${m.family ? " · Family " + esc(m.family) : ""}</div></dd></div>`).join("");
  const snapNote = u.snap ? `<div><dt></dt><dd class="meta prof-snap">Boat and motor details saved with this record ${esc(fmtDate(u.takenAt))}. Later changes to the profiles do not change it.</dd></div>` : "";
  return boatRow + motorRows + snapNote;
}
function recordUnitEditor(j) {
  if (stageOrder(j) >= 2) return "";
  const custId = j.customerId;
  const myBoats = custId ? boats.filter(b => b.currentCustomerId === custId && isActive(b)) : boats.filter(isActive);
  const cand = motors.filter(m => isActive(m) && (!custId || m.currentCustomerId === custId));
  const ids = recordMotorIds(j);
  return `<details class="prof-rec-edit"><summary>Change boat or motors</summary>
    <form onsubmit="saveRecordUnit(event,'${j.id}')">
      <label>Boat</label><select name="boatId" onchange="recUnitBoatChanged(this)"><option value="">No boat</option>${myBoats.map(b => `<option value="${b.id}" ${b.id === j.boatId ? "selected" : ""}>${esc(boatTitle(b))}</option>`).join("")}</select>
      <label>Motors</label><div class="est-motors">${cand.map(m => `<label class="est-motor est-motor-sm" data-boat="${m.currentBoatId || ""}"><input type="checkbox" name="motorIds" value="${m.id}" ${ids.includes(m.id) ? "checked" : ""}><span>${posBadge(m.currentBoatId ? (m.position || "Single") : "Loose")}</span><span>${esc(motorSpec(m))} <span class="meta">SN ${esc(m.sn)}</span></span></label>`).join("") || `<p class="muted-copy">No motors on file for this customer.</p>`}</div>
      <div class="doc-actions" style="justify-content:flex-start;margin-top:0.4rem"><button class="btn secondary" type="submit">Save boat and motors</button></div>
    </form></details>`;
}
function recUnitBoatChanged(sel) {
  const form = sel.form;
  form.querySelectorAll(".est-motor-sm").forEach(l => { const cb = l.querySelector("input"); cb.checked = !!sel.value && l.dataset.boat === sel.value; });
}
function saveRecordUnit(e, id) {
  e.preventDefault();
  const j = jobs.find(x => x.id === id); if (!j) return;
  const f = new FormData(e.target);
  j.boatId = String(f.get("boatId") || "");
  j.motorIds = f.getAll("motorIds").map(String);
  j.motorId = j.motorIds[0] || "";
  if (!j.boatId) { j.boat = ""; }
  if (!j.motorIds.length) { j.motor = ""; j.sn = ""; }
  recordUnitText(j);
  addHistory(j, "Boat and motors changed", [j.boat, j.motor].filter(Boolean).join(" · ") || "None");
  save();
  show("job", id);
}
const _promoteSOProf = promoteToSalesOrder;
promoteToSalesOrder = function(id) {
  const j0 = jobs.find(x => x.id === id);
  const was = j0 ? docStage(j0) : "";
  _promoteSOProf(id);
  const j = jobs.find(x => x.id === id);
  if (j && was !== "Sales Order" && docStage(j) === "Sales Order") {
    j.unitSnapshot = takeUnitSnapshot(j);
    if (j.unitSnapshot) {
      addHistory(j, "Boat and motor details saved", "A copy of the boat and motor details was saved with this sales order, so a later repower or sale does not change it.");
      save();
      show("job", id);
    }
  }
};

/* =====================================================================
   Invoice: read the saved copy, list every motor
   ===================================================================== */
if (typeof invFindBoat === "function") {
  invFindBoat = function(j) {
    const u = recordUnit(j);
    if (u.boat) return u.boat;
    const name = String(j.boat || "").trim().toLowerCase();
    return name ? boats.find(b => String(b.name || "").trim().toLowerCase() === name) || null : null;
  };
  invFindMotor = function(j) { const u = recordUnit(j); return u.motors[0] || null; };
}
function invRecordMotorList(j) { return recordUnit(j).motors; }

/* =====================================================================
   Boot: migrate, routing, reset
   ===================================================================== */
try { migrateProfiles(); } catch (err) { console.error("Profile migration failed", err); }

const _resetSeedProf = resetSeed;
resetSeed = function(force) {
  const before = jobs;
  const r = _resetSeedProf(force);
  if (jobs !== before) {           // the reset really happened (not cancelled)
    try { localStorage.removeItem("aom_profiles_v"); } catch (e) { /* ignore */ }
    custListTab = "customers"; custListFilter = ""; custListSearch = "";
    migrateProfiles();
    if (typeof ensureDocShape === "function") jobs.forEach(ensureDocShape);
    save();
    show("home");
  }
  return r;
};

const _showProf = show;
show = function(view, id) {
  if (view !== "customer") profEditContact = false;
  _showProf(view, id);
  if (["customer", "newcustomer", "boat", "newboat", "motor", "newmotor"].includes(view)) setActiveNav("customers");
  if (view === "customers") setTimeout(filterProfileList, 0);
};

// The print view renders as soon as invoice.js loads; draw it again with the saved boat/motor copy.
if (document.body && document.body.dataset.view === "print" && typeof window.invRerender === "function") {
  try { window.invRerender(); } catch (e) { console.warn("Invoice re-render skipped", e); }
}
