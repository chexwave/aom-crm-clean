/* American Outboard Motors — Calendar page (week, month, day-by-tech) */

calendarMode = "week";
if (typeof calendarCursor === "undefined" || !calendarCursor) calendarCursor = new Date();

var calFilterTech = "all";
var calFilterStage = "all";
var calShowTentative = true;
var calShowCompleted = false;
var calQueueOpen = true;
var calDrawer = null; // { type: "job"|"day"|"timeoff", id, date, jobId }

function calTodayKey() {
  return (typeof todayISO === "function") ? todayISO() : (typeof isoDateOnly === "function" ? isoDateOnly(new Date()) : "");
}
function calKey(v) {
  return typeof isoDateOnly === "function" ? isoDateOnly(v) : String(v || "").slice(0, 10);
}
function calDate(keyOrDate) {
  if (keyOrDate instanceof Date && !isNaN(keyOrDate)) {
    return new Date(keyOrDate.getFullYear(), keyOrDate.getMonth(), keyOrDate.getDate());
  }
  const key = calKey(keyOrDate);
  const d = new Date(key + "T12:00:00");
  return isNaN(d) ? new Date() : d;
}
function calAddDays(d, n) {
  const x = calDate(d);
  x.setDate(x.getDate() + n);
  return x;
}
function calWeekStart(d) {
  if (typeof techWeekStart === "function") return techWeekStart(calDate(d));
  const x = calDate(d);
  const day = x.getDay();
  x.setDate(x.getDate() + (day === 0 ? -6 : 1 - day));
  return x;
}
function calMonthGridStart(d) {
  const first = new Date(calDate(d).getFullYear(), calDate(d).getMonth(), 1);
  const x = new Date(first);
  x.setDate(x.getDate() - x.getDay());
  return x;
}
function calIsSunday(d) {
  return calDate(d).getDay() === 0;
}
function calShopDayClosed(d) {
  const dt = calDate(d);
  const dow = dt.getDay();
  const keys = (typeof DOW_KEYS !== "undefined") ? DOW_KEYS : ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
  const key = keys[dow];
  const c = (typeof companyData === "function") ? companyData() : null;
  const hours = c && c.hoursByDay && key ? c.hoursByDay[key] : null;
  if (hours && hours.closed) return true;
  if (dow === 0) return true;
  return false;
}
function calJobComplete(j) {
  if (!j) return false;
  const stage = typeof docStage === "function" ? docStage(j) : j.stage;
  if (stage === "Invoice" || stage === "Archive") return true;
  if (j.jobComplete) return true;
  return (j.timesheets || []).some(t => t && t.jobComplete);
}
function calJobTentative(j) {
  if (!j) return false;
  const stage = typeof docStage === "function" ? docStage(j) : j.stage;
  return stage === "Quote" || !!(j.schedule && j.schedule.tentative);
}
function calPassesFilters(j) {
  if (!j || j.mergedInto) return false;
  const stage = typeof docStage === "function" ? docStage(j) : j.stage;
  if (stage === "Archive" || stage === "Estimate") return false;
  if (!(j.schedule && j.schedule.start)) return false;
  const complete = calJobComplete(j);
  const tentative = calJobTentative(j);
  if (complete && !calShowCompleted) return false;
  if (tentative && !calShowTentative) return false;
  if (calFilterTech !== "all") {
    const match = (typeof jobHasTech === "function")
      ? (jobHasTech(j, calFilterTech) || j.assignedTo === calFilterTech)
      : (j.assignedTo === calFilterTech);
    if (!match) return false;
  }
  if (calFilterStage === "so" && stage !== "Sales Order") return false;
  if (calFilterStage === "quote" && !tentative) return false;
  if (calFilterStage === "progress") {
    const st = typeof assignmentStatus === "function" ? assignmentStatus(j) : "";
    if (st !== "In Progress") return false;
  }
  if (calFilterStage === "done" && !complete) return false;
  return true;
}
function calJobsOnDay(key) {
  return (typeof jobs !== "undefined" ? jobs : []).filter(j => calPassesFilters(j) && calKey(j.schedule.start) === key);
}
function calEventsOnDay(key) {
  const evs = (typeof loadCalEvents === "function" ? loadCalEvents() : []);
  return evs.filter(e => e && calKey(e.start) === key).filter(e => {
    if (calFilterTech === "all") return true;
    return (e.tech || "") === calFilterTech;
  });
}
function calTimeOffOnDay(key) {
  const recs = (typeof techRecords === "function" ? techRecords(false) : []);
  const out = [];
  recs.forEach(t => {
    if (!t || t.name === "AOM Shop" || t.locked) return;
    if (calFilterTech !== "all" && t.name !== calFilterTech && t.id !== calFilterTech) return;
    const entries = (typeof techTimeOffOn === "function") ? techTimeOffOn(t, key) : (t.timeOff || []).filter(e => e && e.date === key);
    entries.forEach(e => out.push({ tech: t, entry: e }));
  });
  out.sort((a, b) => String(a.tech.name).localeCompare(String(b.tech.name)));
  return out;
}
function calSplitDayJobs(list) {
  const any = [];
  const timed = [];
  (list || []).forEach(j => {
    if (typeof isAnyTimeSchedule === "function" ? isAnyTimeSchedule(j.schedule) : true) any.push(j);
    else timed.push(j);
  });
  timed.sort((a, b) => String(a.schedule.start).localeCompare(String(b.schedule.start)));
  any.sort((a, b) => String(a.customerName || "").localeCompare(String(b.customerName || "")));
  return { any, timed };
}
function calJobConflicts(j, onlyTech) {
  const names = (typeof jobTechNames === "function") ? jobTechNames(j) : ((j && j.assignedTo) ? [j.assignedTo] : []);
  const check = onlyTech ? names.filter(n => n === onlyTech) : names;
  if (!check.length) return [];
  if (typeof scheduleConflictsAll === "function") return scheduleConflictsAll(check, calKey(j.schedule && j.schedule.start), j.schedule);
  if (typeof scheduleConflicts !== "function") return [];
  const msgs = [];
  check.forEach(n => {
    if (n && !(typeof isPoolTech === "function" && isPoolTech(n))) {
      (scheduleConflicts(n, calKey(j.schedule && j.schedule.start), j.schedule) || []).forEach(m => msgs.push(m));
    }
  });
  return msgs;
}
function calTitleText(cursor, mode) {
  const optsFull = { month: "short", day: "numeric", year: "numeric" };
  if (mode === "week") {
    const s = calWeekStart(cursor);
    const e = calAddDays(s, 6);
    return s.toLocaleDateString("en-US", optsFull) + " – " + e.toLocaleDateString("en-US", optsFull);
  }
  if (mode === "day") {
    return calDate(cursor).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
  }
  return calDate(cursor).toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

/* ---------- Render ---------- */
function renderCalendar() {
  if (!calendarCursor) calendarCursor = new Date();
  const mode = calendarMode || "week";
  const cursor = calendarCursor;
  const title = calTitleText(cursor, mode);
  const queue = typeof jobsNeedingAssignOrSchedule === "function" ? jobsNeedingAssignOrSchedule() : [];

  let grid = "";
  if (mode === "month") grid = renderCalMonth(cursor);
  else if (mode === "day") grid = renderCalDayTechs(cursor);
  else grid = renderCalWeek(cursor);

  return `
  <div class="cal-page" data-testid="calendar-page" data-view="${esc(mode)}">
    <div class="page-head">
      <div>
        <p class="crumb"><a href="#" onclick="show('home');return false">Back to Hub</a></p>
        <h2>Calendar</h2>
        <p class="muted-copy">The shop week at a glance — jobs, who is on them, and who is off. ShopChex shows this same schedule in 3D.</p>
      </div>
      <button type="button" class="cal-shopchex-note" data-testid="shopchex-note" title="See this day in the 3D shop" onclick="openShopChex(calKey(calendarCursor))">Open in ShopChex (3D)</button>
    </div>

    ${renderCalToolbar(title, mode)}
    ${renderCalFilters()}

    <div class="cal-layout ${calQueueOpen ? "has-queue" : "queue-collapsed"} ${calDrawer ? "has-drawer" : ""}">
      <div class="cal-main">${grid}</div>
      ${renderCalQueue(queue)}
    </div>
    ${calDrawer ? renderCalDrawer() : ""}
  </div>`;
}

function renderCalToolbar(title, mode) {
  return `
  <div class="cal-toolbar">
    <div class="seg" role="tablist" aria-label="Calendar view">
      <button type="button" class="${mode === "week" ? "on" : ""}" data-testid="cal-view-week" onclick="setCalView('week')">Week</button>
      <button type="button" class="${mode === "month" ? "on" : ""}" data-testid="cal-view-month" onclick="setCalView('month')">Month</button>
      <button type="button" class="${mode === "day" ? "on" : ""}" data-testid="cal-view-day" onclick="setCalView('day')">Day by Tech</button>
    </div>
    <div class="cal-nav">
      <button type="button" class="ghost-btn" data-testid="cal-prev" onclick="shiftCalendar(-1)">← Prev</button>
      <button type="button" class="ghost-btn" data-testid="cal-today" onclick="calendarCursor=new Date(); calDrawer=null; show('calendar')">Today</button>
      <button type="button" class="ghost-btn" data-testid="cal-next" onclick="shiftCalendar(1)">Next →</button>
      <strong class="cal-title" data-testid="cal-title">${esc(title)}</strong>
    </div>
  </div>`;
}

function renderCalFilters() {
  const techs = typeof techRecords === "function" ? techRecords(false) : [];
  const techBtns = [`<button type="button" class="cal-filter-chip ${calFilterTech === "all" ? "on" : ""}" data-testid="cal-filter-tech-all" onclick="setCalTechFilter('all')">All techs</button>`]
    .concat(techs.map(t => `<button type="button" class="cal-filter-chip ${calFilterTech === t.name ? "on" : ""}" data-testid="cal-filter-tech" data-tech="${esc(t.name)}" onclick="setCalTechFilter('${esc(t.name)}')">${typeof techDot === "function" ? techDot(t.name) : ""} ${esc(t.name)}</button>`))
    .join("");
  return `
  <div class="cal-filters" data-testid="cal-filters">
    <div class="cal-filter-techs">${techBtns}</div>
    <div class="cal-filter-rest">
      <label class="cal-filter-label">Stage
        <select data-testid="cal-filter-stage" onchange="setCalStageFilter(this.value)">
          <option value="all" ${calFilterStage === "all" ? "selected" : ""}>All stages</option>
          <option value="so" ${calFilterStage === "so" ? "selected" : ""}>Sales Orders</option>
          <option value="quote" ${calFilterStage === "quote" ? "selected" : ""}>Quotes / Tentative</option>
          <option value="progress" ${calFilterStage === "progress" ? "selected" : ""}>In Progress</option>
          <option value="done" ${calFilterStage === "done" ? "selected" : ""}>Completed</option>
        </select>
      </label>
      <label class="cal-check"><input type="checkbox" data-testid="cal-toggle-tentative" ${calShowTentative ? "checked" : ""} onchange="calShowTentative=this.checked; show('calendar')"> Show quotes</label>
      <label class="cal-check"><input type="checkbox" data-testid="cal-toggle-completed" ${calShowCompleted ? "checked" : ""} onchange="calShowCompleted=this.checked; show('calendar')"> Show completed</label>
    </div>
  </div>`;
}

function renderCalWeek(cursor) {
  const start = calWeekStart(cursor);
  const today = calTodayKey();
  const cols = [];
  for (let i = 0; i < 7; i++) {
    const day = calAddDays(start, i);
    const key = calKey(day);
    const isToday = key === today;
    const isOff = calShopDayClosed(day);
    const label = day.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
    cols.push(`<div class="cal-week-col ${isToday ? "is-today" : ""} ${isOff ? "is-off" : ""}" data-testid="cal-day" data-date="${esc(key)}" onclick="onCalDayClick(event,'${esc(key)}')">
      <div class="cal-week-head">
        <button type="button" class="cal-day-link" onclick="event.stopPropagation(); openCalDay('${esc(key)}')">${esc(label)}</button>
        <span class="cal-day-actions">
          <button type="button" class="cal-mini-btn" data-testid="cal-add-timeoff" title="Add time off" onclick="event.stopPropagation(); openCalTimeOff('${esc(key)}')">+ Time off</button>
        </span>
      </div>
      ${isOff ? `<p class="cal-off-label">${calIsSunday(day) ? "Usual day off" : "Shop closed"}</p>` : ""}
      ${renderCalDayBody(key, false)}
    </div>`);
  }
  return `<div class="cal-week" data-testid="cal-week">${cols.join("")}</div>`;
}

function renderCalMonth(cursor) {
  const month = calDate(cursor).getMonth();
  const start = calMonthGridStart(cursor);
  const last = new Date(calDate(cursor).getFullYear(), month + 1, 0);
  const end = calAddDays(new Date(last.getFullYear(), last.getMonth(), last.getDate() - last.getDay()), 6);
  const today = calTodayKey();
  const cells = [];
  ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].forEach(n => {
    cells.push(`<div class="cal-dow ${n === "Sun" ? "is-off" : ""}">${n}</div>`);
  });
  for (let d = new Date(start); d <= end; d = calAddDays(d, 1)) {
    const key = calKey(d);
    const inMonth = d.getMonth() === month;
    const isToday = key === today;
    const isOff = calShopDayClosed(d);
    const offs = calTimeOffOnDay(key);
    const jobsDay = calJobsOnDay(key);
    const evs = calEventsOnDay(key);
    const offTags = offs.map(o => {
      const when = (typeof describeTimeOff === "function") ? describeTimeOff(o.entry) : "off";
      return `<span class="cal-off-tag" title="${esc(o.tech.name + " — " + when)}">${esc(o.tech.name.split(" ")[0])} off</span>`;
    }).join("");
    const pills = jobsDay.map(j => calJobPill(j, true)).join("") + evs.map(e => calShopEventChip(e)).join("");
    cells.push(`<div class="cal-cell ${inMonth ? "" : "out"} ${isToday ? "is-today" : ""} ${isOff ? "is-off" : ""}" data-testid="cal-day" data-date="${esc(key)}" onclick="onCalDayClick(event,'${esc(key)}')">
      <div class="cal-cell-head">
        <button type="button" class="cal-num" onclick="event.stopPropagation(); openCalDay('${esc(key)}')">${d.getDate()}</button>
        <button type="button" class="cal-mini-btn" data-testid="cal-add-timeoff" title="Add time off" onclick="event.stopPropagation(); openCalTimeOff('${esc(key)}')">+</button>
      </div>
      <div class="cal-cell-tags">${offTags}</div>
      ${pills}
    </div>`);
  }
  return `<div class="cal-month" data-testid="cal-month">${cells.join("")}</div>`;
}

