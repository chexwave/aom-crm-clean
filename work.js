/* American Outboard Motors — Work list and record page (v10)
   Overrides renderBoard / renderJob / filterBoard only. Pipeline rules stay in pipeline.js. */

let boardSortKey = "received";
let boardSearchQuery = "";

function stageCount(stage) {
  if (stage === "All" || !stage) return jobs.length;
  return jobs.filter(j => docStage(j) === stage).length;
}

function workList(stageFilter) {
  const filter = stageFilter || boardStageFilter || "All";
  if (filter === "All" || filter === "") return jobs.slice();
  return jobs.filter(j => docStage(j) === filter);
}

function workSortValue(j, key) {
  if (key === "customer") return (j.customerName || "\uFFFF").toLowerCase();
  if (key === "stage") return STAGES.indexOf(docStage(j));
  if (key === "scheduled") return (j.schedule && j.schedule.start) || "\uFFFF";
  if (key === "tech") return (j.assignedTo || "\uFFFF").toLowerCase();
  if (key === "number") return docNum(j);
  if (key === "status") return (subState(j) || "").toLowerCase();
  return j.received || j.created || "";
}

function sortedWork(list, key) {
  const k = key || boardSortKey || "received";
  const dir = (k === "received" || k === "number") ? -1 : 1;
  return list.slice().sort((a, b) => {
    const av = workSortValue(a, k);
    const bv = workSortValue(b, k);
    if (av < bv) return -1 * dir;
    if (av > bv) return 1 * dir;
    return (jobLabel(a) || "").localeCompare(jobLabel(b) || "");
  });
}

function setWorkSort(key) {
  boardSortKey = key || "received";
  const q = (document.getElementById("boardSearch") || {}).value || boardSearchQuery;
  show("board");
  const input = document.getElementById("boardSearch");
  if (input && q) { input.value = q; filterBoard(q); }
}

function openPipeline(stage) {
  boardStageFilter = stage || "All";
  show("board");
}

function openWorkDoc(id) {
  if (typeof openDoc === "function") return openDoc(id);
  const j = jobs.find(x => x.id === id);
  if (!j) return show("board");
  if (docStage(j) === "Archive") show("archive-doc", id);
  else show("job", id);
}

function filterBoard(q) {
  boardSearchQuery = q || "";
  const term = boardSearchQuery.toLowerCase();
  let shown = 0;
  document.querySelectorAll("#workList .work-row").forEach(el => {
    const ok = !term || (el.dataset.search || "").includes(term);
    el.style.display = ok ? "" : "none";
    if (ok) shown++;
  });
  const empty = document.getElementById("workListEmpty");
  const count = document.getElementById("workVisibleCount");
  if (empty) empty.hidden = shown > 0;
  if (count) count.textContent = shown + (shown === 1 ? " record" : " records");
}

function officialPartsFlag(j) {
  return docStage(j) === "Sales Order" && partsNeedOrdering(j);
}

function renderBoard() {
  if (boardStageFilter === "") boardStageFilter = "All";
  const filter = boardStageFilter || "All";
  const list = sortedWork(workList(filter), boardSortKey);

  const tabs = ["Estimate", "Quote", "Sales Order", "Invoice", "Archive", "All"].map(s => {
    const n = stageCount(s);
    const on = filter === s;
    const label = s === "All" ? "All" : s;
    return `<button type="button" class="work-tab${on ? " on" : ""}" data-stage="${esc(s)}" onclick="openPipeline('${s}')">${esc(label)} <b>${n}</b></button>`;
  }).join("");

  const sortOpts = [
    ["received", "Newest first"],
    ["customer", "Customer"],
    ["stage", "Stage"],
    ["status", "Status"],
    ["tech", "Technician"],
    ["scheduled", "Scheduled date"],
    ["number", "Record number"]
  ].map(([k, lab]) => `<option value="${k}" ${boardSortKey === k ? "selected" : ""}>${lab}</option>`).join("");

  const rows = list.map(j => {
    const stage = docStage(j);
    const sub = subState(j);
    const flag = officialPartsFlag(j);
    const sched = j.schedule && j.schedule.start ? fmtWhen(j.schedule.start) : "—";
    const search = [
      j.customerName, j.boat, j.motor, j.year, j.sn, stage, sub, jobLabel(j),
      punchLabel(j), j.assignedTo, (j.workGroups || []).join(" "),
      flag ? "parts need ordering" : "", j.note || "",
      (j.numberAliases || (typeof docNumberAliases === "function" ? docNumberAliases(j) : [])).join(" "),
      j.jobNumber || "", j.invoiceNumber || ""
    ].join(" ").toLowerCase();
    const dueOrTotal = stage === "Invoice"
      ? money(Math.max(0, amountDue(j))) + " owed"
      : (stage === "Archive" ? money(jobAmount(j)) : money(jobAmount(j)));
    return `<tr class="work-row stage-${stage.replace(/\s+/g, "-").toLowerCase()}" data-search="${esc(search)}" onclick="openWorkDoc('${j.id}')">
      <td class="work-rec">
        <strong>${esc(jobLabel(j))}</strong>
        <span class="meta">Punch ID ${esc(punchLabel(j))}</span>
      </td>
      <td>${esc(j.customerName || "No customer yet")}</td>
      <td>${j.boat || j.motor ? `${esc(j.boat || "Motor only")}<div class="meta">${esc(j.motor || "No motor")}</div>` : `<span class="meta">No boat or motor</span>`}</td>
      <td><span class="sub-badge">${esc(sub)}</span>${typeof tcxBalanceBadge === "function" ? tcxBalanceBadge(j) : ""}</td>
      <td>${esc(typeof formatJobTechs === "function" ? formatJobTechs(j) : (j.assignedTo || "—"))}</td>
      <td>${esc(sched)}</td>
      <td class="work-flags">${flag ? `<span class="sub-badge flag">Parts need ordering</span>` : "—"}</td>
      <td class="work-amt">${esc(dueOrTotal)}</td>
    </tr>`;
  }).join("");

  const heading = filter === "All" ? "All work" : filter;
  const lead = filter === "All"
    ? "Every estimate, quote, sales order, invoice, and archived record. Click a row to open it."
    : (filter === "Archive"
      ? "Paid invoices and records merged into another sales order."
      : "Records currently in this stage. Click a row to open it.");

  return `
  <div class="work-page">
    <div class="page-head">
      <div>
        <p class="crumb"><a href="#" onclick="show('home');return false">Shop Hub</a> / Work</p>
        <h2>${esc(heading)}</h2>
        <p class="hub-lead">${esc(lead)}</p>
      </div>
    </div>
    <nav class="work-tabs" aria-label="Filter by stage">${tabs}</nav>
    <div class="work-toolbar">
      <input id="boardSearch" type="search" placeholder="Search customer, boat, punch ID, technician…" oninput="filterBoard(this.value)" value="${esc(boardSearchQuery)}">
      <label class="work-sort">Sort
        <select onchange="setWorkSort(this.value)">${sortOpts}</select>
      </label>
      <span class="meta" id="workVisibleCount">${list.length} ${list.length === 1 ? "record" : "records"}</span>
      <button class="btn" type="button" onclick="show('new')">+ New Estimate</button>
    </div>
    <div class="work-table-wrap section">
      <table class="data-table work-table" id="workList">
        <thead>
          <tr>
            <th onclick="setWorkSort('number')">Record</th>
            <th onclick="setWorkSort('customer')">Customer</th>
            <th>Boat / Motor</th>
            <th onclick="setWorkSort('status')">Status</th>
            <th onclick="setWorkSort('tech')">Technician</th>
            <th onclick="setWorkSort('scheduled')">Scheduled</th>
            <th>Flags</th>
            <th>Amount</th>
          </tr>
        </thead>
        <tbody>
          ${rows || ""}
        </tbody>
      </table>
      <p class="muted-copy" id="workListEmpty" ${list.length ? "hidden" : ""}>No records in this view.</p>
    </div>
  </div>`;
}

function stageRail(current) {
  const idx = STAGES.indexOf(current);
  return `<ol class="stage-rail" aria-label="Record stage">
    ${STAGES.map((s, i) => {
      const cls = i < idx ? "done" : (i === idx ? "current" : "todo");
      return `<li class="${cls}"><span class="rail-dot">${i < idx ? "✓" : (i + 1)}</span><span class="rail-name">${esc(s)}</span></li>`;
    }).join("")}
  </ol>`;
}

