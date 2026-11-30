const RATES = { tech: 125, bench: 100, sea: 150 };
const STATUSES = ["Needs Approval", "Needs Parts", "Needs Scheduled", "Active", "Needs Invoiced", "Done, Waiting Payment", "Done, Needs Picked Up", "Done, Archived"];
const WORK_GROUPS = ["Winterize", "Repair", "Service", "Sea Trial", "Clean", "Install", "Diagnose", "Oil Change"];

const FOODS = ["nacho","pizza","taco","burger","sushi","waffle","donut","pretzel","bagel","chili","noodle","ramen","burrito","queso","pickle","olive","bacon","cheese","muffin","pancake"];
const ANIMALS = ["parrot","monkey","penguin","octopus","llama","koala","sloth","otter","fox","wolf","eagle","shark","whale","turtle","crab","lobster","shrimp","squid","pelican","heron"];

const BRANDS = ["LiquiMoly", "Yamaha", "Mercruiser", "Quicksilver", "Sierra", "Sta-Bil", "Mercury", "Honda", "Suzuki", "Tohatsu", "Evinrude", "Johnson", "Generic", "Other"];
const CATEGORIES = ["Motor Oil", "Gear Oil", "Filter", "Additive", "Trim", "Anode", "Impeller", "Fuel", "Hardware", "Electrical", "Lubricant", "Coolant", "Gasket", "Other"];

let jobs = [];
let customers = [];
let boats = [];
let motors = [];
let parts = [];
let currentView = "board";

try {
  jobs = JSON.parse(localStorage.getItem("aom_jobs") || "[]");
  customers = JSON.parse(localStorage.getItem("aom_customers") || "[]");
  boats = JSON.parse(localStorage.getItem("aom_boats") || "[]");
  motors = JSON.parse(localStorage.getItem("aom_motors") || "[]");
  parts = JSON.parse(localStorage.getItem("aom_parts") || "[]");
  // Backfill job numbers for any jobs that don't have one
  let dirty = false;
  jobs.forEach(j => {
    if (!j.jobNumber) {
      j.jobNumber = nextJobNumber();
      dirty = true;
    }
  });
  if (dirty) save();
} catch (e) {
  console.warn("localStorage unavailable, starting fresh", e);
  jobs = [];
  customers = [];
  parts = [];
}

function save() {
  try {
    localStorage.setItem("aom_jobs", JSON.stringify(jobs));
    localStorage.setItem("aom_customers", JSON.stringify(customers));
    localStorage.setItem("aom_boats", JSON.stringify(boats));
    localStorage.setItem("aom_motors", JSON.stringify(motors));
    localStorage.setItem("aom_parts", JSON.stringify(parts));
  } catch (e) {
    console.warn("Could not save to localStorage", e);
  }
}

function nextCustomerNumber() {
  const nums = customers.map(c => {
    const m = (c.customerNumber || "").match(/C-(\d+)/);
    return m ? parseInt(m[1], 10) : 0;
  }).filter(n => n > 0);
  const next = nums.length ? Math.max(...nums) + 1 : 10001;
  return "C-" + next;
}

function nextJobNumber() {
  const nums = jobs.map(j => {
    const m = (j.jobNumber || "").match(/J-(\d+)/);
    return m ? parseInt(m[1], 10) : 0;
  }).filter(n => n > 0);
  const next = nums.length ? Math.max(...nums) + 1 : 10001;
  return "J-" + next;
}


function displayPrefix(status) {
  const s = status || "";
  if (s.includes("Estimate") || s.includes("Needs Approval")) return "Estimate";
  if (s.includes("Quote") || s.includes("Needs Parts")) return "Quote";
  if (s.includes("Service Order") || s.includes("Needs Scheduled") || s.includes("Active")) return "Service Order";
  if (s.includes("Invoice") || s.includes("Needs Invoiced") || s.includes("Waiting Payment") || s.includes("Picked Up")) return "Invoice";
  if (s.includes("Archive") || s.includes("Archived")) return "Archive";
  return "Estimate";
}
function displayJobNumber(j) {
  const num = (j.jobNumber || "J-10000").replace(/^J-/, "");
  return displayPrefix(j.status) + "-" + num;
}

function nextTempSN() {
  const nums = jobs.map(j => {
    const m = (j.sn || "").match(/Temp-SN-(\d+)/);
    return m ? parseInt(m[1], 10) : 0;
  }).filter(n => n > 0);
  const next = nums.length ? Math.max(...nums) + 1 : 10001;
  return "Temp-SN-" + next;
}

function ensureTempSN(job) {
  if (!job.sn || !job.sn.trim()) {
    job.sn = nextTempSN();
  }
  return job.sn;
}

function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

function makePunchId(dateStr) {
  const food = FOODS[Math.floor(Math.random() * FOODS.length)];
  const animal = ANIMALS[Math.floor(Math.random() * ANIMALS.length)];
  let mmdd = "0000";
  if (dateStr) {
    const d = new Date(dateStr);
    if (!isNaN(d)) mmdd = String(d.getMonth()+1).padStart(2,"0") + String(d.getDate()).padStart(2,"0");
  } else {
    const d = new Date();
    mmdd = String(d.getMonth()+1).padStart(2,"0") + String(d.getDate()).padStart(2,"0");
  }
  return food + animal + mmdd;
}

function seedExamples() {
  const needsJobs = jobs.length === 0;
  const c1 = { id: "c-rivera", customerNumber: "C-10001", name: "Alex Rivera", phone: "410-555-0198", email: "alex.rivera@example.com", address: "123 Harbor Lane, Oxford, MD 21654" };
  const c2 = { id: "c-hale", customerNumber: "C-10002", name: "Jordan Hale", phone: "443-555-0123", email: "jordan.hale@example.com", address: "45 Bayview Drive, Easton, MD 21601" };
  const c3 = { id: "c-carter", customerNumber: "C-10003", name: "Sam Carter", phone: "410-555-0142", email: "sam.carter@example.com", address: "78 Marina Road, Cordova, MD 21625" };
  const c4 = { id: "c-brooks", customerNumber: "C-10004", name: "Taylor Brooks", phone: "410-555-0199", email: "taylor.brooks@example.com", address: "" };
  const c5 = { id: "c-ellis", customerNumber: "C-10005", name: "Morgan Ellis", phone: "410-555-0177", email: "morgan.ellis@example.com", address: "" };
  const c6 = { id: "c-quinn", customerNumber: "C-10006", name: "Riley Quinn", phone: "410-555-0133", email: "riley.quinn@example.com", address: "" };
  if (customers.length === 0) {
    customers = [c1, c2, c3, c4, c5, c6];
  }

  // Mock Boat + Motor profiles (additive)
  if (boats.length === 0) {
    boats = [
      { id: "b-scout", name: "Scout 185", year: "2018", brand: "Scout", model: "185", size: "18.5 ft", keysCode: "Blue cover", location: "Shop yard", trailerStatus: "On trailer", hullNumber: "SC185-4421", notes: "Dual console, good shape", currentCustomerId: "c-rivera", history: ["c-rivera"] },
      { id: "b-searay", name: "Searay", year: "2008", brand: "Searay", model: "Sundancer", size: "24 ft", keysCode: "", location: "Customer slip", trailerStatus: "In water", hullNumber: "SR24-8801", notes: "Needs bottom paint", currentCustomerId: "c-hale", history: ["c-hale"] },
      { id: "b-path", name: "Pathfinder 2300", year: "2021", brand: "Pathfinder", model: "2300", size: "23 ft", keysCode: "Lockbox 4", location: "Marina", trailerStatus: "On trailer", hullNumber: "PF2300-119", notes: "New electronics", currentCustomerId: "c-carter", history: ["c-carter"] },
      { id: "b-whaler", name: "Boston Whaler 170", year: "2015", brand: "Boston Whaler", model: "170 Montauk", size: "17 ft", keysCode: "", location: "Shop", trailerStatus: "On trailer", hullNumber: "BW170-556", notes: "Center console", currentCustomerId: "c-brooks", history: ["c-brooks"] },
      { id: "b-seahunt", name: "Sea Hunt 21", year: "2019", brand: "Sea Hunt", model: "BX21", size: "21 ft", keysCode: "", location: "Customer", trailerStatus: "In water", hullNumber: "SH21-302", notes: "", currentCustomerId: "c-ellis", history: ["c-ellis"] },
      { id: "b-contender", name: "Contender 25", year: "2016", brand: "Contender", model: "25 Bay", size: "25 ft", keysCode: "Key 2", location: "Yard", trailerStatus: "On trailer", hullNumber: "CT25-778", notes: "Twin setup ready", currentCustomerId: "c-quinn", history: ["c-quinn", "c-hale"] }
    ];
  }
  if (motors.length === 0) {
    motors = [
      { id: "m-f115", year: "2018", brand: "Yamaha", model: "F115", hp: 115, type: "Outboard", prop: "RH", setup: "Single", sn: "6EK-104821", family: "", notes: "Runs clean", currentCustomerId: "c-rivera", currentBoatId: "b-scout", history: ["c-rivera"] },
      { id: "m-merc43", year: "2008", brand: "Mercruiser", model: "4.3L", hp: 190, type: "IO", prop: "RH", setup: "Single", sn: "1A330575", family: "8M9XM04.32VC", notes: "Alpha drive", currentCustomerId: "c-hale", currentBoatId: "b-searay", history: ["c-hale"] },
      { id: "m-yam300", year: "2021", brand: "Yamaha", model: "300", hp: 300, type: "Outboard", prop: "RH", setup: "Single", sn: "6CE-220145", family: "", notes: "V6", currentCustomerId: "c-carter", currentBoatId: "b-path", history: ["c-carter"] },
      { id: "m-merc115", year: "2015", brand: "Mercury", model: "115", hp: 115, type: "Outboard", prop: "LH", setup: "Single", sn: "1B789012", family: "", notes: "", currentCustomerId: "c-brooks", currentBoatId: "b-whaler", history: ["c-brooks"] },
      { id: "m-suz150", year: "2019", brand: "Suzuki", model: "150", hp: 150, type: "Outboard", prop: "RH", setup: "Single", sn: "15001F-334455", family: "", notes: "Four stroke", currentCustomerId: "c-ellis", currentBoatId: "b-seahunt", history: ["c-ellis"] },
      { id: "m-yam300b", year: "2016", brand: "Yamaha", model: "300", hp: 300, type: "Outboard", prop: "RH", setup: "Twin", sn: "6CE-118833", family: "", notes: "Port motor of twin", currentCustomerId: "c-quinn", currentBoatId: "b-contender", history: ["c-quinn"] },
      { id: "m-spare", year: "2012", brand: "Honda", model: "BF90", hp: 90, type: "Outboard", prop: "RH", setup: "Single", sn: "BBBJ-109988", family: "", notes: "Spare / previously on Contender", currentCustomerId: null, currentBoatId: null, history: ["c-quinn"] }
    ];
  }


  if (parts.length === 0) {
  parts = [
    { id: "p1", brand: "LiquiMoly", category: "Motor Oil", productName: "10W-40", qtySize: "1.06 Qt (1 L)", sku: "LOM 20506", upc: "4100420205064", description: "Marine 4 Stroke Motor Oil SAE 10W-40", price: 13.99, qtyOnHand: 0 },
    { id: "p2", brand: "Yamaha", category: "Filter", productName: "Fuel Filter", qtySize: "1", sku: "18-7844", upc: "", description: "Fuel filter (Sierra)", price: 0, qtyOnHand: 0 },
    { id: "p3", brand: "Generic", category: "Gear Oil", productName: "80W-90", qtySize: "1 qt", sku: "", upc: "", description: "Gear Oil 80w-90", price: 0, qtyOnHand: 0 },
    { id: "p4", brand: "Generic", category: "Motor Oil", productName: "10W-40", qtySize: "1 qt", sku: "", upc: "", description: "Motor Oil 10w-40", price: 0, qtyOnHand: 0 },
    { id: "p5", brand: "Sta-Bil", category: "Additive", productName: "Stabil", qtySize: "10 oz", sku: "", upc: "", description: "Fuel Stabilizer", price: 0, qtyOnHand: 0 },
    { id: "p6", brand: "Mercruiser", category: "Trim", productName: "Trim Hose", qtySize: "1", sku: "182116", upc: "", description: "Trim Hose", price: 0, qtyOnHand: 0 },
    { id: "p7", brand: "Mercruiser", category: "Anode", productName: "Zinc Kit", qtySize: "Alpha-One Gen II", sku: "", upc: "", description: "Alpha-One Gen II Zinc Kit", price: 0, qtyOnHand: 0 },
    { id: "p8", brand: "Generic", category: "Impeller", productName: "Water Pump Kit", qtySize: "1", sku: "", upc: "", description: "Water pump kit", price: 0, qtyOnHand: 0 },
    { id: "p9", brand: "LiquiMoly", category: "Motor Oil", productName: "10W-30", qtySize: "1.06 Qt (1 L)", sku: "LOM 20520", upc: "4100420205200", description: "Marine 4 Stroke Motor Oil SAE 10W-30", price: 14.99, qtyOnHand: 0 },
    { id: "p10", brand: "Quicksilver", category: "Motor Oil", productName: "25W-40", qtySize: "1 qt", sku: "", upc: "", description: "Premium Plus 25W-40", price: 0, qtyOnHand: 0 },
    { id: "p11", brand: "Sierra", category: "Filter", productName: "Oil Filter", qtySize: "1", sku: "18-7902", upc: "", description: "Oil filter (Yamaha/Merc common)", price: 0, qtyOnHand: 0 },
    { id: "p12", brand: "Sierra", category: "Filter", productName: "Fuel Filter", qtySize: "1", sku: "18-79809", upc: "808282277413", description: "27 micron fuel filter Yamaha F150+", price: 0, qtyOnHand: 0 },
    { id: "p13", brand: "NGK", category: "Electrical", productName: "Spark Plug", qtySize: "DCPR6E", sku: "", upc: "", description: "Common outboard plug", price: 0, qtyOnHand: 0 },
    { id: "p14", brand: "Generic", category: "Anode", productName: "Zinc Anode", qtySize: "1", sku: "", upc: "", description: "Sacrificial zinc", price: 0, qtyOnHand: 0 },
    { id: "p15", brand: "Sea Foam", category: "Additive", productName: "Motor Treatment", qtySize: "16 oz", sku: "", upc: "", description: "Fuel system cleaner", price: 0, qtyOnHand: 0 },
    { id: "p16", brand: "Sierra", category: "Impeller", productName: "Water Pump Impeller", qtySize: "Yamaha common", sku: "18-3071", upc: "", description: "Impeller for Yamaha V4/V6", price: 0, qtyOnHand: 0 },
    { id: "p17", brand: "LiquiMoly", category: "Gear Oil", productName: "85W-90", qtySize: "1.06 Qt (1 L)", sku: "LOM 20536", upc: "", description: "Marine High Performance Gear Oil SAE 85W-90", price: 19.99, qtyOnHand: 0 },
    { id: "p18", brand: "LiquiMoly", category: "Gear Oil", productName: "75W-90", qtySize: "1.06 Qt (1 L)", sku: "LOM 20538", upc: "", description: "Marine Fully Synthetic Gear Oil GL4/GL5 SAE 75W-90", price: 32.97, qtyOnHand: 0 },
    { id: "p19", brand: "LiquiMoly", category: "Motor Oil", productName: "25W-40", qtySize: "1.06 Qt (1 L)", sku: "LOM 20546", upc: "", description: "Marine 4 Stroke Motor Oil SAE 25W-40 Synthetic Blend", price: 15.49, qtyOnHand: 0 },
    { id: "p20", brand: "LiquiMoly", category: "Motor Oil", productName: "PWC 10W-40", qtySize: "1.06 Qt (1 L)", sku: "LOM 20528", upc: "", description: "Marine PWC Oil SAE 10W-40", price: 15.99, qtyOnHand: 0 }
  ]
  };

  if (needsJobs) {
  jobs = [
    {
      id: "j-rivera",
      punchId: "nachoparrot1012",
      jobNumber: "J-10001",
      customerId: c1.id,
      customerName: c1.name,
      customerNumber: c1.customerNumber,
      boat: "Scout 185",
      motor: "Yamaha F115",
      year: "",
      sn: "",
      family: "",
      received: "2026-10-12",
      status: "Needs Approval",
      workGroups: ["Winterize", "Service"],
      labor: [
        { hours: 2, desc: "Winterize Labor" },
        { hours: 1, desc: "Snap Labor" },
        { hours: 3, desc: "Electronic Labor" }
      ],
      services: [],
      parts: [
        { qty: 1, desc: "18-7844 fuel filter", price: 0 },
        { qty: 1, desc: "Gear Oil 80w-90 (qt)", price: 0 },
        { qty: 4, desc: "Motor Oil 10w-40 (qt)", price: 0 },
        { qty: 1, desc: "Stabil 10oz", price: 0 },
        { qty: 13, desc: "Cover Snaps (Female-10 Male-3)", price: 0 },
        { qty: 1, desc: "Echomap 54cv & GT20", price: 0 }
      ],
      created: "2026-10-12T12:00:00Z"
    },
    {
      id: "j-hale",
      punchId: "pizzamonkey1022",
      jobNumber: "J-10002",
      customerId: c2.id,
      customerName: c2.name,
      customerNumber: c2.customerNumber,
      boat: "Searay",
      motor: "Mercruiser 4.3L",
      year: "July 2008",
      sn: "1A330575",
      family: "8M9XM04.32VC",
      received: "2026-10-22",
      status: "Needs Parts",
      workGroups: ["Repair", "Winterize"],
      labor: [
        { hours: 4, desc: "winterize" },
        { hours: 3, desc: "ram" },
        { hours: 2, desc: "water pump" }
      ],
      services: [
        { amount: 125, desc: "haul out" },
        { amount: 10, desc: "2 Gal Oil Disposal ($5/gal)" }
      ],
      parts: [
        { qty: 2, desc: "Gear oil (qt change)", price: 0 },
        { qty: 5, desc: "Engine oil 25w-40 (qt change)", price: 0 },
        { qty: 1, desc: "Oil filter", price: 0 },
        { qty: 1, desc: "Water separator filter", price: 0 },
        { qty: 3, desc: "Antifreeze (Gallon)", price: 0 },
        { qty: 2, desc: "Trim Hose 182116", price: 0 },
        { qty: 1, desc: "182114 & 182115", price: 0 },
        { qty: 2, desc: "Trim Cylinder", price: 0 },
        { qty: 1, desc: "Water pump kit", price: 0 },
        { qty: 1, desc: "Trim Fluid 1qt", price: 0 },
        { qty: 1, desc: "Alpha-One Gen II Zinc Kit", price: 0 },
        { qty: 1, desc: "Stabil 1 bottle", price: 0 },
        { qty: 1, desc: "Fogging Oil 1 can", price: 0 },
        { qty: 1, desc: "Miscellaneous", price: 0 }
      ],
      created: "2026-10-22T12:00:00Z"
    },
    {
      id: "j-carter",
      punchId: "waffleotter1114",
      jobNumber: "J-10003",
      customerId: "c-carter",
      customerName: "Sam Carter",
      customerNumber: "C-10003",
      boat: "Pathfinder 2300",
      motor: "Yamaha 300",
      received: "2026-11-14",
      status: "Needs Scheduled",
      workGroups: ["Service", "Oil Change"],
      labor: [{ hours: 2, desc: "Oil change" }],
      services: [],
      parts: [],
      created: "2026-11-14T10:00:00Z"
    },
    {
      id: "j-brooks",
      punchId: "tacofox1118",
      jobNumber: "J-10004",
      customerId: "c-brooks",
      customerName: "Taylor Brooks",
      customerNumber: "C-10004",
      boat: "Boston Whaler 170",
      motor: "Mercury 115",
      received: "2026-11-10",
      status: "Active - Jeremy 9am",
      workGroups: ["Diagnose", "Repair", "Sea Trial"],
      labor: [{ hours: 4, desc: "Lower unit" }],
      services: [],
      parts: [],
      created: "2026-11-10T09:00:00Z"
    },
    {
      id: "j-ellis",
      punchId: "burgerllama1105",
      jobNumber: "J-10005",
      customerId: "c-ellis",
      customerName: "Morgan Ellis",
      customerNumber: "C-10005",
      boat: "Sea Hunt 21",
      motor: "Suzuki 150",
      received: "2026-11-05",
      status: "Needs Invoiced",
      workGroups: ["Service"],
      labor: [{ hours: 3, desc: "Annual service" }],
      services: [],
      parts: [],
      created: "2026-11-05T14:00:00Z"
    },
    {
      id: "j-quinn",
      punchId: "donutwhale1028",
      jobNumber: "J-10006",
      customerId: "c-quinn",
      customerName: "Riley Quinn",
      customerNumber: "C-10006",
      boat: "Contender 25",
      motor: "Yamaha 300",
      received: "2026-10-28",
      status: "Done, Waiting Payment",
      workGroups: ["Install", "Sea Trial"],
      labor: [{ hours: 5, desc: "Full service" }],
      services: [],
      parts: [],
      created: "2026-10-28T11:00:00Z"
    }
  ];
  save();

  }
}