function renderCalDayTechs(cursor) {
  const key = calKey(cursor);
  const isOff = calShopDayClosed(cursor);
  const techs = (typeof techRecords === "function" ? techRecords(false) : []).filter(t => {
    if (calFilterTech === "all") return true;
    return t.name === calFilterTech || t.id === calFilterTech;
  });
  const dayJobs = calJobsOnDay(key);
  const lanes = techs.map(t => {
    const mine = dayJobs.filter(j => {
      if (typeof jobHasTech === "function") return jobHasTech(j, t.name) || j.assignedTo === t.name;
      return j.assignedTo === t.name;
    });
    const split = calSplitDayJobs(mine);
    const offs = (calFilterTech !== "all" && t.name !== calFilterTech && t.id !== calFilterTech) ? [] : calTimeOffOnDay(key).filter(o => o.tech.name === t.name);
    return `<div class="cal-lane" data-testid="cal-lane" data-tech="${esc(t.name)}">
      <div class="cal-lane-head">
        ${typeof techDot === "function" ? techDot(t.name, "lg") : ""}
        <div>
          <strong>${esc(t.name)}</strong>
          <div class="meta">${mine.length} job${mine.length === 1 ? "" : "s"}</div>
        </div>
      </div>
      ${offs.map(calOffBanner).join("")}
      ${renderCalJobSections(split, true, t.name)}
      ${!mine.length && !offs.length ? `<p class="cal-none">No work scheduled</p>` : ""}
      <button type="button" class="cal-mini-btn cal-lane-add" onclick="openCalDayAssign('${esc(key)}','${esc(t.name)}')">+ Schedule here</button>
    </div>`;
  }).join("");
  const unassigned = dayJobs.filter(j => {
    const names = (typeof jobTechNames === "function") ? jobTechNames(j) : (j.assignedTo ? [j.assignedTo] : []);
    if (names.some(n => techs.some(rec => rec.name === n))) return false;
    if ((typeof isPoolAssignment === "function") ? isPoolAssignment(j) : (typeof isPoolTech === "function" && isPoolTech(j.assignedTo))) {
      return !techs.some(rec => rec.name === "AOM Shop");
    }
    return true;
  });
  return `
  <div class="cal-day-wrap" data-testid="cal-day-techs" data-date="${esc(key)}">
    <div class="cal-day-toolbar">
      <p class="muted-copy">${isOff ? (calIsSunday(cursor) ? "Sunday is a usual day off, but you can still schedule work if you need to." : "The shop is marked closed this day.") : "Each column is one tech. Any-time jobs sit at the top; timed jobs are listed by start time."}</p>
      <button type="button" class="ghost-btn" data-testid="cal-add-timeoff" onclick="openCalTimeOff('${esc(key)}')">+ Add Time Off</button>
    </div>
    <div class="cal-lanes" style="grid-template-columns:repeat(${Math.max(techs.length,1)},minmax(0,1fr))">${lanes}</div>
    ${unassigned.length ? `<p class="muted-copy" style="margin-top:0.6rem">Other jobs this day: ${unassigned.map(j => esc((j.customerName || jobLabel(j)) + " (" + (j.assignedTo || "no tech") + ")")).join(", ")}</p>` : ""}
  </div>`;
}

