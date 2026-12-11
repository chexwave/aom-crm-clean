/* =====================================================================
   AOM CRM — Parts and inventory
   Catalog, stock on the shelf, reserved for open sales orders, a
   needs-ordering list grouped by supplier, and a stock history that
   is never deleted. TimeChex and ShopChex read the same aom_parts
   records and the same order-status flags on sales-order lines.
   ===================================================================== */

const PARTS_VERSION = 2;
const INV_SUPPLIERS = ["Yamaha Marine", "Mercury / Quicksilver", "Suzuki Marine", "Honda Marine", "Sierra", "LiquiMoly", "NGK", "Sta-Bil", "Sea Foam", "Other"];

let invListTab = "catalog";
let invListFilter = "All";
let invListSearch = "";
let invListBrand = "";
let invListCategory = "";
let invListSource = "";

(function extendPartLists() {
  ["NGK", "Solas"].forEach(b => { if (!BRANDS.includes(b)) BRANDS.push(b); });
  if (!CATEGORIES.includes("Prop")) CATEGORIES.splice(CATEGORIES.indexOf("Other"), 0, "Prop");
})();

/* ---------- helpers ---------- */
function invToday() { return todayISO(); }
function invNum(n) { const x = parseFloat(n); return isNaN(x) ? 0 : x; }
function invQtyLabel(n) {
  const x = invNum(n);
  return Number.isInteger(x) ? String(x) : String(Math.round(x * 100) / 100);
}
function brandSupplier(brand) {
  const b = String(brand || "").toLowerCase();
  if (b === "yamaha") return "Yamaha Marine";
  if (b === "mercury" || b === "mercruiser" || b === "quicksilver") return "Mercury / Quicksilver";
  if (b === "suzuki") return "Suzuki Marine";
  if (b === "honda") return "Honda Marine";
  if (b === "sierra") return "Sierra";
  if (b === "liquimoly") return "LiquiMoly";
  if (b === "ngk") return "NGK";
  if (b === "sta-bil") return "Sta-Bil";
  if (b === "sea foam") return "Sea Foam";
  return "Other";
}
function partSupplier(p) { return (p && p.supplier) || brandSupplier(p && p.brand) || "Other"; }
function partTitle(p) {
  if (!p) return "Part";
  return p.productName || p.description || [p.brand, p.sku].filter(Boolean).join(" ") || "Part";
}
function partFullName(p) {
  if (!p) return "Part";
  return [p.brand, p.productName].filter(Boolean).join(" ") || p.description || "Part";
}
function ensureInvPart(p) {
  if (!p) return p;
  if (typeof ensurePartInventory === "function") ensurePartInventory(p);
  if (p.cost == null || p.cost === "") p.cost = 0;
  if (p.bin == null) p.bin = "";
  if (p.supplier == null) p.supplier = "";
  if (p.supplierSku == null) p.supplierSku = "";
  if (p.manualUrl == null) p.manualUrl = "";
  if (p.partsUrl == null) p.partsUrl = "";
  if (!Array.isArray(p.alts)) p.alts = [];
  if (!Array.isArray(p.supersedes)) p.supersedes = [];
  if (p.supersededBy == null) p.supersededBy = "";
  if (!Array.isArray(p.stockLog)) p.stockLog = [];
  if (p.sampleData == null) p.sampleData = false;
  if (p.onOrderQty == null || p.onOrderQty === "") p.onOrderQty = 0;
  return p;
}
function lineMatchesPart(line, part) {
  if (!line || !part) return false;
  if (typeof findCatalogMatch === "function") {
    const m = findCatalogMatch(line);
    if (m) return m.id === part.id;
  }
  if (line.catalogId && line.catalogId === part.id) return true;
  const sku = String(line.sku || line.partNo || "").trim().toLowerCase();
  if (sku && String(part.sku || "").trim().toLowerCase() === sku) return true;
  return false;
}
function isOpenSalesOrder(j) {
  return j && !j.mergedInto && typeof docStage === "function" && docStage(j) === "Sales Order";
}
function partReserved(part) {
  let n = 0;
  (jobs || []).forEach(j => {
    if (!isOpenSalesOrder(j)) return;
    (j.parts || []).forEach(line => {
      if (line.stockUsed) return;
      if (lineMatchesPart(line, part)) n += invNum(line.qty) || 0;
    });
  });
  return n;
}
function partAvailable(part) { return invNum(part && part.qtyOnHand) - partReserved(part); }
function partOnOrderFromJobs(part) {
  let n = 0;
  (jobs || []).forEach(j => {
    if (!isOpenSalesOrder(j)) return;
    (j.parts || []).forEach(line => {
      if (partOrderStatus(line) === "ordered" && lineMatchesPart(line, part)) n += invNum(line.qty) || 0;
    });
  });
  return n + invNum(part && part.onOrderQty);
}
function partFlaggedOnSO(part) {
  return soFlaggedParts().some(({ p }) => lineMatchesPart(p, part));
}
function recordsForPart(part) {
  return (jobs || []).filter(j => !j.mergedInto && (j.parts || []).some(line => lineMatchesPart(line, part)));
}
function invStatusInfo(p) {
  const st = inventoryStatus(p);
  const avail = partAvailable(p);
  const reserved = partReserved(p);
  const onOrder = partOnOrderFromJobs(p);
  let kind = st === "out" ? "out" : st === "low" ? "low" : (st === "in stock" ? "ok" : "");
  if (avail < 0) kind = "short";
  const labels = [];
  if (avail < 0) labels.push({ cls: "short", text: "Short " + invQtyLabel(-avail) });
  else if (st === "out") labels.push({ cls: "out", text: "Out" });
  else if (st === "low") labels.push({ cls: "low", text: "Low" });
  else if (st === "in stock") labels.push({ cls: "ok", text: "In stock" });
  else labels.push({ cls: "", text: inventoryLabel(st) });
  if (onOrder > 0) labels.push({ cls: "order", text: "On order " + invQtyLabel(onOrder) });
  if (reserved > 0) labels.push({ cls: "order", text: "Reserved " + invQtyLabel(reserved) });
  return { st, avail, reserved, onOrder, kind, labels };
}
function pushStockLog(part, type, qty, reason, extra) {
  ensureInvPart(part);
  const rec = Object.assign({
    id: uid(),
    at: nowISO(),
    type: type,
    qty: invNum(qty),
    onHandAfter: invNum(part.qtyOnHand),
    reason: reason || "",
    recordId: "",
    jobNumber: "",
    by: "Shop",
    note: ""
  }, extra || {});
  part.stockLog.push(rec);
  return rec;
}
function applyStockChange(part, delta, type, reason, extra) {
  ensureInvPart(part);
  part.qtyOnHand = Math.round((invNum(part.qtyOnHand) + invNum(delta)) * 100) / 100;
  return pushStockLog(part, type, delta, reason, extra);
}

/* ---------- sample catalog ---------- */
function invMasterCatalog() {
  // Costs, prices, and on-hand counts are SAMPLE placeholders.
  const row = (id, o) => Object.assign({
    id, qtySize: "1", upc: "", manualUrl: "", partsUrl: "", alts: [], supersedes: [],
    supersededBy: "", stockLog: [], sampleData: true, inventoryStatus: "untracked", onOrderQty: 0
  }, o);
  return [
    row("p1",  { brand: "LiquiMoly", category: "Motor Oil", productName: "10W-40", qtySize: "1.06 Qt (1 L)", sku: "LOM 20506", upc: "4100420205064", description: "Marine 4 Stroke Motor Oil SAE 10W-40", price: 13.99, cost: 8.40, qtyOnHand: 18, reorderPoint: 8, bin: "D-12", supplier: "LiquiMoly" }),
    row("p2",  { brand: "Yamaha", category: "Filter", productName: "Fuel Filter", qtySize: "1", sku: "18-7844", description: "Fuel filter (Sierra aftermarket for Yamaha)", price: 21.95, cost: 11.25, qtyOnHand: 6, reorderPoint: 4, bin: "B-08", supplier: "Sierra", supplierSku: "18-7844", alts: ["68V-24560-00"] }),
    row("p3",  { brand: "Generic", category: "Gear Oil", productName: "80W-90", qtySize: "1 qt", sku: "", description: "Gear Oil 80w-90", price: 9.99, cost: 5.10, qtyOnHand: 8, reorderPoint: 4, bin: "D-04", supplier: "Other" }),
    row("p4",  { brand: "Generic", category: "Motor Oil", productName: "10W-40", qtySize: "1 qt", sku: "", description: "Motor Oil 10w-40", price: 8.49, cost: 4.25, qtyOnHand: 10, reorderPoint: 4, bin: "D-10", supplier: "Other" }),
    row("p5",  { brand: "Sta-Bil", category: "Additive", productName: "Stabil", qtySize: "10 oz", sku: "22206", description: "Fuel Stabilizer 10 oz", price: 11.99, cost: 6.40, qtyOnHand: 9, reorderPoint: 4, bin: "E-02", supplier: "Sta-Bil" }),
    row("p6",  { brand: "Mercruiser", category: "Trim", productName: "Trim Hose", qtySize: "1", sku: "182116", description: "Trim Hose", price: 42.75, cost: 24.00, qtyOnHand: 1, reorderPoint: 2, bin: "A-22", supplier: "Mercury / Quicksilver" }),
    row("p7",  { brand: "Mercruiser", category: "Anode", productName: "Zinc Kit", qtySize: "Alpha-One Gen II", sku: "806190A1", description: "Alpha-One Gen II Zinc Kit", price: 38.50, cost: 21.00, qtyOnHand: 3, reorderPoint: 2, bin: "C-04", supplier: "Mercury / Quicksilver" }),
    row("p8",  { brand: "Generic", category: "Impeller", productName: "Water Pump Kit", qtySize: "1", sku: "", description: "Water pump kit", price: 64.00, cost: 34.00, qtyOnHand: 0, reorderPoint: 2, bin: "A-10", supplier: "Other" }),
    row("p9",  { brand: "LiquiMoly", category: "Motor Oil", productName: "10W-30", qtySize: "1.06 Qt (1 L)", sku: "LOM 20520", upc: "4100420205200", description: "Marine 4 Stroke Motor Oil SAE 10W-30", price: 14.99, cost: 8.90, qtyOnHand: 12, reorderPoint: 6, bin: "D-12", supplier: "LiquiMoly" }),
    row("p10", { brand: "Quicksilver", category: "Motor Oil", productName: "25W-40", qtySize: "1 qt", sku: "92-858026QB1", description: "Premium Plus 25W-40", price: 12.49, cost: 7.10, qtyOnHand: 14, reorderPoint: 6, bin: "D-14", supplier: "Mercury / Quicksilver" }),
    row("p11", { brand: "Sierra", category: "Filter", productName: "Oil Filter", qtySize: "1", sku: "18-7902", description: "Oil filter (Yamaha/Merc common)", price: 12.49, cost: 6.20, qtyOnHand: 16, reorderPoint: 6, bin: "B-02", supplier: "Sierra", alts: ["5GH-13440-60", "35-879194K"] }),
    row("p12", { brand: "Sierra", category: "Filter", productName: "Fuel Filter", qtySize: "1", sku: "18-79809", upc: "808282277413", description: "27 micron fuel filter Yamaha F150+", price: 38.95, cost: 21.50, qtyOnHand: 5, reorderPoint: 3, bin: "B-06", supplier: "Sierra" }),
    row("p13", { brand: "NGK", category: "Electrical", productName: "Spark Plug", qtySize: "DCPR6E", sku: "DCPR6E", description: "Common outboard plug NGK DCPR6E", price: 9.25, cost: 4.25, qtyOnHand: 32, reorderPoint: 12, bin: "E-10", supplier: "NGK" }),
    row("p14", { brand: "Generic", category: "Anode", productName: "Zinc Anode", qtySize: "1", sku: "", description: "Sacrificial zinc", price: 14.50, cost: 7.00, qtyOnHand: 7, reorderPoint: 4, bin: "C-10", supplier: "Other" }),
    row("p15", { brand: "Sea Foam", category: "Additive", productName: "Motor Treatment", qtySize: "16 oz", sku: "SF16", description: "Fuel system cleaner 16 oz", price: 12.99, cost: 7.20, qtyOnHand: 8, reorderPoint: 4, bin: "E-04", supplier: "Sea Foam" }),
    row("p16", { brand: "Sierra", category: "Impeller", productName: "Water Pump Impeller", qtySize: "Yamaha common", sku: "18-3071", description: "Impeller for Yamaha V4/V6", price: 46.50, cost: 22.00, qtyOnHand: 6, reorderPoint: 3, bin: "A-12", supplier: "Sierra", supersedes: ["18-3070"], alts: ["6G5-44352-02"] }),
    row("p17", { brand: "LiquiMoly", category: "Gear Oil", productName: "85W-90", qtySize: "1.06 Qt (1 L)", sku: "LOM 20536", description: "Marine High Performance Gear Oil SAE 85W-90", price: 19.99, cost: 11.40, qtyOnHand: 11, reorderPoint: 6, bin: "D-02", supplier: "LiquiMoly" }),
    row("p18", { brand: "LiquiMoly", category: "Gear Oil", productName: "75W-90", qtySize: "1.06 Qt (1 L)", sku: "LOM 20538", description: "Marine Fully Synthetic Gear Oil GL4/GL5 SAE 75W-90", price: 32.97, cost: 19.80, qtyOnHand: 6, reorderPoint: 3, bin: "D-02", supplier: "LiquiMoly" }),
    row("p19", { brand: "LiquiMoly", category: "Motor Oil", productName: "25W-40", qtySize: "1.06 Qt (1 L)", sku: "LOM 20546", description: "Marine 4 Stroke Motor Oil SAE 25W-40 Synthetic Blend", price: 15.49, cost: 9.20, qtyOnHand: 9, reorderPoint: 4, bin: "D-14", supplier: "LiquiMoly" }),
    row("p20", { brand: "LiquiMoly", category: "Motor Oil", productName: "PWC 10W-40", qtySize: "1.06 Qt (1 L)", sku: "LOM 20528", description: "Marine PWC Oil SAE 10W-40", price: 15.99, cost: 9.50, qtyOnHand: 4, reorderPoint: 2, bin: "D-16", supplier: "LiquiMoly" }),
    row("p21", { brand: "Yamaha", category: "Impeller", productName: "Water Pump Repair Kit", qtySize: "1", sku: "6G5-W0078-02", description: "Yamaha water pump repair kit (common midrange)", price: 78.50, cost: 42.00, qtyOnHand: 3, reorderPoint: 2, bin: "A-12", supplier: "Yamaha Marine", alts: ["18-3313"] }),
    row("p22", { brand: "Yamaha", category: "Impeller", productName: "Impeller", qtySize: "1", sku: "6G5-44352-02", description: "Yamaha impeller (replaces 6G5-44352-00)", price: 36.00, cost: 18.00, qtyOnHand: 6, reorderPoint: 4, bin: "A-12", supplier: "Yamaha Marine", supersedes: ["6G5-44352-00"] }),
    row("p23", { brand: "Yamaha", category: "Filter", productName: "Oil Filter", qtySize: "1", sku: "5GH-13440-60", description: "Yamaha oil filter (common F-series)", price: 14.95, cost: 7.40, qtyOnHand: 12, reorderPoint: 6, bin: "B-04", supplier: "Yamaha Marine", alts: ["18-7902"] }),
    row("p24", { brand: "Yamaha", category: "Anode", productName: "Anode", qtySize: "1", sku: "6F3-45251-01", description: "Yamaha sacrificial anode", price: 16.50, cost: 8.25, qtyOnHand: 2, reorderPoint: 4, bin: "C-08", supplier: "Yamaha Marine" }),
    row("p25", { brand: "Yamaha", category: "Prop", productName: "Aluminum Prop 13.25 x 17 RH", qtySize: "13.25 x 17 RH", sku: "6E5-45947-00-EL", description: "Yamaha aluminum propeller 13.25 x 17, right hand", price: 289.00, cost: 145.00, qtyOnHand: 1, reorderPoint: 1, bin: "PROP-Y", supplier: "Yamaha Marine" }),
    row("p26", { brand: "Mercury", category: "Impeller", productName: "Water Pump Kit", qtySize: "1", sku: "46-8M0100576", description: "Mercury / Quicksilver water pump kit", price: 89.00, cost: 48.00, qtyOnHand: 2, reorderPoint: 2, bin: "A-14", supplier: "Mercury / Quicksilver" }),
    row("p27", { brand: "Mercury", category: "Impeller", productName: "Impeller", qtySize: "1", sku: "47-89984Q", description: "Mercury water pump impeller", price: 32.00, cost: 16.00, qtyOnHand: 5, reorderPoint: 3, bin: "A-14", supplier: "Mercury / Quicksilver" }),
    row("p28", { brand: "Mercury", category: "Filter", productName: "Oil Filter", qtySize: "1", sku: "35-879194K", description: "Mercury oil filter", price: 16.50, cost: 8.10, qtyOnHand: 10, reorderPoint: 4, bin: "B-03", supplier: "Mercury / Quicksilver", alts: ["18-7902"] }),
    row("p29", { brand: "Mercury", category: "Filter", productName: "Fuel Filter", qtySize: "1", sku: "35-802918Q", description: "Mercury fuel filter", price: 22.00, cost: 11.00, qtyOnHand: 0, reorderPoint: 3, bin: "B-05", supplier: "Mercury / Quicksilver" }),
    row("p30", { brand: "Mercury", category: "Anode", productName: "Anode", qtySize: "1", sku: "826134Q", description: "Mercury sacrificial anode", price: 18.50, cost: 9.25, qtyOnHand: 4, reorderPoint: 4, bin: "C-08", supplier: "Mercury / Quicksilver" }),
    row("p31", { brand: "Quicksilver", category: "Gear Oil", productName: "High Performance Gear Lube", qtySize: "1 qt", sku: "92-858064Q01", description: "Quicksilver High Performance Gear Lube", price: 17.99, cost: 9.40, qtyOnHand: 14, reorderPoint: 6, bin: "D-01", supplier: "Mercury / Quicksilver" }),
    row("p32", { brand: "Mercury", category: "Prop", productName: "Aluminum Prop 14.5 x 19 RH", qtySize: "14.5 x 19 RH", sku: "48-17314A46", description: "Mercury aluminum propeller 14.5 x 19, right hand", price: 319.00, cost: 160.00, qtyOnHand: 0, reorderPoint: 1, bin: "PROP-M", supplier: "Mercury / Quicksilver" }),
    row("p33", { brand: "Suzuki", category: "Impeller", productName: "Water Pump Kit", qtySize: "1", sku: "17400-93J11", description: "Suzuki water pump repair kit", price: 82.00, cost: 44.00, qtyOnHand: 2, reorderPoint: 2, bin: "A-16", supplier: "Suzuki Marine" }),
    row("p34", { brand: "Suzuki", category: "Impeller", productName: "Impeller", qtySize: "1", sku: "17461-93J00", description: "Suzuki water pump impeller", price: 29.50, cost: 15.00, qtyOnHand: 4, reorderPoint: 3, bin: "A-16", supplier: "Suzuki Marine" }),
    row("p35", { brand: "Suzuki", category: "Filter", productName: "Oil Filter", qtySize: "1", sku: "16510-61F00", description: "Suzuki oil filter", price: 13.95, cost: 6.50, qtyOnHand: 7, reorderPoint: 4, bin: "B-06", supplier: "Suzuki Marine" }),
    row("p36", { brand: "Suzuki", category: "Anode", productName: "Anode", qtySize: "1", sku: "55321-87J00", description: "Suzuki sacrificial anode", price: 14.50, cost: 7.00, qtyOnHand: 5, reorderPoint: 3, bin: "C-09", supplier: "Suzuki Marine" }),
    row("p37", { brand: "Suzuki", category: "Prop", productName: "Aluminum Prop 14 x 19 RH", qtySize: "14 x 19 RH", sku: "58100-90J10-019", description: "Suzuki aluminum propeller 14 x 19, right hand", price: 299.00, cost: 150.00, qtyOnHand: 1, reorderPoint: 1, bin: "PROP-S", supplier: "Suzuki Marine" }),
    row("p38", { brand: "Honda", category: "Impeller", productName: "Water Pump Kit", qtySize: "1", sku: "06192-ZV5-010", description: "Honda marine water pump kit", price: 86.00, cost: 46.00, qtyOnHand: 1, reorderPoint: 2, bin: "A-18", supplier: "Honda Marine" }),
    row("p39", { brand: "Honda", category: "Filter", productName: "Oil Filter", qtySize: "1", sku: "15400-PFB-014", description: "Honda marine oil filter", price: 15.50, cost: 7.80, qtyOnHand: 4, reorderPoint: 3, bin: "B-07", supplier: "Honda Marine" }),
    row("p40", { brand: "Sierra", category: "Impeller", productName: "Impeller (superseded)", qtySize: "Yamaha common", sku: "18-3070", description: "Older Sierra impeller — use 18-3071", price: 0, cost: 0, qtyOnHand: 0, reorderPoint: "", bin: "A-12", supplier: "Sierra", supersededBy: "18-3071", inventoryStatus: "untracked", sampleData: true })
  ];
}