function mergeCatalog() {
  const master = [
    { id: "p1", brand: "LiquiMoly", category: "Motor Oil", productName: "10W-40", qtySize: "1.06 Qt (1 L)", sku: "LOM 20506", upc: "4100420205064", description: "Marine 4 Stroke Motor Oil SAE 10W-40", price: 13.99, qtyOnHand: 0 },
    { id: "p2", brand: "Yamaha", category: "Filter", productName: "Fuel Filter", qtySize: "1", sku: "18-7844", upc: "", description: "Fuel filter (Sierra)", price: 0, qtyOnHand: 0 },
    { id: "p3", brand: "Generic", category: "Gear Oil", productName: "80W-90", qtySize: "1 qt", sku: "", upc: "", description: "Gear Oil 80w-90", price: 0, qtyOnHand: 0 },
    { id: "p4", brand: "Generic", category: "Motor Oil", productName: "10W-40", qtySize: "1 qt", sku: "", upc: "", description: "Motor Oil 10w-40", price: 0, qtyOnHand: 0 },
    { id: "p5", brand: "Sta-Bil", category: "Additive", productName: "Stabil", qtySize: "10 oz", sku: "", upc: "", description: "Fuel Stabilizer", price: 0, qtyOnHand: 0 },
    { id: "p6", brand: "Mercruiser", category: "Trim", productName: "Trim Hose", qtySize: "1", sku: "182116", upc: "", description: "Trim Hose", price: 0, qtyOnHand: 0 },
    { id: "p7", brand: "Mercruiser", category: "Anode", productName: "Zinc Kit", qtySize: "Alpha-One Gen II", sku: "", upc: "", description: "Alpha-One Gen II Zinc Kit", price: 0, qtyOnHand: 0 },
    { id: "p8", brand: "Generic", category: "Impeller", productName: "Water Pump Kit", qtySize: "1", sku: "", upc: "", description: "Water pump kit", price: 0, qtyOnHand: 0 },
    { id: "p9", brand: "LiquiMoly", category: "Motor Oil", productName: "10W-30", qtySize: "1.06 Qt (1 L)", sku: "LOM 20520", upc: "4100420205200", description: "Marine 4 Stroke Motor Oil SAE 10W-30", price: 14.99, qtyOnHand: 0 },
    { id: "p10", brand: "Quicksilver", category: "Motor Oil", productName: "25W-40", qtySize: "1 qt", sku: "", upc: "", description: "Premium Plus 25W-40", price: 0, qtyOnHand: 0 },
    { id: "p11", brand: "Sierra", category: "Filter", productName: "Oil Filter", qtySize: "1", sku: "18-7902", upc: "", description: "Oil filter (Yamaha/Merc common)", price: 0, qtyOnHand: 0 },
    { id: "p12", brand: "Sierra", category: "Filter", productName: "Fuel Filter", qtySize: "1", sku: "18-79809", upc: "808282277413", description: "27 micron fuel filter Yamaha F150+", price: 0, qtyOnHand: 0 },
    { id: "p13", brand: "NGK", category: "Electrical", productName: "Spark Plug", qtySize: "DCPR6E", sku: "", upc: "", description: "Common outboard plug", price: 0, qtyOnHand: 0 },
    { id: "p14", brand: "Generic", category: "Anode", productName: "Zinc Anode", qtySize: "1", sku: "", upc: "", description: "Sacrificial zinc", price: 0, qtyOnHand: 0 },
    { id: "p15", brand: "Sea Foam", category: "Additive", productName: "Motor Treatment", qtySize: "16 oz", sku: "", upc: "", description: "Fuel system cleaner", price: 0, qtyOnHand: 0 },
    { id: "p16", brand: "Sierra", category: "Impeller", productName: "Water Pump Impeller", qtySize: "Yamaha common", sku: "18-3071", upc: "", description: "Impeller for Yamaha V4/V6", price: 0, qtyOnHand: 0 },
    { id: "p17", brand: "LiquiMoly", category: "Gear Oil", productName: "85W-90", qtySize: "1.06 Qt (1 L)", sku: "LOM 20536", upc: "", description: "Marine High Performance Gear Oil SAE 85W-90", price: 19.99, qtyOnHand: 0 },
    { id: "p18", brand: "LiquiMoly", category: "Gear Oil", productName: "75W-90", qtySize: "1.06 Qt (1 L)", sku: "LOM 20538", upc: "", description: "Marine Fully Synthetic Gear Oil GL4/GL5 SAE 75W-90", price: 32.97, qtyOnHand: 0 },
    { id: "p19", brand: "LiquiMoly", category: "Motor Oil", productName: "25W-40", qtySize: "1.06 Qt (1 L)", sku: "LOM 20546", upc: "", description: "Marine 4 Stroke Motor Oil SAE 25W-40 Synthetic Blend", price: 15.49, qtyOnHand: 0 },
    { id: "p20", brand: "LiquiMoly", category: "Motor Oil", productName: "PWC 10W-40", qtySize: "1.06 Qt (1 L)", sku: "LOM 20528", upc: "", description: "Marine PWC Oil SAE 10W-40", price: 15.99, qtyOnHand: 0 }
  ];
  let added = 0;
  master.forEach(m => {
    const existing = parts.find(p => (p.sku && p.sku === m.sku) || (p.brand === m.brand && p.productName === m.productName && p.qtySize === m.qtySize));
    if (!existing) {
      parts.push({...m, id: m.id || ("p" + Date.now() + Math.random().toString(36).slice(2,4))});
      added++;
    } else if ((!existing.price || existing.price == 0) && m.price) {
      Object.assign(existing, {price: m.price, upc: m.upc || existing.upc, sku: m.sku || existing.sku, description: m.description || existing.description});
    }
  });
  if (added) save();
  dedupeParts();
}

