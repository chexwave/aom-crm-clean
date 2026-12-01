/* American Outboard Motors — Techs page and job assignment bar */

const DOW_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const DOW_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

let techDetailTab = "jobs";
let techAdding = false;

function techRecords(includeInactive) {
  if (typeof companyTechRecords === "function") return companyTechRecords(!!includeInactive);
  return (typeof shopTechs === "function" ? shopTechs(!!includeInactive) : []).map(name => ({ id: name, name, active: true, color: "#0B1F3A" }));
}
function techBy(idOrName) {
  if (typeof findCompanyTech === "function") return findCompanyTech(idOrName);
  return techRecords(true).find(t => t.id === idOrName || t.name === idOrName) || null;
}
function techColor(idOrName) {
  const t = techBy(idOrName);
  return (t && t.color) || "#0B1F3A";
}
function techDot(idOrName, cls) {
  return `<span class="tech-dot ${cls || ""}" style="background:${esc(techColor(idOrName))}" title="${esc((techBy(idOrName) || {}).name || idOrName || "")}"></span>`;
}

function isPoolTech(name) {
  return !name || String(name).trim() === "AOM Shop";
}

function jobHasTech(j, name) {
  if (!j || !name) return false;
  if (j.assignedTo === name) return true;
  return (j.labor || []).some(l => l && l.tech === name);
}

function openJobsForTech(name) {
  return (jobs || []).filter(j => {
    if (j.mergedInto) return false;
    const stage = docStage(j);
    if (stage === "Archive" || stage === "Invoice") return false;
    if (j.jobComplete || (j.timesheets || []).some(t => t.jobComplete)) return false;
    return jobHasTech(j, name);
  });
}

function techWeekStart(d) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const day = x.getDay();
  x.setDate(x.getDate() + (day === 0 ? -6 : 1 - day));
  return x;
}
function isoDateOnly(v) {
  if (!v) return "";
  const s = String(v);
  if (s.length >= 10 && /^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const d = new Date(s);
  if (isNaN(d)) return "";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
function scheduleDurationHours(sch) {
  if (!sch) return 0;
  if (sch.durationHours != null && sch.durationHours !== "" && !isNaN(parseFloat(sch.durationHours))) {
    return Math.max(0, parseFloat(sch.durationHours));
  }
  if (sch.start && sch.end) {
    const a = new Date(sch.start.length <= 16 ? sch.start : sch.start);
    const b = new Date(sch.end.length <= 16 ? sch.end : sch.end);
    if (!isNaN(a) && !isNaN(b) && b > a) return (b - a) / 3600000;
  }
  return 0;
}
function quotedHoursForTech(j, name) {
  const lines = j.labor || [];
  const mine = lines.filter(l => l && l.tech === name);
  const source = mine.length ? mine : (j.assignedTo === name ? lines.filter(l => !l.tech || l.tech === name) : []);
  return source.reduce((s, l) => s + (typeof quotedHours === "function" ? quotedHours(l) : (parseFloat(l.hours) || 0)), 0);
}
function techScheduledHoursThisWeek(name, fromDate) {
  const start = techWeekStart(fromDate || new Date());
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 7);
  const startKey = isoDateOnly(start);
  const endKey = isoDateOnly(end);
  let hrs = 0;
  (jobs || []).forEach(j => {
    if (j.mergedInto) return;
    const stage = docStage(j);
    if (stage === "Archive" || stage === "Estimate") return;
    if (!jobHasTech(j, name) && j.assignedTo !== name) return;
    const sch = j.schedule || {};
    if (!sch.start) return;
    const key = isoDateOnly(sch.start);
    if (key < startKey || key >= endKey) return;
    let d = scheduleDurationHours(sch);
    if (!d) d = quotedHoursForTech(j, name) || 0;
    hrs += d;
  });
  return Math.round(hrs * 100) / 100;
}
function techLoggedHours(name, job) {
  let hrs = 0;
  const list = job ? [job] : (jobs || []);
  list.forEach(j => {
    (j.timesheets || []).forEach(t => {
      if (t.tech === name || (!t.tech && j.assignedTo === name)) hrs += parseFloat(t.hours) || 0;
    });
  });
  return Math.round(hrs * 100) / 100;
}

function assignmentStatus(j) {
  if (!j) return "Not scheduled";
  const stage = docStage(j);
  if (j.jobComplete || (j.timesheets || []).some(t => t.jobComplete) || stage === "Invoice" || stage === "Archive") return "Complete";
  if (j.schedule && j.schedule.tentative) return "Tentative";
  if (j.assignedTo && j.schedule && j.schedule.start) {
    const day = isoDateOnly(j.schedule.start);
    const today = isoDateOnly(new Date());
    if (day > today) return "Scheduled";
    if (stage === "Sales Order") return "In Progress";
    return "Scheduled";
  }
  return "Not scheduled";
}
function assignmentBadgeClass(status) {
  if (status === "Complete") return "asg-ok";
  if (status === "In Progress") return "asg-go";
  if (status === "Scheduled") return "asg-set";
  if (status === "Tentative") return "asg-warn";
  return "asg-miss";
}

function timeToMin(hhmm) {
  if (!hhmm) return null;
  const parts = String(hhmm).split(":");
  const h = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10) || 0;
  if (isNaN(h)) return null;
  return h * 60 + m;
}
function minToTime(n) {
  const x = Math.max(0, Math.round(n));
  return String(Math.floor(x / 60) % 24).padStart(2, "0") + ":" + String(x % 60).padStart(2, "0");
}
function fmtClock(hhmm) {
  const n = timeToMin(hhmm);
  if (n == null) return "";
  const h = Math.floor(n / 60);
  const m = n % 60;
  const h12 = h % 12 || 12;
  return h12 + ":" + String(m).padStart(2, "0") + " " + (h < 12 ? "AM" : "PM");
}
function fmtNiceDate(dateStr) {
  if (!dateStr) return "";
  const d = new Date(isoDateOnly(dateStr) + "T12:00:00");
  if (isNaN(d)) return String(dateStr);
  return d.toLocaleDateString("en-US", { timeZone: "America/New_York", weekday: "short", month: "short", day: "numeric", year: "numeric" });
}
function isAnyTimeSchedule(sch) {
  if (!sch || !sch.start) return true;
  if (sch.window === "any" || sch.window === "anytime" || sch.window === "all-day" || sch.allDay) return true;
  if (sch.window === "timed" || sch.window === "custom" || sch.window === "morning" || sch.window === "afternoon") return false;
  const s = String(sch.start);
  return !(s.indexOf("T") > 0 && s.length > 11);
}
function detectScheduleWindow(sch) {
  if (!sch || !sch.start) return { window: "any", date: "", time: "", endTime: "", hours: "" };
  const date = isoDateOnly(sch.start);
  const hasT = String(sch.start).indexOf("T") > 0 && String(sch.start).length > 11;
  const time = hasT ? String(sch.start).slice(11, 16) : "";
  const endT = sch.end ? String(sch.end).slice(11, 16) : "";
  const dur = scheduleDurationHours(sch);
  if (isAnyTimeSchedule(sch)) return { window: "any", date, time: "", endTime: "", hours: dur || "" };
  return { window: "timed", date, time, endTime: endT, hours: dur || "" };
}
function fmtSchedule(sch) {
  if (!sch || !sch.start) return "Not scheduled";
  const date = fmtNiceDate(sch.start);
  if (isAnyTimeSchedule(sch)) return date + " · Any time that day";
  const det = detectScheduleWindow(sch);
  let out = date + ", " + fmtClock(det.time);
  if (det.endTime) out += "–" + fmtClock(det.endTime);
  else if (det.hours) out += " (" + det.hours + " hrs)";
  return out;
}