function nextStepInfo(j) {
  const stage = docStage(j);
  const items = [];
  let title = "";
  let action = "";
  let actionFn = "";
  let testid = "";
  let ready = false;
  let hint = "";

  if (stage === "Estimate") {
    title = "Next step: turn this estimate into a quote";
    const check = canBecomeQuote(j);
    const hasCust = !!(j.customerId && j.customerName);
    items.push({ ok: hasCust, text: hasCust ? "A customer is attached" : "Attach a customer", href: "#summary-section" });
    items.push({ ok: hasLine(j), text: hasLine(j) ? "At least one part, labor, or service is listed" : "Add at least one part, labor, or service", href: "#lines-section" });
    ready = check.ok;
    action = "Turn into a quote";
    actionFn = `promoteToQuote('${j.id}')`;
    testid = "to-quote";
  } else if (stage === "Quote") {
    title = "Next step: turn this quote into a sales order";
    const check = canBecomeSalesOrder(j);
    const needSched = hasLaborOrService(j);
    const hasApproval = (j.approvals || []).length > 0;
    const depOk = depositSatisfied(j);
    const hasTech = !!j.assignedTo;
    const hasSched = !!(j.schedule && j.schedule.start);
    items.push({ ok: hasApproval, text: hasApproval ? "Customer approval is recorded (who, when, and how)" : "Record customer approval (who, when, and how)", href: "#approval-section" });
    items.push({
      ok: depOk,
      text: depOk
        ? (j.depositOverride && j.depositOverride.reason && depositsCollected(j) + 1e-9 < requiredDeposit(j)
          ? "Deposit requirement was overridden"
          : "A deposit of " + money(requiredDeposit(j)) + " has been collected")
        : "Collect a deposit of " + money(requiredDeposit(j)) + " (or record an override with a reason)",
      href: "#deposit-section"
    });
    if (needSched) {
      items.push({ ok: hasTech, text: hasTech ? "A technician is assigned" : "Assign a technician", href: "#schedule-section" });
      items.push({ ok: hasSched, text: hasSched ? "A date and time is scheduled" : "Set a date and time on the calendar", href: "#schedule-section" });
    }
    ready = check.ok;
    action = "Turn into a sales order";
    actionFn = `promoteToSalesOrder('${j.id}')`;
    testid = "to-so";
  } else if (stage === "Sales Order") {
    const complete = !!(j.jobComplete || (j.timesheets || []).some(t => t.jobComplete));
    if (!complete) {
      title = "Next step: finish the work, then invoice";
      items.push({
        ok: false,
        text: "When the job is done, a timesheet marked Job Complete (or the button below) makes this sales order ready for invoicing",
        href: "#timesheet-section"
      });
      if (hasLaborOrService(j) && !scheduleReady(j)) {
        items.push({ ok: false, text: "Assign a technician and a scheduled date so work can be planned", href: "#schedule-section" });
      }
      action = "Mark job complete (from timesheet)";
      actionFn = `markJobComplete('${j.id}')`;
      testid = "mark-complete";
      ready = true;
      hint = "This is a stand-in until TimeChex posts a Job Complete flag.";
    } else {
      title = "Next step: review the work and create the invoice";
      items.push({ ok: true, text: "Job Complete is on the timesheet", href: "#timesheet-section" });
      action = "Review and create invoice";
      actionFn = `startInvoiceReview('${j.id}')`;
      testid = "to-invoice-review";
      ready = true;
    }
  } else if (stage === "Invoice") {
    const due = amountDue(j);
    title = due <= 0.005 ? "This invoice is paid" : "Next step: record payments until the balance is settled";
    items.push({
      ok: due <= 0.005,
      text: due <= 0.005
        ? "Paid in full" + (due < -0.005 ? " (credit " + money(-due) + " on the customer)" : "")
        : "Amount still owed: " + money(due) + ". Payments can come in over time.",
      href: "#payment-section"
    });
    hint = "When the balance is $0 or the customer has a credit, this record is filed in the archive.";
  } else if (stage === "Archive") {
    title = j.mergedInto ? "This record was merged into another sales order" : "This record is paid and filed";
    items.push({ ok: true, text: j.mergedInto ? "Kept here for history, with a pointer to the combined sales order." : "The invoice is paid and the full history is stored in the archive." });
  }
  return { title, items, action, actionFn, testid, ready, hint };
}

function renderNextPanel(j) {
  const info = nextStepInfo(j);
  const items = (info.items || []).map(it => `
    <li class="${it.ok ? "is-done" : "is-open"}">
      <span class="check" aria-hidden="true">${it.ok ? "✓" : ""}</span>
      ${it.href ? `<a href="${it.href}">${esc(it.text)}</a>` : `<span>${esc(it.text)}</span>`}
    </li>`).join("");
  const primary = info.action && info.actionFn
    ? `<button class="btn${info.ready || info.testid === "mark-complete" ? "" : " secondary"}" data-testid="${esc(info.testid)}" type="button" onclick="${info.actionFn}">${esc(info.action)}</button>`
    : "";
  return `
    <section class="next-panel section" id="next-step">
      <h2>Next step</h2>
      <p class="next-title">${esc(info.title)}</p>
      <ul class="next-list">${items}</ul>
      ${info.hint ? `<p class="muted-copy">${esc(info.hint)}</p>` : ""}
      ${primary ? `<div class="doc-actions" style="justify-content:flex-start;margin-top:0.65rem">${primary}</div>` : ""}
    </section>`;
}

function renderStageBar(current) {
  return `<div class="stage-rail-wrap">${stageRail(current)}</div>`;
}