function resetSeed() {
  if (confirm("Clear everything and reload example jobs, customers, boats, and motors?")) {
    localStorage.removeItem("aom_jobs");
    localStorage.removeItem("aom_customers");
    localStorage.removeItem("aom_boats");
    localStorage.removeItem("aom_motors");
    localStorage.removeItem("aom_parts");
    jobs = [];
    customers = [];
    boats = [];
    motors = [];
    parts = [];
    seedExamples();
    show('home');
  }
}

// Always ensure seed jobs exist for demo
if (!jobs.length) {
  seedExamples();
}
// Ensure boat/motor profiles exist even if jobs already present
if (boats.length === 0 || motors.length === 0) {
  seedExamples();
}

try { mergeCatalog(); } catch(e) { console.warn("mergeCatalog skipped", e); }
try { dedupeParts(); } catch(e) { console.warn("dedupeParts skipped", e); }

function setActiveNav(view) {
  ["home","company","board","archive","customers","parts"].forEach(v => {
    const el = document.getElementById("nav-" + v);
    if (el) el.classList.toggle("active", view === v);
  });
}


function toggleAddMenu() {
  const m = document.getElementById("addMenu");
  if (!m) return;
  m.style.display = m.style.display === "none" ? "block" : "none";
}

function show(view, id) {
  currentView = view;
  setActiveNav(view);
  const app = document.getElementById("app");
  if (view === "home") app.innerHTML = renderHome();
  if (view === "company") app.innerHTML = renderCompany();
  if (view === "archive") app.innerHTML = renderArchive();
  if (view === "board") app.innerHTML = renderBoard();
  if (view === "new") app.innerHTML = renderNew();
  if (view === "job") app.innerHTML = renderJob(id);
  if (view === "customers") app.innerHTML = renderCustomers();
  if (view === "newcustomer") app.innerHTML = renderNewCustomer();
  if (view === "customer") app.innerHTML = renderCustomer(id);
  if (view === "parts") app.innerHTML = renderParts();
  if (view === "part") app.innerHTML = renderPart(id);
  if (view === "newpart") app.innerHTML = renderNewPart();
  if (view === "newboat") app.innerHTML = renderNewBoat(id);
  if (view === "boat") app.innerHTML = renderBoat(id);
  if (view === "newmotor") app.innerHTML = renderNewMotor(id);
  if (view === "motor") app.innerHTML = renderMotor(id);
}

function punchLabel(j) {
  return j.punchId || j.id.slice(-6);
}

function statusSelected(jobStatus, option) {
  const s = jobStatus || "";
  if (s === option) return true;
  if (option === "Active" && s.startsWith("Active") && !STATUSES.includes(s)) return true;
  return false;
}

function needsPrice(item) {
  return !parseFloat(item && item.price);
}

function partKey(p) {
  const sku = (p.sku || "").trim().toLowerCase();
  if (sku) return "sku:" + sku;
  return "n:" + [(p.brand || ""), (p.productName || ""), (p.qtySize || "")].map(x => x.trim().toLowerCase()).join("|");
}

function dedupeParts() {
  const seen = new Map();
  const out = [];
  parts.forEach(p => {
    const key = partKey(p);
    if (!seen.has(key)) {
      seen.set(key, p);
      out.push(p);
    } else {
      const keep = seen.get(key);
      if ((!keep.sku && p.sku) || ((!keep.price || keep.price == 0) && p.price)) {
        Object.assign(keep, {
          sku: keep.sku || p.sku,
          upc: keep.upc || p.upc,
          price: keep.price || p.price,
          description: keep.description || p.description,
          qtySize: keep.qtySize || p.qtySize,
          category: keep.category || p.category
        });
      }
    }
  });
  if (out.length !== parts.length) {
    parts = out;
    save();
  }
  return parts;
}

function jobLabel(j) {
  return displayJobNumber(j) || "—";
}



function jobAmount(j) {
  const laborTotal = (j.labor || []).reduce((s, l) => s + (parseFloat(l.hours) || 0) * RATES.tech, 0);
  const serviceTotal = (j.services || []).reduce((s, l) => s + (parseFloat(l.qty) || 1) * (parseFloat(l.amount) || 0), 0);
  const partsTotal = (j.parts || []).reduce((s, l) => s + (parseFloat(l.qty) || 0) * (parseFloat(l.price) || 0), 0);
  return laborTotal + serviceTotal + partsTotal;
}

function jobLaborHours(j) {
  return (j.labor || []).reduce((s, l) => s + (parseFloat(l.hours) || 0), 0);
}

