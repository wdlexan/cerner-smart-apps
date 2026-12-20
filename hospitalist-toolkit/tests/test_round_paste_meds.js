/* node tests/test_round_paste_meds.js - Problem card "Paste meds": parse, match / create, link without duplicates, clean Meds line */
const fs = require("fs");
const s = fs.readFileSync(__dirname + "/../tools/round/index.html", "utf8");
const demo = fs.readFileSync(__dirname + "/test_round_admission_demo.js", "utf8").split("\n").find((l) => l.startsWith("const pre = "));
eval(demo.replace(/^const pre/, "var pre"));
const cut = (a, b) => s.slice(s.indexOf(a), s.indexOf(b, s.indexOf(a)));
const abx = s.slice(s.indexOf("const ABX="), s.indexOf("\n", s.indexOf("];", s.indexOf("const ABX="))));
const PM = require("../js/problem-meds.js");
const src = pre + abx + "\n" + cut("const HEAD=", "/* ============ actions") + cut("const PHONE_RE=", "function addContactsFromBox") + cut("function parseDemo", "function summarizeAdmission") +
  cut("function pmPasteParse", "function pmPasteOpen") + ";return {pmPasteParse,pmPasteApply};";
const M = new Function("PM", "abxFromOrders", "applyVTE", src)(PM, () => [], () => {});
let fail = 0;
const ok = (n, c, x) => { if (!c) fail++; console.log((c ? "ok   " : "FAIL ") + n + (!c && x !== undefined ? "  " + JSON.stringify(x) : "")); };

const txt = `Home Medications (12) Active
Hemoglobin: 105 g/L
Apo GlyBURIDE 5 mg PO BID; Metformin 500 mg PO BID
• Apo-Atorvastatin 20 mg PO daily

PRN: (4)
Sodium Level`;
const parsed = M.pmPasteParse(txt);
ok("headers / labs / blanks dropped, 3 meds read", parsed.length === 3 && parsed.map((m) => m.name.replace(/ \d.*/, "")).join("|") === "Apo GlyBURIDE|Metformin|Apo-Atorvastatin", parsed);
ok("bare name (no dose) is read as a drug", M.pmPasteParse("Apo GlyBURIDE\nApo-Ramipril").length === 2);

const p = { basics: {}, admission: { meds: [{ name: "Metformin", dose: "500 mg", route: "PO", freq: "BID", group: "Inpatient", id: "x1" }], problems: [{ text: "Diabetes" }] } };
const prob = p.admission.problems[0];
let r = M.pmPasteApply(p, prob, txt);
ok("existing metformin matched (not duplicated); 2 created; 3 linked", r.linked === 3 && r.created === 2 && p.admission.meds.length === 3, r);
ok("new meds default to Home", p.admission.meds.filter((m) => m.id !== "x1").every((m) => /home/i.test(m.group)), p.admission.meds);
ok("every linked med has an id", prob.linkedMedIds.length === 3 && p.admission.meds.every((m) => m.id) , prob.linkedMedIds);
r = M.pmPasteApply(p, prob, txt);
ok("second paste adds nothing", r.linked === 0 && r.created === 0 && r.already === 3 && p.admission.meds.length === 3 && prob.linkedMedIds.length === 3, r);

// clean Meds line
const m1 = { name: "Metformin 500 mg = 1 tab", dose: "", route: "PO", freq: "BID" };
ok("label drops '= 1 tab' clutter", PM.label(m1) === "Metformin 500 mg BID", PM.label(m1));
ok("label keeps it when raw is requested", /= 1 tab/.test(PM.label(m1, { raw: true })));
ok("Meds line is concise", /^Meds: .*Metformin 500 mg BID/.test(PM.line(prob, p.admission.meds)), PM.line(prob, p.admission.meds));
// persistence: linkedMedIds + ids survive JSON round trip (rounding-notebook-v1 / Drive JSON)
const back = JSON.parse(JSON.stringify(p));
ok("links survive JSON save", PM.linked(back.admission.problems[0], back.admission.meds).length === 3);
console.log(fail ? fail + " FAILED" : "all passed"); process.exit(fail ? 1 : 0);