function fmtShortWhen(iso) {
  if (!iso) return "—";
  const d = new Date(iso.length <= 16 && iso.indexOf("T") > 0 ? iso : (iso.length <= 10 ? iso + "T12:00:00" : iso));
  if (isNaN(d)) return fmtWhen(iso);
  return d.toLocaleString("en-US", { timeZone: "America/New_York", weekday: "short", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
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

  const prev = prevStageOf(j);
  const toolBtns = [];
  if (prev) toolBtns.push(`<button type="button" class="more-link" data-testid="move-back" onclick="openMoveBackDialog('${j.id}')">${esc("Move back to " + prev)}</button>`);
  if (stage === "Invoice" || stage === "Archive") {
    toolBtns.push(`<button type="button" class="more-link" onclick="show('invoice-doc','${j.id}')">Open invoice document</button>`);
  }
  if (stage === "Sales Order" || (stage === "Quote" && checkSO.ok)) {
    toolBtns.push(`<button type="button" class="more-link" onclick="show('merge','${j.id}')">Merge into another sales order</button>`);
  }
  if (stage === "Estimate" || stage === "Quote") {
    toolBtns.push(`<button type="button" class="more-link more-link-strong" data-testid="print-doc" onclick="openInvoicePrint('${j.id}')">Print / Save PDF</button>`);
    toolBtns.push(`<button type="button" class="more-link more-link-strong" data-testid="prepare-send" onclick="openPrepareSend('${j.id}')">Prepare to send</button>`);
  }

  const attachCustomer = stage === "Estimate" && !j.customerId ? `
      <form onsubmit="attachCustomerToDoc(event,'${j.id}')">
        <p class="muted-copy">A customer is required before this can become a quote. You can add one now or later.</p>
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
      </form>` : "";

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

  const depositBlock = (stage === "Quote" || stage === "Sales Order" || (j.payments || []).length || j.depositOverride) && stage !== "Invoice" && stage !== "Archive" ? `
    <div class="section" id="deposit-section">
      <h2>Deposits</h2>
      ${stage === "Quote" ? `<p class="muted-copy">${esc(requiredDepositExplained(j))}. Required now: <strong>${money(req)}</strong>. Collected: <strong>${money(depositsCollected(j))}</strong>. Before an invoice exists, a deposit shows as a credit on the customer.</p>` : `<p class="muted-copy">Deposits already collected: <strong>${money(depositsCollected(j))}</strong>. These will be subtracted when the invoice is created.</p>`}
      ${j.depositOverride ? `<p class="muted-copy">Override recorded by ${esc(j.depositOverride.who)} on ${esc(fmtWhen(j.depositOverride.when))}.</p>` : ""}
      ${paymentsInDisplayOrder((j.payments || []).filter(p => p.kind === 'deposit' || (p.kind === 'fee' && (j.payments || []).some(x => x.id === p.parentPaymentId && x.kind === 'deposit')))).map(paymentHistoryLine).join("") || (stage !== "Quote" ? "<p class='muted-copy'>No deposits recorded.</p>" : "")}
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
      <h2>Technician and schedule${j.schedule && j.schedule.tentative ? ' <span class="sub-badge" data-testid="tentative-flag">Tentative</span>' : ""}</h2>
      <p class="muted-copy">${stage === "Quote" && hasLaborOrService(j) ? "Required before this quote can become a sales order, because there is labor or a service on it. " : (hasLaborOrService(j) ? "Technician and start time for this sales order. " : "Optional when there is no labor or service. ")}This date and time is what ShopChex will use later.${j.schedule && j.schedule.tentative ? " The technician and schedule are kept from when this was a sales order, and are marked tentative until you save them again." : ""}</p>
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
    </div>` : (j.assignedTo || (j.schedule && j.schedule.start) ? `<div class="section" id="schedule-section"><h2>Technician and schedule</h2><p>${esc(j.assignedTo || "—")} · ${j.schedule && j.schedule.start ? esc(fmtWhen(j.schedule.start)) : "Not scheduled"}${j.schedule && j.schedule.tentative ? " · Tentative" : ""}</p></div>` : "");

  const tsBlock = (stage === "Sales Order" || (j.timesheets || []).length) ? `
    <div class="section" id="timesheet-section" data-testid="timesheet-section">
      <h2>Timesheet log</h2>
      <p class="muted-copy">Timesheet hours are a log attached to this sales order. They do not add labor lines. Quoted labor starts the labor balance below zero, and each timesheet adds worked time to it. In Invoice review you choose the hours to bill. A Job Complete flag tells the CRM this sales order is ready for invoicing — the shop still reviews hours before the invoice is created.</p>
      ${(j.timesheets || []).length ? `<table class="data-table"><thead><tr><th>Date</th><th>Tech</th><th>Hours</th><th>Flags</th><th>Notes</th></tr></thead><tbody>
        ${j.timesheets.map(t => `<tr data-testid="ts-row" data-id="${t.id || ""}">
          <td>${esc(fmtDate(t.date))}${t.start && t.end ? `<div class="meta">${esc(t.start)}–${esc(t.end)}</div>` : ""}</td>
          <td>${esc(t.tech)}</td>
          <td>${t.exactMinutes && typeof TimeChexLink !== "undefined" ? esc(TimeChexLink.hmText(t.exactMinutes / 60)) + `<div class="meta">${esc(TimeChexLink.hmText(t.hours))} rounded</div>` : t.hours}</td>
          <td>${[t.needParts ? "Needs parts" : "", t.extraLabor ? "Extra labor" : "", t.jobComplete ? "Job Complete" : "", t.editedAt ? "Edited" : "", t.source === "timechex" || t.source === "timechex-manual" || t.source === "timechex-import" ? "TimeChex" : ""].filter(Boolean).join(" · ") || "—"}</td>
          <td>${esc(t.notes || "")}</td>
        </tr>`).join("")}
      </tbody></table>
      <p class="muted-copy">Timesheet total: <strong>${timesheetHours(j)}</strong> hours · Quoted labor: <strong>${(j.labor || []).reduce((s, l) => s + quotedHours(l), 0)}</strong> hours · <a href="#" onclick="show('timesheets');return false">Open Timesheets</a></p>` : "<p class='muted-copy'>No timesheet entries yet. <a href=\"#\" onclick=\"show('timesheets');return false\">Open Timesheets</a></p>"}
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
      <h2>Deposits and payments</h2>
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
    </div>` : (stage === "Archive" && (j.payments || []).length ? `
    <div class="section" id="payment-section">
      <h2>Deposits and payments</h2>
      <div data-testid="payment-history">${paymentsInDisplayOrder(j.payments).map(paymentHistoryLine).join("")}</div>
    </div>` : "");

  const historyBlock = `
    <div class="section" id="history-section">
      <h2>History</h2>
      <div class="timeline">
        ${(j.history || []).slice().reverse().map(h => `<div class="hist-item"><strong>${esc(h.event)}</strong> · ${esc(fmtWhen(h.at))} · ${esc(h.by || "")}<div class="muted-copy">${esc(h.detail || "")}</div></div>`).join("") || "<p class='muted-copy'>No history yet.</p>"}
      </div>
      ${(j.mergedFrom || []).length ? `<p class="muted-copy">Merged in: ${j.mergedFrom.map(m => esc(m.summary || m.jobNumber)).join("; ")}</p>` : ""}
      ${j.mergedInto ? `<p class="muted-copy">This record was merged into <a href="#" onclick="show('job','${j.mergedInto}');return false">the other sales order</a>.</p>` : ""}
    </div>`;

  const orderOpts = [
    ["none", "In stock / no order"],
    ["needs-ordering", "Needs ordering"],
    ["ordered", "Ordered"],
    ["received", "Received"]
  ];
  const partCheck = (l, i) => {
    const st = partOrderStatus(l);
    if (locked) {
      return st && st !== "none" ? ` <span class="sub-badge${st === "needs-ordering" ? " flag" : ""}">${esc(st.replace(/-/g, " "))}</span>` : "";
    }
    return ` <label class="tiny-check">Order status
      <select onchange="setPartOrderStatus('${j.id}',${i},this.value)">${orderOpts.map(([v, lab]) => `<option value="${v}" ${st === v ? "selected" : ""}>${lab}</option>`).join("")}</select>
    </label>`;
  };
  const partsFlagBanner = officialPartsFlag(j) ? `
    <div class="flash-msg flag" id="parts-flag-banner">
      <strong>Parts need ordering.</strong> This flag shows on the CRM and on the technician's copy of the sales order. Work can start without every part in hand — the flag is separate from whether the job is in progress.
    </div>` : "";

  const totalLabel = (stage === "Estimate" || stage === "Quote") ? "Estimated total" : "Document total";
  const moneyLine = (stage === "Invoice" || stage === "Archive")
    ? `Invoice total ${money(jobAmount(j))} · Collected ${money(moneyCollected(j))} · <strong>${due < -0.005 ? "Credit " + money(-due) : "Amount owed " + money(Math.max(0, due))}</strong>`
    : `${totalLabel} ${typeof documentTotalText === "function" ? documentTotalText(j) : money(jobAmount(j))}${moneyCollected(j) ? " · Deposits " + money(moneyCollected(j)) : ""}`;

  const summaryCard = `
    <div class="section work-summary" id="summary-section">
      <h2>${typeof recordUnitTitle === "function" ? recordUnitTitle(j) : "Customer, boat, and motor"}</h2>
      <dl class="summary-dl">
        <div><dt>Customer</dt><dd>${j.customerId ? `<a href="#" onclick="show('customer','${j.customerId}');return false">${esc(j.customerName)}</a>` : esc(j.customerName || "No customer yet")}${j.customerNumber ? `<span class="meta"> · # ${esc(j.customerNumber)}</span>` : ""}</dd></div>
        ${bal && j.customerId ? `<div><dt>Customer balance</dt><dd><span class="${bal.cls}">${bal.text}</span> <span class="meta">${esc(bal.hint)}</span></dd></div>` : ""}
        ${typeof recordUnitRows === "function" ? recordUnitRows(j) : `<div><dt>Boat</dt><dd>${esc(j.boat || "No boat yet")}</dd></div><div><dt>Motor</dt><dd>${esc(j.motor || "No motor yet")}</dd></div>`}
        <div><dt>Received</dt><dd>${esc(fmtDate(j.received))}</dd></div>
        <div><dt>Punch ID</dt><dd><strong>${esc(punchLabel(j))}</strong></dd></div>
        ${(j.workGroups || []).length ? `<div><dt>Work</dt><dd>${esc((j.workGroups || []).join(", "))}</dd></div>` : ""}
        ${j.note ? `<div><dt>Note</dt><dd>${esc(j.note)}</dd></div>` : ""}
      </dl>
      ${typeof recordUnitEditor === "function" ? recordUnitEditor(j) : ""}
      ${attachCustomer}
    </div>`;

  const flashBox = `<div class="flash-msg warn" id="flash-msg" hidden></div>`;

  return `
  <div class="work-page work-record">
    <div class="job-head">
      <div>
        <button type="button" class="back-link" onclick="show('board')">Back to Work list</button>
        <p class="crumb"><a href="#" onclick="show('home');return false">Shop Hub</a> / <a href="#" onclick="show('board');return false">Work</a> / ${esc(jobLabel(j))}</p>
        <h2>${esc(j.customerName || "No customer yet")}${j.boat || j.motor ? " — " + esc(j.boat || j.motor) : ""} <span class="id-badge">${esc(jobLabel(j))}</span></h2>
        <div class="meta">${stageBadge(j)} · ${moneyLine}${typeof assignmentStatus === "function" ? " · " + `<span class="asg-badge ${assignmentBadgeClass(assignmentStatus(j))}">${esc(assignmentStatus(j))}</span>` : ""}</div>
        ${toolBtns.length ? `<div class="record-tools">${toolBtns.join("")}</div>` : ""}
      </div>
    </div>
    ${renderStageBar(stage)}
    ${flashBox}
    ${partsFlagBanner}
    ${renderNextPanel(j)}
    ${typeof renderAssignmentBar === "function" ? renderAssignmentBar(j) : (schedBlock || "")}
    ${summaryCard}
    <div class="section" id="lines-section">
      <h2>Parts, labor, and services</h2>
      <div class="lines-stack">
        <div class="lines-labor">
          <h3 class="hub-subhead">Labor</h3>
          <div class="line line-head labor-tech"><span>Hrs – Max</span><span>Description</span><span>Tech</span><span>Amount</span><span></span></div>
          <div id="labor-lines">${(j.labor || []).map((l, i) => lineLabor(j.id, i, l)).join("") || "<p class='muted-copy'>No labor yet.</p>"}</div>
          ${locked ? "" : `<button class="btn secondary" onclick="addLine('${j.id}','labor')">+ Labor</button>`}
          <div class="total" data-testid="labor-total">${typeof laborTotalText === "function" ? laborTotalText(j) : money(laborTotalOf(j))}</div>
          ${typeof tcxBalanceCard === "function" ? tcxBalanceCard(j) : ""}
        </div>
        <div class="lines-rest sections-grid">
          <div>
            <h3 class="hub-subhead">Services</h3>
            <div id="service-lines">${(j.services || []).map((l, i) => lineService(j.id, i, l)).join("") || "<p class='muted-copy'>No services yet.</p>"}</div>
            ${locked ? "" : `<button class="btn secondary" onclick="addLine('${j.id}','services')">+ Service</button>`}
            <div class="total">${money(serviceTotalOf(j))}</div>
          </div>
          <div>
            <h3 class="hub-subhead">Parts</h3>
            <div id="parts-lines">${(j.parts || []).map((l, i) => `<div class="part-line-wrap">${lineParts(j.id, i, l)}<div class="part-flag">${partCheck(l, i)}</div></div>`).join("") || "<p class='muted-copy'>No parts yet.</p>"}</div>
            ${locked ? "" : `<button class="btn secondary" onclick="addLine('${j.id}','parts')">+ Part</button>`}
            <div class="total">${money(partsTotal(j))}</div>
          </div>
        </div>
        ${(stage === "Estimate" || stage === "Quote") ? renderDocTotals(j) : ""}
      </div>
    </div>
    ${approvalBlock}
    <div class="work-two">
      ${depositBlock || ""}
      ${payBlock || ""}
    </div>
    ${tsBlock}
    ${historyBlock}
  </div>`;
}

const _lineLaborLocked = lineLabor;
lineLabor = function(jid, i, l) {
  const j = jobs.find(x => x.id === jid);
  if (j && linesLocked(j)) {
    return `<div class="line line-static labor-tech"><span>${typeof hoursRangeText === "function" ? hoursRangeText(l).replace(/ hrs$/, "") : quotedHours(l)}</span><span class="line-desc">${esc(l.desc || "Labor")}${usesBilledHours(j) ? " · billed " + billedHoursOf(l) : ""}</span><span></span><span class="line-amt">${typeof lineLaborAmountText === "function" ? lineLaborAmountText(l, j) : money(laborAmount(l, j))}</span><span></span></div>`;
  }
  return _lineLaborLocked(jid, i, l);
};
const _lineServiceLocked = lineService;
lineService = function(jid, i, l) {
  const j = jobs.find(x => x.id === jid);
  if (j && linesLocked(j)) {
    return `<div class="line services line-static"><span>${l.qty || 1}</span><span>${esc(l.desc || "Service")}</span><span>${money(serviceAmount(l))}</span><span></span></div>`;
  }
  return _lineServiceLocked(jid, i, l);
};
const _linePartsLocked = lineParts;
lineParts = function(jid, i, l) {
  const j = jobs.find(x => x.id === jid);
  if (j && linesLocked(j)) {
    const flag = needsPrice(l) ? ' <span class="price-needed">price needed</span>' : "";
    return `<div class="line parts line-static"><span>${l.qty || 0}</span><span>${esc(l.desc || "Part")}${flag}</span><span>${money(partAmount(l))}</span><span></span></div>`;
  }
  return _linePartsLocked(jid, i, l);
};

const _renderInvoiceReviewWork = renderInvoiceReview;
renderInvoiceReview = function(id) {
  const html = _renderInvoiceReviewWork(id);
  if (typeof html !== "string") return html;
  const j = jobs.find(x => x.id === id);
  if (!j) return html;
  const rail = `<div class="work-page"><div class="job-head" style="margin-bottom:0.35rem"><button type="button" class="back-link" onclick="show('job','${j.id}')">Back to record</button><p class="crumb"><a href="#" onclick="show('home');return false">Shop Hub</a> / <a href="#" onclick="show('board');return false">Work</a> / ${esc(jobLabel(j))} / Invoice review</p></div>${renderStageBar("Sales Order")}</div>`;
  let out = html.replace("<form id=\"invoice-review-form\"", rail + "<form id=\"invoice-review-form\"");
  out = out.replace(/>← Back</g, ">Back to record<");
  return out;
};

const _renderArchiveDocWork = typeof renderArchiveDoc === "function" ? renderArchiveDoc : null;
if (_renderArchiveDocWork) {
  renderArchiveDoc = function(id) {
    let html = _renderArchiveDocWork(id);
    if (typeof html !== "string") return html;
    const j = jobs.find(x => x.id === id);
    if (!j) return html;
    const prev = prevStageOf(j);
    const tools = [];
    if (prev) tools.push(`<button type="button" class="more-link" data-testid="move-back" onclick="openMoveBackDialog('${j.id}')">${esc("Move back to " + prev)}</button>`);
    if (!j.mergedInto) tools.push(`<button type="button" class="more-link" onclick="show('invoice-doc','${j.id}')">Open invoice document</button>`);
    const head = `<div class="work-page work-record"><div class="job-head">
      <div>
        <button type="button" class="back-link" onclick="openPipeline('Archive')">Back to Work list</button>
        <p class="crumb"><a href="#" onclick="show('home');return false">Shop Hub</a> / <a href="#" onclick="openPipeline('Archive');return false">Work</a> / ${esc(jobLabel(j))}</p>
        ${tools.length ? `<div class="record-tools">${tools.join("")}</div>` : ""}
      </div>
    </div>${renderStageBar("Archive")}</div>`;
    html = html.replace(/>← Archive</g, ">Back to Work list<");
    html = html.replace(`onclick="show('archive')"`, `onclick="openPipeline('Archive')"`);
    return head + html;
  };
}


const _stageBadgeWork = stageBadge;
stageBadge = function(j) {
  const stage = docStage(j);
  const sub = subState(j);
  const flag = officialPartsFlag(j) ? ` <span class="sub-badge flag">Parts need ordering</span>` : "";
  return `<span class="stage-badge stage-${stage.replace(/\s+/g, "-").toLowerCase()}">${esc(stage)}</span> <span class="sub-badge">${esc(sub)}</span>${flag}`;
};

/* ---------- Move back a named step ---------- */
const PREV_STAGE = { "Quote": "Estimate", "Sales Order": "Quote", "Invoice": "Sales Order", "Archive": "Invoice" };

function prevStageOf(j) {
  if (!j || j.mergedInto) return null;
  return PREV_STAGE[docStage(j)] || null;
}

function moveBackExplanation(from, to) {
  if (to === "Estimate") {
    return "This quote will become an estimate again. Lines, the customer, boat, motor, and any deposits stay on the record. If an approval was already recorded, it will be cleared so the customer can approve the quote again later.";
  }
  if (to === "Quote") {
    return "This sales order will become a quote again. The recorded approval will be cleared, so the customer must approve it again before it can become a sales order. Deposits stay on the record and still show as a credit on the customer. The technician and schedule are kept, but marked tentative until you save them again. Timesheets stay on the record.";
  }
  if (to === "Sales Order") {
    return "This invoice will become a sales order again so parts, labor, and services can be edited. Deposits, payments, and timesheets stay on the record. You will review and create the invoice again when the work is ready.";
  }
  if (to === "Invoice") {
    return "This archived file will become an open invoice again. Deposits and payments stay on the record. Use this if a payment needs to be reversed or the balance has changed.";
  }
  return "The record will move back to " + to + ". Deposits, payments, and timesheets are never deleted.";
}

document.addEventListener("keydown", function moveBackEscape(ev) {
  if (ev.key === "Escape") closeMoveBackDialog();
});

function closeMoveBackDialog() {
  const el = document.getElementById("moveBackModal");
  if (el) el.remove();
}

function openMoveBackDialog(id) {
  const j = jobs.find(x => x.id === id);
  if (!j) return;
  const to = prevStageOf(j);
  if (!to) { flash("This record cannot be moved back a stage.", "warn"); return; }
  const from = docStage(j);
  const title = "Move back to " + to;
  closeMoveBackDialog();
  const wrap = document.createElement("div");
  wrap.id = "moveBackModal";
  wrap.className = "work-modal-wrap";
  wrap.setAttribute("data-testid", "move-back-dialog");
  wrap.innerHTML = `
    <div class="work-modal" role="dialog" aria-modal="true" aria-labelledby="moveBackTitle">
      <h2 id="moveBackTitle">${esc(title)}</h2>
      <p>${esc(moveBackExplanation(from, to))}</p>
      <form onsubmit="submitMoveBack(event,'${j.id}')">
        <label for="moveBackReason">Reason *</label>
        <textarea id="moveBackReason" name="reason" required rows="3" placeholder="Why is this going back to ${esc(to)}?"></textarea>
        <div class="doc-actions" style="justify-content:flex-start;margin-top:0.8rem">
          <button class="btn" type="submit" data-testid="confirm-move-back">${esc(title)}</button>
          <button class="btn secondary" type="button" onclick="closeMoveBackDialog()">Cancel</button>
        </div>
      </form>
    </div>`;
  wrap.addEventListener("click", ev => { if (ev.target === wrap) closeMoveBackDialog(); });
  document.body.appendChild(wrap);
  const box = document.getElementById("moveBackReason");
  if (box) box.focus();
}

function submitMoveBack(e, id) {
  e.preventDefault();
  const reason = ((document.getElementById("moveBackReason") || {}).value || "").trim();
  if (!reason) { const box = document.getElementById("moveBackReason"); if (box) box.focus(); return; }
  applyMoveBack(id, reason);
}

function applyMoveBack(id, reason) {
  const j = jobs.find(x => x.id === id);
  if (!j) return;
  const from = docStage(j);
  const to = prevStageOf(j);
  if (!to) { flash("This record cannot be moved back a stage.", "warn"); return; }
  ensureDocShape(j);
  let note = "";
  if (from === "Quote" && to === "Estimate") {
    j.stage = "Estimate";
    j.status = "Estimate";
    j.approvals = [];
    note = " Any recorded approval was cleared, since the quote may change before it is sent again.";
  } else if (from === "Sales Order" && to === "Quote") {
    j.stage = "Quote";
    j.status = "Quote";
    j.approvals = [];
    j.jobComplete = false;
    if (!j.schedule) j.schedule = { start: "", end: "", note: "" };
    if (j.assignedTo || (j.schedule && j.schedule.start)) j.schedule.tentative = true;
    note = " Approval was cleared and must be recorded again. Deposits were kept as a customer credit. Technician and schedule were kept and marked tentative.";
  } else if (from === "Invoice" && to === "Sales Order") {
    j.stage = "Sales Order";
    j.status = "Sales Order";
    j.archivedAt = "";
    j.labor = (j.labor || []).filter(l => !(l && l.fromWorked));
    (j.labor || []).forEach(l => { if (l && l.billedHours != null) delete l.billedHours; });
    delete j.billing;
    note = " Lines are open for editing again. Deposits, payments, and timesheets were kept. Hours to bill from the last invoice review were cleared so the next review starts from the quoted hours.";
  } else if (from === "Archive" && to === "Invoice") {
    j.stage = "Invoice";
    j.status = "Invoice";
    j.archivedAt = "";
    note = " The file is an open invoice again. Deposits and payments were kept.";
  } else {
    flash("That move is not allowed.", "warn");
    return;
  }
  addHistory(j, "Moved back to " + to, "Moved from " + from + " to " + to + ". " + String(reason).replace(/[.\s]+$/, "") + "." + (note ? " " + note.trim() : ""));
  closeMoveBackDialog();
  save();
  show("job", id);
}

const _promoteToSalesOrderWork = promoteToSalesOrder;
promoteToSalesOrder = function(id) {
  const j = jobs.find(x => x.id === id);
  if (j && j.schedule) j.schedule.tentative = false;
  return _promoteToSalesOrderWork(id);
};

const _submitScheduleWork = submitSchedule;
submitSchedule = function(e, id) {
  const result = _submitScheduleWork(e, id);
  const j = jobs.find(x => x.id === id);
  if (j && j.schedule && j.schedule.tentative) {
    j.schedule.tentative = false;
    save();
  }
  return result;
};

/* ---------- New Estimate form ---------- */
function boatsForCustomer(custId) {
  if (!custId) return boats.slice();
  return boats.filter(b => b.currentCustomerId === custId || (b.history || []).includes(custId));
}
function motorsForCustomer(custId, boatId) {
  let list = motors.slice();
  if (custId) list = list.filter(m => m.currentCustomerId === custId || (m.history || []).includes(custId) || !m.currentCustomerId);
  if (boatId) {
    const onBoat = list.filter(m => m.currentBoatId === boatId);
    if (onBoat.length) return onBoat;
  }
  return list;
}
function motorLabel(m) {
  return [m.year, m.brand, m.model].filter(Boolean).join(" ") || "Motor";
}

function searchEstCustomer(q) {
  const el = document.getElementById("estCustResults");
  if (!el) return;
  const neu = document.getElementById("estNewCustFields");
  const matches = customers.filter(c =>
    !q || (c.name || "").toLowerCase().includes(q.toLowerCase()) || (c.phone || "").includes(q)
  ).slice(0, 8);
  el.innerHTML = matches.map(c =>
    `<button type="button" class="pick-item" onclick="pickEstCustomer('${c.id}')">${esc(c.name)} <span class="meta">${esc(c.phone || c.customerNumber || "")}</span></button>`
  ).join("") || `<p class="muted-copy">No match. The name you typed can be saved as a new customer.</p>`;
  if (neu) neu.hidden = matches.some(c => (c.name || "").toLowerCase() === q.toLowerCase());
}

function pickEstCustomer(id) {
  const c = customers.find(x => x.id === id);
  if (!c) return;
  const set = (name, val) => { const el = document.querySelector("#newEstimateForm [name='"+name+"']") || document.querySelector("[name='"+name+"']"); if (el) el.value = val || ""; };
  set("name", c.name);
  set("phone", c.phone);
  set("email", c.email);
  const hidden = document.getElementById("existingCustomerId");
  if (hidden) hidden.value = id;
  const search = document.getElementById("estCustSearch");
  if (search) search.value = c.name;
  const results = document.getElementById("estCustResults");
  if (results) results.innerHTML = "";
  const picked = document.getElementById("estCustPicked");
  if (picked) picked.textContent = "Using " + c.name + (c.customerNumber ? " · # " + c.customerNumber : "");
  const neu = document.getElementById("estNewCustFields");
  if (neu) neu.hidden = true;
  refreshEstBoatOptions(id);
  refreshEstMotorOptions(id, "");
}

function refreshEstBoatOptions(custId) {
  const box = document.getElementById("estBoatResults");
  if (!box) return;
  const list = boatsForCustomer(custId);
  box.innerHTML = list.map(b =>
    `<button type="button" class="pick-item" onclick="pickEstBoat('${b.id}')">${esc(b.name || b.brand || "Boat")} <span class="meta">${esc([b.year, b.model, b.size].filter(Boolean).join(" · "))}</span></button>`
  ).join("") || `<p class="muted-copy">No boats on file for this customer. Type a name to use it on this estimate.</p>`;
}
function searchEstBoat(q) {
  const box = document.getElementById("estBoatResults");
  if (!box) return;
  const custId = (document.getElementById("existingCustomerId") || {}).value || "";
  const list = boatsForCustomer(custId).filter(b => !q || (b.name + " " + (b.brand || "") + " " + (b.model || "")).toLowerCase().includes(q.toLowerCase()));
  box.innerHTML = list.map(b =>
    `<button type="button" class="pick-item" onclick="pickEstBoat('${b.id}')">${esc(b.name || "Boat")} <span class="meta">${esc([b.year, b.model].filter(Boolean).join(" · "))}</span></button>`
  ).join("");
}
function pickEstBoat(id) {
  const b = boats.find(x => x.id === id);
  if (!b) return;
  const name = document.querySelector("#newEstimateForm [name=boat]");
  if (name) name.value = b.name || "";
  const hid = document.getElementById("estBoatId");
  if (hid) hid.value = b.id;
  const year = document.querySelector("#newEstimateForm [name=year]");
  if (year && b.year) year.value = b.year;
  const results = document.getElementById("estBoatResults");
  if (results) results.innerHTML = "";
  const search = document.getElementById("estBoatSearch");
  if (search) search.value = b.name || "";
  const custId = (document.getElementById("existingCustomerId") || {}).value || b.currentCustomerId || "";
  refreshEstMotorOptions(custId, b.id);
}

function refreshEstMotorOptions(custId, boatId) {
  const box = document.getElementById("estMotorResults");
  if (!box) return;
  const list = motorsForCustomer(custId, boatId);
  box.innerHTML = list.map(m =>
    `<button type="button" class="pick-item" onclick="pickEstMotor('${m.id}')">${esc(motorLabel(m))} <span class="meta">${esc(m.sn || "")}</span></button>`
  ).join("") || `<p class="muted-copy">No motors on file. Type a name to use it on this estimate.</p>`;
}
function searchEstMotor(q) {
  const box = document.getElementById("estMotorResults");
  if (!box) return;
  const custId = (document.getElementById("existingCustomerId") || {}).value || "";
  const boatId = (document.getElementById("estBoatId") || {}).value || "";
  const list = motorsForCustomer(custId, boatId).filter(m => !q || motorLabel(m).toLowerCase().includes(q.toLowerCase()) || (m.sn || "").toLowerCase().includes(q.toLowerCase()));
  box.innerHTML = list.map(m =>
    `<button type="button" class="pick-item" onclick="pickEstMotor('${m.id}')">${esc(motorLabel(m))} <span class="meta">${esc(m.sn || "")}</span></button>`
  ).join("");
}
function pickEstMotor(id) {
  const m = motors.find(x => x.id === id);
  if (!m) return;
  const name = document.querySelector("#newEstimateForm [name=motor]");
  if (name) name.value = motorLabel(m);
  const hid = document.getElementById("estMotorId");
  if (hid) hid.value = m.id;
  const sn = document.querySelector("#newEstimateForm [name=sn]");
  if (sn) sn.value = m.sn || "";
  const family = document.querySelector("#newEstimateForm [name=family]");
  if (family) family.value = m.family || "";
  const results = document.getElementById("estMotorResults");
  if (results) results.innerHTML = "";
  const search = document.getElementById("estMotorSearch");
  if (search) search.value = motorLabel(m);
}

function estPickAttrs(id) {
  return `id="${id}" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" data-lpignore="true" data-1p-ignore="true" data-form-type="other" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="${id}-results"`;
}
function suppressNativeAutofill(input) {
  if (!input || input._autofillGuarded) return;
  input._autofillGuarded = true;
  input.setAttribute("autocomplete", "off");
  input.addEventListener("focus", () => {
    input.setAttribute("readonly", "readonly");
    requestAnimationFrame(() => input.removeAttribute("readonly"));
  });
}
function closeEstPickLists(except) {
  document.querySelectorAll(".est-line .pick-float").forEach(box => {
    if (box === except) return;
    box.hidden = true;
    box.innerHTML = "";
    const row = box.closest(".est-line");
    const input = row && row.querySelector("[name=laborDesc], [name=partDesc]");
    if (input) input.setAttribute("aria-expanded", "false");
  });
}
function bindEstPickListGuards() {
  if (window._estPickGuards) return;
  window._estPickGuards = true;
  document.addEventListener("mousedown", (e) => {
    if (!e.target.closest(".est-line")) closeEstPickLists();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeEstPickLists();
  });
}

function addEstLabor() {
  const div = document.getElementById("quote-labor");
  if (!div) return;
  const id = "labor-" + Date.now();
  const row = document.createElement("div");
  row.className = "line est-line";
  row.innerHTML = `
    <div class="hrs-range">
      <input name="laborHours" type="number" step="0.25" value="1" placeholder="Hrs" autocomplete="off">
      <span class="hrs-dash" aria-hidden="true">–</span>
      <input name="laborHoursMax" type="number" step="0.25" placeholder="Max" title="Optional high-end hours" class="hrs-max" autocomplete="off">
    </div>
    <input ${estPickAttrs(id)} name="laborDesc" class="line-desc" placeholder="Labor description" oninput="searchLabor(this)" onfocus="searchLabor(this)">
    <button type="button" class="btn secondary" onclick="this.parentElement.remove()" title="Remove">×</button>
    <div id="${id}-results" class="pick-list pick-float" hidden></div>`;
  div.appendChild(row);
  const input = row.querySelector("[name=laborDesc]");
  if (input) {
    suppressNativeAutofill(input);
    input.focus();
  }
}

searchLabor = function(input) {
  bindEstPickListGuards();
  const box = document.getElementById(input.id + "-results");
  if (!box) return;
  const q = (input.value || "").toLowerCase().trim();
  const commons = ["Oil change", "Winterize", "Lower unit", "Water pump", "Diagnose", "Sea trial", "Annual service", "Impeller", "Fuel system", "Electronics"];
  const fromJobs = (typeof jobs !== "undefined" ? jobs : []).flatMap(j => (j.labor || []).map(l => l.desc)).filter(Boolean);
  const all = [...new Set([...commons, ...fromJobs])];
  const matches = (q ? all.filter(d => d.toLowerCase().includes(q)) : all).slice(0, 8);
  if (!matches.length) {
    closeEstPickLists();
    return;
  }
  closeEstPickLists(box);
  box.hidden = false;
  box.style.display = "";
  input.setAttribute("aria-expanded", "true");
  box.innerHTML = matches.map(d =>
    `<button type="button" class="pick-item" data-desc="${esc(d)}" onclick="pickLabor('${input.id}', this.getAttribute('data-desc'))">${esc(d)}</button>`
  ).join("");
};

pickLabor = function(inputId, desc) {
  const input = document.getElementById(inputId);
  if (input) {
    input.value = desc || "";
    input.setAttribute("aria-expanded", "false");
  }
  const box = document.getElementById(inputId + "-results");
  if (box) { box.hidden = true; box.innerHTML = ""; }
};
function addEstService() {
  if (typeof addQuoteService === "function") addQuoteService();
}
function addEstPart(generic) {
  const div = document.getElementById("quote-parts");
  if (!div) return;
  const id = "part-" + Date.now();
  const row = document.createElement("div");
  row.className = "line parts est-line";
  const descPh = generic ? "Generic part name (for example, lower unit)" : "Part name or number";
  row.innerHTML = `
    <input name="partQty" type="number" step="1" value="1" placeholder="Qty" autocomplete="off">
    <input ${estPickAttrs(id)} name="partDesc" placeholder="${descPh}" oninput="searchEstPart(this)" onfocus="searchEstPart(this)">
    <input name="partPrice" type="number" step="0.01" placeholder="0.00">
    <input type="hidden" name="partCatalogId" value="">
    <input type="hidden" name="partGeneric" value="${generic ? "1" : "0"}">
    <button type="button" class="btn secondary" onclick="this.parentElement.remove()" title="Remove">×</button>
    <div id="${id}-results" class="pick-list pick-float" hidden></div>`;
  div.appendChild(row);
  const input = row.querySelector("[name=partDesc]");
  if (input) suppressNativeAutofill(input);
  if (generic && input) input.focus();
}
function searchEstPart(input) {
  bindEstPickListGuards();
  const box = document.getElementById(input.id + "-results");
  if (!box) return;
  const q = (input.value || "").toLowerCase().trim();
  if (!q) { box.hidden = true; box.innerHTML = ""; input.setAttribute("aria-expanded", "false"); return; }
  const matches = (parts || []).filter(p =>
    ((p.brand || "") + " " + (p.productName || "") + " " + (p.sku || "") + " " + (p.description || "")).toLowerCase().includes(q)
  ).slice(0, 8);
  if (!matches.length) { box.hidden = true; box.innerHTML = ""; input.setAttribute("aria-expanded", "false"); return; }
  closeEstPickLists(box);
  box.hidden = false;
  box.style.display = "";
  input.setAttribute("aria-expanded", "true");
  box.innerHTML = matches.map(p => {
    const label = [p.brand, p.productName].filter(Boolean).join(" ");
    const price = p.price || 0;
    return `<button type="button" class="pick-item" onclick="pickEstPart('${input.id}','${p.id}',${price})"><strong>${esc(label)}</strong> <span class="meta">${esc(p.sku || "")} · ${money(price)}${needsPrice(p) ? " · price needed" : ""}</span></button>`;
  }).join("");
}
function pickEstPart(inputId, partId, price) {
  const item = parts.find(x => x.id === partId);
  const input = document.getElementById(inputId);
  if (!input || !item) return;
  const label = [item.brand, item.productName].filter(Boolean).join(" ");
  input.value = label;
  const row = input.parentElement;
  const priceInput = row.querySelector("[name=partPrice]");
  if (priceInput && price) priceInput.value = price;
  const cat = row.querySelector("[name=partCatalogId]");
  if (cat) cat.value = item.id;
  const gen = row.querySelector("[name=partGeneric]");
  if (gen) gen.value = "0";
  const box = document.getElementById(inputId + "-results");
  if (box) { box.hidden = true; box.innerHTML = ""; }
  input.setAttribute("aria-expanded", "false");
}

function submitNewEstimate(e) {
  if (typeof createQuote === "function") createQuote(e);
  // Attach catalog / generic flags and boat/motor ids after createQuote runs,
  // in case it already navigated to the job. createQuote shows the job at the end.
}

const _createQuoteWork = createQuote;
createQuote = function(e) {
  const f = new FormData(e.target);
  const before = jobs[0] && jobs[0].id;
  _createQuoteWork(e);
  const created = jobs[0];
  if (!created || created.id === before) return;
  const catalogIds = f.getAll("partCatalogId");
  const generics = f.getAll("partGeneric");
  const pdescs = f.getAll("partDesc");
  let lineIdx = 0;
  pdescs.forEach((d, i) => {
    if (!String(d || "").trim()) return;
    const line = (created.parts || [])[lineIdx++];
    if (!line) return;
    if (catalogIds[i]) {
      line.catalogId = catalogIds[i];
      const item = parts.find(p => p.id === catalogIds[i]);
      if (item && item.sku) line.sku = item.sku;
    }
    if (generics[i] === "1") line.generic = true;
  });
  const boatId = f.get("boatId");
  const motorId = f.get("motorId");
  if (boatId) created.boatId = boatId;
  if (motorId) created.motorId = motorId;
  const sn = (f.get("sn") || "").trim(); if (sn) created.sn = sn;
  const family = (f.get("family") || "").trim(); if (family) created.family = family;
  const year = (f.get("year") || "").trim(); if (year) created.year = year;
  save();
  show("job", created.id);
};

renderNew = function() {
  const groups = (typeof WORK_GROUPS !== "undefined" ? WORK_GROUPS : ["Winterize", "Service", "Repair", "Diagnose", "Oil Change", "Sea Trial", "Install"]);
  return `
  <div class="work-page work-new">
    <div class="job-head">
      <div>
        <button type="button" class="back-link" onclick="show('board')">Back to Work list</button>
        <p class="crumb"><a href="#" onclick="show('home');return false">Shop Hub</a> / <a href="#" onclick="show('board');return false">Work</a> / New Estimate</p>
        <h2>New Estimate</h2>
        <p class="hub-lead">Start with a customer, boat, motor, or just the lines. A customer and at least one part, labor, or service are required before this can become a quote.</p>
      </div>
    </div>
    <form id="newEstimateForm" class="new-est-form" onsubmit="createQuote(event)" data-testid="new-estimate" autocomplete="off">
      <input type="hidden" name="existingId" id="existingCustomerId">
      <input type="hidden" name="boatId" id="estBoatId">
      <div class="section" id="summary-section">
        <h2>Customer, boat, and motors</h2>
        <div class="form-grid est-pickers">
          <div class="picker" style="grid-column:1/-1">
            <label>Customer</label>
            <input id="estCustSearch" type="search" placeholder="Search by name or phone, or type a new name" onfocus="searchEstCustomer(this.value)" oninput="searchEstCustomer(this.value); document.querySelector('#newEstimateForm [name=name]').value = this.value; document.getElementById('existingCustomerId').value=''; document.getElementById('estCustPicked').textContent='';">
            <div id="estCustResults" class="pick-list"></div>
            <p class="muted-copy" id="estCustPicked"></p>
            <div id="estNewCustFields" class="form-grid" style="margin-top:0.5rem">
              <div><label>Name</label><input name="name" placeholder="Optional on an estimate"></div>
              <div><label>Phone</label><input name="phone"></div>
              <div><label>Email</label><input name="email"></div>
            </div>
          </div>
          <div style="grid-column:1/-1" id="estUnitPicker">${typeof estUnitPickerHTML === "function" ? estUnitPickerHTML() : ""}</div>
        </div>
      </div>
      <div class="section" id="lines-section">
        <h2>Parts, labor, and services</h2>
        <div class="lines-stack">
          <div class="lines-labor">
            <h3 class="hub-subhead">Labor</h3>
            <div id="quote-labor"></div>
            <button type="button" class="btn secondary" onclick="addEstLabor()">+ Labor</button>
          </div>
          <div class="lines-rest sections-grid">
            <div>
              <h3 class="hub-subhead">Services</h3>
              <div id="quote-services"></div>
              <button type="button" class="btn secondary" onclick="addEstService()">+ Service</button>
            </div>
            <div>
              <h3 class="hub-subhead">Parts</h3>
              <div id="quote-parts"></div>
              <button type="button" class="btn secondary" onclick="addEstPart(false)">+ Part</button>
              <button type="button" class="btn secondary" onclick="addEstPart(true)">+ Generic part</button>
            </div>
          </div>
        </div>
      </div>
      <div class="section">
        <h2>Notes</h2>
        <div class="checkbox-row" style="margin-bottom:0.7rem">
          ${groups.map(g => `<label><input type="checkbox" name="workGroups" value="${esc(g)}"> ${esc(g)}</label>`).join("")}
        </div>
        <label>Note</label>
        <textarea name="note" placeholder="Optional notes" rows="2" style="width:100%"></textarea>
      </div>
      <div class="doc-actions" style="justify-content:flex-start;margin:0.4rem 0 1.2rem">
        <button class="btn" type="submit">Save estimate</button>
        <button class="btn secondary" type="button" onclick="show('board')">Cancel</button>
      </div>
    </form>
  </div>`;
};

const _fillCustWork = fillCust;
fillCust = function(id) {
  const c = customers.find(x => x.id === id);
  if (!c) return;
  const set = (sel, val) => { const el = document.querySelector(sel); if (el) el.value = val || ""; };
  set("[name=name]", c.name);
  set("[name=phone]", c.phone);
  set("[name=email]", c.email);
  set("[name=address]", c.address);
  const hidden = document.getElementById("existingCustomerId");
  if (hidden) hidden.value = id;
  const results = document.getElementById("custResults") || document.getElementById("estCustResults");
  if (results) results.innerHTML = "";
  if (document.getElementById("estCustSearch")) pickEstCustomer(id);
};


function docValidThrough(j) {
  if (j && j.validUntil) return String(j.validUntil).slice(0, 10);
  const today = (typeof todayISO === "function") ? todayISO() : "";
  const rec = String((j && j.received) || "").slice(0, 10);
  const base = rec && rec > today ? rec : (today || rec);
  if (!base) return "";
  const d = new Date(base + "T12:00:00");
  d.setDate(d.getDate() + 30);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

function renderDocTotals(j) {
  const addons = (typeof companyDocumentAddons === "function") ? companyDocumentAddons(j, jobSubtotal(j)) : { tax: 0, taxRate: 0, taxEnabled: false, taxLabel: "Sales tax", taxAppliesNote: "", total: 0 };
  const lo = jobAmount(j);
  const hi = (typeof jobAmountMax === "function") ? jobAmountMax(j) : lo;
  const ranged = typeof showLaborRangeTotals === "function" && showLaborRangeTotals(j);
  const cardPct = (typeof companyCardFeePct === "function") ? companyCardFeePct() : 3;
  const feeLo = (typeof cardFeeOn === "function") ? cardFeeOn(lo) : Math.round(lo * cardPct) / 100;
  const feeHi = (typeof cardFeeOn === "function") ? cardFeeOn(hi) : Math.round(hi * cardPct) / 100;
  const byCard = ranged ? moneyRange(lo + feeLo, hi + feeHi) : money(lo + feeLo);
  const stage = docStage(j);
  const totalLab = stage === "Quote" || stage === "Estimate" ? "Estimated total" : "Document total";
  const dep = stage === "Quote" ? `<div class="doc-trow"><span>Estimated deposit required to schedule</span><strong>${money(requiredDeposit(j))}</strong></div>` : "";
  return `<div class="doc-totals" data-testid="doc-totals">
    <div class="doc-trow"><span>Labor</span><strong data-testid="doc-labor-total">${typeof laborTotalText === "function" ? laborTotalText(j) : money(laborTotalOf(j))}</strong></div>
    ${(j.services || []).length ? `<div class="doc-trow"><span>Services</span><strong>${money(serviceTotalOf(j))}</strong></div>` : ""}
    <div class="doc-trow"><span>Parts</span><strong>${money(partsTotal(j))}</strong></div>
    ${addons.taxEnabled || addons.tax ? `<div class="doc-trow"><span>${esc(addons.taxLabel || "Sales tax")}${addons.taxAppliesNote ? " " + esc(addons.taxAppliesNote) : (addons.taxRate ? " (" + addons.taxRate + "%)" : "")}</span><strong>${money(addons.tax)}</strong></div>` : ""}
    <div class="doc-trow doc-grand"><span>${esc(totalLab)}</span><strong data-testid="doc-grand-total">${ranged ? moneyRange(lo, hi) : money(lo)}</strong></div>
    ${cardPct > 0 ? `<p class="muted-copy" data-testid="doc-card-note">Card payments add a ${esc(String(cardPct))}% fee: total by card ${byCard}</p>` : ""}
    ${dep}
  </div>`;
}

function prepareSendText(j) {
  const stage = docStage(j);
  const kind = stage === "Quote" ? "quote" : "estimate";
  const num = (typeof jobLabel === "function") ? jobLabel(j) : (stage + "-" + (j.jobNumber || ""));
  const total = (typeof documentTotalText === "function") ? documentTotalText(j) : money(jobAmount(j));
  const lo = jobAmount(j);
  const hi = (typeof jobAmountMax === "function") ? jobAmountMax(j) : lo;
  const cardPct = (typeof companyCardFeePct === "function") ? companyCardFeePct() : 3;
  const feeLo = (typeof cardFeeOn === "function") ? cardFeeOn(lo) : 0;
  const feeHi = (typeof cardFeeOn === "function") ? cardFeeOn(hi) : 0;
  const byCard = (typeof showLaborRangeTotals === "function" && showLaborRangeTotals(j)) ? moneyRange(lo + feeLo, hi + feeHi) : money(lo + feeLo);
  const unit = [j.boat, j.motor].filter(Boolean).join(" / ");
  const valid = docValidThrough(j);
  const co = (typeof companyData === "function") ? companyData() : {};
  const shop = (co && co.businessName) || "American Outboard Motors";
  const lines = [];
  lines.push("Hi " + (j.customerName || "there") + ",");
  lines.push("");
  lines.push("Here is " + kind + " " + num + (unit ? " for your " + unit : "") + ".");
  lines.push("");
  lines.push((stage === "Quote" ? "Quoted total: " : "Estimated total: ") + total + ".");
  if (cardPct > 0) lines.push("Card payments add a " + cardPct + "% fee (total by card " + byCard + ").");
  if (stage === "Quote") lines.push("Estimated deposit required to schedule: " + money(requiredDeposit(j)) + ".");
  lines.push("");
  if (stage === "Estimate") {
    lines.push("This is a non-binding estimate — final price may vary based on inspection and parts availability.");
    if (valid) lines.push("Valid for 30 days (through " + fmtDate(valid) + ").");
  } else if (valid) {
    lines.push("This quote is valid through " + fmtDate(valid) + ".");
  }
  lines.push("");
  lines.push("Thanks,");
  lines.push(shop);
  return lines.join("\n");
}

function closePrepareSend() {
  const el = document.getElementById("prepareSendModal");
  if (el) el.remove();
}

function copyPrepareSend() {
  const box = document.getElementById("prepareSendText");
  if (!box) return;
  const text = box.value;
  const done = () => {
    const btn = document.getElementById("copy-send-text");
    if (btn) { btn.textContent = "Copied"; setTimeout(() => { btn.textContent = "Copy text"; }, 1400); }
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(done).catch(() => {
      box.select();
      try { document.execCommand("copy"); done(); } catch (e) { /* ignore */ }
    });
  } else {
    box.select();
    try { document.execCommand("copy"); done(); } catch (e) { /* ignore */ }
  }
}

function openPrepareSend(id) {
  const j = jobs.find(x => x.id === id);
  if (!j) return;
  closePrepareSend();
  const stage = docStage(j);
  const cust = (typeof customers !== "undefined" ? customers : []).find(c => c.id === j.customerId) || {};
  const email = (cust.email || j.email || "").trim();
  const num = jobLabel(j);
  const subject = encodeURIComponent((stage === "Quote" ? "Quote " : "Estimate ") + num + " from American Outboard Motors");
  const body = encodeURIComponent(prepareSendText(j));
  const mailto = email ? ("mailto:" + encodeURIComponent(email) + "?subject=" + subject + "&body=" + body) : "";
  const wrap = document.createElement("div");
  wrap.id = "prepareSendModal";
  wrap.className = "work-modal-wrap";
  wrap.setAttribute("data-testid", "prepare-send-modal");
  wrap.innerHTML = `
    <div class="work-modal send-modal" role="dialog" aria-modal="true" aria-labelledby="prepareSendTitle">
      <h2 id="prepareSendTitle">Prepare to send ${esc(num)}</h2>
      <p>Copy this summary into an email or text. Save the PDF from <strong>Print / Save PDF</strong> and attach it if you are emailing.</p>
      <label for="prepareSendText">Message</label>
      <textarea id="prepareSendText" data-testid="prepare-send-text" rows="12" readonly>${esc(prepareSendText(j))}</textarea>
      <div class="doc-actions" style="justify-content:flex-start;margin-top:0.85rem">
        <button class="btn" type="button" id="copy-send-text" data-testid="copy-send-text" onclick="copyPrepareSend()">Copy text</button>
        ${mailto ? `<a class="btn secondary" data-testid="mailto-send" href="${mailto}">Email customer</a>` : `<span class="muted-copy">No customer email on file.</span>`}
        <button class="btn secondary" type="button" onclick="closePrepareSend()">Close</button>
      </div>
    </div>`;
  wrap.addEventListener("click", ev => { if (ev.target === wrap) closePrepareSend(); });
  document.body.appendChild(wrap);
}

document.addEventListener("keydown", function prepareSendEscape(ev) {
  if (ev.key === "Escape") closePrepareSend();
});