function renderCalDayBody(key, compact) {
  const offs = calTimeOffOnDay(key);
  const split = calSplitDayJobs(calJobsOnDay(key));
  const evs = calEventsOnDay(key);
  const hasAnything = offs.length || split.any.length || split.timed.length || evs.length;
  return `
    ${offs.map(calOffBanner).join("")}
    ${renderCalJobSections(split, compact)}
    ${evs.map(calShopEventChip).join("")}
    ${hasAnything ? "" : `<p class="cal-none">No work scheduled</p>`}`;
}

function renderCalJobSections(split, compact, laneTech) {
  let html = "";
  if (split.any.length) {
    html += `<div class="cal-sec" data-testid="cal-sec-anytime"><div class="cal-sec-label">Any time that day</div>${split.any.map(j => calJobPill(j, compact, laneTech)).join("")}</div>`;
  }
  if (split.timed.length) {
    html += `<div class="cal-sec" data-testid="cal-sec-timed"><div class="cal-sec-label">Timed jobs</div>${split.timed.map(j => calJobPill(j, compact, laneTech)).join("")}</div>`;
  }
  return html;
}

function calOffBanner(o) {
  const when = (typeof describeTimeOff === "function") ? describeTimeOff(o.entry) : "off";
  let short = "Full day off";
  if (o.entry) {
    if (o.entry.kind === "full" || (!o.entry.from && !o.entry.to)) short = "Full day off";
    else if (o.entry.from && !o.entry.to) short = "Off after " + (typeof fmtClock === "function" ? fmtClock(o.entry.from) : o.entry.from);
    else if (!o.entry.from && o.entry.to) short = "Off until " + (typeof fmtClock === "function" ? fmtClock(o.entry.to) : o.entry.to);
    else short = "Off " + (typeof fmtClock === "function" ? fmtClock(o.entry.from) + "–" + fmtClock(o.entry.to) : (o.entry.from + "–" + o.entry.to));
  }
  return `<div class="cal-off-banner" data-testid="cal-off-banner" data-tech="${esc(o.tech.name)}" title="${esc(o.tech.name + " — " + when)}">${esc(o.tech.name)} — ${esc(short)}</div>`;
}