function buildScheduleFromForm(f) {
  const date = String(f.get("date") || "").trim();
  const window = String(f.get("window") || "any").trim() || "any";
  const time = String(f.get("startTime") || "").trim();
  const endTime = String(f.get("endTime") || "").trim();
  const hoursRaw = String(f.get("durationHours") || "").trim();
  const note = String(f.get("note") || "").trim();
  const hours = hoursRaw === "" ? "" : parseFloat(hoursRaw);
  if (!date) return { start: "", end: "", note, window: "", durationHours: hours, tentative: false, allDay: false };
  if (window !== "timed") {
    return {
      start: date + "T12:00",
      end: "",
      note,
      window: "any",
      durationHours: hours === "" || isNaN(hours) ? "" : hours,
      tentative: false,
      allDay: true
    };
  }
  const startT = time || "09:00";
  let endT = endTime;
  if (!endT && hours !== "" && !isNaN(hours) && hours > 0) {
    endT = minToTime(timeToMin(startT) + Math.round(hours * 60));
  }
  return {
    start: date + "T" + startT,
    end: endT ? date + "T" + endT : "",
    note,
    window: "timed",
    durationHours: hours === "" || isNaN(hours) ? "" : hours,
    tentative: false,
    allDay: false
  };
}

function describeTimeOff(e) {
  if (!e) return "";
  let core = "";
  if (e.kind === "full" || (!e.from && !e.to)) core = "the full day off";
  else if (e.from && !e.to) core = "off after " + fmtClock(e.from);
  else if (!e.from && e.to) core = "off until " + fmtClock(e.to);
  else core = "off " + fmtClock(e.from) + "–" + fmtClock(e.to);
  const note = String(e.note || "").trim();
  if (note) {
    const n = note.toLowerCase();
    const c = core.toLowerCase();
    if (n !== c && c.indexOf(n) < 0 && n.indexOf(c) < 0) core += " (" + note + ")";
  }
  return core;
}
function timeOffRange(e) {
  if (!e || e.kind === "full" || (!e.from && !e.to)) return [0, 24 * 60];
  const a = e.from ? timeToMin(e.from) : 0;
  const b = e.to ? timeToMin(e.to) : (24 * 60);
  return [a, b == null ? 24 * 60 : b];
}
function techTimeOffOn(tech, date) {
  const t = (tech && typeof tech === "object" && tech.name) ? tech : techBy(tech);
  if (!t || !date) return [];
  return (t.timeOff || []).filter(e => e && e.date === date);
}
function scheduleConflicts(techName, date, sch) {
  const warnings = [];
  if (!techName || isPoolTech(techName) || !date) return warnings;
  const t = techBy(techName);
  if (!t) return warnings;
  const dow = (function() {
    const d = new Date(isoDateOnly(date) + "T12:00:00");
    return isNaN(d) ? -1 : d.getDay();
  })();
  const key = DOW_KEYS[dow];
  const av = t.availability || {};
  if (dow === 0 || (key && av[key] === false)) {
    warnings.push(t.name + " does not usually work on " + (DOW_NAMES[dow] || "that day") + "s. You can still schedule this if you need to.");
  }
  const det = detectScheduleWindow(sch || {});
  const isAny = !sch || !sch.start || isAnyTimeSchedule(sch) || det.window === "any";
  const jobStart = (!isAny && det.time) ? timeToMin(det.time) : null;
  let jobEnd = null;
  if (jobStart != null) {
    if (det.endTime) jobEnd = timeToMin(det.endTime);
    else if (det.hours) jobEnd = jobStart + Math.round((parseFloat(det.hours) || 0) * 60);
    else jobEnd = jobStart;
  }
  const nice = fmtNiceDate(date);
  techTimeOffOn(t, date).forEach(e => {
    const label = describeTimeOff(e);
    if (e.kind === "full" || (!e.from && !e.to)) {
      warnings.push(t.name + " has " + label + " on " + nice + ".");
      return;
    }
    if (isAny || jobStart == null) {
      warnings.push(t.name + " is only available part of " + nice + " (" + label + "). This job is set for any time that day.");
      return;
    }
    const [a, b] = timeOffRange(e);
    const overlaps = (jobStart < b && jobEnd > a) || (jobEnd === jobStart && jobStart >= a && jobStart < b);
    if (overlaps) {
      warnings.push(t.name + " is " + label + " on " + nice + ". This job is scheduled for " + fmtClock(det.time) + ".");
    }
  });
  return warnings;
}
function scheduleWarningHtml(tech, date, sch, testid) {
  const msgs = scheduleConflicts(tech, date, sch);
  if (!msgs.length) return "";
  return `<div class="asg-prompt asg-warn-banner" data-testid="${esc(testid || "assign-warning")}">${msgs.map(m => `<p>${esc(m)}</p>`).join("")}</div>`;
}
function refreshScheduleWarning(form) {
  if (!form) return;
  const slot = form.querySelector("[data-warn-slot]");
  if (!slot) return;
  const tech = form.querySelector("[name=assignedTo]") ? form.querySelector("[name=assignedTo]").value : "";
  const date = form.querySelector("[name=date]") ? form.querySelector("[name=date]").value : "";
  const sch = buildScheduleFromForm(new FormData(form));
  const id = slot.getAttribute("data-warn-id") || "assign-warning";
  slot.innerHTML = scheduleWarningHtml(tech, date, sch, id);
}
function toggleAssignTime(sel) {
  const form = sel && sel.form;
  if (!form) return;
  const on = sel.value === "timed";
  form.querySelectorAll(".asg-timed").forEach(el => { el.style.display = on ? "" : "none"; });
  refreshScheduleWarning(form);
}
function toggleTimeOffKind(sel) {
  const form = sel && sel.form;
  if (!form) return;
  form.querySelectorAll(".to-partial").forEach(el => { el.style.display = sel.value === "partial" ? "" : "none"; });
}

function applyLaborTechFill(j, tech, fill) {
  if (!fill || !tech || !j) return 0;
  let n = 0;
  (j.labor || []).forEach(l => {
    if (!l.tech) { l.tech = tech; n += 1; }
  });
  return n;
}

function applyJobAssignment(id, opts) {
  const j = jobs.find(x => x.id === id);
  if (!j) return false;
  const tech = String((opts && opts.tech) || "").trim();
  const prev = j.assignedTo || "";
  j.assignedTo = tech;
  if (opts && opts.schedule) {
    j.schedule = Object.assign({}, j.schedule || {}, opts.schedule);
    j.schedule.tentative = false;
  }
  const filled = applyLaborTechFill(j, tech, opts && opts.fillLabor);
  const when = j.schedule && j.schedule.start ? (typeof fmtWhen === "function" ? fmtWhen(j.schedule.start) : j.schedule.start) : "";
  let detail = (tech || "Unassigned") + (when ? ", " + when : "");
  if (j.schedule && j.schedule.note) detail += ". " + j.schedule.note;
  if (filled) detail += ". Filled " + filled + " labor line" + (filled === 1 ? "" : "s") + " with " + tech + ".";
  if (typeof addHistory === "function") addHistory(j, "Schedule updated", detail);
  if (typeof save === "function") save();
  return true;
}

function techLoadLabel(name) {
  const open = openJobsForTech(name).length;
  const hrs = techScheduledHoursThisWeek(name);
  return `${open} open · ${hrs} hrs this week`;
}