function partsVersion() {
  try { return parseInt(localStorage.getItem("aom_parts_v") || "0", 10) || 0; } catch (e) { return 0; }
}
function setPartsVersion(v) {
  try { localStorage.setItem("aom_parts_v", String(v)); } catch (e) { /* ignore */ }
}

function applySampleFields(item, master, overwrite) {
  ensureInvPart(item);
  const fill = (key) => {
    if (overwrite || item[key] == null || item[key] === "") item[key] = master[key];
  };
  ["bin", "supplier", "supplierSku", "manualUrl", "partsUrl", "qtySize", "upc", "category", "description", "sku"].forEach(fill);
  if (overwrite || !item.alts || !item.alts.length) item.alts = (master.alts || []).slice();
  if (overwrite || !item.supersedes || !item.supersedes.length) item.supersedes = (master.supersedes || []).slice();
  if (overwrite || !item.supersededBy) item.supersededBy = master.supersededBy || item.supersededBy || "";
  const noStockYet = invNum(item.qtyOnHand) === 0 && (!item.stockLog || !item.stockLog.length);
  if (overwrite || noStockYet) {
    item.qtyOnHand = master.qtyOnHand;
    if (overwrite || item.reorderPoint === "" || item.reorderPoint == null) item.reorderPoint = master.reorderPoint;
    item.sampleData = true;
  }
  if (overwrite || !invNum(item.cost)) { item.cost = master.cost; item.sampleData = true; }
  if (overwrite || !invNum(item.price)) { item.price = master.price; item.sampleData = true; }
}

function seedInvStockLogs() {
  const open = (id, at, qty) => {
    const p = parts.find(x => x.id === id);
    if (!p || (p.stockLog || []).length) return;
    p.stockLog = [{
      id: "log-" + id + "-open", at, type: "received", qty, onHandAfter: qty,
      reason: "Opening count (sample)", recordId: "", jobNumber: "", by: "Shop", note: "Sample starting quantity. Not a real shop count."
    }];
  };
  open("p1", "2026-10-01T12:00:00Z", 24);
  open("p6", "2026-10-01T12:00:00Z", 3);
  open("p8", "2026-10-01T12:00:00Z", 2);
  open("p13", "2026-10-01T12:00:00Z", 40);
  open("p16", "2026-10-01T12:00:00Z", 8);
  open("p17", "2026-10-01T12:00:00Z", 14);
  const oil = parts.find(x => x.id === "p1");
  if (oil && !(oil.stockLog || []).some(e => e.id === "log-p1-used")) {
    oil.qtyOnHand = 18;
    oil.stockLog.push({
      id: "log-p1-used", at: "2026-11-04T16:00:00Z", type: "used", qty: -6, onHandAfter: 18,
      reason: "Used on job", recordId: "j-prior", jobNumber: "J-10007", by: "Bill", note: "Sample: oil change (6 quarts)."
    });
  }
  const hose = parts.find(x => x.id === "p6");
  if (hose && !(hose.stockLog || []).some(e => e.id === "log-p6-used")) {
    hose.qtyOnHand = 1;
    hose.stockLog.push({
      id: "log-p6-used", at: "2026-10-20T15:00:00Z", type: "used", qty: -2, onHandAfter: 1,
      reason: "Used on job", recordId: "", jobNumber: "", by: "Shop", note: "Sample: two hoses used on an earlier trim repair."
    });
  }
  const kit = parts.find(x => x.id === "p8");
  if (kit && !(kit.stockLog || []).some(e => e.id === "log-p8-used")) {
    kit.qtyOnHand = 0;
    kit.stockLog.push({
      id: "log-p8-used", at: "2026-10-28T14:00:00Z", type: "used", qty: -2, onHandAfter: 0,
      reason: "Used on job", recordId: "", jobNumber: "", by: "Shop", note: "Sample: last two kits went out. Shelf is empty."
    });
  }
}

function linkSeedPartLines() {
  (jobs || []).forEach(j => {
    (j.parts || []).forEach(line => {
      if (line.catalogId) return;
      const match = typeof findCatalogMatch === "function" ? findCatalogMatch(line) : null;
      if (match) {
        line.catalogId = match.id;
        if (match.sku) { line.sku = line.sku || match.sku; line.partNo = line.partNo || match.sku; }
        if (!invNum(line.price) && invNum(match.price)) line.price = match.price;
      }
    });
  });
}

function migrateInventory(force) {
  parts.forEach(ensureInvPart);
  const ver = force ? 0 : partsVersion();
  const master = invMasterCatalog();
  master.forEach(m => {
    let ex = parts.find(p => p.id === m.id);
    if (!ex && m.sku) ex = parts.find(p => p.sku && p.sku === m.sku);
    if (!ex) {
      const item = Object.assign({}, m);
      ensureInvPart(item);
      if (ver >= 1 && !force) {
        item.qtyOnHand = 0;
        item.cost = item.cost || 0;
        item.stockLog = [];
        item.sampleData = !!(m.sampleData);
      }
      parts.push(item);
    } else if (ver < 1 || force) {
      applySampleFields(ex, m, !!force);
    } else {
      if (!ex.supplier) ex.supplier = m.supplier || ex.supplier;
      if (!ex.bin) ex.bin = m.bin || ex.bin;
      if ((!ex.alts || !ex.alts.length) && m.alts && m.alts.length) ex.alts = m.alts.slice();
      if ((!ex.supersedes || !ex.supersedes.length) && m.supersedes && m.supersedes.length) ex.supersedes = m.supersedes.slice();
      if (!ex.supersededBy && m.supersededBy) ex.supersededBy = m.supersededBy;
    }
  });
  if (ver < 1 || force) {
    seedInvStockLogs();
    linkSeedPartLines();
    setPartsVersion(PARTS_VERSION);
    if (typeof save === "function") save();
  }
}

/* ---------- needs-ordering rollup ---------- */
function needsOrderingRows() {
  const rows = [];
  soFlaggedParts().forEach(({ j, p, status }) => {
    const cat = typeof findCatalogMatch === "function" ? findCatalogMatch(p) : null;
    rows.push({
      kind: "so",
      supplier: cat ? partSupplier(cat) : "No supplier yet",
      part: cat,
      line: p,
      job: j,
      status,
      qty: invNum(p.qty) || 1,
      unlisted: typeof isUnlistedPart === "function" && isUnlistedPart(p),
      index: (j.parts || []).indexOf(p)
    });
  });
  const already = new Set(rows.filter(r => r.part).map(r => r.part.id));
  parts.forEach(p => {
    ensureInvPart(p);
    const st = inventoryStatus(p);
    const low = st === "low" || st === "out" || partAvailable(p) < 0;
    if (!low) return;
    if (already.has(p.id)) return;
    const short = Math.max(0, invNum(p.reorderPoint) - invNum(p.qtyOnHand), -partAvailable(p));
    rows.push({
      kind: "shelf",
      supplier: partSupplier(p),
      part: p,
      line: null,
      job: null,
      status: partOnOrderFromJobs(p) > 0 ? "on-order" : "low",
      qty: short || invNum(p.reorderPoint) || 1,
      unlisted: false,
      index: -1
    });
  });
  return rows;
}
function needsOrderingGroups() {
  const map = new Map();
  needsOrderingRows().forEach(r => {
    const key = r.supplier || "No supplier yet";
    if (!map.has(key)) map.set(key, { supplier: key, rows: [] });
    map.get(key).rows.push(r);
  });
  const order = INV_SUPPLIERS.concat(["No supplier yet"]);
  return [...map.values()].sort((a, b) => {
    const ia = order.indexOf(a.supplier); const ib = order.indexOf(b.supplier);
    return ((ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib)) || a.supplier.localeCompare(b.supplier);
  });
}

/* ---------- stock actions ---------- */
function invApplyReceiveLine(j, line, opts) {
  if (!j || !line) return false;
  if (line.stockReceived) return false;
  const cat = typeof findCatalogMatch === "function" ? findCatalogMatch(line) : null;
  const qty = invNum(line.qty) || 1;
  line.stockReceived = true;
  line.stockReceivedAt = nowISO();
  if (cat) {
    applyStockChange(cat, qty, "received", "Received for sales order", {
      recordId: j.id, jobNumber: j.jobNumber || "", note: (line.desc || partTitle(cat)) + " · qty " + qty
    });
  }
  if (!(opts && opts.silent) && typeof toast === "function") {
    toast(cat ? ("Received " + invQtyLabel(qty) + " and added to the shelf.") : "Marked received. Add this part to the catalog to track stock.");
  }
  return true;
}

function invMarkLineOrdered(jobId, index) {
  const j = jobs.find(x => x.id === jobId);
  const line = j && j.parts && j.parts[index];
  if (!line) return;
  line.orderStatus = "ordered";
  line.needsOrder = false;
  line.orderedAt = nowISO();
  if (typeof addHistory === "function") addHistory(j, "Parts flag updated", (line.desc || "Part") + " set to ordered.");
  save();
  if (typeof toast === "function") toast("Marked ordered.");
  show("parts");
}
function invMarkLineReceived(jobId, index) {
  const j = jobs.find(x => x.id === jobId);
  const line = j && j.parts && j.parts[index];
  if (!line) return;
  invApplyReceiveLine(j, line);
  line.orderStatus = "received";
  line.needsOrder = false;
  if (typeof addHistory === "function") addHistory(j, "Parts flag updated", (line.desc || "Part") + " set to received. Quantity was added to the shelf.");
  save();
  show("parts");
}
function invMarkPartOrdered(partId) {
  const p = parts.find(x => x.id === partId);
  if (!p) return;
  ensureInvPart(p);
  const need = Math.max(1, invNum(p.reorderPoint) - invNum(p.qtyOnHand), -partAvailable(p));
  p.onOrderQty = invNum(p.onOrderQty) + need;
  p.inventoryStatus = "on order";
  pushStockLog(p, "adjusted", 0, "Marked ordered", { note: "Sample or shop order for " + invQtyLabel(need) + ". Stock not changed yet." });
  save();
  if (typeof toast === "function") toast("Marked " + invQtyLabel(need) + " on order.");
  show("parts");
}
function invReceivePart(ev, partId) {
  ev.preventDefault();
  const p = parts.find(x => x.id === partId);
  if (!p) return;
  const fd = new FormData(ev.target);
  const qty = invNum(fd.get("qty"));
  const note = String(fd.get("note") || "").trim();
  if (qty <= 0) { if (typeof flash === "function") flash("Enter how many arrived.", "warn"); else alert("Enter how many arrived."); return; }
  applyStockChange(p, qty, "received", "Received in stock", { note: note || "Received to the shelf." });
  p.onOrderQty = Math.max(0, invNum(p.onOrderQty) - qty);
  if (p.onOrderQty === 0 && p.inventoryStatus === "on order") p.inventoryStatus = "untracked";
  save();
  if (typeof toast === "function") toast("Added " + invQtyLabel(qty) + " to the shelf.");
  show(currentView === "part" ? "part" : "parts", partId);
}
function invAdjustPart(ev, partId) {
  ev.preventDefault();
  const p = parts.find(x => x.id === partId);
  if (!p) return;
  const fd = new FormData(ev.target);
  const qty = invNum(fd.get("qty"));
  const reason = String(fd.get("reason") || "").trim();
  if (!qty) { if (typeof flash === "function") flash("Enter a quantity (use a minus to take off the shelf).", "warn"); return; }
  if (!reason) { if (typeof flash === "function") flash("A reason is required for an adjustment.", "warn"); else alert("A reason is required."); return; }
  applyStockChange(p, qty, "adjusted", reason);
  save();
  if (typeof toast === "function") toast("Stock adjusted. The change is on the history log.");
  show("part", partId);
}
function invUseOnJob(partId, jobId, index) {
  const p = parts.find(x => x.id === partId);
  const j = jobs.find(x => x.id === jobId);
  const line = j && j.parts && (index >= 0 ? j.parts[index] : (j.parts || []).find(l => lineMatchesPart(l, p)));
  if (!p || !j || !line || line.stockUsed) return;
  const qty = invNum(line.qty) || 1;
  line.stockUsed = true;
  line.stockUsedAt = nowISO();
  applyStockChange(p, -qty, "used", "Used on job", {
    recordId: j.id, jobNumber: j.jobNumber || "", note: (line.desc || partTitle(p)) + " · qty " + qty
  });
  if (typeof addHistory === "function") addHistory(j, "Parts pulled", (line.desc || partTitle(p)) + " × " + qty + " taken off the shelf.");
  save();
  if (typeof toast === "function") toast("Taken off the shelf for this job.");
  show("part", partId);
}