function calJobPill(j, compact, laneTech) {
  const recs = (typeof jobTechRecords === "function") ? jobTechRecords(j) : (j.assignedTo ? [{ name: j.assignedTo }] : []);
  const color = typeof techColor === "function" ? techColor((recs[0] && recs[0].name) || j.assignedTo || "") : "#0B1F3A";
  const det = typeof detectScheduleWindow === "function" ? detectScheduleWindow(j.schedule) : {};
  const anytime = typeof isAnyTimeSchedule === "function" ? isAnyTimeSchedule(j.schedule) : true;
  const timeLabel = anytime ? "Any time" : ((typeof fmtClock === "function" && det.time) ? fmtClock(det.time) : "");
  const conflicts = calJobConflicts(j, laneTech || "");
  const tentative = calJobTentative(j);
  const complete = calJobComplete(j);
  const stage = typeof docStage === "function" ? docStage(j) : (j.stage || "");
  const title = (j.customerName || "Work") + (j.boat ? " · " + j.boat : "");
  const names = recs.map(rec => rec.name);
  const bits = [timeLabel, names.join(", ") || "No tech", stage];
  if (tentative) bits.push("Tentative");
  if (complete) bits.push("Done");
  const withLabel = (laneTech && typeof jobWithLabel === "function") ? jobWithLabel(j, laneTech) : "";
  const dots = recs.length
    ? `<span class="cal-pill-techs">${recs.map(rec => (typeof techDot === "function" ? techDot(rec.name) : "") + (compact ? "" : " " + esc(rec.name))).join(compact ? "" : ", ")}</span>`
    : `<span class="cal-pill-tech">No tech</span>`;
  return `<button type="button" class="cal-pill ${conflicts.length ? "has-conflict" : ""} ${tentative ? "is-tentative" : ""} ${complete ? "is-done" : ""}" data-testid="cal-job" data-job="${esc(j.id)}" style="border-left-color:${esc(color)}" onclick="event.stopPropagation(); openCalJob('${esc(j.id)}')" title="${esc(title + " — " + bits.join(" · "))}${conflicts.length ? " — " + conflicts[0] : ""}">
    <span class="cal-pill-time">${esc(timeLabel)}</span>
    <span class="cal-pill-title">${esc(compact ? (j.customerName || (typeof jobLabel === "function" ? jobLabel(j) : j.jobNumber)) : title)}</span>
    ${dots}
    ${withLabel ? `<span class="cal-with-badge" data-testid="cal-with">${esc(withLabel)}</span>` : ""}
    ${conflicts.length ? `<span class="cal-pill-flag" title="${esc(conflicts.join(" "))}">!</span>` : ""}
  </button>`;
}