function techSelectOptions(current, includeBlank, includePool, short) {
  const list = techRecords(false).slice();
  if (includeBlank) list.unshift({ id: "", name: "" });
  if (current && !list.some(t => t.name === current)) {
    const extra = techBy(current);
    list.push(extra || { id: current, name: current, color: "#5A6A7C" });
  }
  return list.filter(t => includePool !== false || t.name !== "AOM Shop" || current === "AOM Shop" || !t.name).map(t => {
    if (!t.name) return `<option value="">${includeBlank === "job" ? "Same as job" : (includeBlank === "none" ? "Not assigned" : "Choose a tech")}</option>`;
    const load = (!short && t.name) ? " — " + techLoadLabel(t.name) : "";
    return `<option value="${esc(t.name)}" ${t.name === current ? "selected" : ""}>${esc(t.name)}${load ? esc(load) : ""}</option>`;
  }).join("");
}

function jobsNeedingAssignOrSchedule() {
  return (jobs || []).filter(j => {
    if (j.mergedInto) return false;
    const stage = docStage(j);
    if (stage === "Archive" || stage === "Invoice" || stage === "Estimate") return false;
    if (j.jobComplete || (j.timesheets || []).some(t => t.jobComplete)) return false;
    const hasLabor = typeof hasLaborOrService === "function" ? hasLaborOrService(j) : ((j.labor || []).length + (j.services || []).length) > 0;
    if (stage === "Quote" && !hasLabor) return false;
    if (stage !== "Sales Order" && stage !== "Quote") return false;
    const noPerson = isPoolTech(j.assignedTo);
    const noSched = !(j.schedule && j.schedule.start);
    return noPerson || noSched;
  }).sort((a, b) => {
    const ao = docStage(a) === "Sales Order" ? 0 : 1;
    const bo = docStage(b) === "Sales Order" ? 0 : 1;
    if (ao !== bo) return ao - bo;
    return String(a.received || a.created || "").localeCompare(String(b.received || b.created || ""));
  });
}

function queueReason(j) {
  const bits = [];
  if (isPoolTech(j.assignedTo)) bits.push(j.assignedTo === "AOM Shop" ? "Sitting with AOM Shop" : "No tech assigned");
  if (!(j.schedule && j.schedule.start)) bits.push("Not scheduled");
  return bits.join(" · ");
}

/* ---------- Assignment bar on a job ---------- */
function renderAssignmentBar(j) {
  if (!j) return "";
  const stage = docStage(j);
  const status = assignmentStatus(j);
  const need = (typeof hasLaborOrService === "function" ? hasLaborOrService(j) : false) && (stage === "Quote" || stage === "Sales Order");
  const ready = typeof scheduleReady === "function" ? scheduleReady(j) && !isPoolTech(j.assignedTo) : !!(j.assignedTo && j.schedule && j.schedule.start);
  const editable = stage === "Quote" || stage === "Sales Order";
  const det = detectScheduleWindow(j.schedule);
  const badge = `<span class="asg-badge ${assignmentBadgeClass(status)}" data-testid="assign-status">${esc(status)}</span>`;

  if (!editable) {
    if (!(j.assignedTo || (j.schedule && j.schedule.start))) return "";
    const warn = (j.assignedTo && j.schedule && j.schedule.start) ? scheduleWarningHtml(j.assignedTo, isoDateOnly(j.schedule.start), j.schedule, "assign-warning") : "";
    return `<div class="section asg-bar asg-readonly" id="schedule-section" data-testid="assignment-bar">
      <div class="asg-head"><h2>Assignment &amp; Schedule</h2>${badge}</div>
      <p>${j.assignedTo ? techDot(j.assignedTo) + " " + esc(j.assignedTo) : "No tech"} · ${j.schedule && j.schedule.start ? esc(fmtSchedule(j.schedule)) : "Not scheduled"}${j.schedule && j.schedule.tentative ? " · Tentative" : ""}</p>
      ${warn}
    </div>`;
  }

  const prompt = need && (!j.assignedTo || !(j.schedule && j.schedule.start))
    ? `<div class="asg-prompt" data-testid="assign-prompt">This job has labor, so it needs a technician and a date before work can be planned.${stage === "Quote" ? " Both are required before this quote can become a sales order." : ""} Fill them in here and save.</div>`
    : (need && isPoolTech(j.assignedTo)
      ? `<div class="asg-prompt asg-soft" data-testid="assign-prompt">This job is sitting with AOM Shop. Assign a person when you know who will do the work.</div>`
      : (j.schedule && j.schedule.tentative
        ? `<div class="asg-prompt asg-soft">This schedule is tentative from when the record was moved back to a quote. Save it again to confirm.</div>`
        : ""));

  const timed = det.window === "timed";
  const warn = scheduleWarningHtml(j.assignedTo || "", det.date, j.schedule, "assign-warning");
  return `
  <div class="section asg-bar ${(!ready && need) ? "needs-action" : ""}" id="schedule-section" data-testid="assignment-bar">
    <div class="asg-head">
      <h2>Assignment &amp; Schedule</h2>
      ${badge}
    </div>
    ${prompt}
    <p class="muted-copy">The primary tech and date are what ShopChex will show on the calendar. Pick any time that day, or set a specific clock time. If more than one person helps, you can still set a tech on each labor line below.</p>
    <form onsubmit="submitSchedule(event,'${j.id}')" data-testid="assign-form" oninput="refreshScheduleWarning(this)">
      <div class="asg-grid">
        <div>
          <label>Primary tech</label>
          <div class="asg-tech-field">
            ${j.assignedTo ? techDot(j.assignedTo) : `<span class="tech-dot empty"></span>`}
            <select name="assignedTo" data-testid="assign-tech" onchange="refreshScheduleWarning(this.form)">${techSelectOptions(j.assignedTo || "", "none")}</select>
          </div>
        </div>
        <div>
          <label>Scheduled date</label>
          <input name="date" type="date" value="${esc(det.date || "")}" data-testid="assign-date" onchange="refreshScheduleWarning(this.form)">
        </div>
        <div>
          <label>Time</label>
          <select name="window" onchange="toggleAssignTime(this)" data-testid="assign-window">
            <option value="any" ${!timed ? "selected" : ""}>Any time that day</option>
            <option value="timed" ${timed ? "selected" : ""}>Specific time</option>
          </select>
        </div>
        <div class="asg-timed" style="${timed ? "" : "display:none"}">
          <label>Start time</label>
          <input name="startTime" type="time" value="${esc(timed ? (det.time || "") : "")}" data-testid="assign-start" onchange="refreshScheduleWarning(this.form)">
        </div>
        <div class="asg-timed" style="${timed ? "" : "display:none"}">
          <label>End time (optional)</label>
          <input name="endTime" type="time" value="${esc(timed ? (det.endTime || "") : "")}" data-testid="assign-end">
        </div>
        <div class="asg-timed" style="${timed ? "" : "display:none"}">
          <label>Est. hours (optional)</label>
          <input name="durationHours" type="number" min="0" step="0.25" value="${esc(timed ? String(det.hours || "") : "")}" placeholder="Hours">
        </div>
        <div>
          <label>Note</label>
          <input name="note" value="${esc((j.schedule && j.schedule.note) || "")}" placeholder="Optional">
        </div>
      </div>
      <div data-warn-slot data-warn-id="assign-warning">${warn}</div>
      <label class="asg-check"><input type="checkbox" name="fillLabor" value="1" checked> Also put this tech on labor lines that do not already have someone</label>
      <button class="btn ${(need && !ready) ? "" : "secondary"}" type="submit" style="margin-top:0.65rem" data-testid="assign-save">Save assignment and schedule</button>
    </form>
  </div>`;
}