const _setPartOrderStatusInv = setPartOrderStatus;
setPartOrderStatus = function(id, index, status) {
  const j = jobs.find(x => x.id === id);
  const line = j && j.parts && j.parts[index];
  if (line && status === "received") invApplyReceiveLine(j, line, { silent: true });
  if (line && status === "ordered") line.orderedAt = line.orderedAt || nowISO();
  return _setPartOrderStatusInv(id, index, status);
};

/* ---------- list page ---------- */
function sampleBanner() {
  return `<div class="inv-sample" data-testid="sample-banner"><div><strong>Sample stock and prices.</strong> Counts, purchase prices, and customer costs on the seeded catalog are placeholders — not the shop’s real numbers yet. Swap them out whenever you have the real list.</div></div>`;
}
function setInvListTab(k) { invListTab = k; show("parts"); setTimeout(filterInvList, 0); }
function setInvListFilter(f) {
  invListFilter = f;
  document.querySelectorAll(".inv-page .prof-chip").forEach(b => b.classList.toggle("on", b.textContent === f));
  filterInvList();
}
function filterInvList() {
  if (invListTab !== "catalog") return;
  const q = String(invListSearch || "").toLowerCase().trim();
  const brand = invListBrand;
  const cat = invListCategory;
  let n = 0;
  document.querySelectorAll("#invList tbody tr").forEach(tr => {
    const tags = (tr.dataset.tags || "").split("|");
    const okF = invListFilter === "All" || tags.includes(invListFilter);
    const okQ = !q || (tr.dataset.search || "").includes(q);
    const okB = !brand || tr.dataset.brand === brand;
    const okC = !cat || tr.dataset.category === cat;
    const okS = !invListSource || tr.dataset.source === invListSource;
    const ok = okF && okQ && okB && okC && okS;
    tr.style.display = ok ? "" : "none";
    if (ok) n++;
  });
  const c = document.getElementById("invListCount"); if (c) c.textContent = n + (n === 1 ? " match" : " matches");
  const e = document.getElementById("invListEmpty"); if (e) e.hidden = n > 0;
}

renderParts = function() {
  parts.forEach(ensureInvPart);
  const unlisted = unlistedPartGroups();
  const needs = needsOrderingRows();
  const tabs = [
    ["catalog", "Catalog", parts.length],
    ["needs", "Needs ordering", needs.length],
    ["unlisted", "New parts to add", unlisted.length]
  ].map(([k, lab, n]) => `<button type="button" class="work-tab${invListTab === k ? " on" : ""}" onclick="setInvListTab('${k}')">${lab} <b>${n}</b></button>`).join("");

  let body, toolbar, lead, title;
  if (invListTab === "needs") {
    title = "Needs ordering";
    lead = "Parts flagged on approved sales orders, plus anything at or below its reorder point. Grouped by supplier. Mark ordered or received here — received adds the quantity to the shelf.";
    toolbar = "";
    body = renderNeedsOrdering();
  } else if (invListTab === "unlisted") {
    title = "New parts to add";
    lead = "Names used on open records that are not in the catalog yet. Add the part here, or attach an existing catalog item. Every open record that uses this name is updated.";
    toolbar = "";
    body = renderUnlistedTab(unlisted);
  } else {
    title = "Parts and inventory";
    lead = "Everything in the catalog, including new old stock. A sales order takes catalog parts off the shelf right away, so on hand can go below zero (shown in red as short). Filter by source to see used, NOS, or new parts.";
    toolbar = invCatalogToolbar();
    body = invCatalogTable();
  }

  return `
  <div class="work-page prof-page inv-page" data-testid="parts-page">
    <div class="page-head">
      <div>
        <p class="crumb"><a href="#" onclick="show('home');return false">Shop Hub</a> / Parts</p>
        <h2>${title}</h2>
        <p class="hub-lead">${lead}</p>
      </div>
    </div>
    ${sampleBanner()}
    <div class="inv-tabs-row">
      <nav class="work-tabs" aria-label="Parts views">${tabs}</nav>
      ${invListTab === "catalog" ? `<button class="btn" type="button" onclick="show('newpart')">+ New part</button>` : ""}
    </div>
    ${toolbar}
    ${body}
  </div>`;
};

function invCatalogToolbar() {
  const brands = [...new Set(BRANDS.concat(parts.map(p => p.brand).filter(Boolean)))].sort();
  const cats = [...new Set(CATEGORIES.concat(parts.map(p => p.category).filter(Boolean)))];
  const chips = ["All", "Short", "Low stock", "Needs ordering", "On order", "Not tracked yet"];
  if (!chips.includes(invListFilter)) invListFilter = "All";
  return `
    <div class="work-toolbar">
      <input id="partSearch" type="search" placeholder="Search part #, name, brand…" value="${esc(invListSearch)}" oninput="invListSearch=this.value;filterInvList()" data-testid="parts-search">
      <select id="invBrand" onchange="invListBrand=this.value;filterInvList()" data-testid="parts-brand">
        <option value="">All brands</option>
        ${brands.map(b => `<option value="${esc(b)}"${invListBrand === b ? " selected" : ""}>${esc(b)}</option>`).join("")}
      </select>
      <select id="invCategory" onchange="invListCategory=this.value;filterInvList()" data-testid="parts-category">
        <option value="">All categories</option>
        ${cats.map(c => `<option value="${esc(c)}"${invListCategory === c ? " selected" : ""}>${esc(c)}</option>`).join("")}
      </select>
      <select id="invSource" onchange="invListSource=this.value;filterInvList()" data-testid="parts-source">
        <option value="">All sources</option>
        <option value="used"${invListSource === "used" ? " selected" : ""}>Used / salvaged</option>
        <option value="nos"${invListSource === "nos" ? " selected" : ""}>New old stock</option>
        <option value="new"${invListSource === "new" ? " selected" : ""}>New (vendor)</option>
      </select>
      <div class="prof-chips">${chips.map(c => `<button type="button" class="prof-chip${invListFilter === c ? " on" : ""}" onclick="setInvListFilter('${c}')">${esc(c)}</button>`).join("")}</div>
      <span class="meta" id="invListCount"></span>
    </div>`;
}

function invCatalogTable() {
  const rows = parts.slice().sort((a, b) => String(a.sku || partTitle(a)).localeCompare(String(b.sku || partTitle(b)))).map(p => {
    ensureInvPart(p);
    const info = invStatusInfo(p);
    const tags = ["All"];
    if (invNum(p.qtyOnHand) < 0 || info.kind === "short") tags.push("Short");
    if (info.kind === "low" || info.kind === "out" || info.kind === "short" || inventoryStatus(p) === "low" || inventoryStatus(p) === "out" || invNum(p.qtyOnHand) < 0) tags.push("Low stock");
    if (partFlaggedOnSO(p) || invNum(p.qtyOnHand) < 0) tags.push("Needs ordering");
    if (info.onOrder > 0) tags.push("On order");
    if (inventoryStatus(p) === "untracked") tags.push("Not tracked yet");
    const search = [p.brand, p.category, p.productName, p.description, p.sku, p.upc, p.bin, p.supplier, p.supplierSku, p.source, ...(p.alts || []), ...(p.supersedes || []), p.supersededBy].join(" ").toLowerCase();
    const badges = info.labels.map(l => l.cls ? `<span class="inv-badge ${l.cls}">${esc(l.text)}</span>` : `<span class="meta">${esc(l.text)}</span>`).join(" ");
    const sourceBit = p.source ? `<span class="inv-source ${esc(p.source)}" data-testid="part-source-badge">${esc(typeof sourceLabel === "function" ? sourceLabel(p.source) : p.source)}</span>` : "";
    const unverified = (typeof nosCountUnverified === "function" && nosCountUnverified(p)) ? ` <span class="inv-badge unverified" data-testid="count-unverified">Count not verified</span>` : "";
    const handCls = invNum(p.qtyOnHand) < 0 ? "short" : (info.kind === "low" ? "low" : (info.kind === "out" ? "out" : "ok"));
    const loc = p.bin ? `<div class="meta">${esc(p.bin)}</div>` : "";
    return `<tr class="work-row" data-tags="${tags.join("|")}" data-search="${esc(search)}" data-brand="${esc(p.brand || "")}" data-category="${esc(p.category || "")}" data-source="${esc(p.source || "")}" onclick="show('part','${p.id}')">
      <td class="work-rec"><strong class="inv-mono">${esc(p.sku || "—")}</strong>${p.sampleData ? `<div class="meta">Sample $</div>` : ""}</td>
      <td><strong class="prof-name">${esc(partTitle(p))}</strong><div class="meta">${esc(p.description && p.description !== p.productName ? p.description : (p.qtySize || ""))}</div><div class="inv-row-tags">${sourceBit}${unverified}</div></td>
      <td>${esc(p.brand || "—")}</td>
      <td>${esc(p.category || "—")}</td>
      <td class="inv-stock ${handCls}" data-testid="on-hand">${invQtyLabel(p.qtyOnHand)}${invNum(p.qtyOnHand) < 0 ? `<div class="inv-badge short">Short ${invQtyLabel(-invNum(p.qtyOnHand))}</div>` : ""}</td>
      <td class="inv-stock">${info.onOrder ? invQtyLabel(info.onOrder) : "—"}</td>
      <td>${p.reorderPoint === "" || p.reorderPoint == null ? "—" : invQtyLabel(p.reorderPoint)}</td>
      <td>${invNum(p.cost) ? money(p.cost) : "—"}${p.sampleData && invNum(p.cost) ? `<div class="meta">sample</div>` : ""}</td>
      <td>${invNum(p.price) ? money(p.price) : "—"}${!invNum(p.price) ? ` <span class="price-needed">price needed</span>` : (p.sampleData ? `<div class="meta">sample</div>` : "")}</td>
      <td><div class="meta">${badges}</div>${loc}</td>
    </tr>`;
  }).join("");
  const eqParts = quoteEstimateParts();
  const eqBlock = `
    <details class="card inv-ref-card" data-testid="estimate-quote-parts">
      <summary>On estimates &amp; quotes (not approved) <span class="pipe-count">${eqParts.length}</span></summary>
      <p class="muted-copy">A quiet reference. These parts move into Needs ordering only after the quote is approved and becomes a sales order.</p>
      ${eqParts.length ? `<table class="list-table"><thead><tr><th>Part</th><th>Record</th><th>Customer</th><th>Stage</th></tr></thead><tbody>
        ${eqParts.map(({j,p}) => `<tr class="click-row" onclick="openDoc('${j.id}')">
          <td><strong>${esc(p.desc || "Part")}</strong>${isUnlistedPart(p) ? ` <span class="sub-badge not-catalog">Not in catalog</span>` : ""}${p.qty ? `<div class="muted-copy">Qty ${esc(String(p.qty))}</div>` : ""}</td>
          <td>${esc(jobLabel(j))}</td>
          <td>${esc(j.customerName || "—")}</td>
          <td>${esc(docStage(j))}</td>
        </tr>`).join("")}
      </tbody></table>` : `<p class="muted-copy">No parts on open estimates or quotes right now.</p>`}
    </details>`;
  return `
    <div class="work-table-wrap section">
      <table class="data-table work-table" id="invList" data-testid="parts-list">
        <thead>
          <tr>
            <th>Part #</th><th>Description</th><th>Brand</th><th>Category</th>
            <th>On hand</th><th>On order</th><th>Reorder</th>
            <th>Purchase price</th><th>Customer cost</th><th></th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
      <p class="muted-copy" id="invListEmpty" hidden>Nothing matches. Try a different search or filter.</p>
    </div>
    ${eqBlock}`;
}

function renderNeedsOrdering() {
  const groups = needsOrderingGroups();
  if (!groups.length) {
    return `<section class="card inv-flag-card" data-testid="needs-ordering"><h3>Needs ordering</h3><p class="muted-copy">Nothing is flagged on open sales orders, and nothing is at or below its reorder point.</p></section>`;
  }
  return `<div data-testid="needs-ordering">${groups.map(g => `
    <section class="inv-group">
      <h3>${esc(g.supplier)}</h3>
      <p class="meta">${g.rows.length} item${g.rows.length === 1 ? "" : "s"}</p>
      <table class="list-table">
        <thead><tr><th>Part</th><th>Qty</th><th>From</th><th>Status</th><th></th></tr></thead>
        <tbody>
          ${g.rows.map(r => {
            const name = r.part ? partFullName(r.part) : (r.line && r.line.desc) || "Part";
            const sku = (r.part && r.part.sku) || (r.line && (r.line.sku || r.line.partNo)) || "";
            const from = r.kind === "so"
              ? `<button type="button" class="linkish" onclick="openDoc('${r.job.id}')">${esc(jobLabel(r.job))}</button><div class="meta">${esc(r.job.customerName || "")}</div>`
              : `<span class="meta">Below reorder point</span>${r.part ? `<div><button type="button" class="linkish" onclick="show('part','${r.part.id}')">Open part</button></div>` : ""}`;
            const stLabel = r.status === "needs-ordering" ? "Needs ordering" : r.status === "ordered" ? "Ordered" : r.status === "on-order" ? "On order" : r.status === "low" ? "Low / out" : r.status;
            const stCls = r.status === "needs-ordering" || r.status === "low" ? "flag" : "";
            let actions = "";
            if (r.kind === "so") {
              if (r.status === "needs-ordering") actions += `<button type="button" class="ghost-btn" data-testid="mark-ordered" onclick="invMarkLineOrdered('${r.job.id}',${r.index})">Mark ordered</button>`;
              if (r.status === "needs-ordering" || r.status === "ordered") actions += `<button type="button" class="primary-btn" data-testid="mark-received" onclick="invMarkLineReceived('${r.job.id}',${r.index})">Mark received</button>`;
              if (r.unlisted) actions += `<button type="button" class="ghost-btn" onclick="setInvListTab('unlisted')">Add to catalog</button>`;
            } else if (r.part) {
              if (r.status !== "on-order") actions += `<button type="button" class="ghost-btn" onclick="invMarkPartOrdered('${r.part.id}')">Mark ordered</button>`;
              actions += `<button type="button" class="ghost-btn" onclick="show('part','${r.part.id}')">Receive stock</button>`;
            }
            return `<tr>
              <td><strong>${esc(name)}</strong>${r.unlisted ? ` <span class="sub-badge not-catalog">Not in catalog</span>` : ""}${sku ? `<div class="muted-copy inv-mono">${esc(sku)}</div>` : ""}${r.line && r.line.vendorUnknown && r.line.vendorHint ? `<div class="muted-copy" data-testid="vendor-hint-text">Where to look: ${esc(r.line.vendorHint)}</div>` : ""}</td>
              <td class="inv-stock">${invQtyLabel(r.qty)}</td>
              <td>${from}</td>
              <td><span class="sub-badge ${stCls}">${esc(stLabel)}</span></td>
              <td><div class="inv-actions">${actions}</div></td>
            </tr>`;
          }).join("")}
        </tbody>
      </table>
    </section>`).join("")}</div>`;
}