function calShopEventChip(e) {
  return `<button type="button" class="cal-pill cal-shop-event" data-testid="cal-shop-event" title="${esc(e.note || e.title || "Shop event")}">
    <span class="cal-pill-time">Shop</span>
    <span class="cal-pill-title">${esc(e.title || "Shop event")}</span>
  </button>`;
}

function renderCalQueue(queue) {
  const rows = (queue || []).length ? queue.map(j => {
    const reason = typeof queueReason === "function" ? queueReason(j) : "";
    const stage = typeof docStage === "function" ? docStage(j) : (j.stage || "");
    return `<div class="cal-queue-row" data-testid="cal-queue-row" data-job="${esc(j.id)}">
      <button type="button" class="linkish" onclick="openCalJob('${esc(j.id)}')">${esc(typeof jobLabel === "function" ? jobLabel(j) : j.jobNumber)}</button>
      <div class="meta">${esc(j.customerName || "No customer")} · ${esc(j.boat || j.motor || "No boat")}</div>
      <div class="meta">${esc(stage)}${reason ? " · " + esc(reason) : ""}</div>
      <button type="button" class="ghost-btn" data-testid="cal-queue-schedule" onclick="openCalJob('${esc(j.id)}','schedule')">Schedule</button>
    </div>`;
  }).join("") : `<p class="muted-copy" data-testid="cal-queue-empty">Nothing is waiting for a date or a tech.</p>`;
  return `
  <aside class="cal-queue ${calQueueOpen ? "open" : ""}" data-testid="cal-queue">
    <div class="cal-queue-head">
      <h3>Unscheduled <span class="pipe-count">${(queue || []).length}</span></h3>
      <button type="button" class="ghost-btn" data-testid="cal-queue-toggle" onclick="calQueueOpen=!calQueueOpen; show('calendar')">${calQueueOpen ? "Hide" : "Show"}</button>
    </div>
    <p class="muted-copy">Open sales orders, and quotes with labor, that still need a date or a real person. Jobs sitting with AOM Shop stay here until someone is picked.</p>
    <div class="cal-queue-list">${calQueueOpen ? rows : ""}</div>
  </aside>`;
}

