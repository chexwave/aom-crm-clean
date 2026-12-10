/* Estimate parts (Dec 10, 2026, t122u):
   - "Unknown vendor" choice on a part line, with an optional "Vendor name or where to look" note kept on the line only.
   - "Notes" label instead of "Donor motor / note".
   - Parts markup % box on the estimate (and quote / sales order), per record.
   - Plain button labels: "Add part from my list" / "Add a part not on my list".
   - Each part line has a Done step and folds into one compact saved row with Edit. */
(function () {
  "use strict";
  const UNKNOWN = "__unknown__";
  const NOTES_LABEL = "Notes";
  const NOTES_HINT = "Anything to remember: donor motor, customer requests, access, etc.";
  const BTN_LIST = "Add part from my list";
  const BTN_OTHER = "Add a part not on my list";
  const editing = new WeakSet();

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  const num = v => { const n = parseFloat(v); return isNaN(n) ? 0 : n; };
  const r2 = n => Math.round(n * 100) / 100;
  const fmtMoney = n => (typeof money === "function" ? money(n) : "$" + r2(n).toFixed(2));
  const findJob = id => jobs.find(x => x.id === id);
  const locked = j => typeof linesLocked === "function" && linesLocked(j);
  const stageOf = j => (typeof docStage === "function" ? docStage(j) : (j && j.stage) || "");
  function say(msg) { if (typeof toast === "function") toast(msg); }
  function q(s) { return String(s).replace(/'/g, "\\'"); }

  /* ---------------- markup ---------------- */
  function shopPct() { return typeof shopMarkupPct === "function" ? num(shopMarkupPct()) : 25; }
  function jobPct(j) {
    if (j && j.partsMarkupPct != null && j.partsMarkupPct !== "" && !isNaN(parseFloat(j.partsMarkupPct))) return parseFloat(j.partsMarkupPct);
    return shopPct();
  }
  function costOf(l) { return num(l && l.cost); }
  /** The price a cost-priced line gets at this markup: vendor or category markup if that one has its own, else this estimate's markup. */
  function priceAtMarkup(l, pct) {
    const c = costOf(l);
    if (c <= 0) return 0;
    let use = pct;
    const vid = l.vendorUnknown ? "" : (l.vendorId || "");
    const v = vid && typeof vendorById === "function" ? vendorById(vid) : null;
    if (v && v.markupPct !== "" && v.markupPct != null && !isNaN(parseFloat(v.markupPct))) use = parseFloat(v.markupPct);
    else {
      const settings = typeof loadPartsSettings === "function" ? loadPartsSettings() : {};
      const map = (settings && settings.categoryMarkup) || {};
      if (l.category && map[l.category] != null && map[l.category] !== "" && !isNaN(parseFloat(map[l.category]))) use = parseFloat(map[l.category]);
    }
    return r2(c * (1 + use / 100));
  }
  function fromCost(l) {
    if (isMisc(l)) return false;
    if (costOf(l) <= 0) return false;
    if (l.priceTyped) return false;
    if (l.priceSuggested) return true;
    return !(num(l.price) > 0);
  }
  function repriceJob(j) {
    const pct = jobPct(j);
    let changed = 0, kept = 0;
    (j.parts || []).forEach(l => {
      if (fromCost(l)) {
        const p = priceAtMarkup(l, pct);
        if (p > 0 && Math.abs(p - num(l.price)) > 0.004) { l.price = p; changed++; }
        l.priceSuggested = true;
      } else if (num(l.price) > 0) kept++;
    });
    return { changed, kept };
  }
  function markupBox(j, editable) {
    const pct = jobPct(j);
    const custom = j.partsMarkupPct != null && j.partsMarkupPct !== "";
    if (!editable && !custom) return "";
    return `<div class="pm-box" data-testid="parts-markup-box">
      <label class="pm-label" for="pm-${esc(j.id)}">Parts markup %</label>
      <div class="pm-row">
        <input id="pm-${esc(j.id)}" class="pm-input" data-testid="parts-markup" type="number" min="0" step="1" inputmode="decimal" value="${esc(String(pct))}" ${editable ? `onchange="epSetMarkup('${j.id}', this.value)"` : "disabled"}>
        ${custom && editable && Math.abs(pct - shopPct()) > 0.001 ? `<button type="button" class="linkish" data-testid="parts-markup-reset" onclick="epSetMarkup('${j.id}','')">Use shop markup (${esc(String(shopPct()))}%)</button>` : ""}
      </div>
      <p class="pm-hint">Parts priced from cost use this markup. A price you type in yourself stays as you typed it.${custom ? "" : " Starts at the shop markup from Company settings."}</p>
    </div>`;
  }
  window.epSetMarkup = function (jid, val) {
    const j = findJob(jid);
    if (!j || locked(j)) return;
    if (val === "" || val == null) delete j.partsMarkupPct;
    else {
      const n = parseFloat(val);
      if (isNaN(n) || n < 0) return;
      j.partsMarkupPct = n;
    }
    const r = repriceJob(j);
    save();
    show("job", jid);
    const pct = jobPct(j);
    const bits = [];
    if (r.changed) bits.push(r.changed + " part" + (r.changed === 1 ? "" : "s") + " repriced from cost");
    if (r.kept) bits.push(r.kept + " typed price" + (r.kept === 1 ? "" : "s") + " kept");
    say("Parts markup " + pct + "%." + (bits.length ? " " + bits.join(", ") + "." : ""));
  };

  // New estimate form: markup before the estimate exists.
  function estFormPct() {
    const inp = document.querySelector("#newEstimateForm [name=partsMarkupPct]");
    const n = inp ? parseFloat(inp.value) : NaN;
    return isNaN(n) || n < 0 ? shopPct() : n;
  }
  function estRowSuggest(block) {
    const cost = num((block.querySelector("[name=partCost]") || {}).value);
    const priceInput = block.querySelector("[name=partPrice]");
    if (!priceInput) return false;
    const vid = (block.querySelector("[name=partVendorId]") || {}).value || "";
    if (cost > 0 && priceInput.dataset.typed !== "1" && (!priceInput.value || priceInput.dataset.suggested === "1")) {
      const p = priceAtMarkup({ cost, vendorId: vid === UNKNOWN ? "" : vid }, estFormPct());
      priceInput.value = p.toFixed(2);
      priceInput.dataset.suggested = "1";
      const box = block.querySelector(".est-margin");
      if (box) box.innerHTML = `<span class="meta">Suggested price ${fmtMoney(p)} at ${jobPctForVendor(vid)}% markup</span>`;
      return true;
    }
    return false;
  }
  function jobPctForVendor(vid) {
    const l = { vendorId: vid === UNKNOWN ? "" : vid };
    const c = priceAtMarkup(Object.assign({ cost: 100 }, l), estFormPct());
    return r2(c - 100);
  }
  window.epEstMarkup = function () {
    let changed = 0, kept = 0;
    document.querySelectorAll("#quote-parts .part-block").forEach(block => {
      const priceInput = block.querySelector("[name=partPrice]");
      if (estRowSuggest(block)) changed++;
      else if (priceInput && num(priceInput.value) > 0) kept++;
    });
    const bits = [];
    if (changed) bits.push(changed + " part" + (changed === 1 ? "" : "s") + " repriced from cost");
    if (kept) bits.push(kept + " typed price" + (kept === 1 ? "" : "s") + " kept");
    say("Parts markup " + estFormPct() + "%." + (bits.length ? " " + bits.join(", ") + "." : ""));
  };

  /* ---------------- unknown vendor ---------------- */
  function isUnknown(l) { return !!(l && l.vendorUnknown); }
  function vendorText(l) {
    if (isUnknown(l)) return "Vendor needed" + (l.vendorHint ? ": " + l.vendorHint : "");
    return l && l.vendorId && typeof vendorName === "function" ? vendorName(l.vendorId) : "";
  }
  function addUnknownOption(sel, selected) {
    if (!sel || sel.querySelector(`option[value="${UNKNOWN}"]`)) return;
    const opt = document.createElement("option");
    opt.value = UNKNOWN;
    opt.textContent = "Unknown vendor";
    const first = sel.options[0];
    if (first && first.value === "") first.after(opt); else sel.insertBefore(opt, first);
    if (selected) sel.value = UNKNOWN;
  }
  function hintInput(value, onchange) {
    return `<label class="ep-hint-label">Vendor name or where to look <input data-testid="vendor-hint" value="${esc(value || "")}" placeholder="Optional" onchange="${onchange}"></label>`;
  }
  function acceptedStage(j) { const s = stageOf(j); return s === "Sales Order"; }
  function addVendorBtn(jid, i, l, j) {
    if (!isUnknown(l) || !acceptedStage(j)) return "";
    return `<button type="button" class="btn secondary ep-addvendor" data-testid="add-vendor-from-line" onclick="epAddVendorFromLine('${jid}',${i})">Add this vendor to my vendor list</button>`;
  }
  window.epAddVendorFromLine = function (jid, i) {
    const j = findJob(jid);
    const l = j && j.parts && j.parts[i];
    if (!l) return;
    let name = String(l.vendorHint || "").trim();
    if (!name) {
      name = String(prompt("Vendor name to add to your vendor list:") || "").trim();
      if (!name) return;
    }
    const existing = (vendors || []).find(v => String(v.name || "").trim().toLowerCase() === name.toLowerCase());
    let v = existing;
    if (!v) {
      v = { id: "v-" + uid(), name, accountNumber: "", website: "", phone: "", email: "", rep: "", notes: "", active: true, markupPct: "" };
      vendors.push(v);
      if (typeof saveVendors === "function") saveVendors();
    }
    l.vendorId = v.id;
    delete l.vendorUnknown;
    delete l.vendorHint;
    if (typeof addHistory === "function") addHistory(j, existing ? "Vendor picked" : "Vendor added", (l.desc || "Part") + ": " + name + (existing ? " (already on the vendor list)." : " added to the vendor list."));
    save();
    show("job", jid);
    say(existing ? name + " picked for this part." : name + " added to your vendor list and picked for this part.");
  };

  /* ---------------- notes wording ---------------- */
  function relabelNotes(root) {
    (root || document).querySelectorAll("label.part-donor").forEach(lab => {
      const input = lab.querySelector("input");
      const textNode = [...lab.childNodes].find(n => n.nodeType === 3 && /donor/i.test(n.textContent));
      if (textNode) textNode.textContent = NOTES_LABEL + " ";
      if (input) input.removeAttribute("placeholder");
      if (!lab.querySelector(".ep-notes-hint")) lab.insertAdjacentHTML("beforeend", `<span class="ep-notes-hint">${esc(NOTES_HINT)}</span>`);
    });
  }

  /* ---------------- compact saved row ---------------- */
  function partNumber(l) { return String((l && (l.sku || l.partNo)) || "").trim(); }
  function compactHtml(l, actions, opts) {
    opts = opts || {};
    const qty = num(l.qty) || 0;
    const price = num(l.price);
    const pn = partNumber(l);
    const vend = vendorText(l);
    const meta = [];
    const src = typeof partSource === "function" ? partSource(l) : (l.source || "");
    if (src && typeof sourceLabel === "function") meta.push(`<span class="inv-source ${esc(src)}">${esc(sourceLabel(src))}</span>`);
    if (pn) meta.push(`<span class="inv-mono">Part # ${esc(pn)}</span>`);
    if (vend) meta.push(`<span class="${isUnknown(l) ? "ep-vendor-needed" : ""}" ${isUnknown(l) ? 'data-testid="vendor-needed"' : ""}>${esc(vend)}</span>`);
    const note = l.donorNote ? `<div class="ep-saved-note">${esc(NOTES_LABEL)}: ${esc(l.donorNote)}</div>` : "";
    const misc = opts.miscHtml || "";
    const priceFlag = !(price > 0) ? ` <span class="price-needed">price needed</span>` : "";
    return `<div class="ep-saved" data-testid="part-saved">
      <div class="ep-saved-top">
        <strong class="ep-saved-name">${esc(l.desc || "Part")}</strong>
        <div class="ep-saved-actions">${actions}</div>
      </div>
      ${meta.length ? `<div class="ep-saved-meta" data-testid="part-source">${meta.join(" · ")}</div>` : ""}
      ${note}
      ${misc}
      <div class="ep-saved-nums"><span>${esc(String(qty))} × ${fmtMoney(price)}${priceFlag}</span><strong>${fmtMoney(r2(qty * price))}</strong></div>
    </div>`;
  }

  /* Job / estimate / quote / sales order document */
  const _lineParts = lineParts;
  lineParts = function (jid, i, l) {
    const html = _lineParts(jid, i, l);
    const j = findJob(jid);
    if (!j) return html;
    const miscHtml = isMisc(l) && !locked(j) ? miscHintHtml(miscSuggestDoc(j), `epUseMiscDoc('${jid}',${i})`) : "";
    if (locked(j)) {
      return compactHtml(l, "", {});
    }
    if (editing.has(l)) {
      return `<div class="ep-edit" data-testid="part-edit">${html}${miscHtml}
        <div class="ep-edit-actions"><button type="button" class="btn ep-done" data-testid="part-done" onmousedown="event.preventDefault()" onclick="epDonePart('${jid}',${i})">Done</button></div>
      </div>`;
    }
    return compactHtml(l, `<button type="button" class="btn secondary ep-btn" data-testid="part-edit-btn" onclick="epEditPart('${jid}',${i})">Edit</button>
      <button type="button" class="btn secondary ep-btn ep-x" title="Remove" aria-label="Remove" onclick="epRemovePart('${jid}',${i})">×</button>`, { miscHtml });
  };
  window.epEditPart = function (jid, i) {
    const j = findJob(jid);
    const l = j && j.parts && j.parts[i];
    if (!l) return;
    editing.add(l);
    show("job", jid);
    const box = document.querySelectorAll("#parts-lines .part-line-wrap")[i];
    const inp = box && box.querySelector(".line-desc, input[type=text], input:not([type=number]):not([type=hidden])");
    if (inp) inp.focus({ preventScroll: true });
  };
  window.epDonePart = function (jid, i) {
    const j = findJob(jid);
    const l = j && j.parts && j.parts[i];
    if (!l) return;
    commitDocInputs(jid);
    editing.delete(l);
    save();
    show("job", jid);
  };
  window.epRemovePart = function (jid, i) {
    removeLine(jid, "parts", i);
  };

  /** Pull whatever is typed in the part editors into the data, even if the field never lost focus. */
  function commitDocInputs(jid) {
    const j = findJob(jid);
    if (!j) return;
    document.querySelectorAll("#parts-lines .part-line-wrap").forEach((wrap, i) => {
      const l = (j.parts || [])[i];
      const ed = wrap.querySelector(".ep-edit");
      if (!l || !ed) return;
      const line = ed.querySelector(".line.parts");
      if (line) {
        const inputs = [...line.querySelectorAll(":scope > input")];
        const qty = inputs[0], desc = inputs[1];
        const price = line.querySelector("input[type=number][step='0.01']");
        if (qty && qty.value !== "" && num(qty.value) !== num(l.qty)) l.qty = num(qty.value);
        if (desc && desc.value !== (l.desc || "")) l.desc = desc.value;
        if (price && price.value !== "" && Math.abs(num(price.value) - num(l.price)) > 0.0001) { l.price = num(price.value); l.priceSuggested = false; l.priceTyped = true; }
      }
      const extra = ed.querySelector(".part-extra");
      if (extra) {
        const src = extra.querySelector("[name=source]");
        const vend = extra.querySelector("[name=vendorId]");
        const sku = extra.querySelector(".inv-mono");
        const labels = [...extra.querySelectorAll("label")];
        const costLab = labels.find(x => /^cost/i.test(x.textContent.trim()));
        const cost = costLab && costLab.querySelector("input");
        const noteLab = extra.querySelector("label.part-donor");
        const note = noteLab && noteLab.querySelector("input");
        const hint = extra.querySelector("[data-testid=vendor-hint]");
        if (src && (src.value || "") !== (l.source || "")) l.source = src.value;
        if (vend) applyVendorChoice(l, vend.value);
        if (sku && sku.value !== partNumber(l)) { l.sku = sku.value; l.partNo = sku.value; }
        if (cost && cost.value !== "" && Math.abs(num(cost.value) - costOf(l)) > 0.0001) {
          const wasFromCost = fromCost(l);
          l.cost = num(cost.value);
          if (wasFromCost && costOf(l) > 0) { l.price = priceAtMarkup(l, jobPct(j)); l.priceSuggested = true; }
        }
        if (note && note.value !== (l.donorNote || "")) l.donorNote = note.value;
        if (hint && l.vendorUnknown) l.vendorHint = hint.value.trim();
      }
    });
  }
  function applyVendorChoice(l, val) {
    if (val === UNKNOWN) { l.vendorUnknown = true; l.vendorId = ""; }
    else { l.vendorId = val; delete l.vendorUnknown; if (!val) { /* keep hint? */ } if (val) delete l.vendorHint; }
  }

  /* Vendor picker + hint + notes on the document's part editor */
  function enhanceDocParts(jid) {
    const j = findJob(jid);
    if (!j) return;
    document.querySelectorAll("#parts-lines .part-line-wrap").forEach((wrap, i) => {
      const l = (j.parts || [])[i];
      if (!l) return;
      const extra = wrap.querySelector(".ep-edit .part-extra");
      if (extra) {
        const vend = extra.querySelector("[name=vendorId]");
        if (vend) {
          addUnknownOption(vend, isUnknown(l));
          vend.setAttribute("onchange", `epVendorChange('${jid}',${i},this.value)`);
          if (isUnknown(l) && !extra.querySelector("[data-testid=vendor-hint]")) {
            vend.closest("label").insertAdjacentHTML("afterend", hintInput(l.vendorHint, `epHintChange('${jid}',${i},this.value)`));
          }
        }
        // Notes on every part, not only used ones.
        if (!extra.querySelector("label.part-donor")) {
          const lab = document.createElement("label");
          lab.className = "part-donor";
          lab.innerHTML = `${NOTES_LABEL} <input value="${esc(l.donorNote || "")}" onchange="updatePartMeta('${jid}',${i},'donorNote',this.value)">`;
          const margin = extra.querySelector(".part-margin-row");
          if (margin) extra.insertBefore(lab, margin); else extra.appendChild(lab);
        }
        const btn = addVendorBtn(jid, i, l, j);
        if (btn && !extra.querySelector("[data-testid=add-vendor-from-line]")) extra.insertAdjacentHTML("beforeend", `<div class="ep-addvendor-row">${btn}</div>`);
      } else {
        const saved = wrap.querySelector(".ep-saved");
        const btn = addVendorBtn(jid, i, l, j);
        if (saved && btn && !wrap.querySelector("[data-testid=add-vendor-from-line]")) saved.insertAdjacentHTML("beforeend", `<div class="ep-addvendor-row">${btn}</div>`);
      }
    });
    relabelNotes(document);
  }
  window.epVendorChange = function (jid, i, val) {
    const j = findJob(jid);
    const l = j && j.parts && j.parts[i];
    if (!l) return;
    commitDocInputs(jid);
    applyVendorChoice(l, val);
    save();
    show("job", jid);
  };
  window.epHintChange = function (jid, i, val) {
    const j = findJob(jid);
    const l = j && j.parts && j.parts[i];
    if (!l) return;
    l.vendorHint = String(val || "").trim();
    save();
  };

  /* Buttons: plain labels */
  function relabelButtons(root) {
    (root || document).querySelectorAll("button").forEach(b => {
      const t = b.textContent.trim();
      if (t === "+ Part" || t === "+ Blank Part") { b.textContent = BTN_LIST; b.dataset.testid = "add-part-list"; b.classList.add("ep-add-btn"); }
      else if (t === "+ Generic part") {
        b.textContent = BTN_OTHER; b.dataset.testid = "add-part-other"; b.classList.add("ep-add-btn");
        if (/addGenericPart/.test(b.getAttribute("onclick") || "")) b.setAttribute("onclick", b.getAttribute("onclick").replace("addGenericPart", "epAddOtherPart"));
      }
    });
  }
  function addMiscButtons() {
    const anchors = [...document.querySelectorAll("[data-testid=add-part-other], [data-testid=add-part-list]")];
    const other = anchors.filter(b => b.dataset.testid === "add-part-other");
    const list = anchors.filter(b => b.dataset.testid === "add-part-list");
    const targets = other.length ? other : list;
    targets.forEach(b => {
      const parent = b.parentElement;
      if (!parent || parent.querySelector("[data-testid=add-misc]")) return;
      const oc = b.getAttribute("onclick") || "";
      const m = oc.match(/'([^']+)'/);
      const est = !!b.closest("#newEstimateForm");
      const jid = est ? "" : (m ? m[1] : "");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn secondary ep-add-btn";
      btn.dataset.testid = "add-misc";
      btn.textContent = "Add miscellaneous";
      btn.setAttribute("onclick", `epAddMisc('${jid}')`);
      b.after(btn);
    });
  }
  // On a saved record, "Add a part not on my list" adds a blank line in edit mode (no pop-up to name it first).
  window.epAddOtherPart = function (jid) {
    const j = findJob(jid);
    if (!j) return;
    commitDocInputs(jid);
    j.parts = j.parts || [];
    const line = { qty: 1, desc: "", price: 0, generic: true, sku: "", catalogId: "", orderStatus: "none" };
    j.parts.push(line);
    editing.add(line);
    if (Array.isArray(j.history)) j.history.push({ at: new Date().toISOString(), event: "Part not on my list added", detail: "Added by hand. It is flagged as not in the catalog until you attach a part number.", by: "Shop" });
    save();
    show("job", jid);
  };
  const _addLine = addLine;
  window.addLine = function (jid, type) {
    if (type === "parts") {
      commitDocInputs(jid);
      const r = _addLine.apply(this, arguments);
      const j = findJob(jid);
      const l = j && j.parts && j.parts[j.parts.length - 1];
      if (l) editing.add(l);
      show("job", jid);
      return r;
    }
    return _addLine.apply(this, arguments);
  };
  // Removing a line in edit mode: commit others first.
  const _removeLine = removeLine;
  window.removeLine = function (jid, type, i) {
    if (type === "parts") commitDocInputs(jid);
    return _removeLine.apply(this, arguments);
  };

  /* Markup box + button labels + unknown vendor on the document */
  const _renderJob = renderJob;
  window.renderJob = function (id) {
    let html = _renderJob.apply(this, arguments);
    if (typeof html !== "string") return html;
    const j = findJob(id);
    if (!j) return html;
    const box = markupBox(j, !locked(j));
    if (box) {
      const marker = `<h3 class="hub-subhead">Parts</h3>`;
      const k = html.indexOf(marker);
      if (k >= 0) html = html.slice(0, k + marker.length) + box + html.slice(k + marker.length);
    }
    return html;
  };

  /* ---------------- New estimate form ---------------- */
  function estBlock(row) { return row.closest(".part-block") || row; }
  function enhanceEstBlock(block, generic) {
    if (!block || block.dataset.epReady) return;
    block.dataset.epReady = "1";
    block.classList.add("ep-est-block");
    block.dataset.editing = "1";
    if (generic) block.dataset.generic = "1";
    const vend = block.querySelector("[name=partVendorId]");
    if (vend) addUnknownOption(vend, false);
    const row = block.querySelector(".line.parts");
    const x = row && row.querySelector("button");
    if (x) x.setAttribute("onclick", "this.closest('.part-block').remove()");
    const bar = document.createElement("div");
    bar.className = "ep-edit-actions";
    bar.innerHTML = `<button type="button" class="btn ep-done" data-testid="part-done" onmousedown="event.preventDefault()" onclick="epEstDone(this)">Done</button>`;
    block.appendChild(bar);
    const saved = document.createElement("div");
    saved.className = "ep-est-saved";
    block.appendChild(saved);
    if (vend) vend.addEventListener("change", () => estUnknownHint(block));
    const priceInput = block.querySelector("[name=partPrice]");
    if (priceInput) priceInput.addEventListener("input", () => { priceInput.dataset.suggested = "0"; priceInput.dataset.typed = "1"; });
    relabelNotes(block);
  }
  function estUnknownHint(block) {
    const vend = block.querySelector("[name=partVendorId]");
    const extra = block.querySelector(".part-extra");
    if (!vend || !extra) return;
    const has = extra.querySelector("[name=partVendorHint]");
    if (vend.value === UNKNOWN && !has) {
      vend.closest("label").insertAdjacentHTML("afterend", `<label class="ep-hint-label">Vendor name or where to look <input name="partVendorHint" data-testid="vendor-hint" placeholder="Optional"></label>`);
    } else if (vend.value !== UNKNOWN && has) {
      has.closest("label").remove();
    }
  }
  function estRead(block) {
    const v = n => { const el = block.querySelector(`[name=${n}]`); return el ? el.value : ""; };
    return {
      qty: num(v("partQty")) || 0, desc: v("partDesc"), price: num(v("partPrice")), sku: v("partSku"),
      vendorId: v("partVendorId"), vendorHint: v("partVendorHint"), donorNote: v("partDonor"),
      generic: (block.querySelector("[name=partGeneric]") || {}).value === "1"
    };
  }
  window.epEstDone = function (btn) {
    const block = btn.closest(".part-block");
    if (!block) return;
    const d = estRead(block);
    if (!String(d.desc || "").trim()) { say("Type a part name first."); const inp = block.querySelector("[name=partDesc]"); if (inp) inp.focus(); return; }
    const saved = block.querySelector(".ep-est-saved");
    const l = { qty: d.qty, desc: d.desc, price: d.price, sku: d.sku, donorNote: d.donorNote,
      vendorUnknown: d.vendorId === UNKNOWN, vendorId: d.vendorId === UNKNOWN ? "" : d.vendorId, vendorHint: d.vendorHint };
    const miscHtml = block.dataset.misc === "1" || /^miscellaneous$/i.test(String(d.desc || "").trim()) ? miscHintHtml(estMiscSuggest(), "epUseMiscEst(this)") : "";
    saved.innerHTML = compactHtml(l, `<button type="button" class="btn secondary ep-btn" data-testid="part-edit-btn" onclick="epEstEdit(this)">Edit</button>
      <button type="button" class="btn secondary ep-btn ep-x" title="Remove" aria-label="Remove" onclick="this.closest('.part-block').remove()">×</button>`, { miscHtml });
    block.dataset.editing = "0";
  };
  window.epEstEdit = function (btn) {
    const block = btn.closest(".part-block");
    if (block) block.dataset.editing = "1";
  };

  const _addEstPart = typeof addEstPart === "function" ? addEstPart : null;
  if (_addEstPart) {
    window.addEstPart = function (generic) {
      _addEstPart.apply(this, arguments);
      const div = document.getElementById("quote-parts");
      const block = div && div.lastElementChild;
      enhanceEstBlock(block, generic);
    };
  }
  const _renderNew = typeof renderNew === "function" ? renderNew : null;
  if (_renderNew) {
    window.renderNew = function () {
      let html = _renderNew.apply(this, arguments);
      const marker = `<h3 class="hub-subhead">Parts</h3>`;
      const k = html.indexOf(marker);
      if (k >= 0) {
        const pct = shopPct();
        const box = `<div class="pm-box" data-testid="parts-markup-box">
          <label class="pm-label" for="pm-new">Parts markup %</label>
          <div class="pm-row"><input id="pm-new" class="pm-input" data-testid="parts-markup" name="partsMarkupPct" type="number" min="0" step="1" inputmode="decimal" value="${esc(String(pct))}" onchange="epEstMarkup()"></div>
          <p class="pm-hint">Parts priced from cost use this markup. A price you type in yourself stays as you typed it. Starts at the shop markup from Company settings.</p>
        </div>`;
        html = html.slice(0, k + marker.length) + box + html.slice(k + marker.length);
      }
      return html;
    };
  }
  // Saving the new estimate: keep the markup, the unknown vendor and the hint on each line.
  const _createQuote = createQuote;
  window.createQuote = function (e) {
    let extras = [];
    let pct = null;
    const estBlocksBefore = [...document.querySelectorAll("#quote-parts .part-block")].filter(b => String(estRead(b).desc || "").trim());
    const suggestedBefore = estBlocksBefore.map(b => { const pi = b.querySelector("[name=partPrice]"); return !!(pi && pi.dataset.suggested === "1"); });
    try {
      const f = new FormData(e.target);
      pct = f.get("partsMarkupPct");
      const pdescs = f.getAll("partDesc");
      const vids = f.getAll("partVendorId");
      const hints = [];
      // hints align with the rows that have the hint input only; read per block instead
      document.querySelectorAll("#quote-parts .part-block").forEach(block => {
        const d = estRead(block);
        if (!String(d.desc || "").trim()) return;
        extras.push(d);
      });
      void pdescs; void vids; void hints;
    } catch (err) { /* ignore */ }
    const before = jobs[0] && jobs[0].id;
    const r = _createQuote.apply(this, arguments);
    const created = jobs[0];
    if (created && created.id !== before) {
      if (pct != null && pct !== "" && !isNaN(parseFloat(pct)) && Math.abs(parseFloat(pct) - shopPct()) > 0.001) created.partsMarkupPct = parseFloat(pct);
      (created.parts || []).forEach((line, k) => {
        const d = extras[k];
        if (!d) return;
        if (/^miscellaneous$/i.test(String(d.desc || "").trim())) { line.misc = true; line.priceTyped = true; }
        if (d.vendorId === UNKNOWN) { line.vendorUnknown = true; line.vendorId = ""; if (d.vendorHint) line.vendorHint = String(d.vendorHint).trim(); }
        if (suggestedBefore[k]) line.priceSuggested = true;
        const pib = estBlocksBefore[k] && estBlocksBefore[k].querySelector("[name=partPrice]");
        if (pib && pib.dataset.typed === "1") { line.priceTyped = true; delete line.priceSuggested; }
      });
      save();
    }
    return r;
  };

  /* ---------------- ordering views: unknown vendor = "Vendor needed" ---------------- */
  if (typeof vendorLabelFor === "function") {
    const _vlf = vendorLabelFor;
    window.vendorLabelFor = function (line, cat) {
      if (isUnknown(line)) return "Vendor needed";
      return _vlf(line, cat);
    };
  }
  if (typeof needsOrderingGroups === "function") {
    const _nog = needsOrderingGroups;
    window.needsOrderingGroups = function () {
      const groups = _nog();
      const k = groups.findIndex(g => g.supplier === "Vendor needed");
      if (k > 0) groups.unshift(groups.splice(k, 1)[0]);
      return groups;
    };
  }

  /* ---------------- Miscellaneous (t123u) ---------------- */
  function isMisc(l) { return !!(l && l.misc) || /^miscellaneous$/i.test(String((l && l.desc) || "").trim()); }
  const MISC_PCT = 5;
  // Whole bill before tax: labor (low end of a range) + services + parts, plus shop supplies and
  // environmental fees figured on that. Miscellaneous lines are left out so it doesn't count itself.
  // Tax is added after everything else, so it is not in the base.
  function miscFromSubtotal(sub, j) {
    let preTax = sub;
    if (typeof companyDocumentAddons === "function") {
      const a = companyDocumentAddons(j || {}, sub) || {};
      preTax = sub + (a.supplies || 0) + (a.environmental || 0);
    }
    return r2(preTax * MISC_PCT / 100);
  }
  function miscBaseDoc(j) {
    const parts = (j.parts || []).filter(l => !isMisc(l)).reduce((s, l) => s + partAmount(l), 0);
    const labor = (j.labor || []).reduce((s, l) => s + (typeof laborAmount === "function" ? laborAmount(l, j) : 0), 0);
    const services = typeof serviceTotalOf === "function" ? serviceTotalOf(j) : 0;
    return r2(parts + labor + services);
  }
  function miscSuggestDoc(j) {
    return miscFromSubtotal(miscBaseDoc(j), j);
  }
  function estBillBaseNoMisc() {
    let parts = 0, labor = 0, services = 0;
    document.querySelectorAll("#quote-parts .part-block").forEach(b => {
      const d = estRead(b);
      if (b.dataset.misc === "1" || /^miscellaneous$/i.test(String(d.desc || "").trim())) return;
      parts += (d.qty || 0) * (d.price || 0);
    });
    const rate = (typeof shopRates === "function" && shopRates().tech) || 0;
    document.querySelectorAll("#quote-labor [name=laborHours]").forEach(inp => {
      const row = inp.closest(".est-line, .line") || inp.parentElement;
      const desc = row && row.querySelector("[name=laborDesc]");
      const hrs = parseFloat(inp.value) || 0;
      if (hrs || (desc && desc.value.trim())) labor += hrs * rate;
    });
    document.querySelectorAll("#quote-services [name=serviceAmount]").forEach(inp => {
      const row = inp.closest(".est-line, .line") || inp.parentElement;
      const q = row && row.querySelector("[name=serviceQty]");
      const qty = q && q.value !== "" ? (parseFloat(q.value) || 0) : 1;
      services += qty * (parseFloat(inp.value) || 0);
    });
    return r2(parts + labor + services);
  }
  function estMiscSuggest() { return miscFromSubtotal(estBillBaseNoMisc(), null); }
  function miscHintHtml(sug, acceptCall, dataScope) {
    return `<div class="ep-misc" data-testid="misc-hint">
      <span>Suggested: <strong>${fmtMoney(sug)}</strong> (5% of the bill)</span>
      ${sug > 0 ? `<button type="button" class="btn secondary ep-btn" data-testid="misc-accept" onclick="${acceptCall}">Use suggested</button>` : ""}
    </div>`;
  }
  window.epAddMisc = function (jid) {
    if (!jid) {
      // New estimate form
      window.addEstPart(false);
      const div = document.getElementById("quote-parts");
      const block = div && div.lastElementChild;
      if (!block) return;
      const desc = block.querySelector("[name=partDesc]");
      if (desc) desc.value = "Miscellaneous";
      block.dataset.misc = "1";
      const gen = block.querySelector("[name=partGeneric]");
      if (gen) gen.value = "0";
      estMiscHint(block);
      return;
    }
    const j = findJob(jid);
    if (!j || locked(j)) return;
    commitDocInputs(jid);
    j.parts = j.parts || [];
    const line = { qty: 1, desc: "Miscellaneous", price: 0, misc: true, priceTyped: true, sku: "", catalogId: "", orderStatus: "none" };
    j.parts.push(line);
    editing.add(line);
    save();
    show("job", jid);
  };
  window.epUseMiscDoc = function (jid, i) {
    const j = findJob(jid);
    const l = j && j.parts && j.parts[i];
    if (!l) return;
    commitDocInputs(jid);
    l.price = miscSuggestDoc(j);
    l.priceTyped = true;
    l.priceSuggested = false;
    save();
    show("job", jid);
  };
  window.epUseMiscEst = function (btn) {
    const block = btn.closest(".part-block");
    if (!block) return;
    const price = block.querySelector("[name=partPrice]");
    if (price) { price.value = estMiscSuggest().toFixed(2); price.dataset.typed = "1"; price.dataset.suggested = "0"; }
    estMiscHint(block);
  };
  function estMiscHint(block) {
    const old = block.querySelector("[data-testid=misc-hint]");
    if (old) old.remove();
    const sug = estMiscSuggest();
    const html = miscHintHtml(sug, "epUseMiscEst(this)");
    const extra = block.querySelector(".part-extra");
    if (extra) extra.insertAdjacentHTML("afterend", html); else block.insertAdjacentHTML("beforeend", html);
  }

  // Keep the New Estimate miscellaneous suggestion current while labor, services or parts are typed.
  document.addEventListener("input", e => {
    const t = e.target;
    if (!t || !t.closest || !t.closest("#newEstimateForm")) return;
    if (!t.matches("[name=laborHours],[name=serviceQty],[name=serviceAmount],[name=partQty],[name=partPrice]")) return;
    document.querySelectorAll("#quote-parts .part-block[data-misc='1']").forEach(b => {
      const hint = b.querySelector("[data-testid=misc-hint]");
      if (!hint) return;
      const strong = hint.querySelector("strong");
      if (strong) strong.textContent = fmtMoney(estMiscSuggest());
      const btn = hint.querySelector("[data-testid=misc-accept]");
      if (btn) btn.style.display = estMiscSuggest() > 0 ? "" : "none";
    });
  }, true);

  /* ---------------- after every render ---------------- */
  function afterRender() {
    relabelButtons(document);
    relabelNotes(document);
    addMiscButtons();
    const lines = document.getElementById("parts-lines");
    if (lines) {
      const wrap = lines.querySelector(".part-line-wrap, .ep-saved, .ep-edit");
      let jid = null;
      const m = lines.innerHTML.match(/(?:epEditPart|epDonePart|updateLine|updatePartMeta|removeLine)\('([^']+)'/);
      if (m) jid = m[1];
      if (!jid && wrap) {
        const oc = [...lines.querySelectorAll("[onclick],[onchange]")].map(x => (x.getAttribute("onclick") || "") + (x.getAttribute("onchange") || "")).join(" ");
        const m2 = oc.match(/\('([^']+)'/);
        if (m2) jid = m2[1];
      }
      if (jid) enhanceDocParts(jid);
    }
    document.querySelectorAll("#quote-parts .part-block").forEach(b => enhanceEstBlock(b, false));
  }
  const _show2 = show;
  window.show = function () {
    const r = _show2.apply(this, arguments);
    try { afterRender(); } catch (e) { console.error(e); }
    return r;
  };
  document.addEventListener("DOMContentLoaded", () => { try { afterRender(); } catch (e) { /* ignore */ } });
  setTimeout(() => { try { afterRender(); } catch (e) { /* ignore */ } }, 0);
})();

/* Scroll jumps (t123u): editing a line re-draws the record through show("job", id), and show() scrolls to the top.
   Keep the scroll position (and the focused box) when the same screen and record are drawn again. */
(function () {
  const _showKeep = show;
  let lastKey = null;
  function scrollers() {
    const out = [];
    const main = document.querySelector("main");
    if (main) out.push(main);
    return out;
  }
  window.show = function (view, id) {
    const key = String(view) + "|" + String(id == null ? "" : id);
    const same = lastKey === key;
    const y = window.scrollY || document.documentElement.scrollTop || 0;
    const tops = scrollers().map(el => el.scrollTop);
    const active = document.activeElement;
    const focusKey = same && active && active !== document.body ? {
      id: active.id || "", name: active.getAttribute("name") || "",
      onchange: active.getAttribute("onchange") || "", testid: active.getAttribute("data-testid") || "",
      start: typeof active.selectionStart === "number" ? active.selectionStart : null
    } : null;
    const r = _showKeep.apply(this, arguments);
    lastKey = key;
    if (same && (y > 0 || tops.some(t => t > 0))) {
      window.scrollTo(0, y);
      scrollers().forEach((el, i) => { el.scrollTop = tops[i]; });
      requestAnimationFrame(() => {
        window.scrollTo(0, y);
        scrollers().forEach((el, i) => { el.scrollTop = tops[i]; });
      });
    }
    if (focusKey && (!document.activeElement || document.activeElement === document.body)) {
      let el = null;
      if (focusKey.id) el = document.getElementById(focusKey.id);
      if (!el && focusKey.onchange) el = [...document.querySelectorAll("[onchange]")].find(x => x.getAttribute("onchange") === focusKey.onchange) || null;
      if (!el && focusKey.testid) el = document.querySelector(`[data-testid="${focusKey.testid}"]`);
      if (el && typeof el.focus === "function") {
        try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); }
      }
    }
    return r;
  };
})();