function renderUnlistedTab(unlisted) {
  return `
    <section class="card inv-unlisted-card" data-testid="new-parts-to-add">
      <h3>New parts to add</h3>
      <p class="muted-copy">These lines use a name that is not in the catalog yet — often a generic description like “lower unit” or “connecting rod.” Add the part here, or attach a catalog item and part number later.</p>
      ${unlisted.length ? `<table class="list-table">
        <thead><tr><th>Name on the record</th><th>Used on</th><th></th></tr></thead>
        <tbody>
          ${unlisted.map((g, gi) => `<tr>
            <td><strong>${esc(g.desc)}</strong>${g.sku ? `<div class="muted-copy inv-mono">${esc(g.sku)}</div>` : `<div class="muted-copy">No part number yet</div>`}</td>
            <td>${g.lines.map(l => `<button type="button" class="linkish" onclick="openDoc('${l.j.id}')">${esc(jobLabel(l.j))}</button> · ${esc(l.j.customerName || "")}<br>`).join("")}</td>
            <td class="inv-actions">
              <button type="button" class="primary-btn" onclick="startAddUnlistedToCatalog(${gi})">Add to catalog</button>
              <button type="button" class="ghost-btn" onclick="startAttachUnlisted(${gi})">Attach part number</button>
            </td>
          </tr>`).join("")}
        </tbody>
      </table>` : `<p class="muted-copy inv-empty">Nothing pending. New generic or unknown parts will show up here.</p>`}
      <div id="unlisted-action"></div>
    </section>`;
}

/* ---------- part detail + new part ---------- */
function invBadges(p) {
  const info = invStatusInfo(p);
  return info.labels.map(l => `<span class="inv-badge ${l.cls || ""}">${esc(l.text)}</span>`).join(" ") +
    (p.sampleData ? ` <span class="inv-badge sample">Sample $ / qty</span>` : "");
}
function invUrl(label, url) {
  if (!url) return `<div><dt>${esc(label)}</dt><dd class="meta">None yet</dd></div>`;
  return `<div><dt>${esc(label)}</dt><dd class="inv-urls"><a href="${esc(url)}" target="_blank" rel="noopener">${esc(url)}</a></dd></div>`;
}

renderPart = function(id) {
  const p = parts.find(x => x.id === id);
  if (!p) return show("parts");
  ensureInvPart(p);
  const info = invStatusInfo(p);
  const recs = recordsForPart(p);
  const brandOptions = [...new Set([...BRANDS, p.brand].filter(Boolean))].map(b => `<option value="${esc(b)}">`).join("");
  const catOptions = [...new Set([...CATEGORIES, p.category].filter(Boolean))].map(c => `<option value="${esc(c)}">`).join("");
  const supplierOptions = [...new Set(INV_SUPPLIERS.concat(p.supplier || []))].map(s => `<option value="${esc(s)}"${partSupplier(p) === s ? " selected" : ""}>${esc(s)}</option>`).join("");
  const log = (p.stockLog || []).slice().sort((a, b) => String(b.at).localeCompare(String(a.at)));
  const typeLabel = t => ({ received: "Received", used: "Used on job", deducted: "Deducted for sales order", returned: "Returned to shelf", adjusted: "Adjusted", opening: "Opening count" }[t] || t);
  const jobRows = recs.slice().sort((a, b) => String(b.received || b.created || "").localeCompare(String(a.received || a.created || ""))).map(j => {
    const line = (j.parts || []).find(l => lineMatchesPart(l, p));
    const st = docStage(j);
    const flag = partOrderStatus(line || {});
    const taken = line && line.stockDeducted;
    return `<tr class="click-row" onclick="openDoc('${j.id}')">
      <td>${esc(jobLabel(j))}</td>
      <td>${esc(j.customerName || "—")}</td>
      <td>${esc(st)}</td>
      <td>${line ? invQtyLabel(line.qty) : "—"}</td>
      <td>${taken ? "Taken for sales order" : (flag && flag !== "none" ? flag.replace(/-/g, " ") : "Listed")}</td>
      <td></td>
    </tr>`;
  }).join("");

  const altText = (p.alts || []).join(", ");
  const superText = (p.supersedes || []).join(", ");
  const margin = invNum(p.price) && invNum(p.cost) ? money(p.price - p.cost) + " (" + Math.round((1 - p.cost / p.price) * 100) + "%)" : "—";

  return `
  <div class="work-page prof-page inv-page" data-testid="part-detail">
    <div class="job-head">
      <div>
        <p class="crumb"><a href="#" onclick="show('parts');return false">Back to Parts</a></p>
        <h2>${esc(partFullName(p))} ${invBadges(p)}</h2>
        <div class="meta">${p.sku ? `<span class="inv-mono">${esc(p.sku)}</span>` : "No part number yet"}${p.bin ? " · Bin " + esc(p.bin) : ""}${p.supplier ? " · " + esc(p.supplier) : ""}</div>
      </div>
      <div class="prof-tools">
        <button class="btn secondary" type="button" onclick="show('parts')">Back to Parts</button>
      </div>
    </div>
    ${p.sampleData ? sampleBanner() : ""}
    <div class="inv-top">
      <section class="section">
        <h2>Part details</h2>
        <dl class="inv-facts">
          <div><dt>Brand</dt><dd>${esc(p.brand || "—")}</dd></div>
          <div><dt>Category</dt><dd>${esc(p.category || "—")}</dd></div>
          <div><dt>Size</dt><dd>${esc(p.qtySize || "—")}</dd></div>
          <div><dt>UPC</dt><dd class="inv-mono">${esc(p.upc || "—")}</dd></div>
          <div><dt>Vendor</dt><dd>${p.vendorId ? `<a href="#" onclick="show('vendor','${p.vendorId}');return false">${esc(vendorName(p.vendorId) || partSupplier(p))}</a>` : esc(partSupplier(p) || "—")}</dd></div>
          <div><dt>Source</dt><dd>${esc(sourceLabel(p.source || "new"))}</dd></div>
          <div><dt>Supplier #</dt><dd class="inv-mono">${esc(p.supplierSku || p.sku || "—")}</dd></div>
          <div><dt>Purchase price</dt><dd>${invNum(p.cost) ? money(p.cost) : "—"}${p.sampleData && invNum(p.cost) ? " <span class='meta'>sample</span>" : ""}</dd></div>
          <div><dt>Customer cost</dt><dd>${invNum(p.price) ? money(p.price) : "—"}${!invNum(p.price) ? " <span class='price-needed'>price needed</span>" : (p.sampleData ? " <span class='meta'>sample</span>" : "")}</dd></div>
          <div><dt>Margin</dt><dd>${margin}</dd></div>
          <div><dt>Location</dt><dd>${p.bin ? esc(p.bin) : `<span class="meta">Not set</span>`}</dd></div>
          ${invUrl("Parts site", p.partsUrl)}
          ${invUrl("Manual / diagram", p.manualUrl)}
        </dl>
        <p class="muted-copy" style="margin-top:0.65rem">${esc(p.description || "")}</p>
        <div class="prof-sub">Supersession and alternate numbers</div>
        <p>${superText ? `Replaces <span class="inv-mono">${esc(superText)}</span>. ` : ""}${p.supersededBy ? `Use <span class="inv-mono">${esc(p.supersededBy)}</span> instead. ` : ""}${altText ? `Also known as <span class="inv-mono">${esc(altText)}</span>.` : (!(superText || p.supersededBy || altText) ? `<span class="meta">None on file yet.</span>` : "")}</p>
      </section>
      <section class="section inv-stock-card" data-testid="stock-box">
        <h2>Stock</h2>
        <dl class="inv-stock-dl">
          <div><dt>On hand</dt><dd class="${invNum(p.qtyOnHand) < 0 ? "inv-stock short" : ""}" data-testid="on-hand">${invQtyLabel(p.qtyOnHand)}${invNum(p.qtyOnHand) < 0 ? ` <span class="inv-badge short">Short ${invQtyLabel(-invNum(p.qtyOnHand))}</span>` : ""}</dd></div>
          <div><dt>On order</dt><dd>${info.onOrder ? invQtyLabel(info.onOrder) : "—"}</dd></div>
          <div><dt>Reorder point</dt><dd>${p.reorderPoint === "" || p.reorderPoint == null ? "Not set" : invQtyLabel(p.reorderPoint)}</dd></div>
        </dl>
        <p class="muted-copy">A sales order takes catalog parts off the shelf right away. On hand can go below zero. That short amount shows in Needs ordering until a vendor order is received. Anyone can adjust a count if they type a reason.</p>
        <form class="inv-mini" onsubmit="invReceivePart(event,'${p.id}')" data-testid="receive-form">
          <label>Receive qty <input name="qty" type="number" min="1" step="1" value="1" required></label>
          <label>Note <input name="note" placeholder="Packing slip, PO…"></label>
          <button class="btn" type="submit">Receive</button>
        </form>
        <form class="inv-mini" onsubmit="invAdjustPart(event,'${p.id}')" data-testid="adjust-form" style="grid-template-columns:1fr 1.4fr auto">
          <label>Adjust (+/−) <input name="qty" type="number" step="1" placeholder="-1" required></label>
          <label>Reason (required) <input name="reason" placeholder="Count, damage, return…" required></label>
          <button class="btn secondary" type="submit">Adjust</button>
        </form>
        <p class="muted-copy">Adjustments need a reason. Nothing is deleted from the stock history.</p>
      </section>
    </div>
    <div class="inv-grid">
      <section class="section" data-testid="part-jobs">
        <h2>Jobs that use this part</h2>
        ${jobRows ? `<table class="list-table"><thead><tr><th>Record</th><th>Customer</th><th>Stage</th><th>Qty</th><th>Status</th><th></th></tr></thead><tbody>${jobRows}</tbody></table>` : `<p class="muted-copy">Not on any open or filed record yet.</p>`}
      </section>
      <section class="section" data-testid="stock-log">
        <h2>Stock history</h2>
        <p class="muted-copy">Taken for a sales order, received from a vendor, used, or adjusted. This log is never deleted.</p>
        <div class="inv-log">
          ${log.length ? `<table class="list-table"><thead><tr><th>When</th><th>What</th><th>Qty</th><th>On hand after</th></tr></thead><tbody>
            ${log.map(e => `<tr class="inv-log-row">
              <td>${esc(fmtDate(e.at))}<span class="meta">${esc(e.by || "Shop")}</span></td>
              <td><strong>${esc(typeLabel(e.type))}</strong><span class="meta">${esc(e.reason || "")}${e.jobNumber ? " · " + esc(e.jobNumber) : ""}${e.note ? " · " + esc(e.note) : ""}</span></td>
              <td class="inv-stock ${invNum(e.qty) < 0 ? "short" : "ok"}">${invNum(e.qty) > 0 ? "+" : ""}${invQtyLabel(e.qty)}</td>
              <td class="inv-stock">${invQtyLabel(e.onHandAfter)}</td>
            </tr>`).join("")}
          </tbody></table>` : `<p class="muted-copy">No stock movements yet.</p>`}
        </div>
      </section>
    </div>
    <section class="section">
      <h2>Edit this part</h2>
      <form onsubmit="savePart(event, '${p.id}')">
        <div class="form-grid">
          <div><label>Brand</label><input name="brand" list="brandList" value="${esc(p.brand||"")}"><datalist id="brandList">${brandOptions}</datalist></div>
          <div><label>Category</label><input name="category" list="catList" value="${esc(p.category||"")}"><datalist id="catList">${catOptions}</datalist></div>
          <div><label>Product name</label><input name="productName" value="${esc(p.productName||"")}"></div>
          <div><label>Quantity / size</label><input name="qtySize" value="${esc(p.qtySize||"")}"></div>
          <div><label>Part # / SKU</label><input name="sku" value="${esc(p.sku||"")}" class="inv-mono"></div>
          <div><label>UPC</label><input name="upc" value="${esc(p.upc||"")}"></div>
          <div><label>Description</label><input name="description" value="${esc(p.description||"")}"></div>
          <div><label>Location</label><input name="bin" value="${esc(p.bin||"")}" placeholder="Optional — if you know where it lives"></div>
          <div><label>Vendor</label><select name="vendorId"><option value="">No vendor</option>${(typeof activeVendors==="function"?activeVendors():[]).map(v=>`<option value="${v.id}"${p.vendorId===v.id?" selected":""}>${esc(v.name)}</option>`).join("")}</select></div>
          <div><label>Source</label><select name="source">${(typeof PART_SOURCES!=="undefined"?PART_SOURCES:[["new","New (from a vendor)"]]).map(([val,lab])=>`<option value="${esc(val)}"${(p.source||"new")===val?" selected":""}>${esc(lab)}</option>`).join("")}</select></div>
          <div><label>Supplier part #</label><input name="supplierSku" value="${esc(p.supplierSku||"")}"></div>
          <div><label>Purchase price ${p.sampleData ? "(sample)" : ""}</label><input name="cost" type="number" step="0.01" value="${invNum(p.cost)}"></div>
          <div><label>Customer cost ${p.sampleData ? "(sample)" : ""}</label><input name="price" type="number" step="0.01" value="${invNum(p.price)}">${!invNum(p.price) ? '<span class="price-needed" style="margin-top:0.3rem;margin-left:0">price needed</span>' : ""}</div>
          <div><label>Qty on hand</label><input name="qtyOnHand" type="number" step="1" value="${invNum(p.qtyOnHand)}"><span class="meta">Prefer Receive or Adjust so the history stays complete.</span></div>
          <div><label>Reorder point</label><input name="reorderPoint" type="number" min="0" step="1" value="${p.reorderPoint === "" || p.reorderPoint == null ? "" : p.reorderPoint}" placeholder="Leave blank if not tracked"></div>
          <div><label>Alternate part numbers</label><input name="alts" value="${esc(altText)}" placeholder="Comma-separated"></div>
          <div><label>This replaces (old numbers)</label><input name="supersedes" value="${esc(superText)}" placeholder="Comma-separated"></div>
          <div><label>Superseded by</label><input name="supersededBy" value="${esc(p.supersededBy||"")}" placeholder="Newer part #"></div>
          <div><label>Parts site URL</label><input name="partsUrl" value="${esc(p.partsUrl||"")}" placeholder="Paste when you have it"></div>
          <div><label>Manual / diagram URL</label><input name="manualUrl" value="${esc(p.manualUrl||"")}" placeholder="Paste when you have it"></div>
        </div>
        <div class="prof-btns">
          <button class="btn" type="submit">Save part</button>
          <button class="btn secondary" type="button" onclick="show('parts')">Cancel</button>
        </div>
      </form>
    </section>
  </div>`;
};

function invPrefill() {
  try { return JSON.parse(sessionStorage.getItem("aom_newpart_prefill") || "null"); } catch (err) { return null; }
}