function renderCalDrawer() {
  const d = calDrawer || {};
  let body = "";
  if (d.type === "job") body = renderCalJobPanel(d.id, d.focus);
  else if (d.type === "timeoff") body = renderCalTimeOffPanel(d.date, d.tech);
  else body = renderCalDayPanel(d.date, d.tech);
  return `
  <div class="cal-drawer-back" data-testid="cal-drawer" onclick="if(event.target===this) closeCalDrawer()">
    <aside class="cal-drawer" onclick="event.stopPropagation()">
      <button type="button" class="cal-drawer-close" onclick="closeCalDrawer()" aria-label="Close">×</button>
      ${body}
    </aside>
  </div>`;
}

function renderCalJobPanel(id, focus) {
  const j = (jobs || []).find(x => x.id === id);
  if (!j) return `<p class="muted-copy">That job could not be found.</p>`;
  const stage = typeof docStage === "function" ? docStage(j) : j.stage;
  const status = typeof assignmentStatus === "function" ? assignmentStatus(j) : "";
  const det = typeof detectScheduleWindow === "function" ? detectScheduleWindow(j.schedule) : { window: "any", date: "", time: "", endTime: "", hours: "" };
  const timed = det.window === "timed";
  const warn = (typeof scheduleWarningHtml === "function")
    ? scheduleWarningHtml((typeof jobTechNames === "function" ? jobTechNames(j) : (j.assignedTo || "")), det.date, j.schedule, "assign-warning")
    : "";
  const conflicts = calJobConflicts(j);
  const today = calTodayKey();
  return `
  <div data-testid="cal-job-panel" data-job="${esc(j.id)}">
    <p class="page-kicker">${esc(stage)}${status ? " · " + esc(status) : ""}</p>
    <h3>${esc(j.customerName || "No customer")}</h3>
    <p class="muted-copy">${esc(typeof jobLabel === "function" ? jobLabel(j) : j.jobNumber)} · ${esc(j.boat || "No boat")}${j.motor ? " · " + esc(j.motor) : ""}</p>
    <p class="cal-job-summary">${(typeof jobTechRecords === "function" && jobTechRecords(j).length) ? jobTechRecords(j).map(rec => (typeof techDot === "function" ? techDot(rec.name) : "") + " " + esc(rec.name)).join(", ") : (j.assignedTo ? ((typeof techDot === "function" ? techDot(j.assignedTo) : "") + " " + esc(j.assignedTo)) : "No tech")} · ${j.schedule && j.schedule.start ? esc(typeof fmtSchedule === "function" ? fmtSchedule(j.schedule) : j.schedule.start) : "Not scheduled"}${calJobTentative(j) ? " · Tentative" : ""}</p>
    ${conflicts.length ? "" : ""}
    <div class="cal-drawer-actions">
      <button type="button" class="btn" onclick="closeCalDrawer(); (typeof openWorkDoc === 'function' ? openWorkDoc('${esc(j.id)}') : show('job','${esc(j.id)}'))">Open in Work</button>
      ${j.schedule && j.schedule.start ? `<button type="button" class="cal-shopchex-note sm" data-testid="shopchex-note" onclick="closeCalDrawer(); openShopChex('${esc(calKey(j.schedule.start))}','${esc(j.id)}')">Show in ShopChex (3D)</button>` : ""}
    </div>
    <h4>Reschedule or reassign</h4>
    <p class="muted-copy">Same rules as the Techs page. A warning shows if this lands on a usual day off or during time off, but you can still save.</p>
    <form onsubmit="submitCalSchedule(event,'${esc(j.id)}')" data-testid="cal-reschedule-form" oninput="refreshScheduleWarning(this)">
      <div class="asg-grid">
        <div class="asg-techs-span">
          <label>Assigned techs</label>
          ${typeof renderTechChips === "function" ? renderTechChips((typeof jobTechNames === "function" ? jobTechNames(j) : [j.assignedTo]), "assign-techs") : ""}
        </div>
        <div>
          <label>Scheduled date</label>
          <input name="date" type="date" value="${esc(det.date || today)}" data-testid="assign-date" onchange="refreshScheduleWarning(this.form)">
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
          <input name="durationHours" type="number" min="0" step="0.25" value="${esc(timed ? String(det.hours || "") : "")}">
        </div>
        <div>
          <label>Note</label>
          <input name="note" value="${esc((j.schedule && j.schedule.note) || "")}" placeholder="Optional">
        </div>
      </div>
      <div data-warn-slot data-warn-id="assign-warning">${warn}</div>
      <label class="asg-check"><input type="checkbox" name="fillLabor" value="1" checked> Also put this tech on labor lines that do not already have someone</label>
      <button class="btn" type="submit" style="margin-top:0.65rem" data-testid="cal-reschedule-save">Save schedule</button>
    </form>
  </div>`;
}