const _submitScheduleTech = typeof submitSchedule === "function" ? submitSchedule : null;
submitSchedule = function(e, id) {
  e.preventDefault();
  const j = jobs.find(x => x.id === id);
  if (!j) return;
  const f = new FormData(e.target);
  const tech = String(f.get("assignedTo") || "").trim();
  const schedule = buildScheduleFromForm(f);
  applyJobAssignment(id, { tech, schedule, fillLabor: !!f.get("fillLabor") });
  if (typeof show === "function") show("job", id);
};

function submitQueueAssign(e, id) {
  e.preventDefault();
  const f = new FormData(e.target);
  const tech = String(f.get("assignedTo") || "").trim();
  if (!tech) {
    if (typeof toast === "function") toast("Pick a technician.");
    else if (typeof flash === "function") flash("Pick a technician.", "warn");
    return;
  }
  const schedule = buildScheduleFromForm(f);
  if (!schedule.start) {
    if (typeof toast === "function") toast("Pick a date.");
    else if (typeof flash === "function") flash("Pick a date.", "warn");
    return;
  }
  applyJobAssignment(id, { tech, schedule, fillLabor: true });
  if (typeof toast === "function") toast("Assigned to " + tech + ".");
  show("tech");
}

function submitTechJobAssign(e, jobId, techId) {
  e.preventDefault();
  const f = new FormData(e.target);
  const tech = String(f.get("assignedTo") || "").trim();
  const schedule = buildScheduleFromForm(f);
  applyJobAssignment(jobId, { tech, schedule, fillLabor: !!f.get("fillLabor") });
  if (typeof toast === "function") toast("Schedule saved.");
  show("tech", techId || tech);
}

/* ---------- Labor line tech ---------- */
const _lineLaborTech = typeof lineLabor === "function" ? lineLabor : null;
lineLabor = function(jid, i, l) {
  const j = jobs.find(x => x.id === jid);
  const amt = (typeof laborAmount === "function") ? laborAmount(l, j) : ((parseFloat(l.hours) || 0) * ((j && l.rate) || (typeof shopRates === "function" ? shopRates().tech : 125)));
  if (j && typeof linesLocked === "function" && linesLocked(j)) {
    const who = l.tech || j.assignedTo || "—";
    return `<div class="line line-static labor-tech"><span>${typeof quotedHours === "function" ? quotedHours(l) : (l.hours || 0)}</span><span>${esc(l.desc || "Labor")}${typeof usesBilledHours === "function" && usesBilledHours(j) ? " · billed " + billedHoursOf(l) : ""}</span><span>${l.tech ? techDot(l.tech) + " " + esc(l.tech) : esc(who)}</span><span>${money(amt)}</span><span></span></div>`;
  }
  return `<div class="line labor-tech">
    <input type="number" step="0.25" value="${l.hours || ""}" placeholder="hrs" onchange="updateLine('${jid}','labor',${i},'hours',this.value)">
    <input value="${esc(l.desc || "")}" placeholder="Winterize, Snap..." onchange="updateLine('${jid}','labor',${i},'desc',this.value)">
    <select onchange="updateLine('${jid}','labor',${i},'tech',this.value)" title="Technician for this line" data-testid="labor-tech">${techSelectOptions(l.tech || "", "job")}</select>
    <span style="font-size:12px;font-weight:700">${money(amt)}</span>
    <button class="btn secondary" style="padding:0.2rem 0.3rem" onclick="removeLine('${jid}','labor',${i})">×</button>
  </div>`;
};

const _addLineTech = typeof addLine === "function" ? addLine : null;
addLine = function(jid, type) {
  const j = jobs.find(x => x.id === jid);
  if (_addLineTech && type !== "labor") return _addLineTech(jid, type);
  if (!j || docStage(j) === "Archive" || docStage(j) === "Invoice") {
    if (typeof flash === "function") flash("Lines on an invoice or archive are locked. Add work on the sales order before invoicing, or merge a new quote into an open sales order.", "warn");
    return;
  }
  if (type === "labor") {
    const tech = j.assignedTo || "";
    const rec = tech ? techBy(tech) : null;
    const rate = (rec && rec.hourlyRate !== "" && rec.hourlyRate != null && !isNaN(parseFloat(rec.hourlyRate)))
      ? parseFloat(rec.hourlyRate)
      : (typeof shopRates === "function" ? shopRates().tech : 125);
    j.labor = j.labor || [];
    j.labor.push({ hours: 1, desc: "", rate, source: "desk", tech });
    if (typeof addHistory === "function") addHistory(j, "Line added", "Added a labor line.");
    if (typeof save === "function") save();
    show("job", jid);
    return;
  }
  if (_addLineTech) return _addLineTech(jid, type);
};

/* ---------- Techs page ---------- */
function renderTech(selected) {
  if (techAdding || selected === "new") return renderTechNew();
  const rec = selected ? techBy(selected) : null;
  if (selected && rec) return renderTechDetail(rec);
  if (selected && !rec) {
    /* name-based leftover */
  }
  return renderTechBoard();
}

