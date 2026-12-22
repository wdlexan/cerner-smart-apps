/* node tests/test_round_cerner_meds.js - PowerChart medication block with non-breaking spaces, "(N) Active" headers,
   Scheduled / Continuous / PRN subheaders, home (with "=") and inpatient (without "=") dose lines. Synthetic data only. */
const fs = require("fs");
const s = fs.readFileSync(__dirname + "/../tools/round/index.html", "utf8");
const demo = fs.readFileSync(__dirname + "/test_round_admission_demo.js", "utf8").split("\n").find((l) => l.startsWith("const pre = "));
eval(demo.replace(/^const pre/, "var pre"));
const cut = (a, b) => s.slice(s.indexOf(a), s.indexOf(b, s.indexOf(a)));
const abx = s.slice(s.indexOf("const ABX="), s.indexOf("\n", s.indexOf("];", s.indexOf("const ABX="))));
const src = pre + abx + "\n" + cut("const HEAD=", "/* ============ actions") + cut("const PHONE_RE=", "function addContactsFromBox") + cut("function parseDemo", "function summarizeAdmission") +
  ";return {parseMeds,parseNote};";
const M = new Function(src)();
let fail = 0;
const ok = (n, c, x) => { if (!c) fail++; console.log((c ? "ok   " : "FAIL ") + n + (!c && x !== undefined ? "  " + JSON.stringify(x) : "")); };

const N = "\u00A0";
// [name + strength, instruction]
const HOME = [["apixaban 2.5 mg oral tablet", "2.5 mg = 1 tab, oral, BID"], ["bisoprolol 2.5 mg oral tablet", "2.5 mg = 1 tab, oral, daily"],
  ["furosemide 40 mg oral tablet", "40 mg = 1 tab, oral, daily"], ["ramipril 5 mg oral capsule", "5 mg = 1 cap, oral, daily"],
  ["atorvastatin 40 mg oral tablet", "40 mg = 1 tab, oral, qHS"], ["metformin 500 mg oral tablet", "500 mg = 1 tab, oral, BID"],
  ["pantoprazole 40 mg oral delayed release tablet", "40 mg = 1 tab, oral, daily"], ["levothyroxine 75 mcg (0.075 mg) oral tablet", "75 mcg = 1 tab, oral, daily"],
  ["tamsulosin 0.4 mg oral capsule, extended release", "0.4 mg = 1 cap, oral, daily"], ["acetaminophen 500 mg oral tablet", "1,000 mg = 2 tab, oral, TID, PRN pain"],
  ["salbutamol 100 mcg/inh inhalation aerosol", "200 mcg = 2 puff, inhalation, q4h, PRN wheeze"], ["cholecalciferol 1000 intl units oral tablet", "1,000 IntUnit = 1 tab, oral, daily"],
  ["sennosides 8.6 mg oral tablet", "17.2 mg = 2 tab, oral, qHS"], ["zopiclone 3.75 mg oral tablet", "3.75 mg = 1 tab, oral, qHS, PRN sleep"]];
const SCHED = [["apixaban 2.5 mg tab", "2.5 mg 1 tab, oral, BID"], ["bisoprolol 2.5 mg tab", "2.5 mg 1 tab, oral, daily"], ["furosemide 20 mg/2 mL inj", "40 mg 4 mL, IV, BID"],
  ["ramipril 5 mg cap", "5 mg 1 cap, oral, daily"], ["atorvastatin 40 mg tab", "40 mg 1 tab, oral, qHS"], ["pantoprazole 40 mg DR tab", "40 mg 1 tab, oral, daily"],
  ["levothyroxine 75 mcg tab", "75 mcg 1 tab, oral, daily"], ["tamsulosin 0.4 mg ER cap", "0.4 mg 1 cap, oral, daily"], ["cefTRIAXone 1 g inj", "1 g, IV, q24h"],
  ["cholecalciferol 1000 units tab", "1,000 units 1 tab, oral, daily"], ["sennosides 8.6 mg tab", "17.2 mg 2 tab, oral, qHS"]];
const PRN = [["acetaminophen 325 mg tab", "650 mg 2 tab, oral, q6h, PRN pain"], ["dimenhyDRINATE 50 mg tab", "25 mg 0.5 tab, oral, q6h, PRN nausea"]];
const lines = (a) => a.map(([n, d]) => n + N + d);
const note = ["No qualifying data available.", "", N + "Home Medications (14) Active", ...lines(HOME), "",
  "Medications (13) Active", "Scheduled: (11)", ...lines(SCHED), "Continuous: (0)", "PRN: (2)", ...lines(PRN), "",
  "Labs (Last 24 hours)", "Event Name" + N + "Event Result" + N + "Date/Time", "Hemoglobin: 105 g/L", "Sodium Level: 133 mmol/L", "", "Problems", "Atrial fibrillation", "", "Allergies", "penicillin"].join("\n");

const check = (label, meds) => {
  const h = meds.filter((m) => m.group === "Home"), i = meds.filter((m) => m.group === "Inpatient");
  ok(label + ": 14 home meds", h.length === 14, [h.length, h.map((m) => m.name)]);
  ok(label + ": 13 inpatient meds", i.length === 13, [i.length, i.map((m) => m.name)]);
  ok(label + ": nothing else", meds.length === 27, meds.map((m) => m.group + " " + m.name));
  const first = (a) => a.map((m) => m.name.split(" ")[0].toLowerCase());
  ok(label + ": home names in order", first(h).join() === HOME.map((x) => x[0].split(" ")[0].toLowerCase()).join(), first(h));
  ok(label + ": inpatient names in order", first(i).join() === [...SCHED, ...PRN].map((x) => x[0].split(" ")[0].toLowerCase()).join(), first(i));
  ok(label + ": PRN flags", i.slice(-2).every((m) => m.prn) && !i.slice(0, 11).some((m) => m.prn) && h.filter((m) => m.prn).length === 3);
  ok(label + ": route read", meds.every((m) => /^(oral|IV|inhalation)$/i.test(m.route)), meds.map((m) => m.route));
  ok(label + ": no leftover nbsp", !/\u00A0/.test(JSON.stringify(meds)));
};
const r = M.parseNote(note);
check("parseNote", r.meds);
check("paste box", M.parseMeds(note));
check("CRLF + narrow nbsp", M.parseNote(note.replace(/\n/g, "\r\n").replace(/\u00A0/g, "\u202F")).meds);
// the block must end at the next section even with no blank line before it
for (const [label, tail] of [["labs", "Hemoglobin: 105 g/L\nSodium Level: 133"], ["event table", "Event Name Event Result Date/Time\nWBC 11.2 High 21/12/2026 05:00"],
  ["problems", "Problems\nAtrial fibrillation\nCKD stage 3"], ["allergies", "Allergies\npenicillin"], ["narrative", "\nPatient seen and examined this morning, feels well and is walking."]]) {
  const t = ["Medications (2) Active", "Scheduled: (2)", ...lines(SCHED.slice(0, 2)), tail].join("\n");
  const m = M.parseNote(t).meds;
  ok("stops at " + label, m.length === 2, m.map((x) => x.name));
}
console.log(fail ? fail + " FAILED" : "all passed"); process.exit(fail ? 1 : 0);