renderNewPart = function() {
  const pre = invPrefill() || {};
  const brandOptions = BRANDS.map(b => `<option value="${esc(b)}">`).join("");
  const catOptions = CATEGORIES.map(c => `<option value="${esc(c)}">`).join("");
  const supplierOptions = INV_SUPPLIERS.map(s => `<option value="${esc(s)}">${esc(s)}</option>`).join("");
  return `
  <div class="work-page prof-page inv-page">
    <div class="page-head">
      <div>
        <p class="crumb"><a href="#" onclick="show('parts');return false">Back to Parts</a></p>
        <h2>New part</h2>
        <p class="hub-lead">Add a catalog item. Leave purchase price, customer cost, and quantity at zero if you do not have the real numbers yet.</p>
      </div>
    </div>
    <section class="section">
      <form onsubmit="createPart(event)">
        <div class="form-grid">
          <div><label>Brand</label><input name="brand" list="brandListNew" placeholder="Type to filter"><datalist id="brandListNew">${brandOptions}</datalist></div>
          <div><label>Category</label><input name="category" list="catListNew" placeholder="Type to filter"><datalist id="catListNew">${catOptions}</datalist></div>
          <div><label>Product name</label><input name="productName" value="${esc(pre.productName || "")}" placeholder="Water pump kit" required></div>
          <div><label>Quantity / size</label><input name="qtySize" placeholder="1"></div>
          <div><label>Part # / SKU</label><input name="sku" value="${esc(pre.sku || "")}" placeholder="18-3071"></div>
          <div><label>UPC</label><input name="upc" placeholder="barcode"></div>
          <div><label>Description</label><input name="description" value="${esc(pre.description || "")}" placeholder="What this part is"></div>
          <div><label>Location</label><input name="bin" placeholder="Optional — if you know where it lives"></div>
          <div><label>Vendor</label><select name="vendorId"><option value="">Choose a vendor</option>${(typeof activeVendors==="function"?activeVendors():[]).map(v=>`<option value="${v.id}">${esc(v.name)}</option>`).join("")}</select></div>
          <div><label>Source</label><select name="source">${(typeof PART_SOURCES!=="undefined"?PART_SOURCES:[["new","New (from a vendor)"]]).map(([val,lab])=>`<option value="${esc(val)}"${val==="new"?" selected":""}>${esc(lab)}</option>`).join("")}</select></div>
          <div><label>Supplier part #</label><input name="supplierSku"></div>
          <div><label>Purchase price</label><input name="cost" type="number" step="0.01" value="0"></div>
          <div><label>Customer cost</label><input name="price" type="number" step="0.01" value="0"></div>
          <div><label>Qty on hand</label><input name="qtyOnHand" type="number" value="0"></div>
          <div><label>Reorder point</label><input name="reorderPoint" type="number" placeholder="Leave blank if not tracked"></div>
          <div><label>Alternate part numbers</label><input name="alts" placeholder="Comma-separated"></div>
          <div><label>Parts site URL</label><input name="partsUrl" placeholder="Paste when you have it"></div>
          <div><label>Manual / diagram URL</label><input name="manualUrl" placeholder="Paste when you have it"></div>
        </div>
        <div class="prof-btns">
          <button class="btn" type="submit">Add part</button>
          <button class="btn secondary" type="button" onclick="show('parts')">Cancel</button>
        </div>
      </form>
    </section>
  </div>`;
};

function invListFromCsv(s) {
  return String(s || "").split(",").map(x => x.trim()).filter(Boolean);
}
function invReadPartForm(f, target) {
  const rp = f.get("reorderPoint");
  const qty = parseInt(f.get("qtyOnHand"), 10);
  Object.assign(target, {
    brand: String(f.get("brand") || "").trim(),
    category: String(f.get("category") || "").trim(),
    productName: String(f.get("productName") || "").trim(),
    qtySize: String(f.get("qtySize") || "").trim(),
    sku: String(f.get("sku") || "").trim(),
    upc: String(f.get("upc") || "").trim(),
    description: String(f.get("description") || "").trim(),
    bin: String(f.get("bin") || "").trim(),
    vendorId: String(f.get("vendorId") || "").trim(),
    source: String(f.get("source") || "").trim(),
    supplier: (typeof vendorName === "function" && f.get("vendorId") ? vendorName(f.get("vendorId")) : String(f.get("supplier") || "")).trim(),
    supplierSku: String(f.get("supplierSku") || "").trim(),
    cost: parseFloat(f.get("cost")) || 0,
    price: parseFloat(f.get("price")) || 0,
    qtyOnHand: isNaN(qty) ? 0 : qty,
    reorderPoint: rp === "" || rp == null ? "" : (parseFloat(rp)),
    alts: invListFromCsv(f.get("alts")),
    supersedes: invListFromCsv(f.get("supersedes")),
    supersededBy: String(f.get("supersededBy") || "").trim(),
    partsUrl: String(f.get("partsUrl") || "").trim(),
    manualUrl: String(f.get("manualUrl") || "").trim()
  });
  ensureInvPart(target);
  return target;
}

createPart = function(e) {
  e.preventDefault();
  const item = invReadPartForm(new FormData(e.target), { id: uid(), inventoryStatus: "untracked", stockLog: [], sampleData: false, onOrderQty: 0 });
  if (invNum(item.qtyOnHand) > 0) {
    item.stockLog = [];
    pushStockLog(item, "received", item.qtyOnHand, "Opening count", { note: "Entered when the part was added.", onHandAfter: item.qtyOnHand });
  }
  parts.push(item);
  const pre = invPrefill();
  if (pre && pre.linkKey) {
    linkLinesToCatalog(pre.linkKey, item);
    sessionStorage.removeItem("aom_newpart_prefill");
  }
  save();
  show("part", item.id);
};

savePart = function(e, id) {
  e.preventDefault();
  const p = parts.find(x => x.id === id);
  if (!p) return;
  const before = invNum(p.qtyOnHand);
  invReadPartForm(new FormData(e.target), p);
  const after = invNum(p.qtyOnHand);
  if (after !== before) {
    pushStockLog(p, "adjusted", after - before, "Quantity edited on the part page", { note: "Prefer Receive or Adjust next time so the reason is clearer.", onHandAfter: after });
  }
  syncLinesForCatalogPart(p);
  save();
  show("part", id);
};

deletePart = function(id) {
  const p = parts.find(x => x.id === id);
  if (!p) return;
  const used = recordsForPart(p).length || (p.stockLog || []).length;
  if (used) {
    alert("This part is on a job or has stock history, so it will not be deleted. You can leave it in the catalog and stop using it.");
    return;
  }
  if (confirm("Delete this part from the catalog?")) {
    parts = parts.filter(x => x.id !== id);
    save();
    show("parts");
  }
};

mergeCatalog = function() {
  migrateInventory(false);
  if (typeof dedupeParts === "function") dedupeParts();
  parts.forEach(ensureInvPart);
  save();
};

/* ---------- boot + reset ---------- */
try { migrateInventory(false); } catch (err) { console.error("Inventory migration failed", err); }

const _resetSeedInv = resetSeed;
resetSeed = function(force) {
  const before = jobs;
  const r = _resetSeedInv(force);
  if (jobs !== before) {
    try { localStorage.removeItem("aom_parts_v"); } catch (e) { /* ignore */ }
    invListTab = "catalog"; invListFilter = "All"; invListSearch = ""; invListBrand = ""; invListCategory = ""; invListSource = "";
    migrateInventory(true);
    if (typeof save === "function") save();
    show("home");
  }
  return r;
};

const _showInv = show;
show = function(view, id) {
  _showInv(view, id);
  if (view === "parts" && invListTab === "catalog") setTimeout(filterInvList, 0);
};

filterParts = function(q) {
  invListSearch = q || "";
  filterInvList();
};


/* =====================================================================
   Round 2 — Vendors, part source (used / NOS / new), and suggested markup
   ===================================================================== */

const PART_SOURCES = [
  ["", "Choose source"],
  ["used", "Used / salvaged"],
  ["nos", "New old stock"],
  ["new", "New (vendor)"]
];
const DEFAULT_MARKUP_PCT = 25;

let vendors = [];
try { vendors = JSON.parse(localStorage.getItem("aom_vendors") || "[]"); if (!Array.isArray(vendors)) vendors = []; } catch (e) { vendors = []; }

function saveVendors() {
  try { localStorage.setItem("aom_vendors", JSON.stringify(vendors)); } catch (e) { /* ignore */ }
}
function loadPartsSettings() {
  try {
    const s = JSON.parse(localStorage.getItem("aom_parts_settings") || "null");
    if (s && typeof s === "object") return s;
  } catch (e) { /* ignore */ }
  return { defaultMarkupPct: DEFAULT_MARKUP_PCT, placeholder: false, categoryMarkup: {} };
}
function savePartsSettings(s) {
  try { localStorage.setItem("aom_parts_settings", JSON.stringify(s)); } catch (e) { /* ignore */ }
}
function shopMarkupPct() {
  const n = parseFloat(loadPartsSettings().defaultMarkupPct);
  return isNaN(n) ? DEFAULT_MARKUP_PCT : n;
}
function vendorById(id) { return (vendors || []).find(v => v.id === id) || null; }
function vendorName(id) { const v = vendorById(id); return v ? v.name : ""; }
function activeVendors() { return (vendors || []).filter(v => v.active !== false); }
function defaultVendorIdForBrand(brand) {
  const b = String(brand || "").toLowerCase();
  if (["yamaha", "honda", "ngk", "liquimoly"].includes(b)) return "v-mesco";
  if (["mercury", "mercruiser", "quicksilver", "suzuki"].includes(b)) return "v-donovan";
  if (b === "sierra") return "v-boatsnet";
  if (["sta-bil", "sea foam", "generic"].includes(b)) return "v-amazon";
  return "";
}
function lineVendorId(line, cat) {
  if (line && line.vendorId) return line.vendorId;
  if (cat && cat.vendorId) return cat.vendorId;
  return "";
}
function vendorLabelFor(line, cat) {
  const id = lineVendorId(line, cat);
  if (id) return vendorName(id) || "Vendor";
  return "No vendor yet";
}

function partSource(line) {
  return String((line && line.source) || "");
}
function isUsedSource(line) { return partSource(line) === "used"; }
function isNewFromVendor(line) { return partSource(line) === "new"; }
function linePartNumber(line) {
  return String((line && (line.sku || line.partNo)) || "").trim();
}
function newVendorLineReady(line) {
  if (!isNewFromVendor(line)) return { ok: true, missing: [] };
  const missing = [];
  if (!line.vendorId) missing.push("a vendor");
  if (!linePartNumber(line)) missing.push("a part number");
  return { ok: !missing.length, missing };
}
function newVendorGaps(j) {
  const bad = [];
  (j && j.parts || []).forEach((line, i) => {
    const chk = newVendorLineReady(line);
    if (!chk.ok) bad.push({ i, line, missing: chk.missing });
  });
  return bad;
}
function sourceLabel(src) {
  return { used: "Used / salvaged", nos: "New old stock", new: "New (vendor)" }[src] || "No source yet";
}

function markupPctFor(ctx) {
  const settings = loadPartsSettings();
  const vendorId = ctx && (ctx.vendorId || (ctx.part && ctx.part.vendorId));
  const v = vendorId ? vendorById(vendorId) : null;
  if (v && v.markupPct !== "" && v.markupPct != null && !isNaN(parseFloat(v.markupPct))) return parseFloat(v.markupPct);
  const cat = ctx && (ctx.category || (ctx.part && ctx.part.category) || "");
  const map = settings.categoryMarkup || {};
  if (cat && map[cat] != null && map[cat] !== "" && !isNaN(parseFloat(map[cat]))) return parseFloat(map[cat]);
  return shopMarkupPct();
}
function suggestedSellPrice(cost, ctx) {
  const c = invNum(cost);
  if (c <= 0) return 0;
  return Math.round(c * (1 + markupPctFor(ctx) / 100) * 100) / 100;
}
function marginInfo(cost, price, source) {
  const c = invNum(cost), p = invNum(price);
  if (c <= 0 && p <= 0) return { has: false, warn: false, text: "" };
  if (c <= 0) return { has: source !== "used", warn: false, text: "No purchase price entered", amount: p, pct: null };
  const amount = Math.round((p - c) * 100) / 100;
  const pct = p > 0 ? Math.round((amount / p) * 1000) / 10 : 0;
  const warn = p <= c;
  const text = warn
    ? (p < c ? "Customer cost is below the purchase price" : "Customer cost equals the purchase price, no margin")
    : "Margin " + money(amount) + " (" + pct + "%)";
  return { has: true, warn, text, amount, pct };
}

function seedVendorList(force) {
  const master = [
    { id: "v-mesco", name: "Mesco", accountNumber: "", website: "", phone: "", email: "", rep: "", notes: "", active: true, markupPct: "" },
    { id: "v-donovan", name: "Donovan Marine", accountNumber: "", website: "", phone: "", email: "", rep: "", notes: "", active: true, markupPct: "" },
    { id: "v-boatsnet", name: "boats.net", accountNumber: "", website: "", phone: "", email: "", rep: "", notes: "", active: true, markupPct: "" },
    { id: "v-amazon", name: "Amazon", accountNumber: "", website: "", phone: "", email: "", rep: "", notes: "", active: true, markupPct: "" },
    { id: "v-aom-yard", name: "AOM Yard", accountNumber: "", website: "", phone: "", email: "", rep: "", notes: "Used and salvaged parts pulled from donor motors on the property. No part number required.", active: true, markupPct: "", yard: true }
  ];
  if (force) vendors = [];
  master.forEach(m => {
    if (!vendors.find(v => v.id === m.id || v.name.toLowerCase() === m.name.toLowerCase())) {
      vendors.push(Object.assign({}, m));
    }
  });
  saveVendors();
}

function assignCatalogVendors(overwrite) {
  parts.forEach(p => {
    ensureInvPart(p);
    if (overwrite || !p.vendorId) {
      const id = defaultVendorIdForBrand(p.brand);
      if (id) {
        p.vendorId = id;
        const v = vendorById(id);
        if (v) p.supplier = v.name;
      }
    } else if (p.vendorId) {
      const v = vendorById(p.vendorId);
      if (v) p.supplier = v.name;
    }
    if (!p.source) p.source = p.id === "p40" ? "nos" : "new";
  });
}

function seedMixedPartsJob(force) {
  const existing = jobs.find(j => j.id === "j-mixed");
  if (!force && existing) return;
  if (existing && typeof restoreJobStock === "function") restoreJobStock(existing, "Sample job reseeded");
  jobs = jobs.filter(j => j.id !== "j-mixed");
  const cust = customers.find(c => c.id === "c-brooks") || customers[0];
  if (!cust) return;
  const kit = parts.find(p => p.id === "p21");
  const kitCost = kit ? invNum(kit.cost) || 42 : 42;
  const kitPrice = suggestedSellPrice(kitCost, { vendorId: "v-mesco", category: "Impeller" });
  const nosCost = 18;
  const nosPrice = suggestedSellPrice(nosCost, { category: "Impeller" });
  const j = {
    id: "j-mixed", punchId: "donutotter1128", jobNumber: "J-10010",
    customerId: cust.id, customerName: cust.name, customerNumber: cust.customerNumber,
    boat: "Boston Whaler 170", motor: "Yamaha F70", year: "", sn: "", family: "",
    boatId: "b-whaler", motorIds: [],
    received: "2026-11-28", stage: "Sales Order", workGroups: ["Repair"],
    labor: [{ hours: 2, desc: "Swap starter cable", rate: 125, source: "desk" }],
    services: [],
    parts: [
      { qty: 1, desc: "Starter pull cable", price: 12.50, cost: 0, sku: "", catalogId: "", source: "used", vendorId: "v-aom-yard", donorNote: "Pulled from a 1958 Evinrude on the yard", orderStatus: "none", generic: true },
      { qty: 1, desc: "Sierra impeller (new old stock)", price: nosPrice, cost: nosCost, sku: "18-3070", catalogId: "p40", source: "nos", vendorId: "", priceSuggested: true, orderStatus: "none" },
      { qty: 1, desc: "Yamaha water pump repair kit", price: kitPrice, cost: kitCost, sku: "6G5-W0078-02", catalogId: "p21", source: "new", vendorId: "v-mesco", priceSuggested: true, orderStatus: "needs-ordering" }
    ],
    assignedTo: "Jeremy",
    assignedTechId: "t-jeremy",
    assignedTechIds: ["t-jeremy", "t-bill"],
    schedule: { start: "2026-12-02T09:00", end: "2026-12-02T12:00", window: "timed", allDay: false, note: "Salvage plus a new kit from Mesco", tentative: false },
    approvals: [{ who: cust.name, when: "2026-11-28T15:00:00Z", how: "Phone", note: "Approved the salvage cable, NOS impeller, and a new pump kit." }],
    payments: [{ id: "pay-mixed-dep", date: "2026-11-28", amount: 52.50, method: "Card", note: "Deposit toward the new pump kit.", kind: "deposit" }],
    timesheets: [], mergedFrom: [], jobComplete: false, created: "2026-11-28T14:00:00Z",
    history: [
      { at: "2026-11-28T14:00:00Z", event: "Estimate created", detail: "Starter cable from a yard motor, plus a new water pump kit.", by: "Shop" },
      { at: "2026-11-28T14:30:00Z", event: "Promoted to Quote", detail: "", by: "Shop" },
      { at: "2026-11-28T15:00:00Z", event: "Customer approval", detail: cust.name + ", by phone.", by: "Shop" },
      { at: "2026-11-28T15:10:00Z", event: "Deposit collected", detail: "$52.50 card.", by: "Shop" },
      { at: "2026-11-28T15:15:00Z", event: "Promoted to Sales Order", detail: "Assigned to Jeremy and Bill. The new kit from Mesco still needs to be ordered.", by: "Shop" }
    ]
  };
  if (typeof ensureDocShape === "function") ensureDocShape(j);
  jobs.push(j);
}

