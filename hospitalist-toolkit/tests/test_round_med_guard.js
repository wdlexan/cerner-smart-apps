/* node tests/test_round_med_guard.js - the medication importers must not add non-medication lines (immunizations, demographics, contact / address,
   PHN / DOB / Phone, "Vaccine Date Status", "No qualifying data available", toxoid rows) and must keep real meds. All fixture data is made up (no PHI). */
const fs = require("fs");
const s = fs.readFileSync(__dirname + "/../tools/round/index.html", "utf8");
const cut = (a, b) => s.slice(s.indexOf(a), s.indexOf(b, s.indexOf(a)));
const src = cut("const HEAD=", "/* ---- lab parser (Cerner") + ";return {parseMeds,medVerdict,medDeny,isNonMedEntry,SKIPHDR};";
const M = new Function(src)();
let fail = 0;
const ok = (n, c, x) => { if (!c) fail++; console.log((c ? "ok   " : "FAIL ") + n + (!c && x !== undefined ? "  " + JSON.stringify(x) : "")); };
const names = (a) => a.map((m) => m.name.toLowerCase());
const has = (a, k) => names(a).some((n) => n.includes(k));

// the leak lines (made-up identity): none may become a medication
const LEAK = ["Immunizations", "Vaccine Date Status", "tetanus-diphth toxoids", "tetanus-diphth toxoids, adsorbed", "No qualifying data available",
  "DOE, JANE A", "Doe, Jane", "123 Example Street, Victoria BC V8V 1A1", "Phone: 250-555-0100", "DOB: 1950-01-01", "PHN: 9999 999 999", "Address: 45 Sample Ave", "MRN: 1234567", "V8V 1A1"];
LEAK.forEach((l) => { const r = M.parseMeds(l, { bare: true }); ok("bare paste rejects: " + l, r.length === 0, names(r)); const r2 = M.parseMeds(l); ok("plain rejects: " + l, r2.length === 0, names(r2)); });

// whole pasted chart: real meds kept, everything else skipped and listed
const CHART = `Home Medications (BPMH):
- Pantoprazole 40 mg PO daily
- Ramipril 5 mg PO daily
- Spironolactone 25 mg PO daily
- Terazosin 2 mg PO qHS
- Alginic acid-magnesium carbonate, 10 mL, PO, q6h, PRN
- Salbutamol 100 mcg/puff inhaler, 2 puffs, q4h, PRN
Immunizations
Vaccine Date Status
tetanus-diphth toxoids   Not Given
No qualifying data available
Demographics
DOE, JANE A
123 Example Street
Phone: 250-555-0100
DOB: 1950-01-01
PHN: 9999 999 999`;
const r = M.parseMeds(CHART);
ok("six real meds kept", r.length === 6, names(r));
["pantoprazole", "ramipril", "spironolactone", "terazosin", "alginic acid", "salbutamol"].forEach((k) => ok("kept " + k, has(r, k)));
ok("PRN kept on alginic acid and salbutamol", r.filter((m) => /alginic|salbutamol/i.test(m.name)).every((m) => m.prn), r.map((m) => [m.name, m.prn]));
ok("skipped list holds the non-med lines", Array.isArray(r.skipped) && r.skipped.length >= 5, r.skipped);
ok("section headers close the block (Immunizations, Demographics)", r.skipped.some((x) => /Immunizations/i.test(x.line)) && r.skipped.some((x) => /Demographics/i.test(x.line)));
ok("skipped rows never reach the med list", !r.some((m) => /vaccine|toxoid|phone|dob|phn|qualifying|street|jane/i.test(m.name)));

// a medication header reopens the block after a skipped section
const R2 = M.parseMeds(`Immunizations\ntetanus-diphth toxoids\nHome Medications:\nRamipril 5 mg PO daily`);
ok("Home Medications reopens parsing after Immunizations", names(R2).join() === "ramipril", names(R2));
// vaccine row is allowed only with a real dose + route / frequency
const R3 = M.parseMeds("Influenza vaccine, 0.5 mL, IM, once");
ok("vaccine with dose + route is a structured med row", R3.length === 1, names(R3));
ok("vaccine without dose is rejected", M.medVerdict({ name: "tetanus-diphth toxoids", dose: "", route: "", freq: "" }) !== "");
// signal rule
ok("unknown bare name goes to skipped, not meds", (() => { const x = M.parseMeds("Zzqx widget", { bare: true }); return x.length === 0 && x.skipped.length === 1; })());
ok("dose + unit alone is accepted", M.parseMeds("Vitamin D 1000 units daily").length === 1);
// saved rows from before the guard are cleaned by the one-click cleanup, real rows are not
ok("isNonMedEntry flags saved leak rows", ["Vaccine Date Status", "No qualifying data available", "PHN: 9999 999 999", "Phone: 250-555-0100"].every((n) => M.isNonMedEntry({ name: n })));
ok("isNonMedEntry keeps real rows", ["Pantoprazole", "Ramipril", "Spironolactone", "Terazosin", "Alginic acid-magnesium carbonate", "Salbutamol"].every((n) => !M.isNonMedEntry({ name: n, dose: "", route: "", freq: "" })));
process.exit(fail ? 1 : 0);