function renderTechBoard() {
  const techs = techRecords(true);
  const queue = jobsNeedingAssignOrSchedule();
  const cards = techs.map(t => {
    const open = openJobsForTech(t.name);
    const weekHrs = techScheduledHoursThisWeek(t.name);
    const logged = techLoggedHours(t.name);
    const next = typeof techNextEvent === "function" ? techNextEvent(t.name) : null;
    let nextLine = "No upcoming work";
    if (next && next.kind !== "none") {
      const title = next.j ? ((next.j.customerName || "") + " — " + (next.j.boat || (typeof jobLabel === "function" ? jobLabel(next.j) : ""))) : ((next.event && next.event.title) || next.label);
      const when = next.event && next.event.start && typeof fmtWhen === "function" ? fmtWhen(next.event.start) : "";
      nextLine = (next.label ? next.label + ": " : "") + title + (when ? " · " + when : "");
    }
    return `<button type="button" class="tech-card ${t.active === false ? "is-inactive" : ""}" data-testid="tech-card" data-tech="${esc(t.id)}" onclick="show('tech','${esc(t.id)}')">
      <div class="tech-card-top">
        ${techDot(t.name, "lg")}
        <div>
          <strong>${esc(t.name)}</strong>
          <div class="meta">${esc(t.role || (t.name === "AOM Shop" ? "Shop / Unassigned pool" : "No role set yet"))}</div>
        </div>
        <span class="co-badge ${t.active === false ? "off" : ""}">${t.active === false ? "Inactive" : "Active"}</span>
      </div>
      <div class="tech-card-stats">
        <div><b>${open.length}</b><span>Open jobs</span></div>
        <div><b>${weekHrs}</b><span>Hrs scheduled this week</span></div>
        <div><b>${logged}</b><span>Hrs logged</span></div>
      </div>
      <p class="tech-card-next">${esc(nextLine)}</p>
    </button>`;
  }).join("");

  const today = (typeof todayISO === "function") ? todayISO() : isoDateOnly(new Date());
  const queueRows = queue.length ? queue.map(j => {
    const reason = queueReason(j);
    return `<div class="queue-row" data-testid="queue-row" data-job="${esc(j.id)}">
      <div class="queue-main">
        <button type="button" class="linkish" onclick="openWorkDoc ? openWorkDoc('${j.id}') : show('job','${j.id}')">${esc(typeof jobLabel === "function" ? jobLabel(j) : j.jobNumber)}</button>
        <div class="meta">${esc(j.customerName || "No customer")} · ${esc(j.boat || j.motor || "No boat")} · ${esc(docStage(j))} · ${esc(reason)}</div>
      </div>
      <form class="queue-form" onsubmit="submitQueueAssign(event,'${j.id}')" data-testid="queue-assign" oninput="refreshScheduleWarning(this)">
        <select name="assignedTo" required aria-label="Technician" onchange="refreshScheduleWarning(this.form)">${techSelectOptions("", "none", true, true)}</select>
        <input name="date" type="date" required value="${today}" aria-label="Date" onchange="refreshScheduleWarning(this.form)">
        <select name="window" aria-label="Time" onchange="toggleAssignTime(this)" data-testid="queue-window">
          <option value="any" selected>Any time that day</option>
          <option value="timed">Specific time</option>
        </select>
        <input class="asg-timed" name="startTime" type="time" aria-label="Start time" style="display:none" data-testid="queue-start" onchange="refreshScheduleWarning(this.form)">
        <button class="btn" type="submit">Assign &amp; schedule</button>
        <div class="queue-warn" data-warn-slot data-warn-id="queue-warning"></div>
      </form>
    </div>`;
  }).join("") : `<p class="muted-copy" data-testid="queue-empty">Nothing is waiting to be assigned or scheduled.</p>`;

  return `
  <div class="work-page tech-page" data-testid="techs-page" data-view="board">
    <div class="job-head">
      <div>
        <p class="crumb"><a href="#" onclick="show('home');return false">Back to Hub</a></p>
        <h2>Techs</h2>
        <div class="meta">Who is working what, and what still needs a person or a date. This list is the same roster as Company → Team.</div>
      </div>
      <button type="button" class="btn" data-testid="add-tech" onclick="show('tech','new')">Add tech</button>
    </div>

    <div class="tech-board-split">
    <section class="section queue-board" data-testid="unassigned-queue">
      <h2>Unassigned / Needs scheduling <span class="pipe-count">${queue.length}</span></h2>
      <p class="muted-copy">Open sales orders, and quotes with labor, that do not have a person yet or do not have a date. Assign and schedule right here.</p>
      <div class="queue-list">${queueRows}</div>
    </section>

    <section class="section" data-testid="techs-board">
      <h2>Dispatch board</h2>
      <div class="tech-card-grid">${cards}</div>
    </section>
    </div>

    ${renderTechLinksCard()}
  </div>`;
}

function renderTechNew() {
  return `
  <div class="work-page tech-page" data-testid="techs-page" data-view="new">
    <div class="job-head">
      <div>
        <button type="button" class="back-link" onclick="show('tech')">Back to Techs</button>
        <p class="crumb"><a href="#" onclick="show('tech');return false">Techs</a> / New</p>
        <h2>Add a technician</h2>
        <div class="meta">They will show up on this page and on Company → Team. Leave phone, email, and role blank if you do not have them yet.</div>
      </div>
    </div>
    <form class="section" onsubmit="submitNewTech(event)" data-testid="new-tech-form">
      <div class="asg-grid">
        <div><label>Name *</label><input name="name" required placeholder="Name"></div>
        <div><label>Role / specialty</label><input name="role" placeholder="Optional"></div>
        <div><label>Phone</label><input name="phone" placeholder="Optional"></div>
        <div><label>Email</label><input name="email" placeholder="Optional"></div>
      </div>
      <div style="margin-top:0.75rem">
        <button class="btn" type="submit">Add technician</button>
        <button class="btn secondary" type="button" onclick="show('tech')">Cancel</button>
      </div>
    </form>
  </div>`;
}

function submitNewTech(ev) {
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
  const rec = (typeof ensureTechProfile === "function" ? ensureTechProfile : (t) => t)({
    id: "t-" + Date.now().toString(36),
    name,
    active: true,
    role: String(fd.get("role") || "").trim(),
    phone: String(fd.get("phone") || "").trim(),
    email: String(fd.get("email") || "").trim()
  }, c.techs);
  c.techs.push(rec);
  if (typeof saveCompany === "function") saveCompany(c, "Technician added", name, "");
  if (typeof toast === "function") toast(name + " added.");
  techAdding = false;
  show("tech", rec.id);
}

function setTechDetailTab(tab, id) {
  techDetailTab = tab;
  show("tech", id);
}

function renderTechDetail(t) {
  const tab = techDetailTab || "jobs";
  const open = openJobsForTech(t.name);
  const weekHrs = techScheduledHoursThisWeek(t.name);
  const logged = techLoggedHours(t.name);
  const tabs = [
    ["jobs", "Jobs"],
    ["hours", "Hours"],
    ["timeoff", "Time off"],
    ["profile", "Profile"]
  ].map(([k, lab]) => `<button type="button" class="work-tab${tab === k ? " on" : ""}" onclick="setTechDetailTab('${k}','${esc(t.id)}')">${lab}</button>`).join("");

  let body = "";
  if (tab === "hours") body = renderTechHours(t);
  else if (tab === "timeoff") body = renderTechTimeOff(t);
  else if (tab === "profile") body = renderTechProfile(t);
  else body = renderTechJobs(t);

  return `
  <div class="work-page tech-page" data-testid="tech-detail" data-tech="${esc(t.id)}" data-tab="${esc(tab)}">
    <div class="job-head">
      <div>
        <button type="button" class="back-link" onclick="show('tech')">Back to Techs</button>
        <p class="crumb"><a href="#" onclick="show('home');return false">Shop Hub</a> / <a href="#" onclick="show('tech');return false">Techs</a> / ${esc(t.name)}</p>
        <h2>${techDot(t.name, "lg")} ${esc(t.name)}</h2>
        <div class="meta">${esc(t.role || (t.name === "AOM Shop" ? "Shop / Unassigned pool" : "No role set yet"))} · <span class="co-badge ${t.active === false ? "off" : ""}">${t.active === false ? "Inactive" : "Active"}</span></div>
      </div>
    </div>
    <div class="tech-card-stats tech-detail-stats">
      <div><b>${open.length}</b><span>Open jobs</span></div>
      <div><b>${weekHrs}</b><span>Hrs scheduled this week</span></div>
      <div><b>${logged}</b><span>Hrs logged</span></div>
    </div>
    <nav class="work-tabs" aria-label="Technician sections">${tabs}</nav>
    ${body}
  </div>`;
}

function classifyTechJob(j, name) {
  const stage = docStage(j);
  const complete = !!(j.jobComplete || (j.timesheets || []).some(t => t.jobComplete) || stage === "Invoice" || stage === "Archive");
  if (complete) return "done";
  const start = j.schedule && j.schedule.start;
  const day = isoDateOnly(start);
  const today = isoDateOnly(new Date());
  if (start && day > today) return "scheduled";
  if (stage === "Sales Order" || (start && day <= today) || stage === "Quote") {
    if (stage === "Quote" && start && day > today) return "scheduled";
    if (stage === "Quote" && start && day <= today) return "scheduled";
    if (stage === "Quote" && !start) return "active";
    if (start && day > today) return "scheduled";
    return "active";
  }
  return "active";
}

