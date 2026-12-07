/* node tests/test_round_med_parse.js - Rounding notebook: pasted admission-note medication blocks (header variants, bullets, trailing "(...)" comments,
   Cerner comma lines), drug classes (MEDCLASS + js/med-classes.js) and the Clinical Safety Alert drug triggers (NSAID / DOAC / RAAS) */
const fs = require("fs");
const s = fs.readFileSync(__dirname + "/../tools/round/index.html", "utf8");
const demo = fs.readFileSync(__dirname + "/test_round_admission_demo.js", "utf8").split("\n").find((l) => l.startsWith("const pre = "));
eval(demo.replace(/^const pre/, "var pre"));
const cut = (a, b) => s.slice(s.indexOf(a), s.indexOf(b, s.indexOf(a)));
const abx = s.slice(s.indexOf("const ABX="), s.indexOf("\n", s.indexOf("];", s.indexOf("const ABX="))));
const src = pre + abx + "\n" + cut("const HEAD=", "/* ============ actions") + cut("const PHONE_RE=", "function addContactsFromBox") + cut("function parseDemo", "function summarizeAdmission") +
 ";return {parseNote,parseMeds,medClass,safDrugs};";
const M = new Function(src)();
const MC = require("../js/med-classes.js");
let fail = 0;
const ok = (n, c, x) => { if (!c) fail++; console.log((c ? "ok   " : "FAIL ") + n + (!c && x !== undefined ? "  " + JSON.stringify(x) : "")); };
const names = (a) => a.map((m) => m.name).join("|");

const SAMPLE = `Home Medications (BPMH):
- Ramipril 5 mg PO daily
- Rosuvastatin 10 mg PO daily
- Celecoxib 200 mg PO PRN (discontinue in acute stroke)
- Pantoprazole 40 mg PO daily`;
const wrap = (hdr) => `HPI: 78F with right MCA stroke.\nPMHx: HTN, GERD\n${hdr}\n- Ramipril 5 mg PO daily\n- Rosuvastatin 10 mg PO daily\n- Celecoxib 200 mg PO PRN (discontinue in acute stroke)\n- Pantoprazole 40 mg PO daily\nAllergies: NKDA\nPhysical Exam: BP 150/90\nPlan: admit to stroke unit`;

// --- the exact sample ---
const r = M.parseNote(SAMPLE);
ok("sample: all 4 meds extracted", r.meds.length === 4 && names(r.meds) === "Ramipril|Rosuvastatin|Celecoxib|Pantoprazole", r.meds);
ok("sample: dose / route / frequency", r.meds.map((m) => [m.dose, m.route, m.freq].join("/")).join(" ") === "5 mg/PO/daily 10 mg/PO/daily 200 mg/PO/PRN 40 mg/PO/daily", r.meds);
ok("sample: PRN flag only on celecoxib", r.meds.map((m) => m.prn).join() === "false,false,true,false");
ok("sample: trailing comment out of freq, kept as note + discontinue flag", r.meds[2].note === "discontinue in acute stroke" && r.meds[2].flags.join() === "discontinue" && !/stroke/.test(r.meds[2].freq), r.meds[2]);
ok("sample: notes only on the commented line", !r.meds[0].note && !r.meds[3].note);

// --- header variants ---
["Medications:", "Home Medications:", "Home Medications (BPMH):", "BPMH:", "Current Medications:", "Admission Medications:", "Pre-admission Medications:", "Pre-admission Medications (BPMH):",
 "**Home Medications (BPMH):**", "- Home Medications (BPMH):", "## Home Medications", "HOME MEDICATIONS (BPMH)", "home meds", "Medications prior to admission", "BPMH"].forEach((h) => {
  const x = M.parseNote(wrap(h));
  ok("header '" + h + "': 4 meds, stops at Allergies / Exam / Plan", names(x.meds) === "Ramipril|Rosuvastatin|Celecoxib|Pantoprazole", x.meds);
});
{ const x = M.parseNote(wrap("Home Medications (BPMH): Ramipril 5 mg PO daily").replace("- Ramipril 5 mg PO daily\n", "")); ok("same-line text after the heading is read", names(x.meds).startsWith("Ramipril|Rosuvastatin"), x.meds); }
ok("PMHx does not swallow the med block", M.parseNote(wrap("Home Medications (BPMH):")).meds.length === 4);
// parenthetical on the NEXT heading must still end the med block
["Allergies (NKDA):", "Physical Exam (on admission):", "Investigations:", "Assessment (stroke):", "Plan:"].forEach((h) => {
  const x = M.parseNote(`Medications:\n- Ramipril 5 mg PO daily\n${h}\nsomething Aspirin 81 mg PO daily should not be a med`);
  ok("block stops at '" + h + "'", names(x.meds) === "Ramipril", x.meds);
});
ok("prose 'Medications were reviewed' is not a heading", M.parseNote("HPI: Medications were reviewed with pharmacist.\nPlan: continue").meds.length === 0);