function migrateVendorsAndMarkup(apply) {
  seedVendorList(false);
  if (!apply) {
    assignCatalogVendors(false);
    return;
  }
  assignCatalogVendors(true);
  (jobs || []).forEach(j => {
    (j.parts || []).forEach(line => {
      if (!line.vendorId) {
        const cat = typeof findCatalogMatch === "function" ? findCatalogMatch(line) : null;
        if (cat && cat.vendorId) line.vendorId = cat.vendorId;
      }
      if (line.cost == null) {
        const cat = typeof findCatalogMatch === "function" ? findCatalogMatch(line) : null;
        if (cat && invNum(cat.cost)) line.cost = cat.cost;
      }
    });
  });
  seedMixedPartsJob(true);
}

/* ---------- wrap existing helpers ---------- */
const _ensureInvPartR2 = ensureInvPart;
ensureInvPart = function(p) {
  _ensureInvPartR2(p);
  if (!p) return p;
  if (p.vendorId == null) p.vendorId = "";
  if (p.source == null) p.source = "";
  return p;
};

const _partSupplierR2 = partSupplier;
partSupplier = function(p) {
  if (p && p.vendorId && vendorName(p.vendorId)) return vendorName(p.vendorId);
  return _partSupplierR2(p);
};

const _isUnlistedPartR2 = isUnlistedPart;
isUnlistedPart = function(line) {
  if (isUsedSource(line)) return false;
  return _isUnlistedPartR2(line);
};

const _canBecomeSOR2 = canBecomeSalesOrder;
canBecomeSalesOrder = function(j) {
  const check = _canBecomeSOR2(j);
  const gaps = newVendorGaps(j);
  if (!gaps.length) return check;
  const bits = gaps.map(g => (g.line.desc || "Part") + " needs " + g.missing.join(" and "));
  const extra = "A new part from a vendor needs a vendor and a part number before this can become a sales order. " + bits.join("; ") + ".";
  if (!check.ok) return { ok: false, message: check.message + " " + extra };
  return { ok: false, message: extra };
};

function blockOrderIfNeeded(line) {
  const chk = newVendorLineReady(line);
  if (chk.ok) return false;
  const msg = "A new part from a vendor needs " + chk.missing.join(" and ") + " before it can be marked ordered.";
  if (typeof flash === "function") flash(msg, "warn");
  else if (typeof toast === "function") toast(msg);
  else alert(msg);
  return true;
}

const _invMarkLineOrderedR2 = invMarkLineOrdered;
invMarkLineOrdered = function(jobId, index) {
  const j = jobs.find(x => x.id === jobId);
  const line = j && j.parts && j.parts[index];
  if (line && blockOrderIfNeeded(line)) return;
  return _invMarkLineOrderedR2(jobId, index);
};

const _setPartOrderStatusR2 = setPartOrderStatus;
setPartOrderStatus = function(id, index, status) {
  const j = jobs.find(x => x.id === id);
  const line = j && j.parts && j.parts[index];
  if (line && status === "ordered" && blockOrderIfNeeded(line)) { show("job", id); return; }
  return _setPartOrderStatusR2(id, index, status);
};

const _needsOrderingRowsR2 = needsOrderingRows;
needsOrderingRows = function() {
  const rows = _needsOrderingRowsR2();
  rows.forEach(r => {
    const cat = r.part;
    const line = r.line;
    const vid = lineVendorId(line, cat);
    r.vendorId = vid;
    r.supplier = vendorLabelFor(line, cat);
  });
  return rows;
};
const _needsOrderingGroupsR2 = needsOrderingGroups;
needsOrderingGroups = function() {
  const map = new Map();
  needsOrderingRows().forEach(r => {
    const key = r.supplier || "No vendor yet";
    if (!map.has(key)) map.set(key, { supplier: key, vendorId: r.vendorId || "", rows: [] });
    map.get(key).rows.push(r);
    if (!map.get(key).vendorId && r.vendorId) map.get(key).vendorId = r.vendorId;
  });
  const order = activeVendors().map(v => v.name).concat(["No vendor yet"]);
  return [...map.values()].sort((a, b) => {
    const ia = order.indexOf(a.supplier); const ib = order.indexOf(b.supplier);
    return ((ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib)) || a.supplier.localeCompare(b.supplier);
  });
};

/* ---------- part line extras on a job ---------- */
function vendorSelectHtml(selected, name) {
  const opts = [`<option value="">No vendor</option>`]
    .concat(activeVendors().map(v => `<option value="${esc(v.id)}"${selected === v.id ? " selected" : ""}>${esc(v.name)}</option>`));
  const cur = vendorById(selected);
  if (cur && cur.active === false) opts.push(`<option value="${esc(cur.id)}" selected>${esc(cur.name)} (inactive)</option>`);
  return `<select name="${name || "vendorId"}">${opts.join("")}</select>`;
}
function sourceSelectHtml(selected) {
  return `<select name="source">${PART_SOURCES.map(([v, lab]) => `<option value="${esc(v)}"${selected === v ? " selected" : ""}>${esc(lab)}</option>`).join("")}</select>`;
}

function updatePartMeta(jid, i, field, val) {
  const j = jobs.find(x => x.id === jid);
  const line = j && j.parts && j.parts[i];
  if (!line) return;
  if (field === "sku") { line.sku = val; line.partNo = val; }
  else if (field === "cost") {
    line.cost = val;
    const cost = invNum(val);
    const prevSug = suggestedSellPrice(invNum(line._lastCost), line);
    const shouldSuggest = cost > 0 && (!invNum(line.price) || line.priceSuggested || (line._lastCost != null && invNum(line.price) === prevSug));
    if (shouldSuggest) {
      line.price = suggestedSellPrice(cost, line);
      line.priceSuggested = true;
    }
    line._lastCost = cost;
  } else if (field === "source") {
    line.source = val;
    if (val === "used") {
      line.vendorId = (typeof yardVendorId === "function" ? yardVendorId() : "v-aom-yard");
    }
    if (val === "new" && (!line.vendorId || (typeof isYardVendor === "function" && isYardVendor(line.vendorId)))) { /* prompt in UI */ }
  } else {
    line[field] = val;
  }
  save();
  show("job", jid);
}

const _updateLineR2 = updateLine;
updateLine = function(jid, type, i, field, val) {
  if (type === "parts" && field === "price") {
    const j = jobs.find(x => x.id === jid);
    const line = j && j.parts && j.parts[i];
    if (line) { line.priceSuggested = false; line.priceTyped = true; }
  }
  return _updateLineR2(jid, type, i, field, val);
};

function partExtraEditor(jid, i, l) {
  const cat = typeof findCatalogMatch === "function" ? findCatalogMatch(l) : null;
  const src = partSource(l);
  const cost = l.cost != null && l.cost !== "" ? invNum(l.cost) : "";
  const sug = invNum(l.cost) > 0 ? suggestedSellPrice(l.cost, l) : 0;
  const pct = markupPctFor(l);
  const margin = marginInfo(l.cost, l.price, partSource(l));
  const chk = newVendorLineReady(l);
  const donor = src === "used"
    ? `<label class="part-donor">Donor motor / note <input value="${esc(l.donorNote || "")}" placeholder="Optional — e.g. 1958 Evinrude on the yard" onchange="updatePartMeta('${jid}',${i},'donorNote',this.value)"></label>`
    : "";
  const hints = [];
  if (sug && l.priceSuggested) hints.push(`<span class="meta">Suggested customer cost ${money(sug)} at ${pct}% markup</span>`);
  else if (sug) hints.push(`<span class="meta">Suggested ${money(sug)} at ${pct}%</span>`);
  if (margin.has) hints.push(margin.warn ? `<span class="part-warn">${esc(margin.text)}</span>` : `<span>${esc(margin.text)}</span>`);
  if (!chk.ok) hints.push(`<span class="part-need">Needs ${esc(chk.missing.join(" and "))} before this can be ordered</span>`);
  return `<div class="part-extra" data-testid="part-source">
    <label>Source ${sourceSelectHtml(src).replace("<select", `<select onchange="updatePartMeta('${jid}',${i},'source',this.value)"`)}</label>
    <label>Vendor ${vendorSelectHtml(l.vendorId || "", "vendorId").replace("<select", `<select onchange="updatePartMeta('${jid}',${i},'vendorId',this.value)"`)}</label>
    <label>Part # <input class="inv-mono" value="${esc(linePartNumber(l))}" placeholder="${src === "used" ? "Optional" : "Required if new"}" onchange="updatePartMeta('${jid}',${i},'sku',this.value)"></label>
    <label>Cost <input type="number" step="0.01" min="0" value="${cost === "" ? "" : cost}" placeholder="0.00" onchange="updatePartMeta('${jid}',${i},'cost',this.value)"></label>
    ${donor}
    <div class="part-margin-row">${hints.join("")}</div>
  </div>`;
}

function partExtraStatic(l) {
  const src = partSource(l);
  const bits = [];
  if (src) bits.push(`<span class="inv-source ${esc(src)}">${esc(sourceLabel(src))}</span>`);
  if (l.vendorId) bits.push(`<span class="meta">${esc(vendorName(l.vendorId))}</span>`);
  if (linePartNumber(l)) bits.push(`<span class="inv-mono">${esc(linePartNumber(l))}</span>`);
  if (l.donorNote) bits.push(`<span class="meta">${esc(l.donorNote)}</span>`);
  const margin = marginInfo(l.cost, l.price, partSource(l));
  if (invNum(l.cost)) bits.push(`<span class="meta">Purchase price ${money(l.cost)}</span>`);
  if (margin.has) bits.push(margin.warn ? `<span class="part-warn">${esc(margin.text)}</span>` : `<span class="meta">${esc(margin.text)}</span>`);
  if (!bits.length) return "";
  return `<div class="part-margin-row" data-testid="part-source">${bits.join(" ")}</div>`;
}

const _linePartsR2 = lineParts;
lineParts = function(jid, i, l) {
  const html = _linePartsR2(jid, i, l);
  const j = jobs.find(x => x.id === jid);
  const locked = j && typeof linesLocked === "function" && linesLocked(j);
  const extra = locked ? partExtraStatic(l) : partExtraEditor(jid, i, l);
  return `<div class="part-block" data-testid="part-line">${html}${extra}</div>`;
};

/* ---------- estimate form extras ---------- */
const _addEstPartR2 = typeof addEstPart === "function" ? addEstPart : null;
if (_addEstPartR2) {
  addEstPart = function(generic) {
    _addEstPartR2(generic);
    const div = document.getElementById("quote-parts");
    const row = div && div.lastElementChild;
    if (!row) return;
    const extra = document.createElement("div");
    extra.className = "part-extra";
    extra.innerHTML = `
      <label>Source ${sourceSelectHtml(generic ? "used" : "")}</label>
      <label>Vendor ${vendorSelectHtml("", "partVendorId")}</label>
      <label>Part # <input name="partSku" class="inv-mono" placeholder="${generic ? "Optional" : "Required if new"}"></label>
      <label>Purchase price <input name="partCost" type="number" step="0.01" min="0" placeholder="0.00" oninput="estSuggestPrice(this)"></label>
      <label class="part-donor">Donor motor / note <input name="partDonor" placeholder="Optional — for used / salvaged parts"></label>
      <div class="part-margin-row est-margin"></div>`;
    const wrap = document.createElement("div");
    wrap.className = "part-block";
    row.parentNode.insertBefore(wrap, row);
    wrap.appendChild(row);
    wrap.appendChild(extra);
    if (generic) {
      const src = extra.querySelector("[name=source]");
      if (src) src.value = "used";
      const vend = extra.querySelector("[name=partVendorId], [name=vendorId]");
      if (vend) vend.value = typeof yardVendorId === "function" ? yardVendorId() : "v-aom-yard";
    }
  };
}
function estSuggestPrice(input) {
  const row = input.closest(".line") || input.parentElement;
  if (!row) return;
  const cost = invNum(input.value);
  const priceInput = (input.closest(".line, .part-block, .est-line") || row.parentElement).querySelector("[name=partPrice]");
  const srcRow = input.closest(".part-extra") || row;
  const vendorId = (srcRow.querySelector("[name=partVendorId], [name=vendorId]") || {}).value;
  const box = srcRow.querySelector(".est-margin");
  if (cost > 0 && priceInput && (!priceInput.value || priceInput.dataset.suggested === "1")) {
    const sug = suggestedSellPrice(cost, { vendorId });
    priceInput.value = sug.toFixed(2);
    priceInput.dataset.suggested = "1";
    if (box) box.innerHTML = `<span class="meta">Suggested customer cost ${money(sug)} at ${shopMarkupPct()}% markup</span>`;
  } else if (box && cost > 0) {
    const margin = marginInfo(cost, priceInput && priceInput.value);
    box.innerHTML = margin.warn ? `<span class="part-warn">${esc(margin.text)}</span>` : `<span>${esc(margin.text)}</span>`;
  }
}

const _createQuoteR2 = typeof createQuote === "function" ? createQuote : null;
if (_createQuoteR2 && typeof submitNewEstimate === "function") {
  const _cq = createQuote;
  createQuote = function(e) {
    const f = new FormData(e.target);
    const before = jobs[0] && jobs[0].id;
    _cq(e);
    const created = jobs[0];
    if (!created || created.id === before) return;
    const sources = f.getAll("source");
    const vendorIds = f.getAll("partVendorId");
    const skus = f.getAll("partSku");
    const costs = f.getAll("partCost");
    const donors = f.getAll("partDonor");
    const pdescs = f.getAll("partDesc");
    let lineIdx = 0;
    pdescs.forEach((d, i) => {
      if (!String(d || "").trim()) return;
      const line = (created.parts || [])[lineIdx++];
      if (!line) return;
      if (sources[i]) line.source = sources[i];
      if (vendorIds[i]) line.vendorId = vendorIds[i];
      if (line.source === "used" && !line.vendorId) line.vendorId = typeof yardVendorId === "function" ? yardVendorId() : "v-aom-yard";
      if (skus[i]) { line.sku = skus[i]; line.partNo = skus[i]; }
      if (costs[i] !== undefined && costs[i] !== "") line.cost = costs[i];
      if (donors[i]) line.donorNote = donors[i];
    });
    save();
    show("job", created.id);
  };
}

/* ---------- vendors UI ---------- */
function vendorParts(v) { return parts.filter(p => p.vendorId === v.id); }
function vendorOrderLines(v) {
  const rows = [];
  jobs.filter(j => !j.mergedInto && docStage(j) === "Sales Order").forEach(j => {
    (j.parts || []).forEach((line, i) => {
      if (line.vendorId === v.id) rows.push({ j, line, i, status: partOrderStatus(line) });
    });
  });
  return rows;
}