function renderTechJobs(t) {
  const mine = (jobs || []).filter(j => !j.mergedInto && jobHasTech(j, t.name));
  const groups = { scheduled: [], active: [], done: [] };
  mine.forEach(j => groups[classifyTechJob(j, t.name)].push(j));
  const byStart = (a, b) => String((a.schedule && a.schedule.start) || "9999").localeCompare(String((b.schedule && b.schedule.start) || "9999"));
  groups.scheduled.sort(byStart);
  groups.active.sort(byStart);
  groups.done.sort((a, b) => String(b.invoicedAt || b.archivedAt || (b.schedule && b.schedule.start) || "").localeCompare(String(a.invoicedAt || a.archivedAt || (a.schedule && a.schedule.start) || "")));

  const today = (typeof todayISO === "function") ? todayISO() : isoDateOnly(new Date());
  function row(j) {
    const helping = j.assignedTo !== t.name;
    const det = detectScheduleWindow(j.schedule);
    const status = assignmentStatus(j);
    return `<div class="tech-job-row" data-testid="tech-job">
      <div class="queue-main">
        <button type="button" class="linkish" onclick="show('job','${j.id}')">${esc(typeof jobLabel === "function" ? jobLabel(j) : j.jobNumber)}</button>
        <div class="meta">${esc(j.customerName || "—")} · ${esc(j.boat || j.motor || "—")} · ${esc(docStage(j))} · <span class="asg-badge ${assignmentBadgeClass(status)}">${esc(status)}</span>${helping ? " · Helping on this job" : ""}</div>
        <div class="meta">${j.schedule && j.schedule.start ? esc(fmtSchedule(j.schedule)) : "Not scheduled"}</div>
      </div>
      ${docStage(j) === "Quote" || docStage(j) === "Sales Order" ? `<form class="queue-form" onsubmit="submitTechJobAssign(event,'${j.id}','${esc(t.id)}')" oninput="refreshScheduleWarning(this)">
        <select name="assignedTo" aria-label="Technician" onchange="refreshScheduleWarning(this.form)">${techSelectOptions(j.assignedTo || t.name, false, true, true)}</select>
        <input name="date" type="date" value="${esc(det.date || today)}" aria-label="Date" onchange="refreshScheduleWarning(this.form)">
        <select name="window" aria-label="Time" onchange="toggleAssignTime(this)">
          <option value="any" ${det.window !== "timed" ? "selected" : ""}>Any time that day</option>
          <option value="timed" ${det.window === "timed" ? "selected" : ""}>Specific time</option>
        </select>
        <input class="asg-timed" name="startTime" type="time" value="${esc(det.window === "timed" ? (det.time || "") : "")}" aria-label="Start time" style="${det.window === "timed" ? "" : "display:none"}" onchange="refreshScheduleWarning(this.form)">
        <input type="hidden" name="fillLabor" value="1">
        <button class="btn secondary" type="submit">Save</button>
        <div class="queue-warn" data-warn-slot data-warn-id="job-warning"></div>
      </form>` : ""}
    </div>`;
  }

  function block(title, key, empty) {
    const list = groups[key];
    return `<section class="section" data-testid="jobs-${key}">
      <h2>${esc(title)} <span class="pipe-count">${list.length}</span></h2>
      ${list.length ? `<div class="queue-list">${list.map(row).join("")}</div>` : `<p class="muted-copy">${esc(empty)}</p>`}
    </section>`;
  }

  return `
    ${block("Scheduled (upcoming)", "scheduled", "No upcoming scheduled work.")}
    ${block("In progress / Active", "active", "No active work right now.")}
    ${block("Completed / Recent", "done", "No completed work on file for " + t.name + ".")}
  `;
}

function renderTechHours(t) {
  const rows = [];
  (jobs || []).forEach(j => {
    (j.timesheets || []).forEach(ts => {
      if (ts.tech === t.name || (!ts.tech && j.assignedTo === t.name)) rows.push({ j, ts });
    });
  });
  rows.sort((a, b) => String(b.ts.date || "").localeCompare(String(a.ts.date || "")));
  const quoted = (jobs || []).reduce((s, j) => s + (jobHasTech(j, t.name) ? quotedHoursForTech(j, t.name) : 0), 0);
  const logged = techLoggedHours(t.name);
  const openSO = (jobs || []).filter(j => !j.mergedInto && (docStage(j) === "Sales Order") && !j.jobComplete);
  const jobOpts = openSO.map(j => `<option value="${j.id}">${esc((typeof jobLabel === "function" ? jobLabel(j) : j.jobNumber) + " — " + (j.customerName || ""))}</option>`).join("");
  const today = (typeof todayISO === "function") ? todayISO() : isoDateOnly(new Date());

  return `
  <section class="section" data-testid="tech-hours">
    <h2>Timesheet / Hours log</h2>
    <p class="muted-copy">Hours logged on sales orders for ${esc(t.name)}. This is the same log TimeChex will sync later. Quoted labor on their jobs: <strong>${quoted}</strong> hrs · Logged: <strong>${logged}</strong> hrs.</p>
    ${rows.length ? `<div class="work-table-wrap"><table class="data-table work-table">
      <thead><tr><th>Date</th><th>Record</th><th>Hours</th><th>Quoted on job</th><th>Notes</th></tr></thead>
      <tbody>${rows.map(({ j, ts }) => {
        const q = (j.labor || []).reduce((s, l) => s + (typeof quotedHours === "function" ? quotedHours(l) : (parseFloat(l.hours) || 0)), 0);
        const flags = [ts.needParts ? "Needs parts" : "", ts.extraLabor ? "Extra labor" : "", ts.jobComplete ? "Job Complete" : ""].filter(Boolean).join(" · ");
        return `<tr>
          <td>${esc(typeof fmtDate === "function" ? fmtDate(ts.date) : ts.date)}</td>
          <td><button type="button" class="linkish" onclick="show('job','${j.id}')">${esc(typeof jobLabel === "function" ? jobLabel(j) : j.jobNumber)}</button></td>
          <td>${ts.hours}</td>
          <td>${q}</td>
          <td>${esc(ts.notes || ts.note || "")}${flags ? `<div class="meta">${esc(flags)}</div>` : ""}</td>
        </tr>`;
      }).join("")}</tbody>
    </table></div>` : `<p class="muted-copy">No timesheet entries for ${esc(t.name)} yet.</p>`}

    <h3 class="hub-subhead" style="margin-top:1rem">Log time</h3>
    <p class="muted-copy">Until TimeChex is connected, you can add an entry by hand. It is saved on the sales order, the same place TimeChex will write.</p>
    <form onsubmit="submitTechTime(event,'${esc(t.name)}','${esc(t.id)}')" data-testid="tech-time-form">
      <div class="asg-grid">
        <div><label>Sales order *</label><select name="docId" required><option value="">Choose a sales order</option>${jobOpts}</select></div>
        <div><label>Date</label><input name="date" type="date" value="${today}"></div>
        <div><label>Hours *</label><input name="hours" type="number" min="0.25" step="0.25" required></div>
        <div style="grid-column:1/-1"><label>Notes</label><input name="notes" placeholder="Optional"></div>
      </div>
      <label class="asg-check"><input type="checkbox" name="jobComplete" value="1"> Job Complete</label>
      <button class="btn secondary" type="submit" style="margin-top:0.6rem">Add timesheet entry</button>
    </form>
  </section>`;
}