function renderCalDayPanel(date, presetTech) {
  const key = calKey(date);
  const nice = typeof fmtNiceDate === "function" ? fmtNiceDate(key) : key;
  const queue = typeof jobsNeedingAssignOrSchedule === "function" ? jobsNeedingAssignOrSchedule() : [];
  const offs = calTimeOffOnDay(key);
  const split = calSplitDayJobs(calJobsOnDay(key));
  const queueForms = queue.length ? queue.map(j => {
    return `<form class="cal-day-queue-form" onsubmit="submitCalQueueAssign(event,'${esc(j.id)}')" data-testid="cal-day-assign" data-job="${esc(j.id)}" oninput="refreshScheduleWarning(this)">
      <div class="cal-day-queue-head">
        <strong>${esc(j.customerName || (typeof jobLabel === "function" ? jobLabel(j) : j.id))}</strong>
        <span class="meta">${esc(typeof jobLabel === "function" ? jobLabel(j) : "")} · ${esc(typeof queueReason === "function" ? queueReason(j) : "")}</span>
      </div>
      <input type="hidden" name="date" value="${esc(key)}">
      <div class="asg-grid">
        <div>
          <label>Assigned techs</label>
          ${typeof renderTechChips === "function" ? renderTechChips(presetTech ? [presetTech] : [], "assign-techs") : ""}
        </div>
        <div>
          <label>Time</label>
          <select name="window" onchange="toggleAssignTime(this)" data-testid="assign-window">
            <option value="any" selected>Any time that day</option>
            <option value="timed">Specific time</option>
          </select>
        </div>
        <div class="asg-timed" style="display:none">
          <label>Start time</label>
          <input name="startTime" type="time" data-testid="assign-start" onchange="refreshScheduleWarning(this.form)">
        </div>
      </div>
      <div data-warn-slot data-warn-id="assign-warning"></div>
      <button class="btn" type="submit">Schedule on ${esc(nice)}</button>
    </form>`;
  }).join("") : `<p class="muted-copy">Nothing is waiting in the unscheduled list.</p>`;
  return `
  <div data-testid="cal-day-panel" data-date="${esc(key)}">
    <p class="page-kicker">Day</p>
    <h3>${esc(nice)}</h3>
    ${offs.map(calOffBanner).join("")}
    ${renderCalJobSections(split, false)}
    <div class="cal-drawer-actions">
      <button type="button" class="btn secondary" onclick="openCalDay('${esc(key)}')">Open Day by Tech</button>
      <button type="button" class="ghost-btn" data-testid="cal-add-timeoff" onclick="openCalTimeOff('${esc(key)}')">+ Add Time Off</button>
    </div>
    <h4>Schedule a job onto this day</h4>
    <p class="muted-copy">Pick a person and a time. Jobs sitting with AOM Shop stay in the unscheduled list until a real person is picked.</p>
    ${queueForms}
  </div>`;
}