function renderVendorsTab() {
  const list = vendors.slice().sort((a, b) => Number(b.active !== false) - Number(a.active !== false) || a.name.localeCompare(b.name));
  const settings = loadPartsSettings();
  const cats = [...new Set((typeof CATEGORIES !== "undefined" ? CATEGORIES : []).concat(parts.map(p => p.category).filter(Boolean)))];
  const catMap = settings.categoryMarkup || {};
  const catRows = Object.keys(catMap).filter(k => catMap[k] !== "" && catMap[k] != null);
  const markupCard = `
    <section class="inv-markup" data-testid="markup-settings">
      <h3>Suggested markup</h3>
      <p class="muted-copy">The shop standard is <strong>${esc(String((typeof shopMarkupPct === "function" ? shopMarkupPct() : settings.defaultMarkupPct) || DEFAULT_MARKUP_PCT))}%</strong>. Entering a purchase price suggests a customer cost at this percent. You can always change the customer cost. Change the standard on the <a href="#" onclick="setCoTab('pricing');return false">Company page</a>. A vendor or a category can still use a different percent here.</p>
      <form class="inv-markup-row" onsubmit="saveCategoryMarkup(event)" style="margin-top:0.45rem">
        <label>Category override
          <select name="category" style="width:11rem">${cats.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join("")}</select>
        </label>
        <label>Override % <input name="pct" type="number" min="0" step="1" placeholder="e.g. 50" required></label>
        <button class="btn secondary" type="submit">Add override</button>
      </form>
      ${catRows.length ? `<p class="meta" style="margin-top:0.4rem">${catRows.map(k => `${esc(k)} ${esc(String(catMap[k]))}% <button type="button" class="linkish" onclick="removeCategoryMarkup('${esc(k)}')">remove</button>`).join(" · ")}</p>` : ""}
    </section>`;
  const rows = list.map(v => {
    const nParts = vendorParts(v).length;
    const orders = vendorOrderLines(v).filter(r => r.status === "needs-ordering" || r.status === "ordered").length;
    return `<tr class="work-row" data-testid="vendor-row" onclick="show('vendor','${v.id}')">
      <td class="work-rec"><strong class="prof-name">${esc(v.name)}</strong>${v.active === false ? ` <span class="inv-badge">Inactive</span>` : ""}</td>
      <td class="inv-mono">${esc(v.accountNumber || "—")}</td>
      <td>${v.website ? `<a href="${esc(v.website)}" target="_blank" rel="noopener" onclick="event.stopPropagation()">${esc(v.website)}</a>` : `<span class="meta">Not entered yet</span>`}</td>
      <td>${v.rep ? esc(v.rep) : `<span class="meta">—</span>`}</td>
      <td>${nParts ? `<strong>${nParts}</strong> in catalog` : `<span class="meta">None yet</span>`}</td>
      <td>${orders ? `<strong>${orders}</strong> to order` : `<span class="meta">None</span>`}</td>
    </tr>`;
  }).join("");
  return `
    ${markupCard}
    <div class="work-table-wrap section" data-testid="vendor-list">
      <table class="data-table work-table" id="vendorList">
        <thead><tr><th>Vendor</th><th>Account #</th><th>Website</th><th>Rep</th><th>Parts</th><th>Open orders</th></tr></thead>
        <tbody>${rows || `<tr><td colspan="6">No vendors yet.</td></tr>`}</tbody>
      </table>
    </div>`;
}

function renderVendor(id) {
  const v = vendorById(id);
  if (!v) return show("parts");
  const catalog = vendorParts(v);
  const orders = vendorOrderLines(v);
  const open = orders.filter(r => r.status === "needs-ordering" || r.status === "ordered");
  return `
  <div class="work-page prof-page inv-page" data-testid="vendor-detail">
    <div class="job-head">
      <div>
        <p class="crumb"><a href="#" onclick="invListTab='vendors';show('parts');return false">Back to Vendors</a></p>
        <h2>${esc(v.name)} ${v.active === false ? `<span class="inv-badge">Inactive</span>` : `<span class="inv-badge ok">Active</span>`}</h2>
        <div class="meta">${catalog.length} catalog part${catalog.length === 1 ? "" : "s"} · ${open.length} open order${open.length === 1 ? "" : "s"}</div>
      </div>
    </div>
    <div class="inv-top">
      <section class="section">
        <h2>Vendor details</h2>
        <form onsubmit="saveVendor(event,'${v.id}')">
          <div class="form-grid">
            <div><label>Name</label><input name="name" value="${esc(v.name)}" required></div>
            <div><label>Account #</label><input name="accountNumber" value="${esc(v.accountNumber || "")}" placeholder="Not entered yet"></div>
            <div><label>Website</label><input name="website" value="${esc(v.website || "")}" placeholder="Not entered yet"></div>
            <div><label>Phone</label><input name="phone" value="${esc(v.phone || "")}" placeholder="Not entered yet"></div>
            <div><label>Email</label><input name="email" value="${esc(v.email || "")}" placeholder="Not entered yet"></div>
            <div><label>Rep</label><input name="rep" value="${esc(v.rep || "")}" placeholder="Not entered yet"></div>
            <div><label>Suggested markup % override</label><input name="markupPct" type="number" min="0" step="1" value="${v.markupPct === "" || v.markupPct == null ? "" : esc(String(v.markupPct))}" placeholder="Use shop default"></div>
            <div><label>Status</label><select name="active"><option value="true"${v.active !== false ? " selected" : ""}>Active</option><option value="false"${v.active === false ? " selected" : ""}>Inactive</option></select></div>
            <div style="grid-column:1/-1"><label>Notes</label><input name="notes" value="${esc(v.notes || "")}"></div>
          </div>
          <div class="prof-btns">
            <button class="btn" type="submit">Save vendor</button>
          </div>
        </form>
      </section>
      <section class="section">
        <h2>Open orders</h2>
        ${open.length ? `<div class="vendor-orders">${open.map(r => `<div class="vendor-order-item click-row" onclick="openDoc('${r.j.id}')">
            <div>
              <strong>${esc(r.line.desc || "Part")}</strong>
              ${linePartNumber(r.line) ? `<div class="muted-copy inv-mono">${esc(linePartNumber(r.line))}</div>` : ""}
              <div class="meta">${esc(jobLabel(r.j))}${r.j.customerName ? " · " + esc(r.j.customerName) : ""}</div>
            </div>
            <span class="sub-badge${r.status === "needs-ordering" ? " flag" : ""}">${esc(r.status.replace(/-/g, " "))}</span>
          </div>`).join("")}</div>` : `<p class="muted-copy">Nothing to order from this vendor right now.</p>`}
      </section>
    </div>
    <section class="section" data-testid="vendor-parts">
      <h2>Parts in the catalog</h2>
      ${catalog.length ? `<table class="list-table"><thead><tr><th>Part #</th><th>Description</th><th>On hand</th><th>Customer cost</th></tr></thead><tbody>
        ${catalog.map(p => `<tr class="click-row" onclick="show('part','${p.id}')">
          <td class="inv-mono">${esc(p.sku || "—")}</td>
          <td><strong>${esc(partFullName(p))}</strong></td>
          <td class="inv-stock">${invQtyLabel(p.qtyOnHand)}</td>
          <td>${invNum(p.price) ? money(p.price) : "—"}</td>
        </tr>`).join("")}
      </tbody></table>` : `<p class="muted-copy">No catalog parts are tied to this vendor yet.</p>`}
    </section>
  </div>`;
}

function renderNewVendor() {
  return `
  <div class="work-page prof-page inv-page">
    <div class="page-head">
      <div>
        <p class="crumb"><a href="#" onclick="invListTab='vendors';show('parts');return false">Back to Vendors</a></p>
        <h2>New vendor</h2>
        <p class="hub-lead">Add a supplier you order from. Leave contact fields blank if you do not have them yet.</p>
      </div>
    </div>
    <section class="section">
      <form onsubmit="createVendor(event)">
        <div class="form-grid">
          <div><label>Name</label><input name="name" required></div>
          <div><label>Account #</label><input name="accountNumber" placeholder="Optional"></div>
          <div><label>Website</label><input name="website" placeholder="Optional"></div>
          <div><label>Phone</label><input name="phone" placeholder="Optional"></div>
          <div><label>Email</label><input name="email" placeholder="Optional"></div>
          <div><label>Rep</label><input name="rep" placeholder="Optional"></div>
          <div><label>Suggested markup % override</label><input name="markupPct" type="number" min="0" step="1" placeholder="Use shop default"></div>
        </div>
        <div class="prof-btns">
          <button class="btn" type="submit">Add vendor</button>
          <button class="btn secondary" type="button" onclick="invListTab='vendors';show('parts')">Cancel</button>
        </div>
      </form>
    </section>
  </div>`;
}

function readVendorForm(f, target) {
  const mp = f.get("markupPct");
  Object.assign(target, {
    name: String(f.get("name") || "").trim(),
    accountNumber: String(f.get("accountNumber") || "").trim(),
    website: String(f.get("website") || "").trim(),
    phone: String(f.get("phone") || "").trim(),
    email: String(f.get("email") || "").trim(),
    rep: String(f.get("rep") || "").trim(),
    notes: String(f.get("notes") || "").trim(),
    markupPct: mp === "" || mp == null ? "" : parseFloat(mp),
    active: String(f.get("active") || "true") !== "false"
  });
  return target;
}
function createVendor(e) {
  e.preventDefault();
  const v = readVendorForm(new FormData(e.target), { id: "v-" + uid(), active: true, notes: "" });
  vendors.push(v);
  saveVendors();
  show("vendor", v.id);
}
function saveVendor(e, id) {
  e.preventDefault();
  const v = vendorById(id);
  if (!v) return;
  readVendorForm(new FormData(e.target), v);
  parts.forEach(p => { if (p.vendorId === v.id) p.supplier = v.name; });
  saveVendors();
  save();
  show("vendor", id);
  if (typeof toast === "function") toast("Vendor saved.");
}
function saveShopMarkup(e) {
  e.preventDefault();
  const s = loadPartsSettings();
  s.defaultMarkupPct = parseFloat(new FormData(e.target).get("defaultMarkupPct")) || DEFAULT_MARKUP_PCT;
  s.placeholder = false;
  savePartsSettings(s);
  if (typeof toast === "function") toast("Shop markup saved.");
  invListTab = "vendors";
  show("parts");
}
function saveCategoryMarkup(e) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const s = loadPartsSettings();
  if (!s.categoryMarkup) s.categoryMarkup = {};
  s.categoryMarkup[String(fd.get("category") || "")] = parseFloat(fd.get("pct"));
  savePartsSettings(s);
  invListTab = "vendors";
  show("parts");
}
function removeCategoryMarkup(cat) {
  const s = loadPartsSettings();
  if (s.categoryMarkup) delete s.categoryMarkup[cat];
  savePartsSettings(s);
  invListTab = "vendors";
  show("parts");
}

/* ---------- hook list page, migration, routing ---------- */
const _renderPartsR2 = renderParts;
renderParts = function() {
  if (invListTab === "vendors") {
    const html = _renderPartsR2();
    // rebuild with vendors tab selected — easier to render directly
  }
  parts.forEach(ensureInvPart);
  const unlisted = unlistedPartGroups();
  const needs = needsOrderingRows();
  const tabs = [
    ["catalog", "Catalog", parts.length],
    ["needs", "Needs ordering", needs.length],
    ["unlisted", "New parts to add", unlisted.length],
    ["vendors", "Vendors", vendors.length]
  ].map(([k, lab, n]) => `<button type="button" class="work-tab${invListTab === k ? " on" : ""}" onclick="setInvListTab('${k}')">${lab} <b>${n}</b></button>`).join("");

  let body, toolbar, lead, title, addBtn = "";
  if (invListTab === "needs") {
    title = "Needs ordering";
    lead = "Parts flagged on approved sales orders, plus anything below zero or at its reorder point. Grouped by vendor. A sales order takes catalog parts off the shelf right away. Receiving a vendor order adds the quantity back. A new part from a vendor needs a vendor and a part number before it can be marked ordered.";
    toolbar = "";
    body = renderNeedsOrdering();
  } else if (invListTab === "unlisted") {
    title = "New parts to add";
    lead = "Names used on open records that are not in the catalog yet. Used or salvaged parts pulled from a yard motor are left off this list on purpose — they do not need a catalog entry. Add a catalog item here when you want one, or attach a part number later.";
    toolbar = "";
    body = renderUnlistedTab(unlisted);
  } else if (invListTab === "vendors") {
    title = "Vendors";
    lead = "The shops you order from, plus AOM Yard for parts pulled off donor motors on the property. Contact details stay blank until you enter them. The shop standard markup is 25%. You can always change a line's price, and a vendor or category can use a different percent.";
    toolbar = "";
    body = renderVendorsTab();
    addBtn = `<button class="btn" type="button" onclick="show('newvendor')">+ New vendor</button>`;
  } else {
    title = "Parts and inventory";
    lead = "Everything in the catalog, including new old stock. A sales order takes catalog parts off the shelf right away, so on hand can go below zero (shown in red as short). Filter by source to see used, NOS, or new parts.";
    toolbar = invCatalogToolbar();
    body = invCatalogTable();
    addBtn = `<button class="btn" type="button" onclick="show('newpart')">+ New part</button>`;
  }

  return `
  <div class="work-page prof-page inv-page" data-testid="parts-page">
    <div class="page-head">
      <div>
        <p class="crumb"><a href="#" onclick="show('home');return false">Shop Hub</a> / Parts</p>
        <h2>${title}</h2>
        <p class="hub-lead">${lead}</p>
      </div>
    </div>
    ${sampleBanner()}
    <div class="inv-tabs-row">
      <nav class="work-tabs" aria-label="Parts views">${tabs}</nav>
      ${addBtn}
    </div>
    ${toolbar}
    ${body}
  </div>`;
};

const _renderNeedsOrderingR2 = renderNeedsOrdering;
renderNeedsOrdering = function() {
  let html = _renderNeedsOrderingR2();
  const groups = needsOrderingGroups();
  groups.forEach(g => {
    if (g.vendorId) {
      const plain = `<h3>${g.supplier.replace(/&/g, "&amp;")}</h3>`;
      // leave as text; enhance via a second pass below
    }
  });
  // Relink group titles that match a vendor
  vendors.forEach(v => {
    const re = new RegExp(`<h3>${v.name.replace(/[.*+?^${}()|[\\]\\\\]/g, "\\$&")}</h3>`);
    html = html.replace(re, `<h3><a href="#" class="prof-name" onclick="show('vendor','${v.id}');return false">${v.name}</a></h3>`);
  });
  return html;
};

const _migrateInventoryR2 = migrateInventory;
migrateInventory = function(force) {
  _migrateInventoryR2(force);
  const ver = force ? 0 : partsVersion();
  const need = force || ver < 2;
  migrateVendorsAndMarkup(need);
  if (need) {
    setPartsVersion(2);
    if (typeof save === "function") save();
    saveVendors();
  }
};

const _resetSeedInvR2 = resetSeed;
resetSeed = function(force) {
  const before = jobs;
  const r = _resetSeedInvR2(force);
  if (jobs !== before) {
    try { localStorage.removeItem("aom_vendors"); localStorage.removeItem("aom_parts_settings"); } catch (e) { /* ignore */ }
    invListSource = "";
    vendors = [];
    seedVendorList(true);
    migrateVendorsAndMarkup(true);
    setPartsVersion(2);
    if (typeof save === "function") save();
    saveVendors();
    show("home");
  }
  return r;
};

const _showInvR2 = show;
show = function(view, id) {
  if (view === "vendors") { invListTab = "vendors"; _showInvR2("parts"); setTimeout(() => { if (typeof setActiveNav === "function") setActiveNav("parts"); }, 0); return; }
  if (view === "vendor" || view === "newvendor") {
    const app = document.getElementById("app");
    if (app) app.innerHTML = view === "newvendor" ? renderNewVendor() : renderVendor(id);
    currentView = view;
    if (typeof setActiveNav === "function") setActiveNav("parts");
    window.scrollTo(0, 0);
    return;
  }
  _showInvR2(view, id);
  if (view === "parts" && invListTab === "catalog") setTimeout(filterInvList, 0);
};

/* Re-run migration now that v2 helpers exist (boot already ran v1 migrate). */
try { migrateInventory(false); } catch (err) { console.error("Vendor / markup migration failed", err); }

/* =====================================================================
   Round 3 — 25% shop markup, AOM Yard, NOS in the catalog
   ===================================================================== */

function yardVendorId() { return "v-aom-yard"; }
function isYardVendor(id) {
  if (!id) return false;
  if (id === "v-aom-yard") return true;
  const v = vendorById(id);
  return !!(v && (v.yard || String(v.name || "").toLowerCase() === "aom yard"));
}
function nosCountUnverified(p) {
  return !!(p && partSource(p) === "nos" && p.countVerified !== true);
}
function markNosCountVerified(id) {
  const p = parts.find(x => x.id === id);
  if (!p) return;
  p.countVerified = true;
  p.countVerifiedAt = nowISO();
  save();
  if (typeof toast === "function") toast("Count marked verified.");
  show("part", id);
}

const _newVendorLineReadyR3 = newVendorLineReady;
newVendorLineReady = function(line) {
  if (isUsedSource(line) || isYardVendor(line && line.vendorId)) return { ok: true, missing: [] };
  return _newVendorLineReadyR3(line);
};