function money(n) {
  return "$" + (Number(n) || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function canonicalStatus(status) {
  const s = status || "Needs Approval";
  if (STATUSES.includes(s)) return s;
  if (s.startsWith("Active")) return "Active";
  const hit = STATUSES.find(opt => s.includes(opt));
  return hit || s;
}

function daysSince(dateStr) {
  if (!dateStr) return null;
  const d = new Date(dateStr + "T00:00:00");
  if (isNaN(d)) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((today - d) / 86400000);
}

function statusColor(status) {
  status = status || "";
  if (status.includes("Needs Approval") || status.includes("Active")) return "#C41E3A";
  if (status.includes("Needs Parts")) return "#B8860B";
  if (status.includes("Needs Scheduled")) return "#1A56A0";
  return "#0B1F3A";
}

function openPipeline(status) {
  show("board");
  setTimeout(() => { if (typeof filterByStatusChip === "function") filterByStatusChip(status || ""); }, 0);
}

function hubComing(name) {
  if (name === "TimeChex") {
    alert("TimeChex will connect here. The CRM is the shop hub — timesheet hours will roll up to jobs and this command center.");
  } else if (name === "ShopChex") {
    alert("ShopChex will connect here. The 4D calendar will show these jobs on the shop yard.");
  } else {
    alert(name + " will connect here.");
  }
}

const PIPELINE = [
  { key: "Needs Approval", label: "Approval", hint: "Estimates waiting", tone: "danger" },
  { key: "Needs Parts", label: "Parts", hint: "Held for parts", tone: "gold" },
  { key: "Needs Scheduled", label: "To Schedule", hint: "Ready to book", tone: "blue" },
  { key: "Active", label: "Active", hint: "On the floor", tone: "danger" },
  { key: "Needs Invoiced", label: "To Invoice", hint: "Work finished", tone: "navy" },
  { key: "Done, Waiting Payment", label: "Awaiting Pay", hint: "Invoice out", tone: "navy" }
];

function renderHome() {
  const openJobs = jobs.filter(j => canonicalStatus(j.status) !== "Done, Archived" && !(j.status || "").startsWith("Done, Archived"));
  const invoiceJobs = openJobs.filter(j => {
    const s = canonicalStatus(j.status);
    return s === "Needs Invoiced" || s === "Done, Waiting Payment";
  });
  const pipelineValue = openJobs.reduce((s, j) => s + jobAmount(j), 0);
  const invoiceValue = invoiceJobs.reduce((s, j) => s + jobAmount(j), 0);
  const laborHours = openJobs.reduce((s, j) => s + jobLaborHours(j), 0);
  const pricedParts = parts.filter(p => !needsPrice(p)).length;
  const unpricedParts = parts.filter(needsPrice).length;
  const unpricedJobLines = openJobs.reduce((s, j) => s + (j.parts || []).filter(needsPrice).length, 0);

  const attention = [];
  openJobs.forEach(j => {
    const s = canonicalStatus(j.status);
    if (s === "Needs Approval") attention.push({ j, why: "Waiting on approval", tone: "danger" });
    else if (s === "Needs Parts") attention.push({ j, why: "Waiting on parts", tone: "gold" });
    else if (s === "Done, Waiting Payment") {
      const days = daysSince(j.received);
      const overdue = days != null && days >= 14;
      attention.push({
        j,
        why: overdue
          ? `Payment overdue · ${days} days since received`
          : "Waiting on payment",
        tone: overdue ? "danger" : "navy"
      });
    }
  });

  const onFloor = openJobs.filter(j => canonicalStatus(j.status) === "Active");
  const unscheduled = openJobs.filter(j => canonicalStatus(j.status) === "Needs Scheduled");

  // Named tech assignments only when the job status itself carries a name (e.g. "Active - Jeremy 9am")
  const assignments = onFloor.map(j => {
    const extra = (j.status || "").replace(/^Active\s*-?\s*/i, "").trim();
    return extra && extra.toLowerCase() !== "active" ? { j, note: extra } : { j, note: "" };
  });

  const pipeHtml = PIPELINE.map(col => {
    const list = openJobs.filter(j => canonicalStatus(j.status) === col.key);
    const total = list.reduce((s, j) => s + jobAmount(j), 0);
    const names = list.slice(0, 2).map(j => {
      const boat = j.boat ? ` · ${j.boat}` : "";
      return `<div class="pipe-job" onclick="event.stopPropagation(); show('job','${j.id}')">${j.customerName || "—"}${boat}</div>`;
    }).join("") + (list.length > 2 ? `<div class="pipe-job muted">+${list.length - 2} more</div>` : "");
    return `<div class="pipe-col ${col.tone}" onclick="openPipeline('${col.key}')">
      <div class="pipe-label">${col.label}</div>
      <div class="pipe-count">${list.length}</div>
      <div class="pipe-money">${money(total)}</div>
      <div class="pipe-hint">${col.hint}</div>
      ${names || `<div class="pipe-job muted">None right now</div>`}
    </div>`;
  }).join("");

  const attentionHtml = attention.length ? attention.map(({ j, why, tone }) => `
    <div class="hub-row" onclick="show('job','${j.id}')">
      <div class="hub-row-main">
        <div class="who">${j.customerName || "—"} <span class="job-no">${jobLabel(j)}</span></div>
        <div class="meta-line">${j.boat || "No boat"} · ${j.motor || ""}</div>
        <div class="hub-why ${tone}">${why}</div>
      </div>
      <div class="hub-row-side">
        <span class="status-pill" style="background:${statusColor(j.status)}">${j.status || ""}</span>
        <div class="hub-amt">${money(jobAmount(j))}</div>
      </div>
    </div>`).join("") : `<p class="muted-copy">Nothing needs attention right now.</p>`;

  const floorHtml = onFloor.length ? onFloor.map(j => {
    const extra = (j.status || "").replace(/^Active\s*-?\s*/i, "").trim();
    const note = extra && extra.toLowerCase() !== "active" ? extra : "On the floor";
    return `<div class="hub-row" onclick="show('job','${j.id}')">
      <div class="hub-row-main">
        <div class="who">${j.customerName || "—"} <span class="job-no">${jobLabel(j)}</span></div>
        <div class="meta-line">${j.boat || "No boat"} · ${j.motor || ""}</div>
        <div class="hub-why">${note}</div>
      </div>
    </div>`;
  }).join("") : `<p class="muted-copy">No jobs marked Active.</p>`;

  const unscheduledHtml = unscheduled.length ? unscheduled.map(j => `
    <div class="hub-row" onclick="show('job','${j.id}')">
      <div class="hub-row-main">
        <div class="who">${j.customerName || "—"} <span class="job-no">${jobLabel(j)}</span></div>
        <div class="meta-line">${j.boat || "No boat"} · ${j.motor || ""}</div>
        <div class="hub-why">Needs to be scheduled</div>
      </div>
    </div>`).join("") : `<p class="muted-copy">No jobs waiting to be scheduled.</p>`;

  const named = assignments.filter(a => a.note);
  const namedHtml = named.length ? named.map(({ j, note }) => `
    <div class="hub-row" onclick="show('job','${j.id}')">
      <div class="hub-row-main">
        <div class="who">${note}</div>
        <div class="meta-line">${j.customerName || "—"} · ${jobLabel(j)} · ${jobLaborHours(j)} hrs on the job</div>
      </div>
    </div>`).join("") : `<p class="muted-copy">No technician names are on a job status yet.</p>`;

  return `
  <div class="dash hub">
    <div class="dash-hero">
      <div class="page-kicker">American Outboard Motors · Cordova, MD</div>
      <h2>Shop Command Center</h2>
      <p class="page-sub">${openJobs.length} open job${openJobs.length === 1 ? "" : "s"} on the board · <button class="text-link" onclick="show('new')">New estimate</button> · <button class="text-link" onclick="show('parts')">Find a part</button> · <button class="text-link" onclick="show('customers')">Customers</button></p>
    </div>

    <div class="stat-grid hub-kpis">
      <div class="stat-card clickable" onclick="show('board')">
        <div class="stat-value">${openJobs.length}</div>
        <div class="stat-label">Open Jobs</div>
      </div>
      <div class="stat-card">
        <div class="stat-value money">${money(pipelineValue)}</div>
        <div class="stat-label">Work on the Books</div>
      </div>
      <div class="stat-card clickable" onclick="openPipeline('Needs Invoiced')">
        <div class="stat-value money">${money(invoiceValue)}</div>
        <div class="stat-label">Open Invoices</div>
        <div class="stat-note">${invoiceJobs.length} job${invoiceJobs.length === 1 ? "" : "s"} to invoice or collect</div>
      </div>
      <div class="stat-card gold clickable" onclick="show('parts')">
        <div class="stat-value">${unpricedParts}</div>
        <div class="stat-label">Parts Need a Price</div>
        <div class="stat-note">${pricedParts} priced in the catalog${unpricedJobLines ? ` · ${unpricedJobLines} unpriced job lines` : ""}</div>
      </div>
    </div>

    <div class="pipe-head">
      <h3>Job pipeline</h3>
      <span>Counts and totals from current jobs</span>
    </div>
    <div class="pipeline">${pipeHtml}</div>

    <div class="hub-grid">
      <div class="panel">
        <div class="panel-head">
          <h3>Needs attention</h3>
          <button class="panel-link" onclick="show('board')">Open jobs</button>
        </div>
        ${attentionHtml}
      </div>

      <div class="panel">
        <div class="panel-head">
          <h3>Shop floor</h3>
          <span class="coming-tag">ShopChex calendar coming</span>
        </div>
        <p class="panel-note">A live week view will come from ShopChex. What you see here is pulled from job status, not a calendar.</p>
        <div class="hub-subhead">On the floor</div>
        ${floorHtml}
        <div class="hub-subhead">Waiting to be scheduled</div>
        ${unscheduledHtml}
      </div>

      <div class="panel">
        <div class="panel-head">
          <h3>Shop labor</h3>
          <span class="coming-tag">TimeChex hours coming</span>
        </div>
        <p class="panel-note">Live technician clocks will come from TimeChex. Hours below are already entered on the jobs.</p>
        <div class="labor-stats">
          <div><strong>${laborHours % 1 ? laborHours.toFixed(1) : laborHours}</strong><span>hrs on open jobs</span></div>
          <div><strong>${money(openJobs.reduce((s, j) => s + (j.labor || []).reduce((a, l) => a + (parseFloat(l.hours) || 0) * RATES.tech, 0), 0))}</strong><span>labor value at shop rates</span></div>
        </div>
        <div class="hub-subhead">Named on a job</div>
        ${namedHtml}
      </div>
    </div>
  </div>`;
}


function renderCompany() {
  const co = JSON.parse(localStorage.getItem("aom_company") || "{}");
  return `
  <div style="max-width:760px">
    <div class="page-head"><h2>Company</h2></div>
    <div class="panel" style="margin-bottom:1.1rem">
      <div class="panel-head"><h3>Document header info</h3></div>
      <div class="info-grid">
        <div><strong>Business Name</strong>${co.businessName || "American Outboard Motors"}</div>
        <div><strong>Phone</strong>${co.phone || '<span class="placeholder-hint">Add a phone number</span>'}</div>
        <div><strong>Email</strong>${co.email || '<span class="placeholder-hint">Add an email address</span>'}</div>
        <div><strong>Address</strong>${co.address || "12611 Ocean Gateway, Cordova, MD 21625"}</div>
      </div>
      <button class="btn" style="margin-top:1rem" onclick="editCompany()">Edit Company Info</button>
    </div>
    <h3 class="panel-head" style="display:block;margin:0 0 0.6rem;color:var(--navy);font-weight:800">Admin</h3>
    <div class="shortcut-list" style="display:grid;grid-template-columns:1fr 1fr;gap:0.4rem">
      <button class="btn secondary" onclick="show('customers')">Customers</button>
      <button class="btn secondary" onclick="show('parts')">Parts</button>
      <button class="btn secondary" onclick="alert('Employees — coming with timesheet cut')">Employees</button>
      <button class="btn secondary" onclick="alert('Timesheets — TimeChex link coming')">Timesheets</button>
      <button class="btn secondary" onclick="show('archive')">Archive</button>
      <button class="btn secondary" onclick="show('board')">Jobs</button>
    </div>
  </div>`;
}

function editCompany() {
  const co = JSON.parse(localStorage.getItem("aom_company") || "{}");
  const businessName = prompt("Business Name", co.businessName || "American Outboard Motors");
  if (businessName === null) return;
  const phone = prompt("Phone", co.phone || "");
  const email = prompt("Email", co.email || "");
  const address = prompt("Address", co.address || "12611 Ocean Gateway, Cordova, MD 21625");
  localStorage.setItem("aom_company", JSON.stringify({ businessName, phone, email, address }));
  show("company");
}

function renderArchive() {
  const archivedJobs = jobs.filter(j => (j.status || "").startsWith("Done, Archived") || (j.status || "").includes("Archived"));
  const jobRows = archivedJobs.map(j => `<tr onclick="show('job','${j.id}')" style="cursor:pointer"><td>${jobLabel(j)}</td><td>${j.customerName || "—"}</td><td>${j.boat || ""}</td><td>${j.status || ""}</td></tr>`).join("") || `<tr><td colspan="4" style="color:#666">No archived jobs yet.</td></tr>`;
  return `
  <div>
    <div class="page-head"><h2>Archive</h2></div>
    <h3 style="color:var(--navy);font-size:0.95rem;margin:0 0 0.5rem;font-weight:800">Archived jobs / invoices</h3>
    <table class="data-table" style="margin-bottom:1rem">
      <thead><tr><th>Job</th><th>Customer</th><th>Boat</th><th>Status</th></tr></thead>
      <tbody>${jobRows}</tbody>
    </table>
    <p style="color:#666;font-size:13px">Customers and parts archive views will land with the next admin cut. Mark a job Done, Archived to see it here.</p>
  </div>`;
}

function renderBoard() {
  if (!jobs.length) return `<div class="section"><h2>No open jobs yet</h2><p>Use New to start an estimate.</p></div>`;

  const openJobs = jobs.filter(j => !(j.status || "").startsWith("Done, Archived"));
  const needsApproval = openJobs.filter(j => (j.status || "").includes("Needs Approval")).length;
  const needsParts = openJobs.filter(j => (j.status || "").includes("Needs Parts")).length;
  const needsScheduled = openJobs.filter(j => (j.status || "").includes("Needs Scheduled")).length;
  const active = openJobs.filter(j => (j.status || "").includes("Active")).length;
  const needsInvoice = openJobs.filter(j => (j.status || "").includes("Needs Invoiced")).length;

  // Group open jobs by normalized customer name so same name always stacks
  // even when New Quote created a duplicate customerId
  const groups = new Map();
  openJobs.forEach(j => {
    const key = (j.customerName || j.customerId || "unknown").toString().trim().toLowerCase();
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(j);
  });

  function badgeColor(status) {
    status = status || "";
    if (status.includes("Needs Approval")) return "#C41E3A";
    if (status.includes("Needs Parts")) return "#B8860B";
    if (status.includes("Needs Scheduled")) return "#1A56A0";
    if (status.includes("Active")) return "#C41E3A";
    if (status.includes("Needs Invoiced")) return "#0B1F3A";
    if (status.startsWith("Done")) return "#5A6A7C";
    return "#0B1F3A";
  }

  function renderSingleCard(j) {
    const status = j.status || "Needs Approval";
    const color = badgeColor(status);
    const search = (j.customerName + " " + (j.boat||"") + " " + (j.motor||"") + " " + status + " " + (j.workGroups||[]).join(" ")).toLowerCase();
    return `<div class="job-row" data-search="${search}" onclick="show('job','${j.id}')" style="border-left-color:${color}">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem">
        <div style="flex:1;min-width:0">
          <div style="font-weight:800;font-size:1.05rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${j.customerName || "—"}</div>
          <div style="font-size:11px;font-weight:700;color:#002868;margin-top:0.05rem;letter-spacing:0.3px">${jobLabel(j)}</div>
          <div style="font-size:13px;color:#444;margin-top:0.1rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${j.boat || "No boat"} · ${j.motor || ""}</div>
          ${j.workGroups && j.workGroups.length ? `<div style="margin-top:0.2rem;font-size:12px;font-weight:700;color:#002868;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${j.workGroups.join(" · ")}</div>` : ""}
        </div>
        <span class="status-pill" style="background:${color};flex-shrink:0">${status}</span>
      </div>
    </div>`;
  }

  function renderGroup(customerKey, list) {
    if (list.length === 1) return renderSingleCard(list[0]);

    const first = list[0];
    const name = first.customerName || "Unknown";
    const allSearch = list.map(j => (j.customerName + " " + (j.boat||"") + " " + (j.motor||"") + " " + (j.status||"") + " " + (j.workGroups||[]).join(" ")).toLowerCase()).join(" | ");
    const gid = "g-" + Math.random().toString(36).slice(2, 8);

    const nested = list.map(j => {
      const status = j.status || "Needs Approval";
      const color = badgeColor(status);
      return `<div class="nested-job" onclick="event.stopPropagation(); show('job','${j.id}')" style="border-left:4px solid ${color};padding:0.45rem 0.6rem;margin:0.15rem 0;background:#fafafa;border-radius:4px;cursor:pointer">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:0.4rem">
          <div style="flex:1;min-width:0">
            <div style="font-size:11px;font-weight:700;color:#002868;letter-spacing:0.3px">${jobLabel(j)}</div>
            <div style="font-size:13px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${j.boat || "No boat"} · ${j.motor || ""}</div>
            ${j.workGroups && j.workGroups.length ? `<div style="font-size:11px;font-weight:700;color:#002868;margin-top:0.1rem">${j.workGroups.join(" · ")}</div>` : ""}
          </div>
          <span class="status-pill" style="background:${color};flex-shrink:0;font-size:10px">${status}</span>
        </div>
      </div>`;
    }).join("");

    // Collapsed summary: name + status chips + boat hint
    const statusPriority = ["Needs Approval", "Needs Parts", "Needs Scheduled", "Active", "Needs Invoiced", "Done, Waiting Payment", "Done, Needs Picked Up"];
    const uniqueStatuses = [...new Set(list.map(j => j.status || "Needs Approval"))];
    uniqueStatuses.sort((a, b) => {
      const ia = statusPriority.findIndex(s => a.includes(s));
      const ib = statusPriority.findIndex(s => b.includes(s));
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });
    const statusSummary = uniqueStatuses.slice(0, 2).map(s => {
      const color = badgeColor(s);
      const short = s.replace("Needs ", "").replace("Done, ", "");
      return `<span style="font-size:10px;font-weight:700;background:${color};color:#fff;padding:0.1rem 0.35rem;border-radius:8px;white-space:nowrap">${short}</span>`;
    }).join(" ");
    const boats = [...new Set(list.map(j => j.boat || "No boat"))];
    const boatHint = boats.length === 1 ? boats[0] : `${boats.length} boats`;

    return `<div class="job-group" data-search="${allSearch}" style="background:#fff;border:2px solid #002868;border-radius:8px;padding:0.5rem 0.6rem;box-shadow:0 1px 4px rgba(0,40,104,0.1)">
      <div onclick="toggleGroup('${gid}')" style="font-weight:800;font-size:1.05rem;color:#002868;display:flex;justify-content:space-between;align-items:center;cursor:pointer;user-select:none;gap:0.4rem">
        <div style="flex:1;min-width:0">
          <div style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${name}</div>
          <div style="font-size:11px;font-weight:600;color:#444;margin-top:0.15rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${boatHint}</div>
          <div style="font-size:10px;font-weight:700;color:#002868;margin-top:0.1rem;letter-spacing:0.2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${list.map(j => jobLabel(j)).slice(0, 3).join(" · ")}${list.length > 3 ? "…" : ""}</div>
        </div>
        <span style="display:flex;align-items:center;gap:0.3rem;flex-shrink:0">
          ${statusSummary}
          <span style="font-size:11px;font-weight:700;background:#002868;color:#fff;padding:0.15rem 0.45rem;border-radius:10px">${list.length} jobs</span>
          <span id="${gid}-chev" style="font-size:14px;font-weight:700">▸</span>
        </span>
      </div>
      <div id="${gid}" style="display:none;margin-top:0.35rem">
        ${nested}
      </div>
    </div>`;
  }

  const jobListHtml = Array.from(groups.entries())
    .sort((a, b) => (a[1][0].customerName || "").localeCompare(b[1][0].customerName || ""))
    .map(([key, list]) => renderGroup(key, list))
    .join("");

  return `
  <div class="board-layout">
    <div>
      <div class="page-head"><h2>Jobs</h2></div>
      <div class="filter-chips">
        <button onclick="filterByStatusChip('')" class="active" data-filter="">All</button>
        <button onclick="filterByStatusChip('Needs Approval')" data-filter="Needs Approval">Needs Approval</button>
        <button onclick="filterByStatusChip('Needs Parts')" data-filter="Needs Parts">Needs Parts</button>
        <button onclick="filterByStatusChip('Needs Scheduled')" data-filter="Needs Scheduled">Needs Scheduled</button>
        <button onclick="filterByStatusChip('Active')" data-filter="Active">Active</button>
        <button onclick="filterByStatusChip('Needs Invoiced')" data-filter="Needs Invoiced">Needs Invoiced</button>
      </div>
      <div id="sortBar">
        <span>Sort</span>
        <button class="btn secondary sort-btn" data-field="customerName" style="padding:0.25rem 0.55rem;font-size:12px" onclick="sortBoard('customerName')">Name <span class="sort-icon"></span></button>
        <button class="btn secondary sort-btn" data-field="received" style="padding:0.25rem 0.55rem;font-size:12px" onclick="sortBoard('received')">Date Received <span class="sort-icon"></span></button>
        <button class="btn secondary sort-btn" data-field="status" style="padding:0.25rem 0.55rem;font-size:12px" onclick="sortBoard('status')">Status <span class="sort-icon"></span></button>
      </div>
      <input id="quickSearch" placeholder="Search jobs, customers, boats…">
      <div id="jobList">${jobListHtml}</div>
    </div>

    <div class="stat-rail">
      <div class="stat-card">
        <div class="stat-value">${openJobs.length}</div>
        <div class="stat-label">Open Jobs</div>
      </div>
      <div class="stat-card danger">
        <div class="stat-value">${needsApproval}</div>
        <div class="stat-label">Needs Approval</div>
      </div>
      <div class="stat-card gold">
        <div class="stat-value">${needsParts}</div>
        <div class="stat-label">Needs Parts</div>
      </div>
      <div class="stat-card blue">
        <div class="stat-value">${needsScheduled}</div>
        <div class="stat-label">Needs Scheduled</div>
      </div>
      <div class="stat-card danger">
        <div class="stat-value">${active}</div>
        <div class="stat-label">Active Today</div>
      </div>
      <div class="side-actions">
        <h4>Quick actions</h4>
        <button onclick="show('customers')">Customers</button>
        <button onclick="show('new')">New Estimate</button>
        <button onclick="show('parts')">Parts</button>
      </div>
    </div>
  </div>`;
}


function toggleGroup(id) {
  const el = document.getElementById(id);
  const chev = document.getElementById(id + "-chev");
  if (!el) return;
  const open = el.style.display !== "none";
  el.style.display = open ? "none" : "";
  if (chev) chev.textContent = open ? "▸" : "▾";
}

function sortBoard(field) {
  if (sortField === field) {
    sortDir *= -1;
  } else {
    sortField = field;
    sortDir = 1;
  }
  const openJobs = jobs.filter(j => !(j.status || "").startsWith("Done, Archived"));
  openJobs.sort((a, b) => {
    let va = (a[field] || "").toString().toLowerCase();
    let vb = (b[field] || "").toString().toLowerCase();
    if (field === "received") {
      va = a.received || a.created || "";
      vb = b.received || b.created || "";
    }
    if (va < vb) return -1 * sortDir;
    if (va > vb) return 1 * sortDir;
    return 0;
  });
  const original = [...jobs];
  jobs = openJobs.concat(jobs.filter(j => (j.status || "").startsWith("Done, Archived")));
  show("board");
  jobs = original;
  // re-apply UI after render
  setTimeout(updateSortUI, 0);
}

function filterByStatusChip(status) {
  document.querySelectorAll(".filter-chips button").forEach(btn => btn.classList.remove("active"));
  const target = document.querySelector(`.filter-chips button[data-filter="${status}"]`);
  if (target) target.classList.add("active");
  document.querySelectorAll("#jobList .job-row, #jobList .job-group").forEach(el => {
    if (el.classList.contains("job-group")) {
      const pills = Array.from(el.querySelectorAll(".status-pill")).map(p => p.textContent || "");
      const match = !status || pills.some(s => s.includes(status));
      el.style.display = match ? "" : "none";
    } else {
      const rowStatus = el.querySelector(".status-pill")?.textContent || "";
      el.style.display = (!status || rowStatus.includes(status)) ? "" : "none";
    }
  });
}

function filterBoard(q) {
  const term = (q || "").toLowerCase();
  document.querySelectorAll("#jobList .job-row, #jobList .job-group").forEach(el => {
    const search = (el.dataset.search || "").toLowerCase();
    el.style.display = search.includes(term) ? "" : "none";
  });
}

function filterByStatus(status) {
  document.querySelectorAll(".filter-chips button").forEach(btn => btn.classList.remove("active"));
  event.target.classList.add("active");
  document.querySelectorAll("#jobBoard .job-card").forEach(card => {
    card.style.display = (!status || card.dataset.status === status) ? "" : "none";
  });
}

function filterBoard(q) {
  const term = q.toLowerCase();
  document.querySelectorAll("#jobBoard .job-card").forEach(card => {
    const match = card.dataset.search.includes(term);
    card.style.display = match ? "" : "none";
  });
}


function renderNewCustomer() {
  return `
  <div style="max-width:560px">
    <div class="page-head"><h2>New Customer</h2></div>
    <form onsubmit="createCustomer(event)" style="background:#fff;border:2px solid #002868;border-radius:8px;padding:0.8rem">
      <div style="margin-bottom:0.5rem"><label style="font-weight:700;font-size:13px">Name</label><br><input name="name" required style="width:100%;padding:0.4rem;border:1px solid #ccc;border-radius:4px"></div>
      <div style="margin-bottom:0.5rem"><label style="font-weight:700;font-size:13px">Phone</label><br><input name="phone" style="width:100%;padding:0.4rem;border:1px solid #ccc;border-radius:4px"></div>
      <div style="margin-bottom:0.5rem"><label style="font-weight:700;font-size:13px">Email</label><br><input name="email" type="email" style="width:100%;padding:0.4rem;border:1px solid #ccc;border-radius:4px"></div>
      <div style="margin-bottom:0.6rem"><label style="font-weight:700;font-size:13px">Address</label><br><input name="address" style="width:100%;padding:0.4rem;border:1px solid #ccc;border-radius:4px"></div>
      <div style="display:flex;gap:0.4rem">
        <button class="btn" type="submit">Save Customer</button>
        <button class="btn secondary" type="button" onclick="show('customers')">Cancel</button>
      </div>
    </form>
  </div>`;
}

function createCustomer(e) {
  e.preventDefault();
  const f = new FormData(e.target);
  const customer = {
    id: uid(),
    customerNumber: nextCustomerNumber(),
    name: f.get("name") || "",
    phone: f.get("phone") || "",
    email: f.get("email") || "",
    address: f.get("address") || ""
  };
  customers.push(customer);
  save();
  show("customer", customer.id);
}

function renderCustomers() {
  const head = `
  <div class="page-head">
    <h2>Customers</h2>
    <button class="btn" onclick="show('newcustomer')">+ New Customer</button>
  </div>`;
  if (!customers.length) return head + `<div class="section"><h2>No customers yet</h2><p>Create a job or add a customer to get started.</p></div>`;
  return `
  ${head}
  <div style="margin-bottom:0.4rem">
    <input id="custQuickSearch" placeholder="Search customers..." oninput="filterCustomers(this.value)" style="width:100%;max-width:360px">
  </div>
  <div style="overflow-x:auto">
    <table class="data-table" id="custTable">
      <thead>
        <tr>
          <th onclick="sortTable('custTable', 0)" style="cursor:pointer">Cust # <span class="th-icon"></span></th>
          <th onclick="sortTable('custTable', 1)" style="cursor:pointer">Name <span class="th-icon"></span></th>
          <th onclick="sortTable('custTable', 2)" style="cursor:pointer">Phone <span class="th-icon"></span></th>
          <th onclick="sortTable('custTable', 3)" style="cursor:pointer">Email <span class="th-icon"></span></th>
          <th onclick="sortTable('custTable', 4)" style="cursor:pointer">Jobs <span class="th-icon"></span></th>
        </tr>
      </thead>
      <tbody>
        ${customers.map(c => {
          const jobCount = jobs.filter(j => j.customerId === c.id).length;
          return `<tr data-search="${(c.customerNumber+' '+c.name+' '+c.phone+' '+c.email+' '+c.address).toLowerCase()}" onclick="show('customer','${c.id}')">
            <td style="font-weight:700">${c.customerNumber || "—"}</td>
            <td style="font-weight:700">${c.name || "—"}</td>
            <td>${c.phone || "—"}</td>
            <td>${c.email || "—"}</td>
            <td>${jobCount}</td>
          </tr>`;
        }).join("")}
      </tbody>
    </table>
  </div>`;
}

let tableSort = {}; // { tableId: { col, dir } }

function sortTable(tableId, colIndex) {
  const table = document.getElementById(tableId);
  if (!table) return;
  const tbody = table.querySelector("tbody");
  const rows = Array.from(tbody.querySelectorAll("tr"));
  const current = tableSort[tableId] || { col: -1, dir: 1 };
  const dir = (current.col === colIndex) ? -current.dir : 1;
  tableSort[tableId] = { col: colIndex, dir };

  rows.sort((a, b) => {
    let va = (a.cells[colIndex]?.textContent || "").trim().toLowerCase();
    let vb = (b.cells[colIndex]?.textContent || "").trim().toLowerCase();
    // numeric attempt
    const na = parseFloat(va.replace(/[^0-9.-]/g, ""));
    const nb = parseFloat(vb.replace(/[^0-9.-]/g, ""));
    if (!isNaN(na) && !isNaN(nb) && va.match(/[0-9]/)) {
      return (na - nb) * dir;
    }
    if (va < vb) return -1 * dir;
    if (va > vb) return 1 * dir;
    return 0;
  });

  rows.forEach(r => tbody.appendChild(r));

  // update icons
  table.querySelectorAll("th .th-icon").forEach(icon => icon.textContent = "");
  const activeTh = table.querySelectorAll("th")[colIndex];
  if (activeTh) {
    const icon = activeTh.querySelector(".th-icon");
    if (icon) icon.textContent = dir === 1 ? "↑" : "↓";
  }
}

function filterCustomers(q) {
  const term = q.toLowerCase();
  document.querySelectorAll("#custTable tbody tr").forEach(row => {
    row.style.display = row.dataset.search.includes(term) ? "" : "none";
  });
}

function renderCustomer(id) {
  const c = customers.find(x => x.id === id);
  if (!c) return show("customers");
  const relatedJobs = jobs.filter(j => j.customerId === c.id);
  const attachedBoats = boats.filter(b => b.currentCustomerId === c.id);
  const attachedMotors = motors.filter(m => m.currentCustomerId === c.id);
  const unattachedBoats = boats.filter(b => !b.currentCustomerId);
  const unattachedMotors = motors.filter(m => !m.currentCustomerId);

  return `
  <div class="job-head">
    <h2>${c.name} <span class="id-badge">${c.customerNumber || ""}</span></h2>
    <button class="btn secondary" onclick="show('customers')">← Customers</button>
  </div>

  <div class="section">
    <h2>Contact</h2>
    <div class="form-grid" style="margin-bottom:0.5rem">
      <div><strong>Phone:</strong> ${c.phone || "—"}</div>
      <div><strong>Email:</strong> ${c.email || "—"}</div>
      <div style="grid-column:1/-1"><strong>Address:</strong> ${c.address || "—"}</div>
    </div>
    <form onsubmit="saveCustomer(event, '${c.id}')">
      <div class="form-grid">
        <div><label>Name</label><input name="name" value="${c.name||""}" required></div>
        <div><label>Phone</label><input name="phone" value="${c.phone||""}"></div>
        <div><label>Email</label><input name="email" value="${c.email||""}"></div>
        <div><label>Address</label><input name="address" value="${c.address||""}"></div>
      </div>
      <br>
      <button class="btn" type="submit">Save Profile</button>
    </form>
  </div>

  <div class="section">
    <div style="display:flex;justify-content:space-between;align-items:center">
      <h2 style="margin:0">Boats (${attachedBoats.length})</h2>
      <button class="btn secondary" onclick="show('newboat','${c.id}')">+ Boat</button>
    </div>
    ${attachedBoats.map(b => `
      <div style="padding:0.45rem 0;border-bottom:1px solid #ddd;display:flex;justify-content:space-between;align-items:center">
        <div onclick="show('boat','${b.id}')" style="cursor:pointer;flex:1">
          <strong>${b.name || "Boat"}</strong> · ${b.year || ""} ${b.brand || ""} ${b.model || ""}<br>
          <span class="meta">${b.size || ""} · Hull: ${b.hullNumber || "—"} · Trailer: ${b.trailerStatus || "—"} · Loc: ${b.location || "—"}</span>
        </div>
        <div>
          <button class="btn secondary" style="padding:0.2rem 0.4rem;font-size:11px" onclick="detachBoat('${b.id}')">Detach</button>
          <button class="btn secondary" style="padding:0.2rem 0.4rem;font-size:11px;color:#c00" onclick="deleteBoat('${b.id}')">Delete</button>
        </div>
      </div>
    `).join("") || "<p>No boats attached.</p>"}
    ${unattachedBoats.length ? `<p style="margin-top:0.5rem;font-size:12px;color:#666">Unattached boats available: ${unattachedBoats.map(b => `<a href="#" onclick="attachBoat('${b.id}','${c.id}');return false">${b.name}</a>`).join(", ")}</p>` : ""}
  </div>
  <div class="section">
    <div style="display:flex;justify-content:space-between;align-items:center">
      <h2 style="margin:0">Motors (${attachedMotors.length})</h2>
      <button class="btn secondary" onclick="show('newmotor','${c.id}')">+ Motor</button>
    </div>
    ${attachedMotors.map(m => `
      <div style="padding:0.45rem 0;border-bottom:1px solid #ddd;display:flex;justify-content:space-between;align-items:center">
        <div onclick="show('motor','${m.id}')" style="cursor:pointer;flex:1">
          <strong>${m.brand || ""} ${m.model || ""}</strong> · ${m.hp || ""}hp · ${m.type || ""} · ${m.setup || "Single"}
          ${m.sn && m.sn.startsWith("AOM-TEMP") ? " <span style='color:#c60;font-size:11px'>(temp SN)</span>" : ""}
          ${motors.filter(x => x.sn && x.sn.toLowerCase() === (m.sn||"").toLowerCase() && x.id !== m.id).length ? " <span style='color:#c00;font-size:11px'>(SN match)</span>" : ""}
          <br>
          <span class="meta">Year: ${m.year || "—"} · SN: ${m.sn || "—"} · Prop: ${m.prop || "—"} · Boat: ${(boats.find(b=>b.id===m.currentBoatId)||{}).name || "—"}</span>
        </div>
        <div>
          <button class="btn secondary" style="padding:0.2rem 0.4rem;font-size:11px" onclick="detachMotor('${m.id}')">Detach</button>
          <button class="btn secondary" style="padding:0.2rem 0.4rem;font-size:11px;color:#c00" onclick="deleteMotor('${m.id}')">Delete</button>
        </div>
      </div>
    `).join("") || "<p>No motors attached.</p>"}
    ${unattachedMotors.length ? `<p style="margin-top:0.5rem;font-size:12px;color:#666">Unattached motors available: ${unattachedMotors.map(m => `<a href="#" onclick="attachMotor('${m.id}','${c.id}');return false">${m.brand} ${m.model}</a>`).join(", ")}</p>` : ""}
  </div>

  <div class="section">
    <h2>Jobs (${relatedJobs.length})</h2>
    ${relatedJobs.length ? relatedJobs.map(j => `<div style="padding:0.3rem 0;border-bottom:1px solid #ddd;cursor:pointer" onclick="show('job','${j.id}')">
      ${j.boat||"Job"} · ${j.motor||""} · <span class="id-badge">${jobLabel(j)}</span> · ${j.status} · ${j.received||""}
    </div>`).join("") : "<p>No jobs yet.</p>"}
  </div>`;
}

function saveCustomer(e, id) {
  e.preventDefault();
  const f = new FormData(e.target);
  const c = customers.find(x => x.id === id);
  if (!c) return;
  const newName = f.get("name");
  c.name = newName;
  c.phone = f.get("phone");
  c.email = f.get("email");
  c.address = f.get("address");
  jobs.forEach(j => {
    if (j.customerId === id) j.customerName = newName;
  });
  save();
  show("customer", id);
}

function renderParts() {
  return `
  <div class="page-head">
    <h2>Parts Catalog (${parts.length})</h2>
    <div>
      <button class="btn secondary" onclick="mergeCatalog(); dedupeParts(); show('parts')">Reload Catalog</button>
      <button class="btn" onclick="show('newpart')">+ New Part</button>
    </div>
  </div>
  <div style="margin-bottom:0.4rem">
    <input id="partSearch" placeholder="Search brand, category, SKU, name..." oninput="filterParts(this.value)" style="width:100%;max-width:360px">
  </div>
  ${parts.length ? `
  <div style="overflow-x:auto">
    <table class="data-table" id="partTable">
      <thead>
        <tr>
          <th onclick="sortTable('partTable', 0)" style="cursor:pointer">Brand <span class="th-icon"></span></th>
          <th onclick="sortTable('partTable', 1)" style="cursor:pointer">Product <span class="th-icon"></span></th>
          <th onclick="sortTable('partTable', 2)" style="cursor:pointer">Category <span class="th-icon"></span></th>
          <th onclick="sortTable('partTable', 3)" style="cursor:pointer">SKU <span class="th-icon"></span></th>
          <th onclick="sortTable('partTable', 4)" style="cursor:pointer">Size <span class="th-icon"></span></th>
          <th onclick="sortTable('partTable', 5)" style="cursor:pointer">Price <span class="th-icon"></span></th>
        </tr>
      </thead>
      <tbody>
        ${parts.map(p => `
          <tr data-search="${(p.brand+' '+p.category+' '+p.productName+' '+p.sku+' '+(p.upc||'')+' '+p.description).toLowerCase()}" onclick="show('part','${p.id}')">
            <td style="font-weight:700">${p.brand || "—"}</td>
            <td>${p.productName || "—"}</td>
            <td>${p.category || "—"}</td>
            <td>${p.sku || "—"}</td>
            <td>${p.qtySize || "—"}</td>
            <td>$${(p.price||0).toFixed(2)}${needsPrice(p) ? ' <span class="price-needed">price needed</span>' : ""}</td>
          </tr>
        `).join("")}
      </tbody>
    </table>
  </div>` : `<div class="section"><p>No parts yet. Add the common ones.</p></div>`}`;
}

function filterParts(q) {
  const term = q.toLowerCase();
  document.querySelectorAll("#partTable tbody tr").forEach(row => {
    row.style.display = row.dataset.search.includes(term) ? "" : "none";
  });
}

function renderPart(id) {
  const p = parts.find(x => x.id === id);
  if (!p) return show("parts");
  const brandOptions = [...new Set([...BRANDS, p.brand].filter(Boolean))].map(b => `<option value="${b}">`).join("");
  const catOptions = [...new Set([...CATEGORIES, p.category].filter(Boolean))].map(c => `<option value="${c}">`).join("");
  return `
  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.4rem">
    <h2 style="margin:0">${p.brand} ${p.productName}</h2>
    <button class="btn secondary" onclick="show('parts')">← Parts</button>
  </div>
  <div class="section">
    <form onsubmit="savePart(event, '${p.id}')">
      <div class="form-grid">
        <div><label>Brand</label>
          <input name="brand" list="brandList" value="${p.brand||""}" placeholder="Type to filter...">
          <datalist id="brandList">${brandOptions}</datalist>
        </div>
        <div><label>Category</label>
          <input name="category" list="catList" value="${p.category||""}" placeholder="Type to filter...">
          <datalist id="catList">${catOptions}</datalist>
        </div>
        <div><label>Product Name</label><input name="productName" value="${p.productName||""}"></div>
        <div><label>Quantity / Size</label><input name="qtySize" value="${p.qtySize||""}"></div>
        <div><label>SKU</label><input name="sku" value="${p.sku||""}"></div>
        <div><label>UPC (optional)</label><input name="upc" value="${p.upc||""}" placeholder="barcode"></div>
        <div><label>Qty on Hand</label><input name="qtyOnHand" type="number" value="${p.qtyOnHand||0}"></div>
        <div><label>Description</label><input name="description" value="${p.description||""}"></div>
        <div><label>Default Price</label><input name="price" type="number" step="0.01" value="${p.price||0}">${needsPrice(p) ? '<span class="price-needed" style="margin-top:0.3rem;margin-left:0">price needed</span>' : ""}</div>
      </div>
      <br>
      <button class="btn" type="submit">Save Part</button>
      <button class="btn secondary" type="button" onclick="deletePart('${p.id}')">Delete</button>
    </form>
  </div>`;
}

function renderNewPart() {
  const brandOptions = BRANDS.map(b => `<option value="${b}">`).join("");
  const catOptions = CATEGORIES.map(c => `<option value="${c}">`).join("");
  return `
  <div class="section">
    <div class="page-head"><h2>New Part</h2></div>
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
        <div><label>Qty on Hand</label><input name="qtyOnHand" type="number" value="0"></div>
        <div><label>Description</label><input name="description" placeholder="Marine 4T Motor Oil SAE 10W-40"></div>
        <div><label>Default Price</label><input name="price" type="number" step="0.01" value="0"></div>
      </div>
      <br>
      <button class="btn" type="submit">Add Part</button>
      <button class="btn secondary" type="button" onclick="show('parts')">Cancel</button>
    </form>
  </div>`;
}

function createPart(e) {
  e.preventDefault();
  const f = new FormData(e.target);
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
    qtyOnHand: parseInt(f.get("qtyOnHand")) || 0
  });
  save();
  show("parts");
}

function savePart(e, id) {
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
  p.qtyOnHand = parseInt(f.get("qtyOnHand")) || 0;
  save();
  show("part", id);
}

function deletePart(id) {
  if (confirm("Delete this part from the catalog?")) {
    parts = parts.filter(p => p.id !== id);
    save();
    show("parts");
  }
}

function renderNew() {
  return `
  <div class="page-head"><h2>New Estimate</h2></div>
  <div class="section">
    <div class="search-box">
      <label>Find existing customer</label>
      <input id="custSearch" oninput="searchCust(this.value)" placeholder="Type name or phone...">
      <div id="custResults"></div>
    </div>
    <form onsubmit="createQuote(event)">
      <div class="form-grid">
        <div><label>Customer Name *</label><input name="name" required></div>
        <div><label>Phone</label><input name="phone"></div>
        <div><label>Email</label><input name="email"></div>
        <div><label>Boat</label><input name="boat" placeholder="Scout 185"></div>
        <div><label>Motor</label><input name="motor" placeholder="Yamaha F115"></div>
      </div>

      <div style="margin:1rem 0">
        <label style="font-weight:700;color:#002868">Labor</label>
        <div id="quote-labor"></div>
        <button type="button" class="btn secondary" onclick="addQuoteLabor()" style="margin-top:0.4rem">+ Add Labor</button>
      </div>

      <div style="margin:1rem 0">
        <label style="font-weight:700;color:#002868">Parts</label>
        <div id="quote-parts"></div>
        <button type="button" class="btn secondary" onclick="addQuotePart()" style="margin-top:0.4rem">+ Add Part</button>
      </div>

      <div style="margin:0.8rem 0">
        <label>Work Groups</label>
        <div class="checkbox-row">
          ${WORK_GROUPS.map(g => `<label><input type="checkbox" name="workGroups" value="${g}"> ${g}</label>`).join("")}
        </div>
      </div>
      <div style="margin:0.6rem 0">
        <label>Note</label>
        <textarea name="note" placeholder="Boat is in the driveway with a blue cover..." style="width:100%;min-height:60px"></textarea>
      </div>
      <button class="btn" type="submit">Save Estimate</button>
      <button class="btn secondary" type="button" onclick="show('board')">Cancel</button>
    </form>
  </div>`;
}

function addQuoteLabor() {
  const div = document.getElementById("quote-labor");
  const row = document.createElement("div");
  row.className = "line";
  row.style.marginBottom = "0.4rem";
  row.style.position = "relative";
  const id = "labor-" + Date.now();
  row.innerHTML = `
    <input name="laborHours" type="number" step="0.5" placeholder="Hrs" style="width:70px">
    <input id="${id}" name="laborDesc" placeholder="Description (e.g. Oil change)" style="flex:1" oninput="searchLabor(this)" autocomplete="off">
    <div id="${id}-results" style="position:absolute;top:100%;left:70px;right:40px;background:#fff;border:2px solid #002868;border-radius:4px;z-index:10;display:none;max-height:160px;overflow-y:auto"></div>
    <button type="button" class="btn secondary" onclick="this.parentElement.remove()" style="padding:0.2rem 0.4rem">×</button>
  `;
  div.appendChild(row);
}

function searchLabor(input) {
  const q = input.value.toLowerCase();
  const box = document.getElementById(input.id + "-results");
  if (!q || q.length < 2) { box.style.display = "none"; return; }
  const commons = ["Oil change", "Winterize", "Lower unit", "Water pump", "Diagnose", "Sea trial", "Annual service", "Impeller", "Fuel system", "Electronics"];
  const fromJobs = jobs.flatMap(j => (j.labor || []).map(l => l.desc)).filter(Boolean);
  const all = [...new Set([...commons, ...fromJobs])];
  const matches = all.filter(d => d.toLowerCase().includes(q)).slice(0, 6);
  if (!matches.length) { box.style.display = "none"; return; }
  box.innerHTML = matches.map(d => `<div style="padding:0.35rem 0.5rem;cursor:pointer;border-bottom:1px solid #eee" onclick="pickLabor('${input.id}', '${d.replace(/'/g,"\\'")}')">${d}</div>`).join("");
  box.style.display = "block";
}

function pickLabor(inputId, desc) {
  document.getElementById(inputId).value = desc;
  document.getElementById(inputId + "-results").style.display = "none";
}

function addQuotePart() {
  const div = document.getElementById("quote-parts");
  const row = document.createElement("div");
  row.className = "line";
  row.style.marginBottom = "0.4rem";
  row.style.position = "relative";
  const id = "part-" + Date.now();
  row.innerHTML = `
    <input name="partQty" type="number" step="1" placeholder="Qty" style="width:60px" value="1">
    <input id="${id}" name="partDesc" placeholder="Part (e.g. 10W-40 LiquiMoly)" style="flex:1" oninput="searchPart(this)" autocomplete="off">
    <input name="partPrice" type="number" step="0.01" placeholder="Price" style="width:80px">
    <div id="${id}-results" style="position:absolute;top:100%;left:60px;right:90px;background:#fff;border:2px solid #002868;border-radius:4px;z-index:10;display:none;max-height:180px;overflow-y:auto"></div>
    <button type="button" class="btn secondary" onclick="this.parentElement.remove()" style="padding:0.2rem 0.4rem">×</button>
  `;
  div.appendChild(row);
}

function searchPart(input) {
  const q = input.value.toLowerCase().trim();
  const box = document.getElementById(input.id + "-results");
  if (!q || q.length < 1) { box.style.display = "none"; return; }
  const matches = parts.filter(p => 
    (p.brand + " " + p.productName + " " + p.sku + " " + (p.description||"")).toLowerCase().includes(q)
  ).slice(0, 8);
  if (!matches.length) { box.style.display = "none"; return; }
  box.innerHTML = matches.map(p => `
    <div style="padding:0.3rem 0.45rem;cursor:pointer;border-bottom:1px solid #eee;font-size:13px;line-height:1.3" 
      onclick="pickPart('${input.id}', '${(p.brand + " " + p.productName).replace(/'/g,"\\'")}', ${p.price || 0})">
      <strong>${p.brand} ${p.productName}</strong> · ${p.sku || ""} 
      <span style="float:right;color:#002868;font-weight:700">$${(p.price||0).toFixed(2)}</span>
    </div>`).join("");
  box.style.display = "block";
}

function pickPart(inputId, desc, price) {
  const input = document.getElementById(inputId);
  input.value = desc;
  const priceInput = input.parentElement.querySelector("[name=partPrice]");
  if (priceInput && price) priceInput.value = price;
  document.getElementById(inputId + "-results").style.display = "none";
}

function createQuote(e) {
  e.preventDefault();
  const f = new FormData(e.target);
  const custId = uid();
  const customer = {
    id: custId,
    customerNumber: nextCustomerNumber(),
    name: f.get("name"),
    phone: f.get("phone"),
    email: f.get("email")
  };
  customers.push(customer);

  const workGroups = f.getAll("workGroups");

  const labor = [];
  const hours = f.getAll("laborHours");
  const ldescs = f.getAll("laborDesc");
  hours.forEach((h, i) => {
    if (h && ldescs[i]) labor.push({ hours: parseFloat(h) || 0, desc: ldescs[i] });
  });

  const partsLines = [];
  const qtys = f.getAll("partQty");
  const pdescs = f.getAll("partDesc");
  const prices = f.getAll("partPrice");
  qtys.forEach((q, i) => {
    if (pdescs[i]) partsLines.push({ qty: parseFloat(q) || 1, desc: pdescs[i], price: parseFloat(prices[i]) || 0 });
  });

  const job = {
    id: uid(),
    jobNumber: nextJobNumber(),
    punchId: makePunchId(),
    customerId: custId,
    customerName: customer.name,
    customerNumber: customer.customerNumber,
    boat: f.get("boat"),
    motor: f.get("motor"),
    sn: ensureTempSN({ sn: "" }),
    status: "Needs Approval",
    workGroups: workGroups,
    note: f.get("note") || "",
    labor: labor,
    services: [],
    parts: partsLines,
    received: new Date().toISOString().slice(0,10),
    created: new Date().toISOString()
  };
  jobs.unshift(job);
  save();
  show("board");
}

function searchCust(q) {
  const el = document.getElementById("custResults");
  if (!q) { el.innerHTML = ""; return; }
  const matches = customers.filter(c => 
    (c.name||"").toLowerCase().includes(q.toLowerCase()) || 
    (c.phone||"").includes(q)
  ).slice(0,5);
  el.innerHTML = matches.map(c => 
    `<div style="padding:0.3rem;cursor:pointer;background:#fff;margin:0.15rem 0;border:1px solid #002868;border-radius:3px;font-size:13px" 
      onclick="fillCust('${c.id}')">${c.name} · ${c.phone||""}</div>`
  ).join("");
}

function fillCust(id) {
  const c = customers.find(x => x.id === id);
  if (!c) return;
  document.querySelector("[name=name]").value = c.name || "";
  document.querySelector("[name=phone]").value = c.phone || "";
  document.querySelector("[name=email]").value = c.email || "";
  document.querySelector("[name=address]").value = c.address || "";
  document.getElementById("custResults").innerHTML = "";
}

function createJob(e) {
  e.preventDefault();
  const f = new FormData(e.target);
  const custId = uid();
  const customer = {
    id: custId,
    customerNumber: nextCustomerNumber(),
    name: f.get("name"),
    phone: f.get("phone"),
    email: f.get("email"),
    address: f.get("address")
  };
  customers.push(customer);
  const received = f.get("received");
  const snVal = f.get("sn") || "";
  const job = {
    id: uid(),
    jobNumber: nextJobNumber(),
    punchId: makePunchId(received),
    customerId: custId,
    customerName: customer.name,
    customerNumber: customer.customerNumber,
    boat: f.get("boat"),
    motor: f.get("motor"),
    year: f.get("year"),
    sn: snVal.trim() ? snVal.trim() : nextTempSN(),
    family: f.get("family"),
    received: received,
    status: "Needs Approval",
    labor: [],
    services: [],
    parts: [],
    created: new Date().toISOString()
  };
  jobs.unshift(job);
  save();
  show("job", job.id);
}

function renderJob(id) {
  const j = jobs.find(x => x.id === id);
  if (!j) return show("board");
  const laborTotal = j.labor.reduce((s,l) => s + (parseFloat(l.hours)||0) * RATES.tech, 0);
  const serviceTotal = j.services.reduce((s,l) => s + (parseFloat(l.qty)||1) * (parseFloat(l.amount)||0), 0);
  const partsTotal = j.parts.reduce((s,l) => s + (parseFloat(l.qty)||0) * (parseFloat(l.price)||0), 0);
  const grand = laborTotal + serviceTotal + partsTotal;
  const pid = punchLabel(j);

  return `
  <div class="job-head">
    <h2>${j.customerName} — ${j.boat || "Job"} <span class="id-badge">${jobLabel(j)}</span></h2>
    <div>
      <select onchange="updateStatus('${j.id}', this.value)">
        ${STATUSES.map(s => `<option ${statusSelected(j.status, s)?"selected":""}>${s}</option>`).join("")}
      </select>
      <button class="btn secondary" onclick="show('board')">← Board</button>
    </div>
  </div>
  <div class="meta">Cust # ${j.customerNumber || "—"} · Received: ${j.received || "—"} · Motor: ${j.motor || "—"} · SN: ${j.sn || "—"} · Family: ${j.family || "—"}</div>

  <div class="invoice-bar">
    <div class="punch">TimeChex punch ID: <strong>${pid}</strong></div>
    <div>
      <span class="total">Invoice total: $${grand.toFixed(2)}</span>
      <button class="btn" onclick="printInvoice('${j.id}')">Print / PDF</button>
    </div>
  </div>

  <div class="sections-grid">
    <div class="section">
      <h2>Labor</h2>
      <div class="line" style="font-size:11px;font-weight:700;color:#002868;margin-bottom:0.2rem">
        <span>Hrs</span>
        <span>Description</span>
        <span>Amount</span>
        <span></span>
      </div>
      <div id="labor-lines">${j.labor.map((l,i) => lineLabor(j.id, i, l)).join("")}</div>
      <button class="btn secondary" onclick="addLine('${j.id}','labor')">+ Labor</button>
      <div class="total">$${laborTotal.toFixed(2)}</div>
    </div>

    <div class="section">
      <h2>Services</h2>
      <div class="line services" style="font-size:11px;font-weight:700;color:#002868;margin-bottom:0.2rem">
        <span>Qty</span>
        <span>Description</span>
        <span>Amount</span>
        <span></span>
      </div>
      <div id="service-lines">${j.services.map((l,i) => lineService(j.id, i, l)).join("")}</div>
      <button class="btn secondary" onclick="addLine('${j.id}','services')">+ Service</button>
      <div class="total">$${serviceTotal.toFixed(2)}</div>
    </div>

    <div class="section">
      <h2>Parts</h2>
      <div style="margin-bottom:0.4rem;position:relative">
        <input id="partPick-${j.id}" placeholder="Search catalog (brand, SKU, name)..." oninput="filterCatalogPick('${j.id}', this.value)" style="width:100%">
        <div id="partPickResults-${j.id}" style="position:absolute;background:#fff;border:2px solid #002868;max-height:180px;overflow:auto;z-index:10;width:100%;display:none"></div>
      </div>
      <div class="line parts" style="font-size:11px;font-weight:700;color:#002868;margin-bottom:0.2rem">
        <span>Qty</span>
        <span>Description</span>
        <span>$ Each</span>
        <span></span>
      </div>
      <div id="parts-lines">${j.parts.map((l,i) => lineParts(j.id, i, l)).join("")}</div>
      <button class="btn secondary" onclick="addLine('${j.id}','parts')">+ Blank Part</button>
      <div class="total">$${partsTotal.toFixed(2)}</div>
    </div>
  </div>
`;
}

function lineLabor(jid, i, l) {
  return `<div class="line">
    <input type="number" step="0.25" value="${l.hours||""}" placeholder="hrs" onchange="updateLine('${jid}','labor',${i},'hours',this.value)">
    <input value="${l.desc||""}" placeholder="Winterize, Snap..." onchange="updateLine('${jid}','labor',${i},'desc',this.value)">
    <span style="font-size:12px;font-weight:700">$${((l.hours||0)*RATES.tech).toFixed(2)}</span>
    <button class="btn secondary" style="padding:0.2rem 0.3rem" onclick="removeLine('${jid}','labor',${i})">×</button>
  </div>`;
}
function lineService(jid, i, l) {
  const amt = (parseFloat(l.amount) || 0).toFixed(2);
  return `<div class="line services">
    <input type="number" step="1" value="${l.qty||"1"}" placeholder="qty" onchange="updateLine('${jid}','services',${i},'qty',this.value)">
    <input value="${l.desc||""}" placeholder="Haul out..." onchange="updateLine('${jid}','services',${i},'desc',this.value)">
    <div style="display:flex;align-items:center;gap:2px">
      <span style="font-size:12px;font-weight:700;color:#002868">$</span>
      <input type="number" step="0.01" value="${amt}" placeholder="0.00" onchange="updateLine('${jid}','services',${i},'amount',this.value)" style="width:100%">
    </div>
    <button class="btn secondary" style="padding:0.2rem 0.3rem" onclick="removeLine('${jid}','services',${i})">×</button>
  </div>`;
}
function lineParts(jid, i, l) {
  const price = (parseFloat(l.price) || 0).toFixed(2);
  const flag = needsPrice(l) ? '<span class="price-needed">price needed</span>' : "";
  return `<div class="line parts">
    <input type="number" step="1" value="${l.qty||""}" placeholder="qty" onchange="updateLine('${jid}','parts',${i},'qty',this.value)">
    <input value="${l.desc||""}" placeholder="desc / part #" onchange="updateLine('${jid}','parts',${i},'desc',this.value)">
    <div>
      <div style="display:flex;align-items:center;gap:2px">
        <span style="font-size:12px;font-weight:700;color:var(--navy)">$</span>
        <input type="number" step="0.01" value="${price}" placeholder="0.00" onchange="updateLine('${jid}','parts',${i},'price',this.value)" style="width:100%">
      </div>
      ${flag}
    </div>
    <button class="btn secondary" style="padding:0.2rem 0.3rem" onclick="removeLine('${jid}','parts',${i})">×</button>
  </div>`;
}

function addLine(jid, type) {
  const j = jobs.find(x => x.id === jid);
  j[type].push(type === "labor" ? {hours:1, desc:""} : type === "services" ? {qty:1, amount:0, desc:""} : {qty:1, desc:"", price:0});
  save(); show("job", jid);
}
function updateLine(jid, type, i, field, val) {
  const j = jobs.find(x => x.id === jid);
  j[type][i][field] = val;
  save(); show("job", jid);
}
function removeLine(jid, type, i) {
  const j = jobs.find(x => x.id === jid);
  j[type].splice(i,1);
  save(); show("job", jid);
}
function updateStatus(jid, status) {
  const j = jobs.find(x => x.id === jid);
  j.status = status;
  save(); show("job", jid);
}

function printInvoice(id) {
  const j = jobs.find(x => x.id === id);
  const w = window.open("", "_blank");
  const laborTotal = j.labor.reduce((s,l) => s + (parseFloat(l.hours)||0)*RATES.tech, 0);
  const serviceTotal = j.services.reduce((s,l) => s + (parseFloat(l.qty)||1) * (parseFloat(l.amount)||0), 0);
  const partsTotal = j.parts.reduce((s,l) => s + (parseFloat(l.qty)||0)*(parseFloat(l.price)||0), 0);
  const pid = punchLabel(j);
  const jnum = jobLabel(j);
  w.document.write(`
    <html><head><title>Invoice ${jnum}</title>
    <style>body{font-family:sans-serif;max-width:700px;margin:2rem auto;color:#000} table{width:100%;border-collapse:collapse} td,th{padding:4px;border-bottom:1px solid #002868;text-align:left} .right{text-align:right}</style>
    </head><body>
    <h1 style="color:#002868">American Outboard Motors</h1>
    <p>12611 Ocean Gateway, Cordova, MD 21625</p>
    <hr style="border-color:#bf0a30">
    <p><strong>${j.customerName}</strong><br>${j.address||""}<br>${j.phone||""} ${j.email||""}</p>
    <p>Boat: ${j.boat||""} · Motor: ${j.motor||""}<br>Year: ${j.year||""} · SN: ${j.sn||""} · Family: ${j.family||""}<br>Received: ${j.received||""}</p>
    <h3>Labor</h3>
    <table>${j.labor.map(l=>`<tr><td>${l.hours} hrs</td><td>${l.desc}</td><td class="right">$${((l.hours||0)*RATES.tech).toFixed(2)}</td></tr>`).join("")}</table>
    <h3>Services</h3>
    <table>${j.services.map(l=>`<tr><td>${l.qty||1}x</td><td>${l.desc}</td><td class="right">$${((l.qty||1)*(l.amount||0)).toFixed(2)}</td></tr>`).join("")}</table>
    <h3>Parts</h3>
    <table>${j.parts.map(l=>`<tr><td>${l.qty}x</td><td>${l.desc}</td><td class="right">$${((l.qty||0)*(l.price||0)).toFixed(2)}</td></tr>`).join("")}</table>
    <h2 class="right" style="color:#002868">Total: $${(laborTotal+serviceTotal+partsTotal).toFixed(2)}</h2>
    <p>Job: ${jnum}<br>TimeChex punch ID: ${pid}</p>
    </body></html>`);
  w.document.close();
  w.print();
}

function exportData() {
  const blob = new Blob([JSON.stringify({jobs, customers, parts}, null, 2)], {type:"application/json"});
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "aom-crm-export.json";
  a.click();
}


function filterCatalogPick(jid, q) {
  const box = document.getElementById("partPickResults-" + jid);
  if (!q || q.length < 1) { box.style.display = "none"; return; }
  const term = q.toLowerCase().trim();
  const matches = parts.filter(p => 
    (p.brand + " " + p.productName + " " + p.sku + " " + p.description).toLowerCase().includes(term)
  ).slice(0, 8);
  if (!matches.length) { box.style.display = "none"; return; }
  box.innerHTML = matches.map(p => 
    `<div style="padding:0.3rem 0.45rem;cursor:pointer;border-bottom:1px solid #eee;font-size:13px;line-height:1.3" 
      onclick="addFromCatalog('${jid}', '${p.id}')">
      <strong>${p.brand} ${p.productName}</strong> · ${p.qtySize || ""} · ${p.sku ? "SKU " + p.sku : ""} 
      <span style="float:right;color:#002868;font-weight:700">$${parseFloat(p.price||0).toFixed(2)}</span>
    </div>`
  ).join("");
  box.style.display = "block";
}

function addFromCatalog(jid, partId) {
  const p = parts.find(x => x.id === partId);
  if (!p) return;
  const j = jobs.find(x => x.id === jid);
  j.parts.push({
    qty: 1,
    desc: (p.brand + " " + p.productName + " " + (p.sku || "")).trim(),
    price: parseFloat(p.price) || 0,
    sku: p.sku || "",
    catalogId: p.id
  });
  save();
  show("job", jid);
  // clear the search
  const inp = document.getElementById("partPick-" + jid);
  if (inp) inp.value = "";
  const box = document.getElementById("partPickResults-" + jid);
  if (box) box.style.display = "none";
}

show("home");

setTimeout(() => {
  const app = document.getElementById("app");
  if (app && !app.innerHTML.trim()) {
    app.innerHTML = `<div class="section"><h2>Board failed to render</h2><p>Try Reset Seed or reload.</p><button class="btn" onclick="resetSeed()">Reset Seed</button></div>`;
  }
}, 400);


function nextTempMotorSN() {
  const nums = motors.map(m => {
    const match = (m.sn || "").match(/AOM-TEMP-(\d+)/);
    return match ? parseInt(match[1], 10) : 0;
  }).filter(n => n > 0);
  const next = nums.length ? Math.max(...nums) + 1 : 10001;
  return "AOM-TEMP-" + next;
}

function checkMotorSNUniqueness(sn, excludeId) {
  if (!sn) return [];
  return motors.filter(m => m.id !== excludeId && (m.sn || "").toLowerCase() === sn.toLowerCase());
}

function detachBoat(id) {
  const b = boats.find(x => x.id === id);
  if (!b) return;
  b.currentCustomerId = null;
  save();
  show("customer", b.history && b.history[0] ? b.history[0] : "customers");
}

function detachMotor(id) {
  const m = motors.find(x => x.id === id);
  if (!m) return;
  m.currentCustomerId = null;
  save();
  show("customer", m.history && m.history[0] ? m.history[0] : "customers");
}

function attachBoat(boatId, customerId) {
  const b = boats.find(x => x.id === boatId);
  if (!b) return;
  b.currentCustomerId = customerId;
  if (!b.history) b.history = [];
  if (!b.history.includes(customerId)) b.history.push(customerId);
  save();
  show("customer", customerId);
}

function attachMotor(motorId, customerId) {
  const m = motors.find(x => x.id === motorId);
  if (!m) return;
  m.currentCustomerId = customerId;
  if (!m.history) m.history = [];
  if (!m.history.includes(customerId)) m.history.push(customerId);
  save();
  show("customer", customerId);
}

function deleteBoat(id) {
  if (!confirm("Delete this boat profile? History on jobs will remain as text. This cannot be undone.")) return;
  const idx = boats.findIndex(b => b.id === id);
  if (idx === -1) return;
  const b = boats[idx];
  boats.splice(idx, 1);
  save();
  show("customer", b.currentCustomerId || "customers");
}

function deleteMotor(id) {
  if (!confirm("Delete this motor profile? History on jobs will remain as text. This cannot be undone.")) return;
  const idx = motors.findIndex(m => m.id === id);
  if (idx === -1) return;
  const m = motors[idx];
  motors.splice(idx, 1);
  save();
  show("customer", m.currentCustomerId || "customers");
}

function renderNewBoat(prefillCustomerId) {
  const custOpts = customers.map(c => `<option value="${c.id}" ${c.id===prefillCustomerId?"selected":""}>${c.name}</option>`).join("");
  return `
  <div class="page-head"><h2>New Boat</h2></div>
  <form onsubmit="saveBoat(event)">
    <div class="form-grid">
      <div><label>Name / Nickname *</label><input name="name" required placeholder="Scout 185"></div>
      <div><label>Year</label><input name="year"></div>
      <div><label>Brand</label><input name="brand"></div>
      <div><label>Model</label><input name="model"></div>
      <div><label>Size</label><input name="size" placeholder="18.5 ft"></div>
      <div><label>Hull #</label><input name="hullNumber"></div>
      <div><label>Trailer Status</label><input name="trailerStatus" placeholder="On trailer / In water"></div>
      <div><label>Location</label><input name="location"></div>
      <div style="grid-column:1/-1"><label>Notes</label><input name="notes"></div>
      <div><label>Attach to Customer</label><select name="currentCustomerId"><option value="">— None —</option>${custOpts}</select></div>
    </div>
    <br>
    <button class="btn" type="submit">Save Boat</button>
    <button class="btn secondary" type="button" onclick="${prefillCustomerId ? `show('customer','${prefillCustomerId}')` : `show('customers')`}">Cancel</button>
  </form>`;
}

function saveBoat(e, id) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const data = {
    id: id || uid(),
    name: fd.get("name") || "",
    year: fd.get("year") || "",
    brand: fd.get("brand") || "",
    model: fd.get("model") || "",
    size: fd.get("size") || "",
    hullNumber: fd.get("hullNumber") || "",
    trailerStatus: fd.get("trailerStatus") || "",
    location: fd.get("location") || "",
    notes: fd.get("notes") || "",
    keysCode: "",
    currentCustomerId: fd.get("currentCustomerId") || null,
    history: []
  };
  if (id) {
    const existing = boats.find(b => b.id === id);
    if (existing) {
      data.history = existing.history || [];
      if (data.currentCustomerId && !data.history.includes(data.currentCustomerId)) data.history.push(data.currentCustomerId);
      Object.assign(existing, data);
    }
  } else {
    if (data.currentCustomerId) data.history = [data.currentCustomerId];
    boats.push(data);
  }
  save();
  if (data.currentCustomerId) show("customer", data.currentCustomerId);
  else show("home");
}

function renderBoat(id) {
  const b = boats.find(x => x.id === id);
  if (!b) return show("home");
  const custOpts = customers.map(c => `<option value="${c.id}" ${c.id===b.currentCustomerId?"selected":""}>${c.name}</option>`).join("");
  return `
  <div class="page-head"><h2>Edit Boat</h2></div>
  <form onsubmit="saveBoat(event, '${b.id}')">
    <div class="form-grid">
      <div><label>Name / Nickname *</label><input name="name" value="${b.name||""}" required></div>
      <div><label>Year</label><input name="year" value="${b.year||""}"></div>
      <div><label>Brand</label><input name="brand" value="${b.brand||""}"></div>
      <div><label>Model</label><input name="model" value="${b.model||""}"></div>
      <div><label>Size</label><input name="size" value="${b.size||""}"></div>
      <div><label>Hull #</label><input name="hullNumber" value="${b.hullNumber||""}"></div>
      <div><label>Trailer Status</label><input name="trailerStatus" value="${b.trailerStatus||""}"></div>
      <div><label>Location</label><input name="location" value="${b.location||""}"></div>
      <div style="grid-column:1/-1"><label>Notes</label><input name="notes" value="${b.notes||""}"></div>
      <div><label>Attach to Customer</label><select name="currentCustomerId"><option value="">— None —</option>${custOpts}</select></div>
    </div>
    <br>
    <button class="btn" type="submit">Save Changes</button>
    <button class="btn secondary" type="button" onclick="${b.currentCustomerId ? `show('customer','${b.currentCustomerId}')` : `show('customers')`}">Cancel</button>
    <button class="btn secondary" type="button" style="color:#c00" onclick="deleteBoat('${b.id}')">Delete Boat</button>
  </form>`;
}

function renderNewMotor(prefillCustomerId) {
  const custOpts = customers.map(c => `<option value="${c.id}" ${c.id===prefillCustomerId?"selected":""}>${c.name}</option>`).join("");
  const boatOpts = boats.map(b => `<option value="${b.id}">${b.name}</option>`).join("");
  return `
  <div class="page-head"><h2>New Motor</h2></div>
  <form onsubmit="saveMotor(event)">
    <div class="form-grid">
      <div><label>Brand *</label><input name="brand" required placeholder="Yamaha"></div>
      <div><label>Model</label><input name="model" placeholder="F115"></div>
      <div><label>Year</label><input name="year"></div>
      <div><label>HP</label><input name="hp" type="number"></div>
      <div><label>Type</label><input name="type" placeholder="Outboard / IO"></div>
      <div><label>Setup</label><input name="setup" placeholder="Single / Twin"></div>
      <div><label>Prop</label><input name="prop" placeholder="RH / LH"></div>
      <div><label>SN</label><input name="sn"></div>
      <div style="grid-column:1/-1"><label>Notes</label><input name="notes"></div>
      <div><label>Attach to Customer</label><select name="currentCustomerId"><option value="">— None —</option>${custOpts}</select></div>
      <div><label>On Boat</label><select name="currentBoatId"><option value="">— None —</option>${boatOpts}</select></div>
    </div>
    <br>
    <button class="btn" type="submit">Save Motor</button>
    <button class="btn secondary" type="button" onclick="${prefillCustomerId ? `show('customer','${prefillCustomerId}')` : `show('customers')`}">Cancel</button>
  </form>`;
}

function saveMotor(e, id) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const data = {
    id: id || uid(),
    brand: fd.get("brand") || "",
    model: fd.get("model") || "",
    year: fd.get("year") || "",
    hp: fd.get("hp") || "",
    type: fd.get("type") || "",
    setup: fd.get("setup") || "Single",
    prop: fd.get("prop") || "",
    sn: (fd.get("sn") || "").trim() || nextTempMotorSN(),
    family: "",
    notes: fd.get("notes") || "",
    currentCustomerId: fd.get("currentCustomerId") || null,
    currentBoatId: fd.get("currentBoatId") || null,
    history: []
  };
  if (id) {
    const existing = motors.find(m => m.id === id);
    if (existing) {
      data.history = existing.history || [];
      if (data.currentCustomerId && !data.history.includes(data.currentCustomerId)) data.history.push(data.currentCustomerId);
      Object.assign(existing, data);
    }
  } else {
    if (data.currentCustomerId) data.history = [data.currentCustomerId];
    motors.push(data);
  }
  save();
  if (data.currentCustomerId) show("customer", data.currentCustomerId);
  else show("home");
}