function renderCalTimeOffPanel(date, presetTech) {
  const key = calKey(date);
  const nice = typeof fmtNiceDate === "function" ? fmtNiceDate(key) : key;
  const techs = (typeof techRecords === "function" ? techRecords(false) : []).filter(t => t && t.name !== "AOM Shop" && !t.locked);
  const options = techs.map(t => `<option value="${esc(t.id)}" ${presetTech && (presetTech === t.name || presetTech === t.id) ? "selected" : ""}>${esc(t.name)}</option>`).join("");
  const existing = calTimeOffOnDay(key);
  return `
  <div data-testid="cal-timeoff-panel" data-date="${esc(key)}">
    <p class="page-kicker">Time off</p>
    <h3>${esc(nice)}</h3>
    <p class="muted-copy">This does not block scheduling — it just raises a warning if someone books this person on a day or time they are unavailable.</p>
    ${existing.length ? existing.map(calOffBanner).join("") : `<p class="muted-copy">No time off is on file for this day yet.</p>`}
    <form onsubmit="submitCalTimeOff(event)" data-testid="cal-timeoff-form">
      <div class="asg-grid">
        <div>
          <label>Who *</label>
          <select name="techId" required data-testid="cal-timeoff-tech">${options}</select>
        </div>
        <div>
          <label>Date *</label>
          <input name="date" type="date" required value="${esc(key)}" data-testid="cal-timeoff-date">
        </div>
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
        <div style="grid-column:1/-1">
          <label>Reason / note</label>
          <input name="note" placeholder="Optional, for example Day off or Leaves at noon">
        </div>
      </div>
      <button class="btn" type="submit" style="margin-top:0.7rem" data-testid="cal-timeoff-save">Add time off</button>
    </form>
  </div>`;
}

/* ---------- Actions ---------- */
function setCalView(mode) {
  calendarMode = mode;
  calDrawer = null;
  show("calendar");
}
function setCalTechFilter(name) {
  calFilterTech = name || "all";
  show("calendar");
}
function setCalStageFilter(v) {
  calFilterStage = v || "all";
  show("calendar");
}
function closeCalDrawer() {
  calDrawer = null;
  show("calendar");
}
function openCalJob(id, focus) {
  calDrawer = { type: "job", id, focus: focus || "" };
  show("calendar");
}
function openCalTimeOff(date, tech) {
  calDrawer = { type: "timeoff", date, tech: tech || "" };
  show("calendar");
}
function openCalDayAssign(date, tech) {
  calDrawer = { type: "day", date, tech: tech || "" };
  show("calendar");
}
function openCalDay(date) {
  calendarCursor = calDate(date);
  calendarMode = "day";
  calDrawer = null;
  show("calendar");
}
function onCalDayClick(ev, date) {
  if (ev && ev.target && ev.target.closest && ev.target.closest("button, a, input, select, textarea, form, .cal-pill, .cal-off-banner")) return;
  if ((calendarMode || "week") === "month") {
    openCalDay(date);
    return;
  }
  openCalDayAssign(date);
}

shiftCalendar = function(dir) {
  const d = calDate(calendarCursor);
  const mode = calendarMode || "week";
  if (mode === "week") d.setDate(d.getDate() + dir * 7);
  else if (mode === "day") d.setDate(d.getDate() + dir);
  else d.setMonth(d.getMonth() + dir);
  calendarCursor = d;
  calDrawer = null;
  show("calendar");
};

function submitCalSchedule(e, id) {
  e.preventDefault();
  const f = new FormData(e.target);
  const techs = typeof readAssignedTechsFromForm === "function" ? readAssignedTechsFromForm(e.target) : [String(f.get("assignedTo") || "").trim()].filter(Boolean);
  const schedule = typeof buildScheduleFromForm === "function" ? buildScheduleFromForm(f) : { start: f.get("date") };
  if (typeof applyJobAssignment === "function") {
    applyJobAssignment(id, { techs, tech: techs[0] || "", schedule, fillLabor: !!f.get("fillLabor") });
  }
  if (typeof toast === "function") toast("Schedule saved.");
  calDrawer = null;
  if (schedule && schedule.start) calendarCursor = calDate(schedule.start);
  show("calendar");
}

function submitCalQueueAssign(e, id) {
  e.preventDefault();
  const f = new FormData(e.target);
  const techs = typeof readAssignedTechsFromForm === "function" ? readAssignedTechsFromForm(e.target) : [String(f.get("assignedTo") || "").trim()].filter(Boolean);
  if (!techs.length) {
    if (typeof toast === "function") toast("Pick a technician.");
    return;
  }
  const schedule = typeof buildScheduleFromForm === "function" ? buildScheduleFromForm(f) : { start: f.get("date") };
  if (!schedule.start) {
    if (typeof toast === "function") toast("Pick a date.");
    return;
  }
  if (typeof applyJobAssignment === "function") {
    applyJobAssignment(id, { techs, tech: techs[0], schedule, fillLabor: true });
  }
  if (typeof toast === "function") toast("Scheduled for " + techs.join(" and ") + ".");
  calDrawer = null;
  calendarCursor = calDate(schedule.start);
  show("calendar");
}

function submitCalTimeOff(ev) {
  ev.preventDefault();
  const fd = new FormData(ev.target);
  const c = typeof companyData === "function" ? companyData() : null;
  if (!c) return;
  const id = String(fd.get("techId") || "").trim();
  const t = (c.techs || []).find(x => x.id === id || x.name === id);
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
  calendarCursor = calDate(date);
  calDrawer = null;
  show("calendar");
}