function submitTechTime(ev, techName, techId) {
  ev.preventDefault();
  const fd = new FormData(ev.target);
  const id = fd.get("docId");
  const j = jobs.find(x => x.id === id);
  if (!j) return;
  const hours = parseFloat(fd.get("hours"));
  if (!hours) {
    if (typeof toast === "function") toast("Enter the hours.");
    return;
  }
  const entry = {
    id: (typeof uid === "function" ? uid() : "ts-" + Date.now()),
    date: fd.get("date") || (typeof todayISO === "function" ? todayISO() : isoDateOnly(new Date())),
    tech: techName,
    hours,
    notes: String(fd.get("notes") || "").trim(),
    needParts: false,
    extraLabor: false,
    jobComplete: !!fd.get("jobComplete"),
    source: "manual"
  };
  j.timesheets = j.timesheets || [];
  j.timesheets.push(entry);
  if (typeof addHistory === "function") addHistory(j, "Timesheet added", techName + ", " + hours + " hour" + (hours === 1 ? "" : "s") + (entry.jobComplete ? ". Job Complete." : "."), "TimeChex (manual)");
  if (entry.jobComplete) {
    j.jobComplete = true;
    if (typeof addHistory === "function") addHistory(j, "Ready for invoicing", "Job Complete on the timesheet.", "TimeChex (manual)");
  }
  if (typeof save === "function") save();
  if (typeof toast === "function") toast("Time logged.");
  techDetailTab = "hours";
  show("tech", techId);
}

function availChecks(t) {
  const days = (typeof CO_DAYS !== "undefined") ? CO_DAYS : [["mon","Monday"],["tue","Tuesday"],["wed","Wednesday"],["thu","Thursday"],["fri","Friday"],["sat","Saturday"],["sun","Sunday"]];
  const av = t.availability || {};
  return days.map(([k, lab]) => `<label class="asg-check tight"><input type="checkbox" name="av_${k}" ${av[k] !== false ? "checked" : ""}> ${esc(lab)}</label>`).join("");
}

function renderTechProfile(t) {
  const locked = t.locked || t.name === "AOM Shop";
  const shopRate = typeof shopRates === "function" ? shopRates().tech : 125;
  return `
  <form class="section" onsubmit="saveTechProfile(event,'${esc(t.id)}')" data-testid="tech-profile">
    <h2>Profile</h2>
    <p class="muted-copy">Leave phone, email, and a personal rate blank if you do not have them. A blank rate uses the shop tech rate ($${shopRate}/hr).</p>
    <div class="asg-grid">
      <div><label>Name</label><input name="name" value="${esc(t.name)}" ${locked ? "readonly" : ""} required></div>
      <div><label>Role / specialty</label><input name="role" value="${esc(t.role || "")}" placeholder="${t.name === "AOM Shop" ? "Shop / Unassigned pool" : "Optional"}"></div>
      <div><label>Color</label><input name="color" type="color" value="${esc(t.color || "#0B1F3A")}"></div>
      <div><label>Phone</label><input name="phone" value="${esc(t.phone || "")}" placeholder="Optional"></div>
      <div><label>Email</label><input name="email" value="${esc(t.email || "")}" placeholder="Optional"></div>
      <div><label>Default hourly rate (optional)</label><input name="hourlyRate" type="number" min="0" step="0.01" value="${esc(t.hourlyRate === 0 || t.hourlyRate ? String(t.hourlyRate) : "")}" placeholder="Shop rate ($${shopRate})"></div>
    </div>
    <div style="margin-top:0.85rem">
      <label>Typical days available</label>
      <div class="avail-row">${availChecks(t)}</div>
    </div>
    <div style="margin-top:0.85rem">
      <label>Notes</label>
      <textarea name="notes" rows="3" placeholder="Optional">${esc(t.notes || "")}</textarea>
    </div>
    <div class="asg-check" style="margin-top:0.7rem">
      ${locked ? `<span class="meta">AOM Shop stays on the list and cannot be turned off.</span>` : `<label class="asg-check"><input type="checkbox" name="active" value="1" ${t.active !== false ? "checked" : ""}> Active — show in assignment lists</label>`}
    </div>
    <button class="btn" type="submit" style="margin-top:0.75rem">Save profile</button>
  </form>`;
}

function saveTechProfile(ev, id) {
  ev.preventDefault();
  const fd = new FormData(ev.target);
  const c = companyData();
  const t = (c.techs || []).find(x => x.id === id);
  if (!t) return;
  const locked = t.locked || t.name === "AOM Shop";
  const name = String(fd.get("name") || "").trim();
  if (!locked && name && name !== t.name) {
    if ((c.techs || []).some(x => x.id !== id && String(x.name).toLowerCase() === name.toLowerCase())) {
      if (typeof toast === "function") toast(name + " is already on the list.");
      return;
    }
    t.name = name;
  }
  t.role = String(fd.get("role") || "").trim();
  t.color = String(fd.get("color") || t.color || "#0B1F3A");
  t.phone = String(fd.get("phone") || "").trim();
  t.email = String(fd.get("email") || "").trim();
  const rate = String(fd.get("hourlyRate") || "").trim();
  t.hourlyRate = rate === "" ? "" : (parseFloat(rate) || 0);
  t.notes = String(fd.get("notes") || "").trim();
  t.availability = t.availability || {};
  const days = (typeof CO_DAYS !== "undefined") ? CO_DAYS : [["mon"],["tue"],["wed"],["thu"],["fri"],["sat"],["sun"]];
  days.forEach(([k]) => { t.availability[k] = fd.get("av_" + k) === "on"; });
  if (!locked) t.active = fd.get("active") === "1" || fd.get("active") === "on";
  if (typeof ensureTechProfile === "function") ensureTechProfile(t, c.techs);
  if (typeof saveCompany === "function") saveCompany(c, "Technician updated", t.name, "");
  if (typeof toast === "function") toast("Profile saved.");
  techDetailTab = "profile";
  show("tech", t.id);
}

function renderTechTimeOff(t) {
  const locked = t.locked || t.name === "AOM Shop";
  const rows = (t.timeOff || []).slice().sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.from || "").localeCompare(String(b.from || "")));
  const today = (typeof todayISO === "function") ? todayISO() : isoDateOnly(new Date());
  const list = rows.length ? `<div class="work-table-wrap"><table class="data-table work-table" data-testid="timeoff-list">
    <thead><tr><th>Date</th><th>When</th><th>Note</th><th></th></tr></thead>
    <tbody>${rows.map(e => {
      const when = (e.kind === "full" || (!e.from && !e.to))
        ? "Full day"
        : (e.from && !e.to ? "Off after " + fmtClock(e.from) : (!e.from && e.to ? "Off until " + fmtClock(e.to) : fmtClock(e.from) + "–" + fmtClock(e.to)));
      return `<tr data-testid="timeoff-row" data-id="${esc(e.id)}">
        <td>${esc(fmtNiceDate(e.date))}</td>
        <td>${esc(when)}</td>
        <td>${esc(e.note || "—")}</td>
        <td>${locked ? "" : `<button type="button" class="ghost-btn" onclick="removeTechTimeOff('${esc(t.id)}','${esc(e.id)}')">Remove</button>`}</td>
      </tr>`;
    }).join("")}</tbody>
  </table></div>` : `<p class="muted-copy" data-testid="timeoff-empty">No time off is on file for ${esc(t.name)}.</p>`;

  const form = locked ? `<p class="muted-copy">AOM Shop is the unassigned pool, so time off is not used here.</p>` : `
    <h3 class="hub-subhead" style="margin-top:1rem">Add time off</h3>
    <p class="muted-copy">This does not block scheduling — it just raises a warning if someone tries to book ${esc(t.name)} on a day or time they are unavailable.</p>
    <form onsubmit="addTechTimeOff(event,'${esc(t.id)}')" data-testid="timeoff-form">
      <div class="asg-grid">
        <div><label>Date *</label><input name="date" type="date" required value="${today}"></div>
        <div>
          <label>Type</label>
          <select name="kind" onchange="toggleTimeOffKind(this)" data-testid="timeoff-kind">
            <option value="full">Full day</option>
            <option value="partial">Partial day</option>
          </select>
        </div>
        <div class="to-partial" style="display:none">
          <label>Unavailable from</label>
          <input name="from" type="time" data-testid="timeoff-from">
        </div>
        <div class="to-partial" style="display:none">
          <label>To (optional)</label>
          <input name="to" type="time" data-testid="timeoff-to">
          <span class="field-hint">Leave this blank if they are off after the start time, for example off after 12:00 PM.</span>
        </div>
        <div style="grid-column:1/-1"><label>Reason / note</label><input name="note" placeholder="Optional, for example Day off or Leaves at noon"></div>
      </div>
      <button class="btn" type="submit" style="margin-top:0.7rem">Add time off</button>
    </form>`;

  return `
  <section class="section" data-testid="tech-timeoff">
    <h2>Time off / Unavailable</h2>
    <p class="muted-copy">Dated time off for ${esc(t.name)}. The calendar and ShopChex will read this same list. Typical week is Monday through Saturday, with Sunday usually off, but Sunday work is still allowed with a warning.</p>
    ${list}
    ${form}
  </section>`;
}

