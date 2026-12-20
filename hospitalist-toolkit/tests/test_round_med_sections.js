/* node tests/test_round_med_sections.js - Rounding notebook medication paste: lab rows / count headers are not meds,
   Home vs Inpatient routing by section headers, and the "Remove non-med / lab entries" cleanup */
const fs = require("fs");
const s = fs.readFileSync(__dirname + "/../tools/round/index.html", "utf8");
const demo = fs.readFileSync(__dirname + "/test_round_admission_demo.js", "utf8").split("\n").find((l) => l.startsWith("const pre = "));
eval(demo.replace(/^const pre/, "var pre"));
const cut = (a, b) => s.slice(s.indexOf(a), s.indexOf(b, s.indexOf(a)));
const abx = s.slice(s.indexOf("const ABX="), s.indexOf("\n", s.indexOf("];", s.indexOf("const ABX="))));
const src = pre + abx + "\n" + cut("const HEAD=", "/* ============ actions") + cut("const PHONE_RE=", "function addContactsFromBox") + cut("function parseDemo", "function summarizeAdmission") +
  ";return {parseMeds,isNonMedLine,medSectionOf,removeNonMedEntries};";
const M = new Function(src)();
let fail = 0;
const ok = (n, c, x) => { if (!c) fail++; console.log((c ? "ok   " : "FAIL ") + n + (!c && x !== undefined ? "  " + JSON.stringify(x) : "")); };
const names = (a) => a.map((m) => m.name.replace(/ \d.*$/, "")).join("|");

// lab lines and headers
["Hemoglobin", "Hemoglobin: 105 g/L", "Glucose Level Random", "Glucose Level Random 7.2 mmol/L", "Sodium Level", "Sodium Level: 128", "Potassium Level", "Calcium Level",
 "Creatinine Level", "Thyroid Stimulating Hormone", "TSH 2.1 mIU/L", "eGFR", "eGFR: 45", "Troponin", "Troponin I 12 ng/L", "INR", "INR: 1.1", "CRP", "CRP 40 mg/L".replace("mg/L", "g/L"),
 "Some Test 5 umol/L", "Ferritin:", "Hemoglobin 98 Low 23/11/26 04:25", "PRN: (4)", "SCHEDULED (9)", "Home Medications (12) Active", "Continuous Infusions (2)"]
  .forEach((t) => ok("not a med: " + t, M.isNonMedLine(t)));
// real drugs must survive
["Sodium chloride 0.9% 1000 mL IV", "Potassium chloride 20 mmol PO daily", "Calcium carbonate 500 mg PO BID", "Glucose 15 g PO PRN hypoglycemia", "Apo-Ramipril 5 mg PO daily", "Acetaminophen: 500 mg"]
  .forEach((t) => ok("still a med: " + t, !M.isNonMedLine(t)));

// the screenshot paste: labs + PRN header + sections never become meds
const mixed = `Hemoglobin:
Glucose Level Random
Sodium Level: 128 mmol/L
Potassium Level
Calcium Level
Creatinine Level
Thyroid Stimulating Hormone
Inpatient Medications (13) Active
SCHEDULED (9)
Apixaban 5 mg, PO, BID
Pantoprazole 40 mg, PO, daily
PRN: (4)
Acetaminophen 650 mg, PO, q6h PRN`;
let m = M.parseMeds(mixed);
ok("labs + headers dropped, 3 meds kept", names(m) === "Apixaban|Pantoprazole|Acetaminophen", names(m));
ok("count headers do not become meds", !m.some((x) => /PRN|SCHEDULED|Hemoglobin|Level/i.test(x.name)), m);
ok("all inpatient (PRN / Scheduled headers keep the section)", m.every((x) => x.group === "Inpatient"), m.map((x) => x.group));

// Home block only
m = M.parseMeds("Home Medications (12) Active\nApo GlyBURIDE\nApo-Atorvastatin\nApo-Ramipril");
ok("home-only block: 3 meds", names(m) === "Apo GlyBURIDE|Apo-Atorvastatin|Apo-Ramipril", names(m));
ok("home-only block routed to Home", m.every((x) => x.group === "Home") && m.sections === true, m);
ok("header text 'Home Medications (12) Active' is not a drug", !m.some((x) => /Medications|Active/.test(x.name)));

// Home then Inpatient in one paste
m = M.parseMeds("Home Medications (2) Active\nApo-Ramipril 5 mg, PO, daily\nPRN: (1)\nSalbutamol 100 mcg, inh, PRN\nInpatient\nHeparin 5000 units, SC, q8h\nSCHEDULED (1)\nPantoprazole 40 mg, PO, daily");
ok("section switch: names", names(m) === "Apo-Ramipril|Salbutamol|Heparin|Pantoprazole", names(m));
ok("section switch: Home until Inpatient header", m.map((x) => x.group).join() === "Home,Home,Inpatient,Inpatient", m.map((x) => x.group));
ok("Active Inpatient header", M.medSectionOf("Active Inpatient") === "Inpatient" && M.medSectionOf("BPMH") === "Home" && M.medSectionOf("Home") === "Home" && M.medSectionOf("Home Medications (12) Active") === "Home");
ok("a drug is not a section header", M.medSectionOf("Home oxygen 2 L") === "");

// cleanup of saved patients
const p = { admission: { meds: [{ name: "Hemoglobin:", dose: "", route: "", freq: "" }, { name: "Sodium Level", dose: "128 mmol/L" }, { name: "PRN: (4)" },
  { name: "Glucose Level Random", dose: "7.2", route: "mmol/L" }, { name: "Apo-Ramipril", dose: "5 mg", route: "PO", freq: "daily", group: "Home" }, { name: "Apixaban", dose: "5 mg", route: "PO", freq: "BID", group: "Inpatient" }] } };
const n = M.removeNonMedEntries(p);
ok("cleanup removes 4 lab / header rows", n === 4 && names(p.admission.meds) === "Apo-Ramipril|Apixaban", [n, names(p.admission.meds)]);
ok("cleanup is a no-op the second time", M.removeNonMedEntries(p) === 0);
console.log(fail ? fail + " FAILED" : "all passed"); process.exit(fail ? 1 : 0);