function renderMotor(id) {
  const m = motors.find(x => x.id === id);
  if (!m) return show("home");
  const custOpts = customers.map(c => `<option value="${c.id}" ${c.id===m.currentCustomerId?"selected":""}>${c.name}</option>`).join("");
  const boatOpts = boats.map(b => `<option value="${b.id}" ${b.id===m.currentBoatId?"selected":""}>${b.name}</option>`).join("");
  return `
  <div class="page-head"><h2>Edit Motor</h2></div>
  <form onsubmit="saveMotor(event, '${m.id}')">
    <div class="form-grid">
      <div><label>Brand *</label><input name="brand" value="${m.brand||""}" required></div>
      <div><label>Model</label><input name="model" value="${m.model||""}"></div>
      <div><label>Year</label><input name="year" value="${m.year||""}"></div>
      <div><label>HP</label><input name="hp" type="number" value="${m.hp||""}"></div>
      <div><label>Type</label><input name="type" value="${m.type||""}"></div>
      <div><label>Setup</label><input name="setup" value="${m.setup||""}"></div>
      <div><label>Prop</label><input name="prop" value="${m.prop||""}"></div>
      <div><label>SN</label><input name="sn" value="${m.sn||""}"></div>
      <div style="grid-column:1/-1"><label>Notes</label><input name="notes" value="${m.notes||""}"></div>
      <div><label>Attach to Customer</label><select name="currentCustomerId"><option value="">— None —</option>${custOpts}</select></div>
      <div><label>On Boat</label><select name="currentBoatId"><option value="">— None —</option>${boatOpts}</select></div>
    </div>
    <br>
    <button class="btn" type="submit">Save Changes</button>
    <button class="btn secondary" type="button" onclick="${m.currentCustomerId ? `show('customer','${m.currentCustomerId}')` : `show('customers')`}">Cancel</button>
    <button class="btn secondary" type="button" style="color:#c00" onclick="deleteMotor('${m.id}')">Delete Motor</button>
  </form>`;
}