function addTechTimeOff(ev, id) {
  ev.preventDefault();
  const fd = new FormData(ev.target);
  const c = companyData();
  const t = (c.techs || []).find(x => x.id === id);
  if (!t || t.locked || t.name === "AOM Shop") return;
  const date = String(fd.get("date") || "").trim();
  if (!date) return;
  const kind = String(fd.get("kind") || "full") === "partial" ? "partial" : "full";
  const from = kind === "partial" ? String(fd.get("from") || "").trim() : "";
  const to = kind === "partial" ? String(fd.get("to") || "").trim() : "";
  if (kind === "partial" && !from && !to) {
    if (typeof toast === "function") toast("Enter a time for partial-day time off.");
    return;
  }
  t.timeOff = t.timeOff || [];
  t.timeOff.push({
    id: "to-" + Date.now().toString(36),
    date,
    kind,
    from,
    to,
    note: String(fd.get("note") || "").trim()
  });
  if (typeof ensureTechProfile === "function") ensureTechProfile(t, c.techs);
  if (typeof saveCompany === "function") saveCompany(c, "Time off added", t.name + ", " + date + (kind === "full" ? ", full day" : ""), "");
  if (typeof toast === "function") toast("Time off saved.");
  techDetailTab = "timeoff";
  show("tech", t.id);
}
function removeTechTimeOff(id, entryId) {
  const c = companyData();
  const t = (c.techs || []).find(x => x.id === id);
  if (!t) return;
  const item = (t.timeOff || []).find(e => e.id === entryId);
  t.timeOff = (t.timeOff || []).filter(e => e.id !== entryId);
  if (typeof saveCompany === "function") saveCompany(c, "Time off removed", t.name + (item && item.date ? ", " + item.date : ""), "");
  techDetailTab = "timeoff";
  show("tech", t.id);
}

function seedSampleTimeOff(force) {
  let flagged = false;
  try { flagged = localStorage.getItem("aom_timeoff_v") === "1"; } catch (e) {}
  if (flagged && !force) return;
  const c = typeof companyData === "function" ? companyData() : null;
  if (!c) return;
  const bill = (c.techs || []).find(x => x.name === "Bill");
  if (bill) {
    bill.timeOff = Array.isArray(bill.timeOff) ? bill.timeOff : [];
    const hasPartial = bill.timeOff.some(e => e.id === "to-bill-partial" || (e.date === "2026-12-02" && e.kind === "partial"));
    const hasFull = bill.timeOff.some(e => e.id === "to-bill-full" || (e.date === "2026-12-04" && e.kind === "full"));
    if (!hasPartial) {
      bill.timeOff.push({ id: "to-bill-partial", date: "2026-12-02", kind: "partial", from: "12:00", to: "", note: "Off after 12:00 PM" });
    }
    if (!hasFull) {
      bill.timeOff.push({ id: "to-bill-full", date: "2026-12-04", kind: "full", from: "", to: "", note: "Day off" });
    }
    if (typeof persistCompany === "function") persistCompany(c);
  }
  try { localStorage.setItem("aom_timeoff_v", "1"); } catch (e) {}
}

function renderTechLinksCard() {
  const links = typeof loadTechLinks === "function" ? loadTechLinks() : [];
  const linkRows = links.map((l, i) => `<tr>
    <td>${esc(l.category || "")}</td>
    <td>${esc(l.label || "")}</td>
    <td>${l.url ? `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.url)}</a>` : `<span class="muted-copy">No URL yet</span>`}</td>
    <td><button type="button" class="ghost-btn" onclick="removeTechLink(${i})">Remove</button></td>
  </tr>`).join("");
  return `
  <section class="section">
    <h2>Manuals and parts sites</h2>
    <p class="muted-copy">Pages techs use often. Leave a URL blank if you do not have the real page yet — do not paste a guess.</p>
    <div class="work-table-wrap">
      <table class="data-table work-table">
        <thead><tr><th>Category</th><th>Label</th><th>URL</th><th></th></tr></thead>
        <tbody>${linkRows || `<tr><td colspan="4">No links yet.</td></tr>`}</tbody>
      </table>
    </div>
    <form class="inline-add" onsubmit="addTechLink(event)" style="margin-top:0.6rem">
      <input name="category" placeholder="Category (for example, Manufacturer manuals)" required>
      <input name="label" placeholder="Label" required>
      <input name="url" placeholder="https://… (leave blank if you do not have it yet)">
      <button type="submit" class="ghost-btn">Add link</button>
    </form>
  </section>`;
}

/* Keep link helpers pointing at the board after add/remove */
const _addTechLink = typeof addTechLink === "function" ? addTechLink : null;
addTechLink = function(ev) {
  ev.preventDefault();
  const fd = new FormData(ev.target);
  const links = typeof loadTechLinks === "function" ? loadTechLinks() : [];
  links.push({
    id: "lnk-" + Date.now(),
    category: String(fd.get("category") || "").trim(),
    label: String(fd.get("label") || "").trim(),
    url: String(fd.get("url") || "").trim()
  });
  if (typeof saveJSON === "function") saveJSON("aom_tech_links", links);
  show("tech");
};
const _removeTechLink = typeof removeTechLink === "function" ? removeTechLink : null;
removeTechLink = function(i) {
  const links = typeof loadTechLinks === "function" ? loadTechLinks() : [];
  links.splice(i, 1);
  if (typeof saveJSON === "function") saveJSON("aom_tech_links", links);
  show("tech");
};

/* Routing hook */
const _showTechs = show;
show = function(view, id) {
  if (view === "newtech" || (view === "tech" && id === "new")) {
    techAdding = true;
    techDetailTab = "jobs";
    return _showTechs("tech", "new");
  }
  techAdding = false;
  if (view !== "tech") techDetailTab = "jobs";
  if (typeof currentTech !== "undefined" && view === "tech") currentTech = id || "";
  return _showTechs(view, id);
};

const _resetSeedTech2 = typeof resetSeed === "function" ? resetSeed : null;
resetSeed = function(force) {
  try { localStorage.removeItem("aom_timeoff_v"); } catch (e) {}
  const r = _resetSeedTech2 ? _resetSeedTech2(force) : undefined;
  try { seedSampleTimeOff(true); } catch (e) { /* ignore */ }
  return r;
};
try { seedSampleTimeOff(false); } catch (e) { /* ignore */ }