// --- bullets / whitespace ---
{ const t = `Medications:\n   - Ramipril 5 mg PO daily\n  * Rosuvastatin 10 mg PO daily\n • Celecoxib 200 mg PO PRN\n1. Pantoprazole 40 mg PO daily\n2) Metoprolol 25 mg PO BID\n-Aspirin 81 mg PO daily\n**Apixaban** 5 mg PO BID`;
  const x = M.parseNote(t); ok("indent, -, *, •, '1.', '2)', '-x', bold all stripped", names(x.meds) === "Ramipril|Rosuvastatin|Celecoxib|Pantoprazole|Metoprolol|Aspirin|Apixaban", x.meds); }

// --- trailing parentheticals ---
{ const x = M.parseMeds("- Metformin 500 mg PO BID (currently HELD - AKI)\n- Apixaban 5 mg PO BID (hold if bleeding)\n- Furosemide 40 mg PO (BID)\n- Ramipril (Altace) 5 mg PO daily\n- Warfarin 5 mg PO daily (d/c'd on admission, INR 3.2)");
  ok("(currently HELD ...) -> note + held flag", x[0].note === "currently HELD - AKI" && x[0].flags.join() === "held" && x[0].freq === "BID", x[0]);
  ok("conditional 'hold if' is a note, not a current hold", x[1].note === "hold if bleeding" && !x[1].flags && x[1].freq === "BID", x[1]);
  ok("'(BID)' stays as the frequency", x[2].freq === "(BID)" && !x[2].note, x[2]);
  ok("brand in the middle stays in the name", x[3].name === "Ramipril (Altace)" && x[3].dose === "5 mg" && x[3].freq === "daily", x[3]);
  ok("discontinue flag", x[4].flags.join() === "discontinue" && x[4].dose === "5 mg", x[4]); }

// --- native Cerner PowerChart comma lines (backward compatible) ---
{ const x = M.parseMeds("ramipril 5 mg oral tablet, 5 mg, Oral, Daily\nrosuvastatin (Crestor) 10 mg oral tablet, 10 mg, Oral, Daily\ncelecoxib 200 mg oral capsule, 200 mg, Oral, PRN (discontinue in acute stroke)");
  ok("Cerner comma lines: 3 meds with dose / route / freq", x.length === 3 && x[0].name === "ramipril 5 mg oral tablet" && x[0].dose === "5 mg" && x[0].route === "Oral" && x[0].freq === "Daily", x);
  ok("Cerner comma line with trailing comment", x[2].freq === "PRN" && x[2].prn && x[2].flags.join() === "discontinue", x[2]); }
{ const x = M.parseMeds("Inpatient\nramipril 5 mg oral tablet, 5 mg, Oral, Daily\nHome\nramipril 10 mg oral tablet, 10 mg, Oral, Daily");
  ok("Inpatient / Home group headings still work", x.length === 2 && x[0].group === "Inpatient" && x[1].group === "Home", x); }
{ const x = M.parseMeds("Home Medications (BPMH):\n- Ramipril 5 mg PO daily");
  ok("paste box: 'Home Medications (BPMH):' sets group Home, not a med", x.length === 1 && x[0].group === "Home", x); }
{ const x = M.parseMeds("Home\n(3)\nNo known home medications\nRamipril 5 mg PO daily"); ok("noise lines still skipped", names(x) === "Ramipril", x); }

// --- drug classes ---
ok("MEDCLASS: ramipril = BP / heart", M.medClass("Ramipril").join() === "BP / heart");
const mcl = (n) => MC.classify(n).sub;
ok("med-classes.js: ramipril ACEi, rosuvastatin statin, celecoxib analgesic, pantoprazole PPI",
  [mcl("Ramipril"), mcl("Rosuvastatin"), mcl("Celecoxib"), mcl("Pantoprazole")].join("|") === "ACEi / ARB / ARNI|Statin / lipid|Non-opioid analgesic|Proton-pump inhibitor");
ok("every parsed sample med is classified (not 'Unclassified')", r.meds.every((m) => MC.classify(m.name).sub !== "Unclassified"));
ok("MC.groupMeds sorts the parsed meds into groups", (() => { const g = MC.groupMeds(r.meds, []); return g.length >= 3 && g.reduce((n, x) => n + x.items.length, 0) === 4; })());

// --- safety-alert drug triggers read the parsed list ---
{ const p = { admission: { meds: r.meds.map((m) => Object.assign({}, m, { group: "Home" })), medsRaw: "", raw: "" }, basics: {} };
  const d = M.safDrugs(p, []);
  ok("NSAID (celecoxib) and RAAS (ramipril) detected from the parsed home list", d.nsaid.join() === "celecoxib 200 mg" && /^ramipril/.test(d.raas[0]), d);
  const p2 = { admission: { meds: M.parseMeds("- Apixaban 5 mg PO BID\n- Aspirin 81 mg PO daily"), medsRaw: "", raw: "" }, basics: {} };
  const d2 = M.safDrugs(p2, []); ok("DOAC and antiplatelet detected", d2.doac[0].startsWith("apixaban") && d2.antiplt[0].startsWith("aspirin"), d2);
  const p3 = { admission: { meds: [{ name: "Celecoxib", dose: "200 mg", route: "PO", freq: "PRN", group: "Home", dc: "Stopped" }], medsRaw: "", raw: "" }, basics: {} };
  ok("a med marked Stopped does not trigger", M.safDrugs(p3, []).nsaid.length === 0); }

console.log(fail ? fail + " FAILED" : "all passed"); process.exit(fail ? 1 : 0);