const _needsOrderingRowsR3 = needsOrderingRows;
needsOrderingRows = function() {
  return _needsOrderingRowsR3().filter(r => {
    const vid = r.vendorId || lineVendorId(r.line, r.part);
    if (isYardVendor(vid)) return false;
    if (r.line && isUsedSource(r.line)) return false;
    if (r.part && isYardVendor(r.part.vendorId) && !(r.line && isNewFromVendor(r.line))) return false;
    return true;
  });
};

const _vendorOrderLinesR3 = vendorOrderLines;
vendorOrderLines = function(v) {
  const rows = _vendorOrderLinesR3(v);
  if (isYardVendor(v && v.id)) return [];
  return rows;
};

const _invBadgesR3 = invBadges;
invBadges = function(p) {
  let html = _invBadgesR3(p);
  if (p && p.source) html += ` <span class="inv-source ${esc(p.source)}">${esc(sourceLabel(p.source))}</span>`;
  if (nosCountUnverified(p)) html += ` <span class="inv-badge unverified" data-testid="count-unverified">Count not verified</span>`;
  else if (p && partSource(p) === "nos" && p.countVerified) html += ` <span class="inv-badge ok" data-testid="count-verified">Count verified</span>`;
  return html;
};

const _renderPartR3 = renderPart;
renderPart = function(id) {
  const html = _renderPartR3(id);
  const p = parts.find(x => x.id === id);
  if (!p || !nosCountUnverified(p)) return html;
  const note = `<div class="inv-count-note" data-testid="count-unverified-box"><strong>Count not verified.</strong> This new old stock item is in the catalog, but the on-hand number has not been counted yet. <button type="button" class="btn secondary" data-testid="verify-count" onclick="markNosCountVerified('${p.id}')">Mark count verified</button></div>`;
  return html.replace('<section class="section inv-stock-card" data-testid="stock-box">', note + '<section class="section inv-stock-card" data-testid="stock-box">');
};

const _invAdjustPartR3 = invAdjustPart;
invAdjustPart = function(ev, partId) {
  const r = _invAdjustPartR3(ev, partId);
  const p = parts.find(x => x.id === partId);
  if (p && partSource(p) === "nos" && p.countVerified !== true) {
    p.countVerified = true;
    p.countVerifiedAt = nowISO();
    save();
  }
  return r;
};

const _createPartR3 = createPart;
createPart = function(e) {
  const before = parts.length;
  const r = _createPartR3(e);
  const item = parts[parts.length - 1];
  if (parts.length > before && item) {
    if (item.source === "used" && !item.vendorId) {
      item.vendorId = yardVendorId();
      item.supplier = vendorName(item.vendorId) || "AOM Yard";
    }
    if (item.source === "nos" && item.countVerified == null) item.countVerified = false;
    save();
  }
  return r;
};

const _invReadPartFormR3 = invReadPartForm;
invReadPartForm = function(f, target) {
  const r = _invReadPartFormR3(f, target);
  if (r && r.source === "used" && !r.vendorId) {
    r.vendorId = yardVendorId();
    r.supplier = vendorName(r.vendorId) || "AOM Yard";
  }
  if (r && r.source === "nos" && r.countVerified == null) r.countVerified = false;
  return r;
};

function applyYardAndNosDefaults() {
  (jobs || []).forEach(j => {
    (j.parts || []).forEach(line => {
      if (isUsedSource(line) && !line.vendorId) line.vendorId = yardVendorId();
    });
  });
  (parts || []).forEach(p => {
    ensureInvPart(p);
    if (p.source === "used" && !p.vendorId) {
      p.vendorId = yardVendorId();
      p.supplier = "AOM Yard";
    }
    if (p.source === "nos" && p.countVerified == null) p.countVerified = false;
  });
}

function applyShopMarkupStandard(overwrite) {
  const s = loadPartsSettings();
  if (overwrite || s.placeholder || s.defaultMarkupPct == null || Number(s.defaultMarkupPct) === 40) {
    s.defaultMarkupPct = DEFAULT_MARKUP_PCT;
  }
  s.placeholder = false;
  savePartsSettings(s);
}

function migratePartsRound3(apply) {
  seedVendorList(false);
  applyShopMarkupStandard(apply);
  applyYardAndNosDefaults();
  if (apply) {
    const j = jobs.find(x => x.id === "j-mixed");
    if (j && j.parts) {
      const used = j.parts.find(p => p.source === "used");
      if (used) used.vendorId = yardVendorId();
      j.parts.forEach(line => {
        if (line.priceSuggested && invNum(line.cost) > 0) line.price = suggestedSellPrice(line.cost, line);
      });
      const kit = j.parts.find(p => p.source === "new");
      const dep = (j.payments || []).find(p => p.id === "pay-mixed-dep");
      if (dep && kit) dep.amount = invNum(kit.price);
    }
  }
}

const _migrateInventoryR3 = migrateInventory;
migrateInventory = function(force) {
  _migrateInventoryR3(force);
  const ver = force ? 0 : partsVersion();
  const need = force || ver < 3;
  migratePartsRound3(need);
  if (need) {
    setPartsVersion(3);
    if (typeof save === "function") save();
    saveVendors();
  }
};

const _resetSeedInvR3 = resetSeed;
resetSeed = function(force) {
  const before = jobs;
  const r = _resetSeedInvR3(force);
  if (jobs !== before) {
    invListSource = "";
    applyShopMarkupStandard(true);
    seedVendorList(false);
    migratePartsRound3(true);
    setPartsVersion(3);
    if (typeof save === "function") save();
    saveVendors();
  }
  return r;
};

try { migrateInventory(false); } catch (err) { console.error("Parts round 3 migration failed", err); }

/* =====================================================================
   Round 4 — Stock comes off the shelf when a job becomes a Sales Order
   ===================================================================== */

function stockPartForLine(line) {
  if (!line) return null;
  if (typeof isUsedSource === "function" && isUsedSource(line)) return null;
  if (typeof isYardVendor === "function" && isYardVendor(line.vendorId)) return null;
  const cat = typeof findCatalogMatch === "function" ? findCatalogMatch(line) : null;
  if (!cat) return null;
  if (typeof isYardVendor === "function" && isYardVendor(cat.vendorId)) return null;
  if (typeof isUsedSource === "function" && isUsedSource(cat)) return null;
  return cat;
}
function lineQtyOr1(line) { return invNum(line && line.qty) || 1; }
function soJobNumber(j) {
  return (typeof displayJobNumber === "function" ? displayJobNumber(j) : (j && (j.jobNumber || j.id))) || "sales order";
}

function deductLineStock(j, line, reason) {
  if (!j || !line || line.stockDeducted) return false;
  const cat = stockPartForLine(line);
  if (!cat) return false;
  const qty = lineQtyOr1(line);
  applyStockChange(cat, -qty, "deducted", reason || ("Deducted for " + soJobNumber(j)), {
    recordId: j.id, jobNumber: j.jobNumber || "", note: (line.desc || partTitle(cat)) + " · qty " + qty
  });
  line.stockDeducted = true;
  line.stockDeductedQty = qty;
  line.stockDeductedPartId = cat.id;
  return true;
}
function restoreLineStock(j, line, reason, type) {
  if (!j || !line || !line.stockDeducted) return false;
  const qty = invNum(line.stockDeductedQty) || lineQtyOr1(line);
  const cat = (line.stockDeductedPartId && parts.find(p => p.id === line.stockDeductedPartId)) || stockPartForLine(line);
  if (cat && qty) {
    applyStockChange(cat, qty, type || "returned", reason || ("Returned from " + soJobNumber(j)), {
      recordId: j.id, jobNumber: j.jobNumber || "", note: (line.desc || partTitle(cat)) + " · qty " + qty
    });
  }
  line.stockDeducted = false;
  line.stockDeductedQty = 0;
  line.stockDeductedPartId = "";
  return true;
}
function adjustDeductedLineQty(j, line, newQty, reason) {
  if (!j || !line || !line.stockDeducted) return false;
  const prev = invNum(line.stockDeductedQty) || lineQtyOr1(line);
  const next = invNum(newQty) || 0;
  const delta = next - prev;
  if (!delta) { line.stockDeductedQty = next; return false; }
  const cat = (line.stockDeductedPartId && parts.find(p => p.id === line.stockDeductedPartId)) || stockPartForLine(line);
  if (cat) {
    applyStockChange(cat, -delta, delta < 0 ? "returned" : "deducted", reason || ("Qty changed on " + soJobNumber(j)), {
      recordId: j.id, jobNumber: j.jobNumber || "", note: (line.desc || partTitle(cat)) + " · " + prev + " → " + next
    });
  }
  line.stockDeductedQty = next;
  return true;
}
function deductJobStock(j) {
  if (!j || j.mergedInto || (typeof docStage === "function" && docStage(j) !== "Sales Order")) return 0;
  let n = 0;
  (j.parts || []).forEach(line => { if (deductLineStock(j, line)) n++; });
  return n;
}
function restoreJobStock(j, reason) {
  if (!j) return 0;
  let n = 0;
  (j.parts || []).forEach(line => { if (restoreLineStock(j, line, reason)) n++; });
  return n;
}
function syncOpenSalesOrderStock() {
  (jobs || []).forEach(j => deductJobStock(j));
}

const _partAvailableR4 = partAvailable;
partAvailable = function(part) { return invNum(part && part.qtyOnHand); };
const _partReservedR4 = partReserved;
partReserved = function(part) { return 0; };

const _invStatusInfoR4 = invStatusInfo;
invStatusInfo = function(p) {
  const info = _invStatusInfoR4(p);
  const onHand = invNum(p && p.qtyOnHand);
  info.avail = onHand;
  info.reserved = 0;
  if (onHand < 0) {
    info.kind = "short";
    const short = { cls: "short", text: "Short " + invQtyLabel(-onHand) };
    info.labels = [short].concat((info.labels || []).filter(l => l.cls !== "short" && !/reserved/i.test(l.text || "")));
  } else {
    info.labels = (info.labels || []).filter(l => !/reserved/i.test(l.text || ""));
  }
  return info;
};

const _inventoryStatusR4 = inventoryStatus;
inventoryStatus = function(p) {
  if (p && invNum(p.qtyOnHand) < 0) return "out";
  return _inventoryStatusR4(p);
};

const _needsOrderingRowsR4 = needsOrderingRows;
needsOrderingRows = function() {
  const rows = _needsOrderingRowsR4();
  const have = new Set(rows.filter(r => r.part).map(r => r.part.id));
  (parts || []).forEach(p => {
    if (invNum(p.qtyOnHand) >= 0) return;
    if (have.has(p.id)) return;
    if (typeof isYardVendor === "function" && isYardVendor(p.vendorId)) return;
    if (typeof isUsedSource === "function" && isUsedSource(p)) return;
    have.add(p.id);
    rows.push({
      kind: "shelf",
      supplier: typeof partSupplier === "function" ? partSupplier(p) : "",
      part: p,
      line: null,
      job: null,
      status: "short",
      qty: Math.max(1, -invNum(p.qtyOnHand)),
      unlisted: false,
      index: -1
    });
  });
  return rows;
};

const _invApplyReceiveLineR4 = invApplyReceiveLine;
invApplyReceiveLine = function(j, line, opts) {
  if (!j || !line || line.stockReceived) return false;
  const cat = stockPartForLine(line);
  const lineQty = lineQtyOr1(line);
  let add = lineQty;
  if (cat && invNum(cat.qtyOnHand) < 0) add = Math.min(lineQty, Math.max(0, -invNum(cat.qtyOnHand))) || Math.max(0, -invNum(cat.qtyOnHand));
  else if (cat && line.stockDeducted) add = Math.max(0, -invNum(cat.qtyOnHand));
  line.stockReceived = true;
  line.stockReceivedAt = nowISO();
  if (cat && add) {
    applyStockChange(cat, add, "received", "Received from vendor", {
      recordId: j.id, jobNumber: j.jobNumber || "", note: (line.desc || partTitle(cat)) + " · qty " + add
    });
  }
  if (!(opts && opts.silent) && typeof toast === "function") {
    toast(cat ? ("Received " + invQtyLabel(add || lineQty) + " and added to the shelf.") : "Marked received. Add this part to the catalog to track stock.");
  }
  return true;
};

const _promoteToSOR4 = typeof promoteToSalesOrder === "function" ? promoteToSalesOrder : null;
if (_promoteToSOR4) {
  promoteToSalesOrder = function(id) {
    _promoteToSOR4(id);
    const j = jobs.find(x => x.id === id);
    if (j && typeof docStage === "function" && docStage(j) === "Sales Order") {
      deductJobStock(j);
      save();
    }
  };
}

const _applyMoveBackR4 = typeof applyMoveBack === "function" ? applyMoveBack : null;
if (_applyMoveBackR4) {
  applyMoveBack = function(id, reason) {
    const j = jobs.find(x => x.id === id);
    const from = j && typeof docStage === "function" ? docStage(j) : "";
    const to = j && typeof prevStageOf === "function" ? prevStageOf(j) : "";
    if (j && from === "Sales Order" && to === "Quote") {
      restoreJobStock(j, "Returned — sales order moved back to Quote");
    }
    return _applyMoveBackR4(id, reason);
  };
}

const _mergeIntoR4 = typeof mergeInto === "function" ? mergeInto : null;
if (_mergeIntoR4) {
  mergeInto = function(sourceId, targetId) {
    const tgtId = targetId;
    _mergeIntoR4(sourceId, targetId);
    const tgt = jobs.find(x => x.id === tgtId);
    if (tgt && typeof docStage === "function" && docStage(tgt) === "Sales Order") {
      deductJobStock(tgt);
      save();
    }
  };
}

const _updateLineR4 = updateLine;
updateLine = function(jid, type, i, field, val) {
  const j = jobs.find(x => x.id === jid);
  const line = j && type === "parts" && j.parts && j.parts[i];
  const open = j && typeof isOpenSalesOrder === "function" && isOpenSalesOrder(j);
  if (open && line && field === "qty" && line.stockDeducted) {
    adjustDeductedLineQty(j, line, val, "Qty changed on " + soJobNumber(j));
  }
  const r = _updateLineR4(jid, type, i, field, val);
  if (open && line && (field === "desc" || field === "sku" || field === "catalogId" || field === "source" || field === "vendorId")) {
    if (line.stockDeducted && !stockPartForLine(line)) restoreLineStock(j, line, "Catalog part removed from " + soJobNumber(j));
    else if (!line.stockDeducted) deductLineStock(j, line, "Deducted for " + soJobNumber(j));
    save();
  }
  return r;
};

const _removeLineR4 = removeLine;
removeLine = function(jid, type, i) {
  const j = jobs.find(x => x.id === jid);
  const line = j && type === "parts" && j.parts && j.parts[i];
  if (j && line && typeof isOpenSalesOrder === "function" && isOpenSalesOrder(j)) {
    restoreLineStock(j, line, "Line removed from " + soJobNumber(j));
  }
  return _removeLineR4(jid, type, i);
};

if (typeof linkLinesToCatalog === "function") {
  const _linkLinesR4 = linkLinesToCatalog;
  linkLinesToCatalog = function(linkKey, item) {
    _linkLinesR4(linkKey, item);
    (jobs || []).forEach(j => {
      if (!isOpenSalesOrder(j)) return;
      (j.parts || []).forEach(line => {
        if (!line.stockDeducted && stockPartForLine(line)) deductLineStock(j, line);
      });
    });
  };
}

function migratePartsRound4(apply) {
  if (!apply) {
    syncOpenSalesOrderStock();
    return;
  }
  syncOpenSalesOrderStock();
}

const _migrateInventoryR4 = migrateInventory;
migrateInventory = function(force) {
  _migrateInventoryR4(force);
  const ver = force ? 0 : partsVersion();
  const need = force || ver < 4;
  migratePartsRound4(true);
  if (need) {
    setPartsVersion(4);
    if (typeof save === "function") save();
  }
};

const _resetSeedInvR4 = resetSeed;
resetSeed = function(force) {
  const before = jobs;
  const r = _resetSeedInvR4(force);
  if (jobs !== before) {
    syncOpenSalesOrderStock();
    setPartsVersion(4);
    if (typeof save === "function") save();
  }
  return r;
};

try { migrateInventory(false); } catch (err) { console.error("Parts round 4 migration failed", err); }
